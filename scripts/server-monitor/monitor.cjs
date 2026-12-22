#!/usr/bin/env node
// Private server monitor. It runs beside Argus, not inside it, so it keeps
// answering when Argus is stopped, broken or halfway through a deployment.
// It listens on loopback only. Tailscale Serve is the only intended way in.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OFF_AFTER = 3 * MINUTE; // A longer hole between samples means the computer or monitor was off.
const APP_FAILURES = 2; // A normal deployment restart fails at most one check.
const PUBLIC_FAILURES = 3;
const DISK_LIMIT = 95;
const UNITS = ['scout-app.service', 'scout-update.timer', 'scout-update.service', 'tailscaled.service', 'cloudflared.service'];
const LOG_UNITS = new Set(['scout-app.service', 'scout-update.service']);
const WEB = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/monitor.css': ['monitor.css', 'text/css; charset=utf-8'],
  '/monitor.js': ['monitor.js', 'text/javascript; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
};
const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function port(value, fallback) {
  const number = Number(value || fallback);
  if (!Number.isInteger(number) || number < 1 || number > 65535) throw Error('Ports must be between 1 and 65535.');
  return number;
}
function webAddress(value, name, httpsOnly) {
  if (!value) return null;
  let url;
  try { url = new URL(value); } catch { throw Error(`${name} is not a valid web address.`); }
  if (url.protocol !== 'https:' && (httpsOnly || url.protocol !== 'http:')) throw Error(`${name} must use https.`);
  return url.href.replace(/\/+$/, '');
}
function readConfig(env) {
  const logins = String(env.MONITOR_ALLOWED_LOGINS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!logins.length) throw Error('Set MONITOR_ALLOWED_LOGINS to the Tailscale login that may open the monitor.');
  if (!env.MONITOR_STATE_DIR) throw Error('Set MONITOR_STATE_DIR to a private directory.');
  return {
    logins: new Set(logins),
    port: port(env.MONITOR_PORT, 3002),
    appPort: port(env.APP_PORT, 3001),
    appStateDir: env.SCOUT_STATE_DIR || null,
    stateFile: path.join(env.MONITOR_STATE_DIR, 'history.json'),
    publicUrl: webAddress(env.MONITOR_PUBLIC_URL, 'MONITOR_PUBLIC_URL', false),
    heartbeatUrl: webAddress(env.HEARTBEAT_URL, 'HEARTBEAT_URL', true),
  };
}

function run(file, args, timeout = 10_000) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => error ? reject(error) : resolve(stdout));
  });
}
function parseUnits(text) {
  return text.trim().split(/\n\s*\n/).map(block => Object.fromEntries(block.split('\n').map(line => {
    const split = line.indexOf('=');
    return [line.slice(0, split), line.slice(split + 1)];
  }))).filter(unit => unit.Id && unit.LoadState !== 'not-found').map(unit => ({
    name: unit.Id, state: unit.ActiveState, detail: unit.SubState, result: unit.Result || null, restarts: Number(unit.NRestarts) || 0,
  }));
}
function cpuTimes() {
  return os.cpus().reduce((total, cpu) => {
    const all = Object.values(cpu.times).reduce((sum, value) => sum + value, 0);
    return { idle: total.idle + cpu.times.idle, all: total.all + all };
  }, { idle: 0, all: 0 });
}
function temperature() {
  const read = file => fs.readFileSync(file, 'utf8').trim();
  const values = [];
  try {
    for (const entry of fs.readdirSync('/sys/class/hwmon')) {
      const directory = path.join('/sys/class/hwmon', entry);
      try {
        if (!['coretemp', 'k10temp', 'zenpower', 'cpu_thermal'].includes(read(path.join(directory, 'name')))) continue;
        for (const file of fs.readdirSync(directory)) if (/^temp\d+_input$/.test(file)) values.push(Number(read(path.join(directory, file))) / 1000);
      } catch { /* A sensor may disappear or refuse a read. */ }
    }
  } catch { /* No sensors, for example in a virtual machine. */ }
  const valid = values.filter(value => value > 0 && value < 150);
  return valid.length ? Math.round(Math.max(...valid)) : null;
}

// Network and command access is injectable so tests never touch a real service.
function createMonitor(config, { request = fetch, command = run, now = Date.now, log = console } = {}) {
  let history = { samples: [], incidents: [] };
  let appFailures = 0, publicFailures = 0, heartbeat = { state: config.heartbeatUrl ? 'waiting' : 'off', at: null };
  let previousCpu = cpuTimes(), lastCpu = null, lastPublic = null, ticking = false, restartedAt = 0;
  try {
    const saved = JSON.parse(fs.readFileSync(config.stateFile, 'utf8'));
    if (Array.isArray(saved.samples) && Array.isArray(saved.incidents)) history = { samples: saved.samples, incidents: saved.incidents };
  } catch (error) {
    if (error.code !== 'ENOENT') log.error('Monitor history could not be read. Starting a new one.');
  }

  function save() {
    const temporary = `${config.stateFile}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(history), { mode: 0o600 });
    fs.renameSync(temporary, config.stateFile);
  }
  async function checkApp() {
    const started = performance.now();
    try {
      const response = await request(`http://127.0.0.1:${config.appPort}/api/health`, { signal: AbortSignal.timeout(5000) });
      const body = await response.json();
      return { ok: response.ok && body.ok === true, version: body.version || null, ms: Math.round(performance.now() - started) };
    } catch { return { ok: false, version: null, ms: null }; }
  }
  async function checkPublic() {
    if (!config.publicUrl) return null;
    try {
      const response = await request(`${config.publicUrl}/api/health`, { signal: AbortSignal.timeout(10_000), redirect: 'manual' });
      await response.body?.cancel();
      // Cloudflare may challenge an automated check. That proves nothing about the server either way.
      const state = response.ok ? 'ok' : response.status >= 500 ? 'down' : 'unknown';
      return { state, status: response.status };
    } catch { return { state: 'down', status: null }; }
  }
  function host() {
    let disk = null;
    try {
      const info = fs.statfsSync(config.appStateDir || '/');
      // Same calculation as df: space reserved for root does not count as usable.
      const used = (info.blocks - info.bfree) * info.bsize, free = info.bavail * info.bsize;
      disk = { used, total: used + free, percent: Math.ceil(used / (used + free) * 100) };
    } catch { /* Reported as unavailable. */ }
    const total = os.totalmem(), used = total - os.freemem();
    return {
      name: os.hostname(), user: os.userInfo().username, uptime: Math.round(os.uptime()), cores: os.cpus().length, cpu: lastCpu,
      memory: { used, total, percent: Math.round(used / total * 100) }, disk, temperature: temperature(),
    };
  }
  function measureCpu() {
    const current = cpuTimes(), all = current.all - previousCpu.all;
    if (all > 0) lastCpu = Math.round((1 - (current.idle - previousCpu.idle) / all) * 100);
    previousCpu = current;
  }
  function setIncident(kind, active, at) {
    const open = history.incidents.find(item => item.kind === kind && !item.end);
    if (active && !open) history.incidents.push({ kind, start: at, end: null });
    if (!active && open) open.end = at;
  }
  function problems(disk) {
    const found = [];
    if (appFailures >= APP_FAILURES) found.push('Argus is not responding.');
    if (publicFailures >= PUBLIC_FAILURES) found.push('The public website cannot be reached.');
    if (disk && disk.percent >= DISK_LIMIT) found.push(`The disk is ${disk.percent}% full.`);
    return found;
  }
  // The outside service raises the alarm when these messages stop, which is the
  // only way to hear about a computer that has lost power or internet.
  async function sendHeartbeat(found) {
    if (!config.heartbeatUrl) return;
    let ok = false;
    try {
      const response = await request(config.heartbeatUrl + (found.length ? '/fail' : ''), {
        method: 'POST', body: found.join('\n') || 'All checks passed.', signal: AbortSignal.timeout(10_000),
      });
      ok = response.ok;
      await response.body?.cancel();
    } catch { /* Shown on the page and recorded below. */ }
    heartbeat = { state: ok ? 'ok' : 'failed', at: now() };
    setIncident('heartbeat', !ok, now());
  }
  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      const at = now(), last = history.samples.at(-1);
      if (last && at - last.t > OFF_AFTER) {
        for (const item of history.incidents) if (!item.end) item.end = last.t;
        history.incidents.push({ kind: 'off', start: last.t, end: at });
        appFailures = 0;
        publicFailures = 0;
      }
      measureCpu();
      const [app, site] = await Promise.all([checkApp(), checkPublic()]);
      lastPublic = site && { ...site, at };
      appFailures = app.ok ? 0 : appFailures + 1;
      publicFailures = site?.state === 'down' ? publicFailures + 1 : 0;
      setIncident('app', appFailures >= APP_FAILURES, at);
      setIncident('public', publicFailures >= PUBLIC_FAILURES, at);
      history.samples.push({ t: at, ok: app.ok });
      history.samples = history.samples.filter(sample => at - sample.t <= DAY);
      history.incidents = history.incidents.slice(-100);
      await sendHeartbeat(problems(host().disk));
      save();
    } catch (error) {
      log.error(`Monitor check failed: ${error.message}`);
    } finally { ticking = false; }
  }
  function timeline() {
    const count = 48, size = DAY / count, end = now(), start = end - DAY;
    const off = history.incidents.filter(item => item.kind === 'off');
    return Array.from({ length: count }, (_, index) => {
      const from = start + index * size, to = from + size;
      const samples = history.samples.filter(sample => sample.t > from && sample.t <= to);
      const missed = off.reduce((sum, item) => sum + Math.max(0, Math.min(item.end, to) - Math.max(item.start, from)), 0) / MINUTE;
      const good = samples.filter(sample => sample.ok).length, bad = samples.length - good + Math.floor(missed);
      return { from, good, bad, state: !good && !bad ? 'none' : !bad ? 'ok' : !good ? 'down' : 'partial' };
    });
  }
  async function services() {
    try {
      return parseUnits(await command('systemctl', ['show', ...UNITS, '--property=Id,LoadState,ActiveState,SubState,Result,NRestarts']));
    } catch { return null; }
  }
  function deployment() {
    if (!config.appStateDir) return null;
    try {
      const report = JSON.parse(fs.readFileSync(path.join(config.appStateDir, 'deployment-status.json'), 'utf8'));
      return { at: report.updatedAt, stage: report.stage, status: report.status, revision: report.lastSuccessfulRevision };
    } catch { return null; }
  }
  async function status() {
    const [app, units] = await Promise.all([checkApp(), services()]);
    const machine = host(), buckets = timeline();
    const good = buckets.reduce((sum, item) => sum + item.good, 0), all = buckets.reduce((sum, item) => sum + item.good + item.bad, 0);
    const found = problems(machine.disk);
    if (!app.ok && !found.includes('Argus is not responding.')) found.unshift('Argus is not responding.');
    return {
      at: now(), problems: found, app, site: lastPublic && { ...lastPublic, url: config.publicUrl }, publicUrl: config.publicUrl,
      host: machine, services: units, deployment: deployment(), heartbeat, timeline: buckets,
      uptimePercent: all ? Math.floor(good / all * 1000) / 10 : null, incidents: history.incidents.slice(-10).reverse(),
    };
  }
  async function logs(unit) {
    return command('journalctl', ['--unit', unit, '--lines', '200', '--no-pager', '--output', 'short-iso']);
  }
  async function restart() {
    if (now() - restartedAt < 30_000) return false;
    restartedAt = now();
    // This exact command is the only one the Argus installer allows without a password.
    await command('sudo', ['-n', '/usr/bin/systemctl', 'restart', 'scout-app.service'], 60_000);
    return true;
  }
  return { tick, status, logs, restart };
}

function createServer(config, monitor, log = console) {
  const reply = (res, code, body, type = 'application/json') => {
    res.writeHead(code, { ...HEADERS, 'Content-Type': type });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  return http.createServer(async (req, res) => {
    try {
      // Tailscale Serve sets this header from the caller's verified identity and
      // removes any copy the caller sends. Public Funnel traffic never has it.
      const login = String(req.headers['tailscale-user-login'] || '').toLowerCase();
      if (!config.logins.has(login)) return reply(res, 403, { error: 'Open this page through Tailscale with an allowed account.' });
      const url = new URL(req.url, 'http://monitor');
      if (req.method === 'POST' && url.pathname === '/api/restart') {
        // Other websites cannot send this header without a permission this server never grants.
        if (req.headers['x-argus-monitor'] !== '1') return reply(res, 403, { error: 'Use the button on the monitor page.' });
        log.log(`Restart requested by ${login}.`);
        try {
          return await monitor.restart() ? reply(res, 200, { ok: true }) : reply(res, 429, { error: 'Argus was restarted moments ago. Wait 30 seconds.' });
        } catch { return reply(res, 500, { error: 'The restart failed. Check the logs, or connect with SSH.' }); }
      }
      if (req.method !== 'GET') return reply(res, 405, { error: 'Not allowed.' });
      if (url.pathname === '/api/status') return reply(res, 200, await monitor.status());
      if (url.pathname === '/api/logs') {
        const unit = url.searchParams.get('unit');
        if (!LOG_UNITS.has(unit)) return reply(res, 400, { error: 'Unknown log.' });
        try { return reply(res, 200, { text: await monitor.logs(unit) }); }
        catch { return reply(res, 500, { error: 'The logs could not be read.' }); }
      }
      const file = Object.hasOwn(WEB, url.pathname) && WEB[url.pathname];
      if (!file) return reply(res, 404, { error: 'Not found.' });
      return reply(res, 200, fs.readFileSync(path.join(__dirname, 'web', file[0])), file[1]);
    } catch (error) {
      log.error(`Monitor request failed: ${error.message}`);
      if (!res.headersSent) reply(res, 500, { error: 'The monitor had a problem.' });
      else res.end();
    }
  });
}

module.exports = { readConfig, createMonitor, createServer, parseUnits };
if (require.main === module) {
  try {
    const config = readConfig(process.env), monitor = createMonitor(config);
    createServer(config, monitor).listen(config.port, '127.0.0.1', () => {
      console.log(`Server monitor ready on 127.0.0.1:${config.port}.`);
      monitor.tick();
      setInterval(monitor.tick, MINUTE);
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

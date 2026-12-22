const $ = id => document.getElementById(id);
const SAVED = 'argus-server-last-seen';
const PARTS = { 'scout-app.service': 'Argus app', 'scout-update.timer': 'Automatic updates', 'tailscaled.service': 'Tailscale', 'cloudflared.service': 'Cloudflare Tunnel' };
const INCIDENTS = { app: 'Argus was not responding', public: 'Public website was down', off: 'Computer or monitor was off', heartbeat: 'Outside alert service could not be reached' };
let last = null, busy = false, armed = false;
try { last = JSON.parse(localStorage.getItem(SAVED)); } catch { /* Private browsing or no earlier visit. */ }

const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const time = value => new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const size = bytes => bytes >= 1e12 ? `${(bytes / 1e12).toFixed(1)} TB` : `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;
function duration(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60)), days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60);
  return days ? `${days} d ${hours} h` : hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
function summary(state, symbol, headline, explain) {
  $('summary').dataset.state = state;
  $('symbol').textContent = symbol;
  // Rewriting identical text would make screen readers repeat it on every refresh.
  if ($('headline').textContent !== headline) $('headline').textContent = headline;
  if ($('explain').textContent !== explain) $('explain').textContent = explain;
}
function meterRow(label, value, percent, note) {
  const box = make('div'), detail = make('dd');
  detail.append(make('strong', value));
  if (percent !== null) {
    const meter = make('meter');
    Object.assign(meter, { min: 0, max: 100, low: 75, high: 90, optimum: 0, value: percent });
    meter.setAttribute('aria-label', label);
    detail.append(meter);
  }
  if (note) detail.append(make('div', note, 'note'));
  box.append(make('dt', label), detail);
  return box;
}
function part(name, text, className) {
  const row = make('li');
  row.append(make('span', name), make('span', text, className));
  return row;
}
function draw(data) {
  const { host } = data;
  $('machine').textContent = `${host.name}, on for ${duration(host.uptime)}`;
  $('meters').replaceChildren(
    meterRow('Processor', host.cpu === null ? 'Measuring' : `${host.cpu}%`, host.cpu, `${host.cores} threads, last minute`),
    meterRow('Memory', `${host.memory.percent}%`, host.memory.percent, `${size(host.memory.used)} of ${size(host.memory.total)}`),
    host.disk ? meterRow('Disk', `${host.disk.percent}%`, host.disk.percent, `${size(host.disk.used)} of ${size(host.disk.total)}`) : meterRow('Disk', 'Unknown', null),
    meterRow('Temperature', host.temperature === null ? 'No sensor' : `${host.temperature}°C`, null, host.temperature === null ? '' : 'Processor'),
  );
  $('uptime').textContent = data.uptimePercent === null ? 'Collecting data' : `Argus up ${data.uptimePercent}%`;
  $('timeline').replaceChildren(...data.timeline.map(item => {
    const bar = make('i', undefined, item.state);
    bar.title = `${time(item.from)}: ${{ ok: 'up', partial: 'partly down', down: 'down', none: 'no data' }[item.state]}`;
    return bar;
  }));
  $('timeline').setAttribute('aria-label', data.uptimePercent === null ? 'No history yet' : `Argus was up ${data.uptimePercent}% of the recorded time in the last 24 hours`);
  $('incidents').replaceChildren(...(data.incidents.length ? data.incidents.map(item => part(INCIDENTS[item.kind] || item.kind,
    item.end ? `${time(item.start)}, ${duration((item.end - item.start) / 1000)}` : `Since ${time(item.start)}`, item.end ? 'note' : 'poor')) : [make('li', 'No outages recorded.', 'note')]));

  const rows = [];
  if (!data.services) rows.push(part('Services', 'Status unavailable', 'maybe'));
  for (const unit of data.services || []) {
    if (!PARTS[unit.name]) continue;
    if (unit.name === 'scout-app.service') {
      rows.push(part(PARTS[unit.name], data.app.ok ? `Running, version ${data.app.version}` : unit.state === 'active' ? 'Started but not responding' : 'Stopped', data.app.ok ? 'good' : 'poor'));
    } else rows.push(part(PARTS[unit.name], unit.state === 'active' ? 'Running' : unit.state === 'failed' ? 'Failed' : 'Stopped', unit.state === 'active' ? 'good' : 'poor'));
  }
  if (data.deployment) {
    const { status, stage, at } = data.deployment;
    rows.push(part('Latest update check', status === 'failed' ? `Failed at ${stage}, ${time(at)}` : status === 'running' ? `Working on ${stage}` : `Fine, ${time(at)}`, status === 'failed' ? 'poor' : 'good'));
  }
  if (!data.publicUrl) rows.push(part('Public website', 'Not being checked', 'note'));
  else rows.push(part('Public website', !data.site ? 'Checking' : { ok: 'Reachable', down: 'Cannot be reached', unknown: `Cloudflare blocked the check (${data.site.status})` }[data.site.state], !data.site ? 'note' : { ok: 'good', down: 'poor', unknown: 'maybe' }[data.site.state]));
  rows.push(part('Outside alerts', { ok: 'Working', failed: 'Could not send the last check-in', off: 'Not set up', waiting: 'Starting' }[data.heartbeat.state], { ok: 'good', failed: 'poor', off: 'maybe', waiting: 'note' }[data.heartbeat.state]));
  $('parts').replaceChildren(...rows);
  $('ssh').textContent = `ssh ${host.user}@${location.hostname.split('.')[0]}`;
  $('details').hidden = false;
}
async function call(address, options) {
  const response = await fetch(address, { cache: 'no-store', signal: AbortSignal.timeout(address === '/api/restart' ? 65_000 : 12_000), ...options });
  // Tailscale itself answers with a plain error page when only the monitor has stopped.
  const body = await response.json().catch(() => { throw Object.assign(Error('The computer is on, but the monitor on it is not running.'), { answered: true }); });
  if (!response.ok) throw Object.assign(Error(body.error), { answered: true });
  return body;
}
async function refresh() {
  if (busy || document.hidden) return;
  busy = true;
  try {
    last = await call('/api/status');
    try { localStorage.setItem(SAVED, JSON.stringify(last)); } catch { /* The page still works without a saved copy. */ }
    draw(last);
    $('details').classList.remove('stale');
    if (last.problems.length) summary('bad', '!', last.app.ok ? 'Online, but needs attention' : 'The computer is online, but Argus is down', last.problems.join(' '));
    else summary('ok', '✓', 'Everything is online', `Checked ${new Date(last.at).toLocaleTimeString()}`);
  } catch (error) {
    if (last) draw(last);
    $('details').classList.add('stale');
    const seen = last ? ` Last contact was ${time(last.at)}. The details below are from then.` : '';
    if (error.answered) summary('unknown', '?', 'The monitor could not answer', error.message + seen);
    else if (!navigator.onLine) summary('unknown', '?', 'This device is offline', `Connect it to the internet to check the server.${seen}`);
    else summary('bad', '!', 'Cannot reach the server', `Check that Tailscale is on for this device. If it is, the server is off or has lost its internet connection.${seen}`);
  } finally { busy = false; }
}
function arm(value) {
  armed = value;
  $('restart').textContent = value ? 'Yes, restart now' : 'Restart Argus';
  $('cancel').hidden = !value;
  $('message').textContent = value ? 'Argus will be unavailable for a few seconds. Restart it?' : '';
}
$('restart').addEventListener('click', async () => {
  if (!armed) return arm(true);
  arm(false);
  $('restart').disabled = true;
  $('message').textContent = 'Restarting Argus.';
  try {
    await call('/api/restart', { method: 'POST', headers: { 'X-Argus-Monitor': '1' } });
    $('message').textContent = 'Restart sent. The status above updates when Argus answers.';
  } catch (error) { $('message').textContent = error.answered ? error.message : 'The server did not answer. Check the status above before trying again.'; }
  $('restart').disabled = false;
  setTimeout(refresh, 3000);
});
$('cancel').addEventListener('click', () => { arm(false); $('restart').focus(); });
for (const button of document.querySelectorAll('[data-log]')) button.addEventListener('click', async () => {
  arm(false);
  $('message').textContent = 'Loading the log.';
  try {
    const { text } = await call(`/api/logs?unit=${button.dataset.log}`);
    $('log').textContent = text || 'The log is empty.';
    $('log').hidden = false;
    $('log').scrollTop = $('log').scrollHeight;
    $('message').textContent = '';
  } catch (error) { $('message').textContent = error.answered ? error.message : 'The server did not answer.'; }
});
document.addEventListener('visibilitychange', refresh);
addEventListener('online', refresh);
addEventListener('offline', refresh);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* Only offline opening is lost. */ });
refresh();
setInterval(refresh, 10_000);

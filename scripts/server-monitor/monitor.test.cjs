const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readConfig, createMonitor, createServer, parseUnits } = require('./monitor.cjs');

const MINUTE = 60_000;
const quiet = { log() {}, error() {} };
function setup(t, extra = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'argus-monitor-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const config = readConfig({ MONITOR_ALLOWED_LOGINS: 'Owner@example.test', MONITOR_STATE_DIR: directory, HEARTBEAT_URL: 'https://beat.example.test/id/', MONITOR_PUBLIC_URL: 'https://site.example.test', ...extra });
  const world = { app: true, site: 200, internet: true, time: Date.parse('2026-01-01T00:00:00Z'), beats: [], commands: [] };
  const request = async (address, options) => {
    if (address.startsWith('http://127.0.0.1')) {
      if (!world.app) throw Error('refused');
      return Response.json({ ok: true, version: '1.2.3' });
    }
    if (!world.internet) throw Error('no route');
    if (address.startsWith('https://site.')) return new Response('', { status: world.site });
    world.beats.push({ address, body: options.body });
    return new Response('OK');
  };
  const command = async (file, args) => { world.commands.push([file, ...args]); return ''; };
  const start = () => createMonitor(config, { request, command, now: () => world.time, log: quiet });
  return { config, world, start, minute: async monitor => { world.time += MINUTE; await monitor.tick(); } };
}
const kinds = status => status.incidents.map(item => item.kind);

test('settings refuse to start without an allowed account or with an insecure alert address', () => {
  assert.throws(() => readConfig({ MONITOR_STATE_DIR: '/tmp/x' }), /MONITOR_ALLOWED_LOGINS/);
  assert.throws(() => readConfig({ MONITOR_ALLOWED_LOGINS: 'a', MONITOR_STATE_DIR: '/tmp/x', HEARTBEAT_URL: 'http://beat.example.test' }), /https/);
  assert.throws(() => readConfig({ MONITOR_ALLOWED_LOGINS: 'a', MONITOR_STATE_DIR: '/tmp/x', MONITOR_PORT: '99999' }), /Ports/);
});

test('one failed check is ignored, a second raises the alarm, and recovery clears it', async t => {
  const { world, start, minute } = setup(t), monitor = start();
  await minute(monitor);
  assert.equal(world.beats.at(-1).address, 'https://beat.example.test/id');
  world.app = false;
  await minute(monitor);
  assert.equal(world.beats.at(-1).address, 'https://beat.example.test/id');
  await minute(monitor);
  assert.equal(world.beats.at(-1).address, 'https://beat.example.test/id/fail');
  assert.match(world.beats.at(-1).body, /Argus is not responding/);
  assert.deepEqual(kinds(await monitor.status()), ['app']);
  world.app = true;
  await minute(monitor);
  assert.equal(world.beats.at(-1).address, 'https://beat.example.test/id');
  assert.ok((await monitor.status()).incidents[0].end);
});

test('a computer that was off is recorded as an outage after it returns, including across a monitor restart', async t => {
  const { world, start, minute } = setup(t);
  await minute(start());
  world.time += 60 * MINUTE;
  const monitor = start();
  await minute(monitor);
  const status = await monitor.status();
  assert.deepEqual(kinds(status), ['off']);
  assert.equal(status.incidents[0].end - status.incidents[0].start, 61 * MINUTE);
  assert.ok(status.uptimePercent < 10);
  assert.ok(status.timeline.some(item => item.state === 'down'));
});

test('a Cloudflare challenge is unknown, while a tunnel error becomes an outage', async t => {
  const { world, start, minute } = setup(t), monitor = start();
  world.site = 403;
  for (let count = 0; count < 5; count++) await minute(monitor);
  assert.equal((await monitor.status()).site.state, 'unknown');
  assert.deepEqual(kinds(await monitor.status()), []);
  world.site = 530;
  for (let count = 0; count < 3; count++) await minute(monitor);
  assert.deepEqual(kinds(await monitor.status()), ['public']);
  assert.match(world.beats.at(-1).address, /\/fail$/);
});

test('losing the internet is recorded and a damaged history file does not stop the monitor', async t => {
  const { config, world, start, minute } = setup(t);
  fs.writeFileSync(config.stateFile, '{broken');
  const monitor = start();
  world.internet = false;
  await minute(monitor);
  const status = await monitor.status();
  assert.equal(status.heartbeat.state, 'failed');
  assert.deepEqual(kinds(status), ['heartbeat']);
});

test('missing services are hidden and present ones keep their state', () => {
  const units = parseUnits('Id=scout-app.service\nLoadState=loaded\nActiveState=active\nSubState=running\nNRestarts=2\n\nId=cloudflared.service\nLoadState=not-found\nActiveState=inactive\n');
  assert.deepEqual(units, [{ name: 'scout-app.service', state: 'active', detail: 'running', result: null, restarts: 2 }]);
});

test('only the allowed Tailscale account can read or restart, and other sites cannot trigger a restart', async t => {
  const { config, world, start } = setup(t);
  const server = createServer(config, start(), quiet);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`, owner = { 'Tailscale-User-Login': 'owner@example.test' };
  for (const address of ['/', '/api/status', '/api/logs?unit=scout-app.service']) {
    assert.equal((await fetch(base + address)).status, 403);
    assert.equal((await fetch(base + address, { headers: { 'Tailscale-User-Login': 'other@example.test' } })).status, 403);
    assert.equal((await fetch(base + address, { headers: owner })).status, 200);
  }
  assert.equal((await fetch(`${base}/api/logs?unit=ssh.service`, { headers: owner })).status, 400);
  assert.equal((await fetch(`${base}/constructor`, { headers: owner })).status, 404);
  world.commands.length = 0;
  const restart = headers => fetch(`${base}/api/restart`, { method: 'POST', headers });
  assert.equal((await restart({ 'X-Argus-Monitor': '1' })).status, 403);
  assert.equal((await restart(owner)).status, 403);
  assert.deepEqual(world.commands, []);
  assert.equal((await restart({ ...owner, 'X-Argus-Monitor': '1' })).status, 200);
  assert.deepEqual(world.commands, [['sudo', '-n', '/usr/bin/systemctl', 'restart', 'scout-app.service']]);
  assert.equal((await restart({ ...owner, 'X-Argus-Monitor': '1' })).status, 429);
});

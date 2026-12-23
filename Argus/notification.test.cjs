const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validSubscription, createPrivatePush, pushText, remindersFor, prepareJobs, createScheduler } = require('./notification-service.cjs');
const { migrate } = require('./database.cjs');
const { fixture } = require('../scripts/qa-fixture.cjs');

test('push only accepts known HTTPS browser push services, never localhost or arbitrary URLs', () => {
  const keys = { p256dh: 'x'.repeat(87), auth: 'x'.repeat(22) };
  assert.equal(validSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys }), true);
  for (const endpoint of ['http://fcm.googleapis.com/test', 'https://localhost/test', 'https://127.0.0.1/test', 'https://evil.example/test', 'https://fcm.googleapis.com.evil.example/x', 'https://user:password@fcm.googleapis.com/x', 'https://fcm.googleapis.com:444/x']) assert.equal(validSubscription({ endpoint, keys }), false, endpoint);
  assert.equal(validSubscription({ endpoint: 'https://web.push.apple.com/example', keys: { auth: 'bad' } }), false);
});
test('reminders respect responsibility, event scope, completion, practice exclusion and deduplication', () => {
  const db = migrate(fixture()), now = Date.UTC(2026, 9, 20, 12), match = db.scout_events[0].matches.at(-1);
  match.time = now / 1000 + 240;
  const first = remindersFor(db, 'qa-workspace', 'qa-owner', now);
  assert.ok(first.some(r => r.kind === 'match'));
  assert.equal(remindersFor(db, 'qa-workspace', 'qa-outsider', now).length, 0);
  prepareJobs(db, now); const count = db.notifications.length; prepareJobs(db, now); assert.equal(db.notifications.length, count);
  db.practice_submissions.push({ ...db.submissions[0], user_id: 'qa-owner', scouted_team: 6390, match_key: match.key });
  assert.ok(remindersFor(db, 'qa-workspace', 'qa-owner', now).some(r => r.kind === 'match'));
  db.submissions.push({ id: 'confirmed', team_id: 'qa-workspace', event_key: '2026qa', user_id: 'qa-owner', form_id: 'qa-match-form', scouted_team: 6390, match_key: match.key, report_kind: 'match' });
  assert.ok(!remindersFor(db, 'qa-workspace', 'qa-owner', now).some(r => r.kind === 'match'));
});
test('durable push jobs retry without losing concurrent database changes and never send stale assignments', async () => {
  let db = migrate(fixture()), now = Date.UTC(2026, 9, 20, 12), sends = 0;
  db.scout_events[0].matches.at(-1).time = now / 1000 + 240;
  const tick = createScheduler({ readDB: () => structuredClone(db), writeDB: value => { db = structuredClone(value); },
    push: { subscriptions: id => id === 'qa-owner' ? [{ id: 'test' }] : [], remove() {}, async send(_record, message) { sends++; assert.ok(!JSON.stringify(message).includes('6390')); db.concurrent = 'keep'; } } });
  await tick(now); assert.ok(sends > 0); assert.equal(db.concurrent, 'keep'); const previous = sends;
  await tick(now + 1000); assert.equal(sends, previous);
  // Already handed-off responsibility must never trigger another owner's match push.
  db.assignments[0].scout_user_id = 'qa-member'; db.assignments[0].revision++;
  await tick(now + 2000); assert.equal(sends, previous);
});

test('changed assignments send one alert after edits settle, never for own edits, and wait for quiet hours', () => {
  const db = migrate(fixture()), now = Date.UTC(2026, 9, 20, 12), of = (id, at) => remindersFor(db, 'qa-workspace', id, at).filter(r => r.kind === 'assignment');
  const change = (id, to, at, extra = {}) => db.responsibility_history.push({ id, team_id: 'qa-workspace', event_key: '2026qa', from_user_id: 'qa-owner', to_user_id: to, actor_id: 'qa-admin', source: 'manual', created_at: new Date(at).toISOString(), ...extra });
  db.responsibility_history = [];
  change('first', 'qa-member', now); change('second', 'qa-member', now + 30000);
  prepareJobs(db, now + 61000); assert.equal(db.notifications.filter(n => n.kind === 'assignment').length, 0, 'a burst is still settling');
  prepareJobs(db, now + 91000);
  // Both the scout who gained the robot and the one who lost it are told once.
  assert.deepEqual(db.notifications.filter(n => n.kind === 'assignment').map(n => n.user_id).sort(), ['qa-member', 'qa-owner']);
  assert.equal(of('qa-admin', now + 91000).length, 0);
  change('handoff', 'qa-idle', now, { source: 'handoff', from_user_id: 'qa-idle' }); assert.equal(of('qa-idle', now + 91000).length, 0);
  db.user_preferences = [{ team_id: 'qa-workspace', user_id: 'qa-member', timezone: 'America/Toronto' }];
  change('late', 'qa-member', Date.UTC(2026, 9, 21, 3));
  assert.equal(of('qa-member', Date.UTC(2026, 9, 21, 3, 5))[0].push, false, '11 PM in Toronto');
  assert.equal(of('qa-member', Date.UTC(2026, 9, 21, 11, 5))[0].push, true, 'still waiting at 7 AM');
  db.user_preferences[0].assignment_reminders = false;
  assert.equal(of('qa-member', Date.UTC(2026, 9, 21, 11, 5))[0].push, false);
});
test('team news alerts teammates but not its author, other workspaces or old posts', () => {
  const db = migrate(fixture()), now = Date.UTC(2026, 9, 20, 15), news = id => remindersFor(db, 'qa-workspace', id, now).filter(r => r.kind === 'news');
  assert.equal(news('qa-member').length, 0, 'fixture post is two days old');
  const post = { team_id: 'qa-workspace', title: 'Meet at the pits', body: 'x', author: 'qa_owner', created_at: new Date(now - 1000).toISOString() };
  db.announcements.push({ ...post, id: 'new' }, { ...post, id: 'other', team_id: 'qa-other' }, { ...post, id: 'future', created_at: '2099-01-01T00:00:00.000Z' }, { ...post, id: 'broken', created_at: 'x' });
  assert.deepEqual(news('qa-member').map(r => r.key), ['news:new']); assert.equal(news('qa-owner').length, 0);
});
test('lock-screen text names the match and local time but never robots, people or news', () => {
  const db = migrate(fixture()), now = Date.UTC(2026, 9, 20, 15), match = db.scout_events[0].matches.at(-1);
  match.time = now / 1000 + 240;
  db.announcements.push({ id: 'n', team_id: 'qa-workspace', title: 'Ask qa_admin about 6390', author: 'qa_admin', created_at: new Date(now).toISOString() });
  db.responsibility_history = [{ id: 'h', team_id: 'qa-workspace', event_key: '2026qa', from_user_id: null, to_user_id: 'qa-owner', actor_id: 'qa-admin', source: 'generated', created_at: new Date(now - 90000).toISOString() }];
  const reminders = remindersFor(db, 'qa-workspace', 'qa-owner', now), kinds = reminders.map(r => r.kind);
  for (const kind of ['match', 'news', 'assignment']) assert.ok(kinds.includes(kind), kind);
  for (const reminder of reminders) assert.ok(!/6390|qa_/.test(JSON.stringify(pushText(reminder, 'America/Toronto'))), reminder.kind);
  const upcoming = reminders.find(r => r.kind === 'match');
  assert.match(pushText(upcoming, 'America/Toronto').body, /^Qual 4 starts around 11:04\sAM\. Open Argus/);
  assert.match(pushText(upcoming, 'Not/AZone').body, /^Qual 4 starts soon\./);
});
test('subscriptions and their keys live in one private file that a server move can restore', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'argus-push-')), file = path.join(dir, 'argus-push.private.json');
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys: { p256dh: 'x'.repeat(87), auth: 'x'.repeat(22) } };
  const old = createPrivatePush(file), key = old.publicKey(), id = old.save('u', 't', subscription);
  const moved = path.join(dir, 'moved.json'); fs.copyFileSync(file, moved);
  const next = createPrivatePush(moved);
  assert.equal(next.publicKey(), key); assert.equal(next.subscriptions('u', 't')[0].id, id);
  fs.rmSync(dir, { recursive: true, force: true });
});

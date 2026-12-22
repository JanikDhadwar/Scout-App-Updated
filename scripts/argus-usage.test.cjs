const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { usageReport, parseArgs } = require('./argus-usage.cjs');

const NOW = Date.parse('2026-12-22T12:00:00Z');
const daysAgo = d => new Date(NOW - d * 86400000).toISOString();
function fixture() {
  return {
    users: [
      { id: 'u-own', username: 'janik' }, { id: 'u-a1', username: 'alex' }, { id: 'u-a2', username: 'sam' },
      { id: 'u-b1', username: 'riley' }, { id: 'u-test', username: 'test-scout' }, { id: 'u-idle', username: 'idle' },
      { id: 'u-gone', username: 'gone', disabled_at: daysAgo(1) },
    ],
    teams: [
      { id: 't-own', number: '6390', owner_id: 'u-own' }, { id: 't-a', number: '1234', owner_id: 'u-a1' },
      { id: 't-b', number: '5678', owner_id: 'u-b1' }, { id: 't-old', number: '42', archived_at: daysAgo(90) },
    ],
    memberships: [
      { team_id: 't-own', user_id: 'u-own' }, { team_id: 't-a', user_id: 'u-a1' }, { team_id: 't-a', user_id: 'u-a2' },
      { team_id: 't-b', user_id: 'u-b1' }, { team_id: 't-a', user_id: 'u-test' }, { team_id: 't-b', user_id: 'u-idle' },
    ],
    submissions: [
      { id: 's1', team_id: 't-own', user_id: 'u-own', created_at: daysAgo(1), answers: { secret: 'never printed' } },
      { id: 's2', team_id: 't-a', user_id: 'u-a1', created_at: daysAgo(2) },
      { id: 's3', team_id: 't-a', user_id: 'u-a2', created_at: daysAgo(3) },
      { id: 's4', team_id: 't-b', user_id: 'u-b1', created_at: daysAgo(20) },
      { id: 's5', team_id: 't-a', user_id: 'u-test', created_at: daysAgo(1) },
      { id: 's6', team_id: 't-a', user_id: 'u-a1', created_at: daysAgo(1) },
      { id: 's7', team_id: 't-b', user_id: 'u-gone', created_at: daysAgo(1) },
      { id: 's8', team_id: 't-b', user_id: 'u-b1', created_at: daysAgo(1), practice: true },
      { id: 's9', team_id: 't-b', user_id: 'u-b1', created_at: '2027-06-01T00:00:00Z' },
    ],
    submission_states: [{ id: 's6', removed: true }],
    pit_scouts: [{ id: 'p1', team_id: 't-b', user_id: 'u-b1', created_at: daysAgo(40) }],
  };
}

test('counts distinct real scouts and teams, excluding own team, test accounts, removed, practice and future reports', () => {
  const report = usageReport(fixture(), { now: NOW, excludeTeams: ['6390'], excludeUsers: [/^test/i] });
  assert.equal(report.last_7_days.active_scouts, 2);
  assert.equal(report.last_7_days.active_teams, 1);
  assert.equal(report.last_7_days.teams_with_2plus_scouts, 1);
  assert.equal(report.last_7_days.reports, 2);
  assert.equal(report.last_28_days.active_scouts, 3);
  assert.equal(report.last_28_days.active_teams, 2);
  assert.equal(report.totals.people_who_ever_scouted, 3);
  assert.equal(report.totals.signed_up_never_scouted, 1);
  assert.equal(report.totals.workspaces, 2);
  assert.equal(report.totals.new_teams_last_28_days, 1);
  assert.equal(report.excluded.people, 3);
  assert.equal(report.weekly.length, 8);
});

test('archived workspaces, archived pit records and every form of deactivated account are excluded', () => {
  const db = fixture();
  db.users.push({ id: 'u-off', username: 'off', disabled: true });
  db.submissions.push(
    { id: 's10', team_id: 't-old', user_id: 'u-idle', created_at: daysAgo(1) },
    { id: 's11', team_id: 't-a', user_id: 'u-off', created_at: daysAgo(1) },
  );
  db.pit_scouts.push({ id: 'p2', team_id: 't-a', user_id: 'u-idle', created_at: daysAgo(1), archived_at: daysAgo(1) });
  const report = usageReport(db, { now: NOW, excludeTeams: ['6390'], excludeUsers: [/^test/i] });
  assert.equal(report.last_7_days.active_scouts, 2);
  assert.equal(report.last_7_days.active_teams, 1);
  assert.equal(report.last_7_days.reports, 2);
  assert.equal(report.totals.people_who_ever_scouted, 3);
});

test('sign-ins add people who looked without scouting, only for the last seven days', () => {
  const sessions = [['hash1', { userId: 'u-idle', expires: NOW + 6 * 86400000 }], ['hash2', { userId: 'u-own', expires: NOW + 6 * 86400000 }]];
  const report = usageReport(fixture(), { now: NOW, excludeTeams: ['6390'], excludeUsers: [/^test/i], sessions });
  assert.equal(report.last_7_days.signed_in_people, 3);
  assert.equal(report.last_28_days.signed_in_people, null);
});

test('the command prints counts only and never usernames or answers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'argus-usage-'));
  try {
    const db = path.join(dir, 'db.json');
    fs.writeFileSync(db, JSON.stringify(fixture()));
    const before = fs.readFileSync(db, 'utf8');
    const out = execFileSync(process.execPath, [path.join(__dirname, 'argus-usage.cjs'), '--db', db, '--exclude-team', '6390', '--exclude-user', '^test', '--now', new Date(NOW).toISOString(), '--by-team'], { encoding: 'utf8' });
    assert.match(out, /Active scouts: 2 in 7 days, 3 in 28 days/);
    assert.match(out, /^1234 /m);
    for (const name of ['janik', 'alex', 'sam', 'riley', 'test-scout', 'never printed']) assert.doesNotMatch(out, new RegExp(name));
    assert.equal(fs.readFileSync(db, 'utf8'), before);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the database path is required, never guessed', () => {
  assert.throws(() => parseArgs([]), /--db/);
  assert.throws(() => parseArgs(['--db']), /needs a value/);
});

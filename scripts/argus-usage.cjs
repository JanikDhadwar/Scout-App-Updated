#!/usr/bin/env node
// Read-only adoption report. Counts real people and teams from the live
// database without writing to it, without network access and without printing
// usernames, scout names, answers or report contents. Team numbers are public
// FRC identifiers and are printed only with --by-team.
//
// Usage:
//   node scripts/argus-usage.cjs --db ~/.local/share/scout-app/db.json \
//     [--sessions ~/.local/share/scout-app/argus-sessions.private.json] \
//     [--exclude-team 6390] [--exclude-user '^(test|demo|qa)'] \
//     [--now 2026-12-22T00:00:00Z] [--weeks 8] [--by-team] [--json]
const fs = require('node:fs');

const DAY = 86400000;
const SESSION_LIFETIME = 7 * DAY; // Matches login() in server.cjs.
const ACTIVITY_STORES = ['submissions', 'pit_scouts'];

function parseArgs(argv) {
  const options = { excludeTeams: [], excludeUsers: [], weeks: 8, byTeam: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--')) throw Error(`${flag} needs a value.`);
      return next;
    };
    if (flag === '--db') options.db = value();
    else if (flag === '--sessions') options.sessions = value();
    else if (flag === '--exclude-team') options.excludeTeams.push(...value().split(',').map(s => s.trim()).filter(Boolean));
    else if (flag === '--exclude-user') options.excludeUsers.push(new RegExp(value(), 'i'));
    else if (flag === '--now') options.now = value();
    else if (flag === '--weeks') options.weeks = Number(value());
    else if (flag === '--by-team') options.byTeam = true;
    else if (flag === '--json') options.json = true;
    else if (flag === '--help' || flag === '-h') options.help = true;
    else throw Error(`Unknown option ${flag}. Use --help.`);
  }
  if (!options.help && !options.db) throw Error('Pass --db with the live database path. The report never guesses it.');
  if (!Number.isInteger(options.weeks) || options.weeks < 1 || options.weeks > 104) throw Error('--weeks must be 1 to 104.');
  return options;
}

const rows = (db, store) => (Array.isArray(db?.[store]) ? db[store] : []);
const time = value => { const t = Date.parse(value); return Number.isFinite(t) ? t : null; };

function readJson(filename) {
  const info = fs.lstatSync(filename);
  if (!info.isFile() || info.isSymbolicLink()) throw Error(`${filename} must be an ordinary file.`);
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
}

function usageReport(db, { sessions = [], excludeTeams = [], excludeUsers = [], now = Date.now(), weeks = 8, byTeam = false } = {}) {
  const removed = new Set(rows(db, 'submission_states').filter(s => s.removed || s.review_required).map(s => s.id));
  const teams = rows(db, 'teams');
  const teamById = new Map(teams.map(t => [t.id, t]));
  const excludedTeamIds = new Set(teams.filter(t => excludeTeams.includes(String(t.number))).map(t => t.id));
  const users = new Map(rows(db, 'users').map(u => [u.id, u]));
  // Members of an excluded workspace (your own team, staff, test workspaces) are excluded everywhere.
  const excludedUsers = new Set();
  for (const m of rows(db, 'memberships')) if (excludedTeamIds.has(m.team_id)) excludedUsers.add(m.user_id);
  for (const team of teams) if (excludedTeamIds.has(team.id) && team.owner_id) excludedUsers.add(team.owner_id);
  for (const [id, user] of users) {
    if (user.disabled || user.disabled_at || excludeUsers.some(pattern => pattern.test(String(user.username || '')))) excludedUsers.add(id);
  }
  const counted = id => users.has(id) && !excludedUsers.has(id);

  const liveTeams = teams.filter(t => !t.archived_at && !excludedTeamIds.has(t.id));
  const liveTeamIds = new Set(liveTeams.map(t => t.id));

  // Activity = a confirmed match report or pit record, keyed by real person and workspace.
  const activity = [];
  for (const store of ACTIVITY_STORES) {
    for (const row of rows(db, store)) {
      if (!row || removed.has(row.id) || row.archived_at || row.practice || !row.user_id || !row.team_id) continue;
      if (!liveTeamIds.has(row.team_id) || !counted(row.user_id)) continue;
      const at = time(row.created_at) ?? time(row.updated_at) ?? time(row.submitted_at);
      if (at === null || at > now + DAY) continue; // Unknown or future clocks are not evidence of activity.
      activity.push({ user: row.user_id, team: row.team_id, at, store });
    }
  }
  const signIns = [];
  for (const entry of Array.isArray(sessions) ? sessions : []) {
    const value = Array.isArray(entry) ? entry[1] : entry;
    if (!value || !counted(value.userId) || !Number.isFinite(value.expires)) continue;
    signIns.push({ user: value.userId, at: value.expires - SESSION_LIFETIME });
  }

  const window = days => {
    const since = now - days * DAY;
    const recent = activity.filter(a => a.at >= since && a.at <= now + DAY);
    const recentSignIns = signIns.filter(s => s.at >= since);
    const reportsByTeam = new Map();
    for (const a of recent) {
      const t = reportsByTeam.get(a.team) || { scouts: new Set(), reports: 0 };
      t.scouts.add(a.user); t.reports++; reportsByTeam.set(a.team, t);
    }
    return {
      days,
      active_scouts: new Set(recent.map(a => a.user)).size,
      // Sign-ins are known only while a session is unexpired, so this covers at most the last 7 days.
      signed_in_people: days <= 7 && sessions.length ? new Set([...recentSignIns.map(s => s.user), ...recent.map(a => a.user)]).size : null,
      active_teams: reportsByTeam.size,
      // Two or more different scouts in a workspace is a strong sign of a real team, not one person trying it.
      teams_with_2plus_scouts: [...reportsByTeam.values()].filter(t => t.scouts.size >= 2).length,
      reports: recent.length,
      by_team: byTeam ? [...reportsByTeam].map(([id, t]) => ({ team: String(teamById.get(id)?.number ?? '?'), scouts: t.scouts.size, reports: t.reports }))
        .sort((a, b) => b.scouts - a.scouts || b.reports - a.reports) : undefined,
    };
  };

  const startOfWeek = now - (((new Date(now).getUTCDay() + 6) % 7) * DAY) - (now % DAY); // Monday 00:00 UTC.
  const trend = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const from = startOfWeek - w * 7 * DAY, to = from + 7 * DAY;
    const inWeek = activity.filter(a => a.at >= from && a.at < to);
    trend.push({ week_of: new Date(from).toISOString().slice(0, 10), active_scouts: new Set(inWeek.map(a => a.user)).size, active_teams: new Set(inWeek.map(a => a.team)).size, reports: inWeek.length });
  }

  const everActive = new Set(activity.map(a => a.user));
  const countedUsers = [...users.keys()].filter(counted);
  const firstReportByTeam = new Map();
  for (const a of activity) if (!firstReportByTeam.has(a.team) || a.at < firstReportByTeam.get(a.team)) firstReportByTeam.set(a.team, a.at);

  return {
    generated_at: new Date(now).toISOString(),
    excluded: { team_numbers: excludeTeams, people: excludedUsers.size, user_patterns: excludeUsers.length },
    totals: {
      accounts: countedUsers.length,
      people_who_ever_scouted: everActive.size,
      signed_up_never_scouted: countedUsers.filter(id => !everActive.has(id)).length,
      workspaces: liveTeams.length,
      workspaces_that_ever_scouted: liveTeams.filter(t => firstReportByTeam.has(t.id)).length,
      new_teams_last_28_days: liveTeams.filter(t => (firstReportByTeam.get(t.id) ?? -Infinity) >= now - 28 * DAY).length,
    },
    last_7_days: window(7),
    last_28_days: window(28),
    weekly: trend,
  };
}

function formatText(report) {
  const t = report.totals, w7 = report.last_7_days, w28 = report.last_28_days;
  const lines = [
    `Argus usage report, ${report.generated_at}`,
    report.excluded.team_numbers.length ? `Excluding team ${report.excluded.team_numbers.join(', ')} and ${report.excluded.people} excluded people.` : `Excluding ${report.excluded.people} disabled or pattern-matched accounts.`,
    '',
    `Active scouts: ${w7.active_scouts} in 7 days, ${w28.active_scouts} in 28 days`,
    w7.signed_in_people === null ? 'Signed-in people (7 days): pass --sessions to include' : `Signed-in people (7 days): ${w7.signed_in_people}`,
    `Active teams: ${w7.active_teams} in 7 days, ${w28.active_teams} in 28 days (${w28.teams_with_2plus_scouts} with 2+ scouts)`,
    `Reports: ${w7.reports} in 7 days, ${w28.reports} in 28 days`,
    `Teams that started scouting in the last 28 days: ${t.new_teams_last_28_days}`,
    `All time: ${t.people_who_ever_scouted} people have scouted, across ${t.workspaces_that_ever_scouted} of ${t.workspaces} workspaces. ${t.signed_up_never_scouted} accounts never scouted.`,
    '',
    'Week of      scouts  teams  reports',
    ...report.weekly.map(w => `${w.week_of}  ${String(w.active_scouts).padStart(6)}  ${String(w.active_teams).padStart(5)}  ${String(w.reports).padStart(7)}`),
  ];
  if (w28.by_team) lines.push('', 'Team  scouts  reports (28 days)', ...w28.by_team.map(r => `${r.team.padEnd(5)} ${String(r.scouts).padStart(6)}  ${String(r.reports).padStart(7)}`));
  return lines.join('\n');
}

function main(argv) {
  const options = parseArgs(argv);
  if (options.help) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 11).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); return; }
  const now = options.now ? time(options.now) : Date.now();
  if (now === null) throw Error('--now must be a date.');
  const db = readJson(options.db);
  const sessions = options.sessions && fs.existsSync(options.sessions) ? readJson(options.sessions) : [];
  const report = usageReport(db, { ...options, sessions, now });
  console.log(options.json ? JSON.stringify(report, null, 2) : formatText(report));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exit(1); }
}
module.exports = { usageReport, formatText, parseArgs };

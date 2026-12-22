# Adoption tracking and feedback path

Version 5.17.1 adds two operator tools and no app behaviour changes.

## Usage report: counting real people

`scripts/argus-usage.cjs` reads the live database and prints aggregate counts. It never writes, never uses the network, and never prints usernames, answers or report contents. Team numbers appear only with `--by-team`, because FRC team numbers are public.

Run it on the Debian server as the installation user:

```bash
node scripts/argus-usage.cjs \
  --db ~/.local/share/scout-app/db.json \
  --sessions ~/.local/share/scout-app/argus-sessions.private.json \
  --exclude-team 6390 --exclude-user '^(test|demo|qa)' --by-team
```

What counts as a real person:

- An account that submitted a confirmed match report or pit record in the window. Removed reports, reports held for quality review, practice reports and reports dated in the future do not count.
- With `--sessions`, people who signed in during the last 7 days also count, even if they only viewed data. Sessions last 7 days, so older sign-ins are not visible.
- Each person counts once, even across workspaces.

What is excluded:

- Every member and owner of a workspace whose team number is passed to `--exclude-team`. Use your own team to see adoption by other teams; leave it out to see everyone.
- Usernames that match `--exclude-user` (a case-insensitive pattern for test, demo and QA accounts).
- Deactivated accounts, archived workspaces and archived pit records.

The most useful numbers are active scouts (7 and 28 days), active teams, and teams with two or more scouts. A workspace with two or more different scouts is a real team using Argus, not one person trying it.

### Weekly history

The report has no stored history beyond the reports themselves. Changing events clears the old event's reports, which removes them from these counts. Keep a weekly JSON snapshot outside Git:

```bash
mkdir -p ~/.local/share/scout-app/usage && chmod 700 ~/.local/share/scout-app/usage
crontab -e
# Mondays 08:00 server time:
0 8 * * 1 cd ~/Scout-App-Updated && node scripts/argus-usage.cjs --db ~/.local/share/scout-app/db.json --sessions ~/.local/share/scout-app/argus-sessions.private.json --exclude-team 6390 --json > ~/.local/share/scout-app/usage/$(date +\%F).json
```

Adding this cron entry is an operator step on the server and is not done by the updater.

## Feedback path

`.github/ISSUE_TEMPLATE/feedback.yml` adds an Argus feedback form to GitHub issues. It asks for the kind of feedback, an optional FRC team number, the setting, the device and what happened. It warns that the page is public and asks people not to include names, contact details, join passwords, scouting answers or anything about a student.

Triage:

1. New feedback arrives with the `feedback` and `needs-triage` labels.
2. Weekly, the maintainer reads each one, removes `needs-triage`, and either closes it with a reply or adds `ready-for-claude`.
3. A Claude Code session on this repository starts from the `ready-for-claude` issues, follows `AGENTS.md`, and links its branch to the issue.
4. Feedback about Claude Code itself, not Argus, goes to Anthropic through `/bug` in Claude Code or its public issue tracker, after the maintainer decides to send it.

## Validation

`node --test ../scripts/argus-usage.test.cjs` covers exclusions, archived workspaces, removed, practice and future-dated reports, sign-in counting, read-only behaviour and that no usernames or answers are printed. The test is part of `npm test`.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repository = 'JanikDhadwar/Scout-App-Updated';
const pages = JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp',
  `repos/${repository}/pulls?state=closed&per_page=100`], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }));
const merged = pages.flat().filter(pr => pr.merged_at && pr.user?.type === 'User');
const contributors = new Set(merged.map(pr => pr.user.id));
const file = fileURLToPath(new URL('../docs/argus-2/merged-contributors.csv', import.meta.url));
const header = 'UTC date,Distinct merged contributors,Merged human-authored PRs,Source';
const date = new Date().toISOString().slice(0, 10);
const history = existsSync(file) ? readFileSync(file, 'utf8').trimEnd().split(/\r?\n/).slice(1) : [];
const current = [date, contributors.size, merged.length, `https://github.com/${repository}/pulls?q=is%3Apr+is%3Amerged`].join(',');
const rows = [header, ...history.filter(row => !row.startsWith(date + ',')), current];
writeFileSync(file + '.tmp', rows.join('\n') + '\n');
renameSync(file + '.tmp', file);
console.log(current);

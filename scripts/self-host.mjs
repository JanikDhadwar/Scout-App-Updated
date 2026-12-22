import { spawnSync } from 'node:child_process';
import { mkdirSync, closeSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../Clasue-scout-app/', import.meta.url));
const directory = path.resolve(process.env.ARGUS_DATA_DIR || path.join(homedir(), '.argus'));
mkdirSync(directory, { recursive: true, mode: 0o700 });
const envFile = path.join(directory, 'argus.env');
closeSync(openSync(envFile, 'a', 0o600));
const env = { ...process.env, DB_FILE: path.join(directory, 'db.json'), ARGUS_ENV_FILE: envFile };
function run(command, args, shell = false) {
  const child = spawnSync(command, args, { cwd, env, shell, stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}
const windows = process.platform === 'win32';
run(windows ? 'npm.cmd' : 'npm', ['ci', '--include=dev'], windows);
run(windows ? 'npm.cmd' : 'npm', ['run', 'build'], windows);
console.log(`Data directory: ${directory}`);
run(process.execPath, ['server.cjs']);

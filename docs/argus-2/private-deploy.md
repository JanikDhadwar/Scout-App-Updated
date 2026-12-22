# Update the server without GitHub

GitHub holds the public code. The server takes updates from its own private Git repository, and secrets stay in files that are never in either one.

| What | Where it lives |
| --- | --- |
| Code anyone may see | GitHub, and the server's private repository |
| Code not ready to be public | The server's private repository only |
| API keys and app settings | `~/.local/share/scout-app/argus.env` on the server |
| Accounts, reports, sessions, saved integration keys | `~/.local/share/scout-app/` on the server |
| Cloudflare credentials | `~/.local/share/scout-app/cloudflare-deploy.env` on the server |

Keys do not belong in any Git repository, including the private one, because its history would reach GitHub the next time you push there.

## Switch over

This needs the Debian installation from `scripts/install-debian.sh`. It does not apply to `scripts/self-host.mjs`, which has no automatic updates.

1. Set up [remote access](server-monitor.md), so you can reach the server from your computer.
2. On the server, as the user who runs Argus:

   ```bash
   cd ~/Scout-App-Updated
   bash scripts/private-deploy/setup.sh
   ```

3. On your own computer, in the Argus folder, run the `git remote add server ...` command it prints.

## Everyday use

```bash
git push server main   # updates the live server within about a minute
git push origin main   # shares the code on GitHub, and changes nothing on the server
```

The updater still installs, tests, lints and builds each version before using it, and returns to the previous one if the new one does not start.

- After merging a pull request on GitHub, run `git pull origin main` and then `git push server main` to put it live.
- Pushing `main` to GitHub publishes every commit in it, including ones you had only sent to the server.
- The private repository refuses force pushes and branch deletion, because the updater can only move forward.
- It is on the server's own disk. Your computer holds another full copy of the code, but the data and keys above need their own [backup](storage-recovery.md).

## Go back to GitHub updates

```bash
bash scripts/private-deploy/setup.sh --undo
```

This stops without changing anything if GitHub is missing commits the server already runs.

## Verification

Checked on 2026-12-22 with practice repositories: switching over, running setup twice, private commits reaching the server checkout but not GitHub, refused force pushes, undo with GitHub behind and up to date, and waiting for a running update. Not yet checked: a push over real Tailscale SSH and a full deployment from the private repository.

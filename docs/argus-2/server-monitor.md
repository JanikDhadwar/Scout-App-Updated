# Remote access and server monitor

Reach the server from anywhere, see whether it is online, and get a message when it goes down. Nothing new is opened to the public internet.

| Need | How it works |
| --- | --- |
| Reach the server | Tailscale puts your devices and the server on one private network. `ssh` works from any of them. |
| See its state | A private page shows whether Argus is up, computer load, disk, outages, updates and logs, with a button to restart Argus. |
| Hear that it is down | The server checks in with Healthchecks.io every minute. When the check-ins stop, Healthchecks.io contacts you. A computer without power cannot report itself, so this part has to live elsewhere. |

## Set it up

Works on Debian and Ubuntu, after Argus itself is installed with `scripts/install-debian.sh`. The one-command `scripts/self-host.mjs` is for trying Argus or running it by hand. It stops when its terminal closes, keeps its data in `~/.argus`, and does not work with this monitor or with [private deployment](private-deploy.md). If it is running on the server, stop it before you run the Debian installer, because both use port 3001. The Debian installer does not copy data from `~/.argus`. Tailscale's Personal plan and Healthchecks.io's 20-check plan are free.

1. Install Tailscale on your phone and laptop and sign in.
2. At [healthchecks.io](https://healthchecks.io), create a check with a period of 1 minute and a grace time of 5 minutes. Choose how it contacts you, then copy its ping URL. Treat that URL as private.
3. On the server, as the user who runs Argus:

   ```bash
   cd ~/Scout-App-Updated
   bash scripts/server-monitor/install.sh
   ```

   Paste the ping URL when asked. Open any link Tailscale prints. Run this at the computer or over the local network, because turning on Tailscale SSH freezes SSH sessions that already go through Tailscale.
4. In the [Tailscale admin console](https://login.tailscale.com/admin/machines), open the server's menu and choose **Disable key expiry**. Otherwise the server drops off the network after 180 days by default.
5. Open the address the installer prints on your phone and add it to the home screen.
6. In the computer's BIOS or UEFI, set it to turn on after a power cut, if it has that option.

Then test it: turn the server off for ten minutes. The page should say it cannot reach the server, and Healthchecks.io should contact you.

## What sets off an alert

- Check-ins stop: no power, no internet, a crash or sleep.
- Argus fails two checks in a row. A normal update restart does not trigger this.
- The public website returns a server error or cannot be reached three times in a row.
- The disk is 95% full.

If Cloudflare challenges the public website check, the page says so and no alert is sent, because a challenge does not show whether the site works.

## Access and safety

- The monitor listens on `127.0.0.1` only. Tailscale Serve publishes it inside your network on port 8443 and tells it who is asking. Only the logins in `MONITOR_ALLOWED_LOGINS` get in.
- Do not use Tailscale Funnel or a Cloudflare Tunnel for the monitor. Do not add a proxy that passes on `Tailscale-User-Login` from callers.
- A program already running on the server could imitate that header. It could then read the page and restart Argus, nothing more.
- Tailscale's HTTPS certificates put the computer's Tailscale name in a public log. Pick a computer name you do not mind being seen.
- The restart button uses the one passwordless command that `install-debian.sh` already allows. There is no terminal in the page.
- Settings are in `/etc/argus-monitor.env`, readable by root only. History is in `/var/lib/argus-monitor`. Neither holds Argus data.

## Change, update or remove

Run the installer again to update the monitor after pulling changes. It keeps saved settings. Argus deployments do not update it, so a bad deployment cannot break it. To change a setting:

```bash
HEARTBEAT_URL=https://hc-ping.com/your-check bash scripts/server-monitor/install.sh
```

`MONITOR_ALLOWED_LOGINS` (comma separated), `MONITOR_PUBLIC_URL` and `MONITOR_PORT` work the same way.

```bash
sudo systemctl status argus-monitor
sudo journalctl -u argus-monitor -n 50

# Remove
sudo tailscale serve --https=8443 off
sudo systemctl disable --now argus-monitor
sudo rm -r /etc/systemd/system/argus-monitor.service /etc/argus-monitor.env /usr/local/lib/argus-monitor /var/lib/argus-monitor
sudo systemctl unmask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

## Verification

Checked on 2026-12-22 in a Linux container: automated tests, the page in Chromium at 360, 390, 768 and 1280px, and the page's response to Argus stopping, the monitor stopping, the server disappearing and the phone going offline. The installer ran twice with stand-ins for `tailscale` and `systemctl`.

Not yet checked: real Tailscale, systemd, Healthchecks.io delivery, a successful restart from the button, temperature sensors, and installation on a phone.

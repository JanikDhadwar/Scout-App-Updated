#!/usr/bin/env bash
# Sets up private remote access and the server monitor on Debian or Ubuntu.
# Safe to run again: it keeps saved settings and never touches Argus data.
set -Eeuo pipefail
umask 077
[[ $EUID != 0 ]] || { echo 'Run as the user who runs Argus, without sudo.' >&2; exit 1; }
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIB_DIR=/usr/local/lib/argus-monitor
SETTINGS=/etc/argus-monitor.env
HTTPS_PORT=8443 # Leaves 443 alone in case Tailscale already serves something there.
fail() { echo "$1" >&2; exit 1; }
for command in node curl sudo systemctl journalctl; do command -v "$command" >/dev/null || fail "Install $command first."; done
[[ -f /etc/scout-app.env ]] || fail 'Install Argus first: bash scripts/install-debian.sh'
# Written by install-debian.sh: SCOUT_STATE_DIR and APP_PORT.
source /etc/scout-app.env
: "${SCOUT_STATE_DIR:?Missing from /etc/scout-app.env}" "${APP_PORT:=3001}"
sudo -v

# A first installation has no settings file yet, which is not an error.
saved() { { sudo sed -n "s/^$1=//p" "$SETTINGS" 2>/dev/null || true; } | tail -n 1; }
ask() { local answer=''; [[ -t 0 ]] && read -r -p "$1" answer; printf '%s' "$answer"; }
MONITOR_PORT="${MONITOR_PORT:-$(saved MONITOR_PORT)}"; MONITOR_PORT="${MONITOR_PORT:-3002}"
MONITOR_PUBLIC_URL="${MONITOR_PUBLIC_URL:-$(saved MONITOR_PUBLIC_URL)}"; MONITOR_PUBLIC_URL="${MONITOR_PUBLIC_URL:-https://6390scout.app}"
HEARTBEAT_URL="${HEARTBEAT_URL:-$(saved HEARTBEAT_URL)}"
MONITOR_ALLOWED_LOGINS="${MONITOR_ALLOWED_LOGINS:-$(saved MONITOR_ALLOWED_LOGINS)}"
if [[ -z "$HEARTBEAT_URL" ]]; then
  HEARTBEAT_URL=$(ask 'Paste the Healthchecks.io ping URL (or press Enter to skip outside alerts): ')
fi

echo '1/4 Tailscale'
if ! command -v tailscale >/dev/null; then
  installer=$(mktemp)
  curl -fsSL https://tailscale.com/install.sh -o "$installer"
  sh "$installer"
  rm -f "$installer"
fi
tailscale_json() { tailscale status --json 2>/dev/null || true; }
field() { tailscale_json | node -e '
  let text = ""; process.stdin.on("data", part => text += part).on("end", () => {
    let data = {}; try { data = JSON.parse(text); } catch {}
    const self = data.Self || {};
    const values = { state: data.BackendState, host: (self.DNSName || "").replace(/\.$/, ""), login: self.Tags?.length ? "" : data.User?.[self.UserID]?.LoginName };
    process.stdout.write(values[process.argv[1]] || "");
  });' "$1"; }
if [[ $(field state) != Running ]]; then
  echo 'Open the link below on any device and sign in to add this computer.'
  sudo tailscale up --ssh
elif ! sudo tailscale set --ssh; then
  echo 'Tailscale SSH was not turned on. Run "sudo tailscale set --ssh" at the computer itself.' >&2
fi
host=$(field host)
[[ -n "$host" ]] || fail 'Tailscale has no name for this computer. Turn on MagicDNS in the Tailscale admin console, then run this again.'
[[ -n "$MONITOR_ALLOWED_LOGINS" ]] || MONITOR_ALLOWED_LOGINS=$(field login)
[[ -n "$MONITOR_ALLOWED_LOGINS" ]] || fail 'Run again with MONITOR_ALLOWED_LOGINS set to your Tailscale login.'

echo '2/4 Monitor service'
for value in "$MONITOR_PORT" "$APP_PORT" "$SCOUT_STATE_DIR" "$MONITOR_PUBLIC_URL" "$HEARTBEAT_URL" "$MONITOR_ALLOWED_LOGINS"; do
  [[ "$value" != *[[:space:]\"\'\\]* ]] || fail 'Settings cannot contain spaces, quotes or backslashes.'
done
[[ -z "$HEARTBEAT_URL" || "$HEARTBEAT_URL" == https://* ]] || fail 'The ping URL must start with https://'
printf '%s\n' "MONITOR_PORT=$MONITOR_PORT" "APP_PORT=$APP_PORT" "SCOUT_STATE_DIR=$SCOUT_STATE_DIR" \
  "MONITOR_PUBLIC_URL=$MONITOR_PUBLIC_URL" "MONITOR_ALLOWED_LOGINS=$MONITOR_ALLOWED_LOGINS" "HEARTBEAT_URL=$HEARTBEAT_URL" |
  sudo sh -c "umask 077; cat > $SETTINGS"
# Copied out of the release folders so a failed Argus deployment cannot break it.
sudo install -d -m 0755 "$LIB_DIR" "$LIB_DIR/web"
sudo install -m 0644 "$SOURCE_DIR/monitor.cjs" "$LIB_DIR/"
sudo install -m 0644 "$SOURCE_DIR"/web/* "$LIB_DIR/web/"
sudo sh -c 'umask 022; cat > /etc/systemd/system/argus-monitor.service' <<UNIT
[Unit]
Description=Argus server monitor
Wants=network-online.target
After=network-online.target
[Service]
User=$(id -un)
SupplementaryGroups=systemd-journal
StateDirectory=argus-monitor
StateDirectoryMode=0700
EnvironmentFile=$SETTINGS
Environment=NODE_ENV=production
Environment=MONITOR_STATE_DIR=/var/lib/argus-monitor
ExecStart=$(command -v node) $LIB_DIR/monitor.cjs
Restart=always
RestartSec=5
PrivateTmp=yes
UMask=0077
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --quiet argus-monitor.service
sudo systemctl restart argus-monitor.service
ready=''
for _ in {1..15}; do
  if curl -fsS --max-time 2 -o /dev/null -H "Tailscale-User-Login: ${MONITOR_ALLOWED_LOGINS%%,*}" "http://127.0.0.1:$MONITOR_PORT/" 2>/dev/null; then ready=1; break; fi
  sleep 1
done
[[ -n "$ready" ]] || fail 'The monitor did not start. See: sudo journalctl -u argus-monitor -n 50'

echo '3/4 Private web address'
echo 'If Tailscale shows a link here, open it once to allow HTTPS.'
sudo tailscale serve --bg --https="$HTTPS_PORT" "http://127.0.0.1:$MONITOR_PORT"

echo '4/4 Sleep'
if [[ $(systemctl is-enabled sleep.target 2>/dev/null || true) == masked ]]; then
  echo 'This computer is already set to never sleep.'
elif [[ $(ask 'Stop this computer from ever going to sleep? Recommended for a server. [Y/n] ') =~ ^[Nn] || ! -t 0 ]]; then
  echo 'Sleep settings were not changed. A sleeping server is offline.'
else
  sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
fi

echo
echo "Monitor:  https://$host:$HTTPS_PORT"
echo "Terminal: ssh $(id -un)@${host%%.*}"
[[ -n "$HEARTBEAT_URL" ]] || echo 'Outside alerts are off. Run this again with a Healthchecks.io ping URL to turn them on.'
echo 'Last step: in the Tailscale admin console, open this machine'"'"'s menu and choose Disable key expiry.'

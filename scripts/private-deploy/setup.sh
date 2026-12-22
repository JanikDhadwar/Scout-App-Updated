#!/usr/bin/env bash
# Makes the server take updates from a private Git repository on its own disk
# instead of GitHub. Run on the server as the user who runs Argus.
#   bash scripts/private-deploy/setup.sh          switch to the private repository
#   bash scripts/private-deploy/setup.sh --undo   go back to GitHub
set -Eeuo pipefail
umask 077
fail() { echo "$1" >&2; exit 1; }
[[ $EUID != 0 ]] || fail 'Run as the user who runs Argus, without sudo.'
[[ -f /etc/scout-app.env ]] || fail 'Install Argus first: bash scripts/install-debian.sh'
source /etc/scout-app.env
: "${SCOUT_STATE_DIR:?Missing from /etc/scout-app.env}" "${DEPLOY_BRANCH:=main}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PRIVATE_NAME=argus-deploy.git
PRIVATE_REPO="$HOME/$PRIVATE_NAME"
cd "$REPO_DIR"
# Wait for a running update, then hold new ones until the remotes are settled.
exec 9>"$SCOUT_STATE_DIR/deploy.lock"
flock -w 900 9 || fail 'An update is still running. Try again when it has finished.'
[[ $(git branch --show-current) == "$DEPLOY_BRANCH" ]] || fail "This checkout must be on $DEPLOY_BRANCH."
origin=$(git remote get-url origin)

if [[ "${1:-}" == --undo ]]; then
  [[ "$origin" == "$PRIVATE_REPO" ]] || fail 'Updates do not come from the private repository, so there is nothing to undo.'
  github=$(git remote get-url github) || fail 'The GitHub address is missing. Nothing was changed.'
  git fetch --quiet github "$DEPLOY_BRANCH" || fail 'GitHub could not be reached. Nothing was changed.'
  git merge-base --is-ancestor HEAD FETCH_HEAD || fail "GitHub's $DEPLOY_BRANCH does not contain everything the server runs. Push it there first. Nothing was changed."
  git remote set-url origin "$github"
  git remote remove github
  echo "Updates come from GitHub again. $PRIVATE_REPO was kept."
  exit 0
fi
[[ -z "${1:-}" ]] || fail 'Use --undo or no option.'

if [[ "$origin" != "$PRIVATE_REPO" ]]; then
  ! git remote get-url github >/dev/null 2>&1 || fail 'This checkout already has a remote named github. Rename it first.'
  if [[ ! -e "$PRIVATE_REPO" ]]; then
    git init --quiet --bare --initial-branch="$DEPLOY_BRANCH" "$PRIVATE_REPO"
    # The updater only moves forward, so refuse anything it could not follow.
    git -C "$PRIVATE_REPO" config receive.denyNonFastForwards true
    git -C "$PRIVATE_REPO" config receive.denyDeletes true
  fi
  git push --quiet "$PRIVATE_REPO" "HEAD:refs/heads/$DEPLOY_BRANCH" || fail "$PRIVATE_REPO has different commits. Nothing was changed."
  git remote add github "$origin"
  git remote set-url origin "$PRIVATE_REPO"
fi
host=$(command -v tailscale >/dev/null && tailscale status --json 2>/dev/null | node -e '
  let text = ""; process.stdin.on("data", part => text += part).on("end", () => {
    try { process.stdout.write((JSON.parse(text).Self.DNSName || "").split(".")[0]); } catch {}
  });' || true)
echo "Updates now come from $PRIVATE_REPO. Pushing to GitHub no longer changes this server."
echo
echo 'On your own computer, in the Argus folder, run this once:'
echo "  git remote add server $(id -un)@${host:-$(hostname)}:$PRIVATE_NAME"
echo 'Then:'
echo "  git push server $DEPLOY_BRANCH   updates the server within about a minute"
echo "  git push origin $DEPLOY_BRANCH   shares the code on GitHub"

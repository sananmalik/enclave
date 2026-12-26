#!/bin/bash
# Installs every new push to GitHub on this server by itself.
#   sudo bash auto-update.sh on        look for a new version every 5 minutes
#   sudo bash auto-update.sh off       stop doing that
#   sudo bash auto-update.sh status    what happened last
#   sudo bash auto-update.sh now       look right away
#
# Whoever can push to the main branch decides what runs here. To limit that, "on" copies the scripts below out of the
# project folder: a push can change the app inside its container, but never the scripts that run as root on this computer.
# Run "on" again to start using newer scripts.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it like this: sudo bash auto-update.sh on"; exit 1; }
REPO=sananmalik/enclave
BRANCH=main
GIT=https://github.com
FILES=https://codeload.github.com
SCRIPTS=/usr/local/lib/enclave
STATE=/var/lib/enclave-update
UNIT=/etc/systemd/system/enclave-update
NEXT=baithak-next

say() { echo "$*"; echo "$(date '+%Y-%m-%d %H:%M') $*" > "$STATE/last"; }
# Nothing to do this time. "status" shows when that was.
quiet() { echo "$*"; echo "Last look: $(date '+%Y-%m-%d %H:%M') $*" > "$STATE/looked"; }

# The newest commit, asked the way "git" does. GitHub's API allows only 60 questions an hour for everyone behind the same
# internet address, and home connections often share one.
newest() {
  curl -fsS -m 30 "$GIT/$REPO.git/info/refs?service=git-upload-pack" | tr -d '\0' | sed -nE "s#^.{4}([0-9a-f]{40}) refs/heads/$BRANCH\$#\1#p"
}

look() {
  local dir=$1 sha work new image tries
  mkdir -p "$STATE"
  sha=$(newest) || { quiet "GitHub does not answer. Trying again later."; return 0; }
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || { quiet "GitHub sent something unexpected. Trying again later."; return 0; }
  [ "$sha" != "$(cat "$STATE/installed" 2>/dev/null)" ] || { quiet "Already up to date (${sha:0:7})."; return 0; }
  # A version that failed twice is left alone until the next push.
  tries=$(grep -c "^$sha$" "$STATE/failed" 2>/dev/null || true)
  [ "${tries:-0}" -lt 2 ] || { quiet "Version ${sha:0:7} did not work. Waiting for the next push."; return 0; }

  work=$(mktemp -d "$STATE/new.XXXXXX")
  trap 'rm -rf "'"$work"'"; docker rm -f '"$NEXT"' >/dev/null 2>&1 || true' EXIT
  new=$work/enclave
  mkdir "$new"
  curl -fsS -m 300 --retry 2 -o "$work/new.tar.gz" "$FILES/$REPO/tar.gz/$sha" || { quiet "The download stopped. Trying again later."; return 0; }
  tar -xzf "$work/new.tar.gz" -C "$new" --strip-components=1 --no-same-owner
  fail() { echo "$sha" >> "$STATE/failed"; say "Version ${sha:0:7} was not installed: $1"; exit 1; }
  [ -f "$new/Dockerfile" ] && [ -f "$new/server.js" ] && [ -f "$new/public/index.html" ] || fail "files are missing"
  [ -z "$(find "$new" -type l -print -quit)" ] || fail "it contains links to other files"
  # The Android app is not on GitHub, because it contains this server's address.
  [ ! -f "$dir/public/enclave.apk" ] || cp "$dir/public/enclave.apk" "$new/public/"

  echo "Testing version ${sha:0:7}..."
  image=$( (cd "$new" && docker build -q -t "$NEXT" .) ) || fail "it could not be built"
  docker rm -f "$NEXT" >/dev/null 2>&1 || true
  timeout 600 docker run --rm --name "$NEXT" --network none --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp -v "$new/test:/app/test:ro" "$NEXT" \
    node --test test/server.test.js > "$STATE/test.log" 2>&1 || fail "its tests failed (see $STATE/test.log)"

  ENCLAVE_DIR="$new" ENCLAVE_BACKUPS="$(dirname "$dir")/enclave-backups" bash "$SCRIPTS/update.sh" || fail "it did not start, the old version is running again"
  cp -r --no-preserve=ownership "$new/." "$dir/"
  chown -R --reference="$dir" "$dir"
  echo "$sha" > "$STATE/installed"
  rm -f "$STATE/failed"
  docker rmi "$NEXT" >/dev/null 2>&1 || true
  docker image prune -f --filter label=app=enclave >/dev/null 2>&1 || true
  say "Installed version ${sha:0:7}"
}

here=$(cd "$(dirname "$0")" && pwd)
case "${1:-}" in
  on)
    [ -f "$here/server.js" ] || { echo "Run this from the project folder."; exit 1; }
    mkdir -p "$STATE"
    install -d -m 755 "$SCRIPTS"
    install -m 755 "$here"/{auto-update,update,restore}.sh "$SCRIPTS/"
    echo "$here" > "$STATE/folder"
    cat > "$UNIT.service" <<U
[Unit]
Description=Install new versions of Enclave from GitHub
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
ExecStart=/bin/bash $SCRIPTS/auto-update.sh now
TimeoutStartSec=30min
U
    cat > "$UNIT.timer" <<U
[Unit]
Description=Look for a new version of Enclave

[Timer]
OnBootSec=2min
OnUnitInactiveSec=5min
OnActiveSec=10s

[Install]
WantedBy=timers.target
U
    systemctl daemon-reload
    systemctl enable -q enclave-update.timer
    systemctl restart enclave-update.timer
    echo "Automatic updates are on. A push to $REPO ($BRANCH) is installed within a few minutes."
    ;;
  off)
    systemctl disable -q --now enclave-update.timer 2>/dev/null || true
    echo "Automatic updates are off."
    ;;
  now)
    [ -f "$STATE/folder" ] || { echo "Turn it on first: sudo bash auto-update.sh on"; exit 1; }
    look "$(cat "$STATE/folder")"
    ;;
  status)
    if systemctl is-active -q enclave-update.timer; then echo "Automatic updates are on."; else echo "Automatic updates are off."; fi
    [ "$(systemctl is-active enclave-update.service)" != activating ] || echo "A new version is being looked for or installed right now."
    cat "$STATE/last" 2>/dev/null || echo "Nothing installed yet."
    cat "$STATE/looked" 2>/dev/null || true
    ;;
  *) echo "Use: sudo bash auto-update.sh on | off | status | now"; exit 1 ;;
esac

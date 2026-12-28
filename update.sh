#!/bin/bash
# Installs or updates Enclave on a home server. Accounts and messages are kept.
# To keep messages forever:  sudo MESSAGE_DAYS=0 bash update.sh
set -euo pipefail
scripts=$(cd "$(dirname "$0")" && pwd)
cd "${ENCLAVE_DIR:-$scripts}" # auto-update.sh gives the folder of the new version
[ "$(id -u)" = 0 ] || { echo "Run it like this: sudo bash update.sh"; exit 1; }
# The container and volume keep the app's first name, so existing data stays attached.
NAME=baithak
OLD=$NAME-old
BACKUPS="${ENCLAVE_BACKUPS:-$(dirname "$PWD")/enclave-backups}"
exec 9>/run/enclave-update.lock
flock 9 # one update at a time

# The power went out during an earlier update?
if docker container inspect "$OLD" >/dev/null 2>&1; then
  if docker container inspect "$NAME" >/dev/null 2>&1; then docker rm -f "$OLD" >/dev/null; else docker rename "$OLD" "$NAME"; fi
fi
# A setting that was given once stays, until it is given again.
setting() {
  local was
  was=$(docker container inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$NAME" 2>/dev/null | sed -n "s/^$1=//p" | head -1) || true
  echo "${!1:-${was:-$2}}"
}
MESSAGE_DAYS=$(setting MESSAGE_DAYS 7) MAX_USERS=$(setting MAX_USERS 2000) MAX_STORAGE_MB=$(setting MAX_STORAGE_MB 5000)
MAX_USER_MB=$(setting MAX_USER_MB 500) BACKUP_DAYS=$(setting BACKUP_DAYS 3) UPDATE_CHECK=$(setting UPDATE_CHECK 1)
# Email (codes for new accounts and forgotten passwords). Without both of the first two it stays off.
RESEND_API_KEY=$(setting RESEND_API_KEY "") MAIL_FROM=$(setting MAIL_FROM "") MAIL_PER_DAY=$(setting MAIL_PER_DAY 100) MAIL_PER_MONTH=$(setting MAIL_PER_MONTH 3000)
# Cloudflare's relay for calls. Without both of the first two, calls only connect directly.
TURN_KEY_ID=$(setting TURN_KEY_ID "") TURN_KEY_TOKEN=$(setting TURN_KEY_TOKEN "") TURN_GB=$(setting TURN_GB 800)
CLOUDFLARE_ACCOUNT_ID=$(setting CLOUDFLARE_ACCOUNT_ID "") CLOUDFLARE_USAGE_TOKEN=$(setting CLOUDFLARE_USAGE_TOKEN "")
export RESEND_API_KEY TURN_KEY_TOKEN CLOUDFLARE_USAGE_TOKEN # given to Docker by name, so that the keys are not in the list of running commands
# The app runs as user 1000 inside the container and writes its daily backup here.
install -d -m 700 -o 1000 -g 1000 "$BACKUPS"

# Files that older versions had and this one does not.
rm -f public/{crypto,media,motion,net,hero}.js public/style.css public/jaali.svg public/arch.svg
rm -f public/{inner,rings,room}.svg public/anek{.woff2,-license.txt} web/public/{arch,inner,rings,room}.svg web/public/anek{.woff2,-license.txt}

echo "1/3 Building the new version (this can take a few minutes)..."
# Docker forgets the old version as soon as the new one takes its name, so it gets a name of its own first.
running=$(docker container inspect -f '{{.Image}}' "$NAME" 2>/dev/null) || running=
[ -z "$running" ] || docker tag "$running" "$OLD" 2>/dev/null || docker tag "$NAME" "$OLD" 2>/dev/null || true
docker build -q -t "$NAME" . >/dev/null

backup=
if docker container inspect "$NAME" >/dev/null 2>&1; then
  backup="$BACKUPS/$(date +%Y-%m-%d_%H%M%S)_before-update"
  echo "2/3 Backing up existing data to $backup"
  docker stop "$NAME" >/dev/null
  (umask 077; mkdir "$backup")
  docker cp -q "$NAME:/data/." "$backup/" || { docker start "$NAME" >/dev/null; echo "Backup failed. The old version is running again."; exit 1; }
  docker rename "$NAME" "$OLD"
  # Keep the three newest of these copies.
  find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name '*_before-*' | sort | head -n -3 | while read -r old; do rm -rf "$old"; done
fi

echo "3/3 Starting..."
docker run -d --name "$NAME" --restart unless-stopped --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp -p 127.0.0.1:3000:3000 \
  -e TRUST_PROXY=1 -e MESSAGE_DAYS="$MESSAGE_DAYS" -e MAX_USERS="$MAX_USERS" \
  -e MAX_STORAGE_MB="$MAX_STORAGE_MB" -e MAX_USER_MB="$MAX_USER_MB" -v "$NAME:/data" \
  -e BACKUP_PATH=/backup -e BACKUP_DAYS="$BACKUP_DAYS" -e UPDATE_CHECK="$UPDATE_CHECK" -e TZ="$(timedatectl show -p Timezone --value 2>/dev/null || echo UTC)" \
  -e RESEND_API_KEY -e MAIL_FROM="$MAIL_FROM" -e MAIL_PER_DAY="$MAIL_PER_DAY" -e MAIL_PER_MONTH="$MAIL_PER_MONTH" \
  -e TURN_KEY_ID="$TURN_KEY_ID" -e TURN_KEY_TOKEN -e TURN_GB="$TURN_GB" -e CLOUDFLARE_ACCOUNT_ID="$CLOUDFLARE_ACCOUNT_ID" -e CLOUDFLARE_USAGE_TOKEN \
  -v "$BACKUPS:/backup" "$NAME" >/dev/null || true
for _ in $(seq 60); do
  if docker exec "$NAME" wget -q -O /dev/null http://127.0.0.1:3000/ 2>/dev/null; then
    docker rm "$OLD" >/dev/null 2>&1 || true
    echo "Done. Enclave is running."
    echo "Daily backups are kept in $BACKUPS"
    exit 0
  fi
  # Crashing again and again? Then there is nothing to wait for.
  [ "$(docker container inspect -f '{{.RestartCount}}' "$NAME" 2>/dev/null || echo 9)" -lt 4 ] || break
  sleep 1
done
echo "The new version does not respond. Its last lines:"
docker logs --tail 20 "$NAME" || true
if [ -n "$backup" ]; then
  echo "Going back to the version from before, with its data..."
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker rename "$OLD" "$NAME"
  docker tag "$OLD" "$NAME" || true
  ENCLAVE_BACKUPS="$BACKUPS" bash "$scripts/restore.sh" "$(basename "$backup")" || docker start "$NAME" >/dev/null
fi
exit 1

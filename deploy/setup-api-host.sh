#!/usr/bin/env bash
#
# Prepare a fresh Ubuntu machine (22.04 or 24.04) for the API.
# Run it as root:  bash deploy/setup-api-host.sh
#
# It installs Node 22, pnpm, Caddy and yt-dlp, copies the code to /srv,
# writes /etc/caddy/Caddyfile and the music-api service, and starts both.
# You can run it again: it keeps an existing .env and the artwork cache.
# The code comes from the repository in REPO_URL. SOURCE_ARCHIVE and SOURCE_DIR
# below are only fallbacks.

# --- change these values -----------------------------------------------------
DOMAIN="music-api.duckdns.org"          # the API address, no https://
WEB_ORIGIN="https://ajith-music-player.web.app" # the only site that may call the API
APP_DIR="/srv/spotify-clone"            # where the code goes on the machine
SERVICE_USER="music"                    # the user that runs the API

# Where the code comes from. Fill one line and leave the others empty.
#   SOURCE_ARCHIVE  a .tar.gz of the project, for example one you sent with scp
#   SOURCE_DIR      a folder that holds the project
#   REPO_URL        a pushed repository, copied with git clone
# With all three empty, the script copies the project it sits in (from deploy/).
SOURCE_ARCHIVE=""
SOURCE_DIR=""
REPO_URL="https://github.com/Ajith-1809/Spotify-clone.git"
# -----------------------------------------------------------------------------

set -euo pipefail

step() { printf '\n==> %s\n' "$*"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this script as root." >&2
  exit 1
fi

die() { echo "Error: $*" >&2; exit 1; }

# The project has these two files. The script looks for them, not for .git.
has_code() {
  [ -f "$1/package.json" ] && [ -f "$1/apps/api/src/server.ts" ]
}

# 1. Base packages, service user, code folder.
step "Base packages and user"
apt-get update
apt-get install -y ca-certificates curl git gnupg python3-venv ufw

if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
  adduser --system --group --home "$APP_DIR" "$SERVICE_USER"
fi
mkdir -p "$APP_DIR"

# 2. Node 22 and pnpm. The API runs TypeScript through tsx, so it needs Node.
step "Node 22"
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" != "22" ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node --version
corepack enable
pnpm --version

# 3. Caddy, which ends HTTPS in front of the API.
step "Caddy"
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update
  apt-get install -y caddy
fi
caddy version

# 4. The code and its Node packages. tsx and the other dev packages stay,
#    because the service starts the API with `node --import tsx`.
step "Code and Node packages"
mkdir -p "$APP_DIR"

# Copy the project without the folders that the machine makes again:
# Node packages, builds, the Python folder, the local .env and caches.
# One pattern per folder is enough: tar matches these names at any depth.
copy_code() {
  tar -C "$1" \
    --exclude=node_modules --exclude=.git --exclude=.next --exclude=out \
    --exclude=.venv --exclude=.data --exclude=.env \
    --exclude=.turbo --exclude='*.log' \
    -cf - . | tar -C "$APP_DIR" -xf -
  echo "Copied the code from $1 to $APP_DIR"
}

if [ -n "$SOURCE_ARCHIVE" ]; then
  [ -f "$SOURCE_ARCHIVE" ] || die "no file at SOURCE_ARCHIVE=$SOURCE_ARCHIVE"
  UNPACK="$(mktemp -d)"
  tar -xzf "$SOURCE_ARCHIVE" -C "$UNPACK"
  if has_code "$UNPACK"; then
    SRC="$UNPACK"
  else
    SRC="$(find "$UNPACK" -maxdepth 2 -name package.json -print -quit)"
    SRC="${SRC%/package.json}"
  fi
  has_code "$SRC" || die "$SOURCE_ARCHIVE holds no project (it needs package.json and apps/api/src/server.ts)"
  copy_code "$SRC"
  rm -rf "$UNPACK"
elif [ -n "$SOURCE_DIR" ]; then
  has_code "$SOURCE_DIR" || die "SOURCE_DIR=$SOURCE_DIR holds no project (it needs package.json and apps/api/src/server.ts)"
  copy_code "$SOURCE_DIR"
elif [ -n "$REPO_URL" ]; then
  if [ -d "$APP_DIR/.git" ]; then
    git -C "$APP_DIR" pull --ff-only
  else
    git clone "$REPO_URL" "$APP_DIR"   # git tells you itself if the folder is not empty
  fi
elif has_code "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; then
  copy_code "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
else
  die "no code to copy. Set SOURCE_ARCHIVE or SOURCE_DIR, or run this script from the project's deploy/ folder."
fi

cd "$APP_DIR"
pnpm install --frozen-lockfile

# 5. yt-dlp in a private Python folder. The API looks there first.
step "yt-dlp"
cd "$APP_DIR/apps/api"
if [ ! -x .venv/bin/yt-dlp ]; then
  python3 -m venv .venv
fi
.venv/bin/pip install -q -U yt-dlp
.venv/bin/yt-dlp --version

# 6. API settings. An old .env stays, so a second run changes nothing.
step "API settings"
ENV_FILE="$APP_DIR/apps/api/.env"
if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<EOF
CORS_ORIGIN=$WEB_ORIGIN
LOG_LEVEL=info
RATE_LIMIT_MAX=120
EOF
fi
chmod 600 "$ENV_FILE"

# 7. Let the service user read and write the code and the artwork cache.
step "Ownership"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"

# 8. Caddy: the repository file with your domain in the first line.
step "Caddy config"
sed "s/^api\.example\.com {/$DOMAIN {/" \
  "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy

# 9. The service: the repository unit with your folder and user.
step "music-api service"
sed -e "s|^User=music$|User=$SERVICE_USER|" \
    -e "s|^Group=music$|Group=$SERVICE_USER|" \
    -e "s|/srv/spotify-clone|$APP_DIR|g" \
    "$APP_DIR/deploy/music-api.service" > /etc/systemd/system/music-api.service
systemctl daemon-reload
systemctl enable music-api
systemctl restart music-api
systemctl --no-pager --lines=0 status music-api || true

# 10. Firewall: SSH stays open, Caddy gets 80 and 443. Port 4000 stays closed.
step "Firewall"
ufw allow OpenSSH
ufw allow 80,443/tcp
ufw --force enable

# 11. Checks.
step "Checks"
sleep 2
echo "API on the machine:"
curl -s -o /dev/null -w '  127.0.0.1:4000/health -> %{http_code}\n' http://127.0.0.1:4000/health || true
echo "API through Caddy (needs DNS and the certificate; open ports 80 and 443):"
curl -s -o /dev/null -w "  https://$DOMAIN/health -> %{http_code}\n" "https://$DOMAIN/health" || true

step "Done"
cat <<EOF
Set the web app to use this address, without a trailing slash:
  NEXT_PUBLIC_API_URL=https://$DOMAIN

Logs:
  journalctl -u music-api -f
  journalctl -u caddy -f

Update yt-dlp about once a month:
  $APP_DIR/apps/api/.venv/bin/pip install -U yt-dlp && systemctl restart music-api

Update the code:
  cd $APP_DIR && git pull --ff-only && systemctl restart music-api

The pull keeps .env and the artwork cache. Run this script again after a pull
that changes deploy/Caddyfile, deploy/music-api.service or the dependencies.
EOF

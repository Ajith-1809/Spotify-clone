#!/usr/bin/env bash
# Start the API on this computer and a free quick tunnel, then point the live
# site at the new tunnel address. A new address needs no web build.
#   usage: scripts/start-api-tunnel.sh   (keep this window open)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
port="${PORT:-4010}"
# An empty PORT or 0 means "any port" to Node; use the fixed default then.
case "$port" in 0 | "") port=4010 ;; esac
tmp="${TEMP:-/tmp}"
cloudflared="${CLOUDFLARED:-$tmp/cloudflared.exe}"
log="$tmp/tunnel.log"
: > "$log"

if ! curl -fsS -m 2 "http://127.0.0.1:$port/health" > /dev/null; then
  echo "Starting the API on port $port..."
  ( cd "$root" && PORT="$port" pnpm --filter @spotify-clone/api start > "$tmp/api.log" 2>&1 & )
  for _ in $(seq 1 40); do
    curl -fsS -m 2 "http://127.0.0.1:$port/health" > /dev/null && break
    sleep 1
  done
fi
curl -fsS -m 5 "http://127.0.0.1:$port/health" > /dev/null || { echo "API did not start. See $tmp/api.log" >&2; exit 1; }

echo "Opening the tunnel..."
"$cloudflared" tunnel --no-autoupdate --url "http://127.0.0.1:$port" > "$log" 2>&1 &
tunnel_pid=$!
trap 'kill "$tunnel_pid" 2>/dev/null || true' EXIT

for _ in $(seq 1 30); do
  url="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$log" | head -1 || true)"
  [ -n "$url" ] && break
  sleep 1
done
[ -n "${url:-}" ] || { echo "No tunnel address. See $log" >&2; exit 1; }

# A new tunnel name needs a few seconds before its DNS answers.
ok=""
for _ in $(seq 1 20); do
  if curl -fsS -m 10 "$url/health" > /dev/null 2>&1; then ok=1; break; fi
  sleep 3
done
[ -n "$ok" ] || { echo "Tunnel is up but the API does not answer: $url" >&2; exit 1; }
"$root/scripts/publish-api-url.sh" "$url"

echo "Live. Press Ctrl+C to stop the tunnel."
wait "$tunnel_pid"

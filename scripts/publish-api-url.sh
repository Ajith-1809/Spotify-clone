#!/usr/bin/env bash
# Point the live site at an API address. No web build: the site reads the
# address from /api-config.json at run time.
#   usage: scripts/publish-api-url.sh https://your-api-address
set -euo pipefail

url="${1:-}"
if [ -z "$url" ]; then
  echo "usage: scripts/publish-api-url.sh https://your-api-address" >&2
  exit 1
fi
url="${url%/}"

root="$(cd "$(dirname "$0")/.." && pwd)"
config="$root/apps/web/public/api-config.json"
printf '{\n  "apiUrl": "%s"\n}\n' "$url" > "$config"
# Keep an existing export in step, so a deploy sends the new file.
[ -d "$root/apps/web/out" ] && cp "$config" "$root/apps/web/out/api-config.json"

FB="${FB:-$HOME/AppData/Local/npm-cache/_npx/ba4f1959e38407b5/node_modules/firebase-tools/lib/bin/firebase.js}"
node "$FB" deploy --only hosting --project ajith-hosting
echo "Site now uses $url"

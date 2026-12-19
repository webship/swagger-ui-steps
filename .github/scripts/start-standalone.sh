#!/usr/bin/env bash
# The standalone way, without containers: the pack's API docs demo (site/server.js) on the host with Node.js, the
# docs page from the swagger-ui-dist package of site/node_modules (installed the first time). It listens on 127.0.0.1
# only.
#
#   .github/scripts/start-standalone.sh          start (or start again)
#   .github/scripts/start-standalone.sh stop     stop it
#
# Settings (environment):
#   APP_PORT        the demo's port (18090)
#   DIST_VERSION    the swagger-ui-dist release to install (the one site/package.json allows; e.g. 5.36.0)
#   PASSWORD        the accounts' password (dD.123123ddd)
#   GITHUB_ENV      on GitHub Actions: LAUNCH_URL is written there for the next steps
#
# Then: LAUNCH_URL=http://127.0.0.1:18090 npx cucumber-js
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_PORT="${APP_PORT:-18090}"
PASSWORD="${PASSWORD:-dD.123123ddd}"
PID_FILE="$REPO_DIR/site/.demo.pid"

stop() {
  if [ -f "$PID_FILE" ]; then
    kill "$(cat "$PID_FILE")" 2>/dev/null || true
    rm -f "$PID_FILE"
  fi
}

if [ "${1:-}" = "stop" ]; then
  stop
  echo "Stopped the API docs demo."
  exit 0
fi

stop
cd "$REPO_DIR/site"
export SCARF_ANALYTICS=false
if [ -n "${DIST_VERSION:-}" ]; then
  npm install --no-save --no-audit --no-fund "swagger-ui-dist@${DIST_VERSION}" >/dev/null
elif [ ! -d node_modules/swagger-ui-dist ]; then
  npm install --omit=dev --no-audit --no-fund >/dev/null
fi

python3 - "$REPO_DIR/site/accounts.json" "$PASSWORD" <<'PYEOF'
import json, sys
path, password = sys.argv[1], sys.argv[2]
roles = ['administrator', 'editor', 'viewer']
data = {r: {'password': password, 'role': r, 'apiKey': f'demo-key-{r}', 'token': f'demo-token-{r}'} for r in roles}
with open(path, 'w') as f:
    json.dump(data, f, indent=2)
    f.write('\n')
PYEOF

HOST=127.0.0.1 PORT="$APP_PORT" nohup node "$REPO_DIR/site/server.js" > "$REPO_DIR/site/.demo.log" 2>&1 </dev/null &
echo $! > "$PID_FILE"

for i in $(seq 1 30); do
  if curl -fs "http://127.0.0.1:${APP_PORT}/health" >/dev/null 2>&1; then
    break
  fi
  [ "$i" = 30 ] && { echo "The demo did not answer." >&2; cat "$REPO_DIR/site/.demo.log" >&2; exit 1; }
  sleep 1
done

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=http://127.0.0.1:${APP_PORT}" >> "$GITHUB_ENV"
fi
echo "The API docs demo at http://127.0.0.1:${APP_PORT} ($(curl -fs "http://127.0.0.1:${APP_PORT}/health" | tr -d '\n'))"

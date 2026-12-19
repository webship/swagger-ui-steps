#!/usr/bin/env bash
# Builds the test site of the pack in a DDEV project: the pack's API docs demo (site/server.js), the docs page
# (swagger-ui-dist from npm) with two small made-up APIs, served by the web container, and the accounts file the API
# signs in with. The test suite's default site.
#
# Settings (environment):
#   PROJECT_NAME   the DDEV project (swaggeruisteps): the site is https://<PROJECT_NAME>.ddev.site
#   SITE_DIR       the project's folder (../swagger-ui-site beside this repository)
#   MEMORY_LIMIT   the web container's memory cap (512m)
#   PASSWORD       the accounts' password (the workspace's shared one, dD.123123ddd)
#   ACCOUNTS_ONLY  1: build nothing; write the accounts file again
#   COUNTS_ONLY    1: build nothing; print the accounts the demo knows and the size of its data, one per line (a run
#                  leaves them as they were)
#   GITHUB_ENV     on GitHub Actions: LAUNCH_URL is written there for the next steps
#
# The accounts (handles of cucumber.js): administrator, editor, viewer; their API keys and tokens are made up.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PROJECT_NAME="${PROJECT_NAME:-swaggeruisteps}"
SITE_DIR="${SITE_DIR:-$REPO_DIR/../swagger-ui-site}"
MEMORY_LIMIT="${MEMORY_LIMIT:-512m}"
PASSWORD="${PASSWORD:-dD.123123ddd}"
SITE_URL="https://${PROJECT_NAME}.ddev.site"

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"

write_accounts() {
  mkdir -p "$SITE_DIR/site"
  ( umask 077; python3 - "$SITE_DIR/site/accounts.json" "$PASSWORD" <<'PYEOF'
import json, sys
path, password = sys.argv[1], sys.argv[2]
roles = ['administrator', 'editor', 'viewer']
data = {r: {'password': password, 'role': r, 'apiKey': f'demo-key-{r}', 'token': f'demo-token-{r}'} for r in roles}
with open(path, 'w') as f:
    json.dump(data, f, indent=2)
    f.write('\n')
PYEOF
  )
  chmod 644 "$SITE_DIR/site/accounts.json"
}

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  write_accounts
  echo "Wrote the accounts of $SITE_URL."
  exit 0
fi

if [ "${COUNTS_ONLY:-}" = "1" ]; then
  python3 -c "import json,sys; d=json.load(open(sys.argv[1])); [print(f'account {k} {v[\"role\"]}') for k,v in sorted(d.items())]" "$SITE_DIR/site/accounts.json"
  for p in api/v1/books api/v1/authors notes-api/v1/notes; do
    echo "count $p $(curl -fsk "$SITE_URL/$p?limit=50" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')"
  done
  exit 0
fi

cd "$SITE_DIR"
if command -v ddev >/dev/null; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j </dev/null 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

# A generic project with no database: the web container runs no web server of its own; the router sends ports 80
# and 443 of the project's address to the demo on port 8080.
ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name="$PROJECT_NAME" \
  --nodejs-version=24 --omit-containers=db </dev/null

# The demo: the pack's own code and API descriptions, copied into the project.
mkdir -p "$SITE_DIR/site/openapi"
cp "$REPO_DIR/site/server.js" "$REPO_DIR/site/package.json" "$SITE_DIR/site/"
cp "$REPO_DIR/site/openapi/"*.json "$SITE_DIR/site/openapi/"
write_accounts

cat > .ddev/config.swagger-ui.yaml <<YAMLEOF
# The pack's API docs demo in this project: the web container installs the docs page (swagger-ui-dist, from npm,
# its install-time analytics off) the first time, then runs the demo as a daemon on port 8080.
web_extra_exposed_ports:
  - name: api-docs
    container_port: 8080
    http_port: 80
    https_port: 443
web_extra_daemons:
  - name: api-docs
    command: "bash -c 'cd /var/www/html/site && (test -d node_modules/swagger-ui-dist || npm install --omit=dev --no-audit --no-fund) && exec node server.js'"
    directory: /var/www/html/site
web_environment:
  - PORT=8080
  - SCARF_ANALYTICS=false
  - ACCOUNTS_FILE=/var/www/html/site/accounts.json
YAMLEOF

# A memory cap, so a build on a shared machine never takes more than its share.
cat > .ddev/docker-compose.memory.yaml <<YAMLEOF
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
YAMLEOF

ddev start -y </dev/null

# Wait for the demo (the first start installs the docs page from npm).
for i in $(seq 1 90); do
  if curl -fsk "$SITE_URL/health" >/dev/null 2>&1; then
    break
  fi
  [ "$i" = 90 ] && { echo "The demo did not answer at $SITE_URL." >&2; ddev logs -s web </dev/null | tail -40 >&2; exit 1; }
  sleep 2
done

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built the API docs demo at $SITE_URL ($(curl -fsk "$SITE_URL/health" | tr -d '\n'))"

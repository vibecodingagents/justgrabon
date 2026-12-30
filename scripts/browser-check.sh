#!/usr/bin/env bash
set -euo pipefail
npm run db:local
./node_modules/.bin/wrangler d1 execute DB --local --file=tests/sample.sql
ASTRO_DEV_BACKGROUND=0 ./node_modules/.bin/astro dev --host 127.0.0.1 --port 4321 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in {1..90}; do
  kill -0 "$server"
  if curl --fail --silent --max-time 5 http://127.0.0.1:4321/ >/dev/null; then
    npm run e2e
    node tests/accounts.mjs
    exit 0
  fi
  sleep 1
done
echo "Local Astro server did not start." >&2
exit 1

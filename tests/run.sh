#!/bin/sh
# قاعدة مؤقتة + خادم محلي + اختبارات. يتطلب PostgreSQL 14+ و Node 20+
set -e
cd "$(dirname "$0")/.."
sh tests/pg.sh >/dev/null
node scripts/build.js >/dev/null
TEST_PROVIDER=1 node tests/dev-server.js >/tmp/sh7na-dev.log 2>&1 &
S=$!; trap 'kill $S' EXIT; sleep 1
node --test tests/api.test.js tests/sha7nawy-provider.test.js

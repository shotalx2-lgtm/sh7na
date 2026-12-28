#!/bin/sh
# قاعدة مؤقتة + خادم محلي + اختبارات. يتطلب PostgreSQL 14+ و Node 20+
set -e
cd "$(dirname "$0")/.."
node --check server/app.js
node --check server/providers/sha7nawy.js
node --check public/js/app.js
node --check public/sw.js
node --check public/js/admin.js
node --check tests/dev-server.js
node --check tests/api.test.js
node --check tests/sha7nawy-provider.test.js
node --check tests/coretopup-provider.test.js
sh tests/pg.sh >/dev/null
node scripts/build.js >/dev/null
TEST_PROVIDER=1 node tests/dev-server.js >/tmp/sh7na-dev.log 2>&1 &
S=$!; trap 'kill $S' EXIT; sleep 1
node --test tests/api.test.js tests/sha7nawy-provider.test.js tests/coretopup-provider.test.js

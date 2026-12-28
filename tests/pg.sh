#!/bin/sh
# يشغّل قاعدة PostgreSQL مؤقتة للاختبار ويطبّق الـ migrations. الاستخدام: sh tests/pg.sh
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
D=${PGDATA_DIR:-/tmp/sh7na-pg}
RUN=""; [ "$(id -u)" = 0 ] && RUN="runuser -u postgres --"
$RUN $PGBIN/pg_ctl -D $D stop -m immediate >/dev/null 2>&1 || true
rm -rf $D; mkdir -p $D; [ -n "$RUN" ] && chown postgres $D
$RUN $PGBIN/initdb -D $D -U postgres -A trust >/dev/null
$RUN $PGBIN/pg_ctl -D $D -o "-p 54329 -k /tmp -c listen_addresses=''" -l $D/log start >/dev/null
P="psql -h /tmp -p 54329 -U postgres -v ON_ERROR_STOP=1 -q -d postgres"
for f in "$ROOT/tests/supabase_stub.sql" "$ROOT"/supabase/migrations/*.sql; do $P < "$f" >/dev/null; echo "ok $(basename $f)"; done

$P -c "insert into private.web_push_config(singleton,public_key,private_key,subject) values (true,'test-vapid-public','test-vapid-private','mailto:test@example.com');" >/dev/null

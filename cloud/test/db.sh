#!/bin/sh
# Make an empty test database with the real rules. Needs PGHOST, PGPORT and PGUSER.
set -e
here=$(dirname "$0")
dropdb --if-exists --force star && createdb star
psql -q star -f "$here/stubs.sql" 2>&1 | grep -v "already exists" || true
psql -q -v ON_ERROR_STOP=1 star -f "$here/../rules.sql"
psql -q -v ON_ERROR_STOP=1 star -f "$here/../ai-management.sql"
psql -q -v ON_ERROR_STOP=1 star -f "$here/../bank.sql"
psql -q -v ON_ERROR_STOP=1 star -f "$here/../chapters.sql"
psql -q -v ON_ERROR_STOP=1 star -f "$here/../exam-scope.sql"
psql -q -v ON_ERROR_STOP=1 star -f "$here/../shared-account.sql"
psql -q -v ON_ERROR_STOP=1 star -f "$here/../daily-copies.sql"
[ -z "$OLD_WRITES" ] || psql -q -v ON_ERROR_STOP=1 star -f "$here/old-writes.sql"

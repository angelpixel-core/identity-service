#!/usr/bin/env sh
set -eu

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"

DB_NAME="${POSTGRES_DB:-identity_db}"
TEST_DB_NAME="${POSTGRES_TEST_DB:-identity_test_db}"

if [ -d "/docker-entrypoint-postgres" ]; then
  PG_BASE_DIR="/docker-entrypoint-postgres"
else
  PG_BASE_DIR="$(cd "$(dirname "$0")/../postgres" && pwd)"
fi

for bootstrap_sql in "${PG_BASE_DIR}/bootstrap/"*.sql; do
  [ -f "$bootstrap_sql" ] || continue
  echo "[initdb] Applying bootstrap: $(basename "$bootstrap_sql")"
  psql -v ON_ERROR_STOP=1 \
    --username "$POSTGRES_USER" \
    --dbname postgres \
    -v pg_user="$POSTGRES_USER" \
    -v pg_password="$POSTGRES_PASSWORD" \
    -v pg_db="$DB_NAME" \
    -v pg_test_db="$TEST_DB_NAME" \
    -f "$bootstrap_sql"
done

for target_db in "$DB_NAME" "$TEST_DB_NAME"; do
  echo "[initdb] Running migrations on database: ${target_db}"
  for migration_sql in "${PG_BASE_DIR}/migrations/"*.sql; do
    [ -f "$migration_sql" ] || continue
    echo "[initdb]   -> $(basename "$migration_sql")"
    psql -v ON_ERROR_STOP=1 \
      --username "$POSTGRES_USER" \
      --dbname "$target_db" \
      -f "$migration_sql"
  done
done

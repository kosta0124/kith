#!/bin/bash
# Writes seed/kith-seed.sql.gz: the whole content database, ready to load into an empty Postgres (Neon).
# Accounts, sessions and preferences are left out. Load with:  gunzip -c seed/kith-seed.sql.gz | psql "$DATABASE_URL"
set -e
cd "$(dirname "$0")/.."
mkdir -p seed
MIG=$(ls src/migrations/*_initial.ts | head -1 | xargs basename | sed 's/\.ts$//')
{
  PGPASSWORD=kith pg_dump -h 127.0.0.1 -U kith --no-owner --no-acl --exclude-table-data='users*' --exclude-table-data='payload_preferences*' --exclude-table-data='payload_locked_documents*' --exclude-table-data='payload_migrations' kith
  echo "INSERT INTO public.payload_migrations (name, batch, updated_at, created_at) VALUES ('$MIG', 1, now(), now());"
} | gzip -9 > seed/kith-seed.sql.gz
ls -lh seed/kith-seed.sql.gz

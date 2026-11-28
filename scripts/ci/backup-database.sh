#!/usr/bin/env bash
# Dumps a Supabase database, checks the dump is readable, encrypts it to the backup certificate and prints the encrypted file's path.
#
# The certificate in infra/backup/ is PUBLIC: whoever runs this (CI) can encrypt a backup but cannot read one. The private key lives
# only with the founder (see docs/launch-guide.md, "Backups"). Without it a backup cannot be opened, so keep it safe.
#
# Needs: docker, openssl. Environment: BACKUP_DB_HOST, BACKUP_DB_USER, PGPASSWORD, optionally BACKUP_DB_PORT (5432: the session pooler,
# which pg_dump needs; the transaction pooler on 6543 is not suitable) and BACKUP_DB_NAME (postgres).
# Usage: scripts/ci/backup-database.sh <output-directory>
set -euo pipefail

out="${1:?Usage: backup-database.sh <output-directory>}"
: "${BACKUP_DB_HOST:?}" "${BACKUP_DB_USER:?}" "${PGPASSWORD:?}"
cert="$(cd "$(dirname "$0")/../.." && pwd)/infra/backup/backup-cert.pem"
[ -f "$cert" ] || { echo "Missing $cert" >&2; exit 1; }
mkdir -p "$out"; out="$(cd "$out" && pwd)"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dump="db-$stamp.dump"
# Matches Supabase's Postgres major version. The schemas that hold the app's data: public (tables), private (provider events, billing
# identifiers), auth (the users) and storage (file records). Supabase's own internal schemas are rebuilt by a fresh project.
docker run --rm -e PGPASSWORD -v "$out:/out" postgres:17.6 pg_dump \
  --host "$BACKUP_DB_HOST" --port "${BACKUP_DB_PORT:-5432}" --username "$BACKUP_DB_USER" --dbname "${BACKUP_DB_NAME:-postgres}" \
  --format=custom --no-owner --no-privileges --schema=public --schema=private --schema=auth --schema=storage --file "/out/$dump"
size="$(wc -c < "$out/$dump" | tr -d ' ')"
[ "$size" -gt 20000 ] || { echo "The dump is only $size bytes, which cannot be right." >&2; rm -f "$out/$dump"; exit 1; }
# A truncated or corrupt dump fails to list. This is the integrity check before anything is uploaded.
docker run --rm -v "$out:/out" postgres:17.6 pg_restore --list "/out/$dump" > "$out/toc.txt"
tables="$(grep -c ' TABLE DATA ' "$out/toc.txt" || true)"
[ "$tables" -gt 3 ] || { echo "The dump lists only $tables tables of data; refusing." >&2; rm -f "$out/$dump" "$out/toc.txt"; exit 1; }
openssl cms -encrypt -binary -aes-256-cbc -in "$out/$dump" -outform DER -out "$out/$dump.cms" "$cert"
rm -f "$out/$dump" "$out/toc.txt"
echo "dump $size bytes, $tables tables of data, encrypted" >&2
echo "$out/$dump.cms"

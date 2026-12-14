#!/usr/bin/env bash
# Database terugzetten uit een dump.
#   sudo /srv/railworld/scripts/restore.sh <dump> --test   herstel PROEF in een tijdelijke, losse container (live data onaangeroerd)
#   sudo /srv/railworld/scripts/restore.sh <dump>          echte terugzetting (API wordt even gestopt; eerst veiligheidsdump)
# Versleutelde dumps (.enc, van backup-offsite.sh) worden eerst ontsleuteld met OFFSITE_PASSPHRASE_FILE.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
F=""; TEST=0; YES=0; START=1
while [ $# -gt 0 ]; do case $1 in --test) TEST=1;; --yes) YES=1;; --no-start) START=0;; --dir) RW_DIR=$2; shift;; *) F=$1;; esac; shift; done
need_root; [ -f "$F" ] || die "dump niet gevonden: $F"
if [[ "$F" == *.enc ]]; then PF=$(envval OFFSITE_PASSPHRASE_FILE); T=$(mktemp /tmp/rw-restore.XXXXXX.dump); openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$F" -out "$T" -pass "file:$PF" || die "ontsleutelen mislukt"; F=$T; fi
if [ "$TEST" = 1 ]; then
  N=railworld-restoretest-$$; log "herstelproef in tijdelijke container $N (geen netwerk)…"
  docker run -d --rm --name "$N" --network none -e POSTGRES_PASSWORD=x -e POSTGRES_USER=railworld -e POSTGRES_DB=railworld postgres:16-alpine >/dev/null
  trap 'docker rm -f "$N" >/dev/null 2>&1' EXIT
  for i in $(seq 1 30); do docker exec "$N" pg_isready -U railworld >/dev/null 2>&1 && break; sleep 2; done; sleep 2
  docker exec -i "$N" pg_restore -U railworld -d railworld --no-owner < "$F" || die "pg_restore mislukt"
  docker exec "$N" psql -U railworld -d railworld -Atc "SELECT 'tabellen='||count(*) FROM information_schema.tables WHERE table_schema='public'; SELECT 'accounts='||count(*) FROM users; SELECT 'licenties='||count(*) FROM licenses; SELECT 'saves='||count(*) FROM saves; SELECT 'migraties='||string_agg(id, ',') FROM schema_migrations;"
  ok "herstelproef geslaagd"; exit 0
fi
[ "$YES" = 1 ] || { read -r -p "Live database vervangen door $(basename "$F")? Typ HERSTEL: " a; [ "$a" = HERSTEL ] || die "afgebroken"; }
dc stop api >/dev/null 2>&1 || true
db_dump "$RW_DIR/backups/pre-restore-$(date -u +%Y%m%d-%H%M%S).dump" || true
dc exec -T db psql -U railworld -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='railworld' AND pid<>pg_backend_pid();" >/dev/null
dc exec -T db dropdb -U railworld railworld && dc exec -T db createdb -U railworld railworld
dc exec -T db pg_restore -U railworld -d railworld --no-owner < "$F" || die "pg_restore mislukt (veiligheidsdump staat in backups/)"
ok "database teruggezet uit $(basename "$F")"
[ "$START" = 1 ] && { dc up -d api && wait_healthy 120 && ok "API gezond"; }; exit 0

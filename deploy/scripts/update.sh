#!/usr/bin/env bash
# Update naar een nieuwe versie, met automatisch terugdraaien bij een mislukte update.
#   sudo ./deploy/scripts/update.sh                (vanuit een nieuwe checkout/uitgepakte ZIP van RailWorld)
#   sudo /srv/railworld/scripts/update.sh --restart (alleen herstarten na een wijziging in .env)
# Stappen: database-back-up → nieuwe release klaarzetten → bouwen → starten → gezondheidscontrole.
# Mislukt de controle: vorige release terug + database terug naar de back-up van vlak voor de update.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
SRC=""; RESTART=0; KEEP=3
while [ $# -gt 0 ]; do case $1 in --restart) RESTART=1;; --source) SRC=$2; shift;; --dir) RW_DIR=$2; shift;; --keep) KEEP=$2; shift;; *) die "onbekende optie $1";; esac; shift; done
need_root; [ -f "$RW_DIR/.env" ] || die "geen installatie in $RW_DIR (eerst install.sh)"
if [ "$RESTART" = 1 ]; then dc up -d --force-recreate api web; wait_healthy 180 && ok "herstart, alles gezond" || die "niet gezond na herstart: sudo $RW_DIR/scripts/status.sh"; exit 0; fi
[ -z "$SRC" ] && SRC="$(cd "$HERE/../.." && pwd)"; [ -d "$SRC/platform-server" ] || die "geen RailWorld-broncode in $SRC (gebruik --source <map>)"
PREV=$(basename "$(readlink -f "$RW_DIR/releases/current")"); ID="$(date -u +%Y%m%d-%H%M%S)"
free=$(df -BG --output=avail "$RW_DIR" | tail -1 | tr -dc 0-9); [ "$free" -ge 3 ] || die "te weinig schijfruimte (${free} GiB)"
log "update $PREV → $ID"
DUMP="$RW_DIR/backups/pre-update-$PREV-$ID.dump"; db_dump "$DUMP"; ok "database-back-up: $DUMP"
stage_release "$SRC" "$ID"; ensure_downloads_dir; activate_release "$ID"
if build_api && dc up -d --force-recreate && wait_healthy 240; then
  ok "update geslaagd: release $ID actief"
  # 9.7: draaide multiplayer al (MP_ENABLED=1), dan opnieuw bouwen voor deze release; anders blijft hij uit
  if [ "$(envval MP_ENABLED)" = 1 ]; then "$RW_DIR/scripts/multiplayer.sh" restart || warn "multiplayer niet opnieuw gestart – sudo $RW_DIR/scripts/multiplayer.sh status"; fi
  ls -1d "$RW_DIR"/releases/20* | sort | head -n -"$KEEP" | while read -r old; do if [ "$(basename "$old")" != "$ID" ] && [ "$(basename "$old")" != "$PREV" ]; then rm -rf "$old" && log "oude release verwijderd: $(basename "$old")"; fi; done || true  # 9.7: lus mocht rc=1 geven (set -e) terwijl de update geslaagd was
  exit 0
fi
fail "nieuwe versie niet gezond – automatisch terugdraaien naar $PREV"; dc logs --tail 60 api || true
activate_release "$PREV"; dc up -d --force-recreate db
"$RW_DIR/scripts/restore.sh" "$DUMP" --yes --no-start || fail "database terugzetten mislukt – back-up staat in $DUMP"
dc up -d --force-recreate && wait_healthy 180 && ok "teruggedraaid naar $PREV (database van vóór de update)" || die "ook de vorige versie start niet – controleer: sudo $RW_DIR/scripts/status.sh"
exit 1

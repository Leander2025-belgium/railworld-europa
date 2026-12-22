#!/usr/bin/env bash
# 9.8 Routegegevens bijwerken ZONDER volledige nieuwe release (bv. later geïmporteerde OSM-kilometerpalen en -wissels).
#   sudo /srv/railworld/scripts/route-data-update.sh --package <uitgepakte ROUTEDATA-map> [--dry-run]
# Het pakket (tools/routedata/routedata.mjs build) bevat alleen data/routes/<id>.json en data/packs/manifest.json.
# Stappen: pakket controleren (SHA-256, alleen toegestane paden, basisversie = actieve versie) → nieuwe release als harde-
# linkkopie van de actieve → alleen die bestanden vervangen → activeren → api/web opnieuw starten → gezondheidscontrole.
# Mislukt iets: automatisch terug naar de vorige release. Database, .env, sleutels, downloads en saves worden niet aangeraakt.
# Handmatig terug: sudo /srv/railworld/scripts/rollback.sh <vorige release-id>   (geen database nodig, er is geen migratie)
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
PKG=""; DRY=0
while [ $# -gt 0 ]; do case $1 in --package) PKG=$2; shift;; --dir) RW_DIR=$2; shift;; --dry-run) DRY=1;; *) die "onbekende optie $1";; esac; shift; done
need_root; [ -f "$RW_DIR/.env" ] || die "geen installatie in $RW_DIR"
[ -n "$PKG" ] && [ -f "$PKG/ROUTEDATA.json" ] && [ -f "$PKG/SHA256SUMS" ] || die "geef een uitgepakt routegegevenspakket op: --package <map met ROUTEDATA.json>"
PKG=$(cd "$PKG" && pwd)
CUR=$(basename "$(readlink -f "$RW_DIR/releases/current")"); G="$RW_DIR/releases/$CUR/game"
grep -q '"kind": "railworld-routedata"' "$PKG/ROUTEDATA.json" || die "geen routegegevenspakket"
BASEV=$(sed -n 's/.*"baseVersion": "\([^"]*\)".*/\1/p' "$PKG/ROUTEDATA.json" | head -1)
CURV=$(sed -n "s/.*VERSION = '\([^']*\)'.*/\1/p" "$G/src/core/version.js" | head -1)
[ -n "$BASEV" ] && [ "$BASEV" = "$CURV" ] || die "pakket is voor $BASEV, actieve release $CUR is $CURV – eerst de juiste volledige versie installeren"
# alleen toegestane paden, geen '..', geen andere bestanden in files/
bad=$(awk '{print $2}' "$PKG/SHA256SUMS" | sed 's#^files/##' | grep -Ev '^data/routes/[a-z0-9][a-z0-9-]*\.json$|^data/packs/manifest\.json$' | grep -Ev '^$' || true)
echo "$bad" | grep -Eq '\.\.|^data/routes/(index|connections|journeys)\.json$' && bad="$bad (verboden)"
[ -z "$bad" ] || die "pakket bevat niet-toegestane bestanden: $bad"
n_listed=$(wc -l < "$PKG/SHA256SUMS"); n_files=$(find "$PKG/files" -type f | wc -l)
[ "$n_listed" = "$n_files" ] || die "pakket bevat $n_files bestanden maar SHA256SUMS noemt er $n_listed"
grep -q ' files/data/packs/manifest.json$' "$PKG/SHA256SUMS" || die "pakketmanifest ontbreekt in het pakket"
( cd "$PKG" && sha256sum -c --quiet SHA256SUMS ) || die "SHA-256-controle van het pakket mislukt"
for f in $(awk '{print $2}' "$PKG/SHA256SUMS" | grep '^files/data/routes/'); do
  python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$PKG/$f" 2>/dev/null || die "$f is geen geldige JSON"; done
N=$(grep -c ' files/data/routes/' "$PKG/SHA256SUMS"); ok "pakket gecontroleerd: $N routes voor $BASEV"
[ "$DRY" = 1 ] && { log "--dry-run: niets gewijzigd"; exit 0; }
free=$(df -BG --output=avail "$RW_DIR" | tail -1 | tr -dc 0-9); [ "$free" -ge 1 ] || die "te weinig schijfruimte (${free} GiB)"
ID="$(date -u +%Y%m%d-%H%M%S)"; NEW="$RW_DIR/releases/$ID"
log "routegegevens: $CUR → $ID (harde-linkkopie, alleen $((N+1)) bestanden vervangen)"
cp -al "$RW_DIR/releases/$CUR" "$NEW" || die "kopie van de release mislukt"
# vervangen = eerst verwijderen (harde link verbreken), dan nieuw bestand; de vorige release blijft byte-voor-byte gelijk
while read -r h f; do p=${f#files/}; rm -f "$NEW/game/$p"; install -D -m 644 "$PKG/$f" "$NEW/game/$p"; done < "$PKG/SHA256SUMS"
( cd "$NEW/game" && sed 's#  files/#  #' "$PKG/SHA256SUMS" | sha256sum -c --quiet ) || { rm -rf "$NEW"; die "controle na kopiëren mislukt – niets geactiveerd"; }
{ cat "$RW_DIR/releases/$CUR/SOURCE" 2>/dev/null; echo "routedata $(basename "$PKG") op $CUR"; } > "$NEW/SOURCE.new" && rm -f "$NEW/SOURCE" && mv "$NEW/SOURCE.new" "$NEW/SOURCE"
cp "$PKG/ROUTEDATA.json" "$NEW/ROUTEDATA.json"
# de API-image hoort bij de release-id: zelfde backend, dus de bestaande image hertaggen in plaats van opnieuw bouwen
docker image inspect "railworld-api:$CUR" >/dev/null 2>&1 && docker tag "railworld-api:$CUR" "railworld-api:$ID"
activate_release "$ID"
docker image inspect "railworld-api:$ID" >/dev/null 2>&1 || build_api
if dc up -d --force-recreate api web && wait_healthy 180; then ok "routegegevens actief in release $ID ($N routes); terug: sudo $RW_DIR/scripts/rollback.sh $CUR"; exit 0; fi
fail "niet gezond na routegegevens-update – terug naar $CUR"
activate_release "$CUR"; dc up -d --force-recreate api web && wait_healthy 180 && ok "teruggezet naar $CUR" || die "ook $CUR start niet – sudo $RW_DIR/scripts/status.sh"
exit 1

#!/usr/bin/env bash
# Handmatig terug naar een vorige release.   sudo /srv/railworld/scripts/rollback.sh [release-id] [--with-database <dump>]
# Zonder release-id: de vorige. De database blijft zoals ze is, tenzij --with-database (dan eerst een veiligheidsdump).
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
TARGET=""; DUMP=""
while [ $# -gt 0 ]; do case $1 in --with-database) DUMP=$2; shift;; --dir) RW_DIR=$2; shift;; --list) ls -1 "$RW_DIR/releases" | grep -v current; exit 0;; --yes|-y) ;; -*) die "onbekende optie $1";; *) TARGET=$1;; esac; shift; done
need_root; CUR=$(basename "$(readlink -f "$RW_DIR/releases/current")")
[ -z "$TARGET" ] && TARGET=$(ls -1d "$RW_DIR"/releases/20* | xargs -n1 basename | sort | grep -B1 -x "$CUR" | head -1)
[ -n "$TARGET" ] && [ "$TARGET" != "$CUR" ] && [ -d "$RW_DIR/releases/$TARGET" ] || die "geen vorige release gevonden (actief: $CUR; lijst: --list)"
log "terugdraaien $CUR → $TARGET"
if [ -n "$DUMP" ]; then db_dump "$RW_DIR/backups/pre-rollback-$CUR.dump"; ok "veiligheidsdump gemaakt"; fi
activate_release "$TARGET"
[ -n "$DUMP" ] && "$RW_DIR/scripts/restore.sh" "$DUMP" --yes --no-start
docker image inspect "railworld-api:$TARGET" >/dev/null 2>&1 || build_api
dc up -d --force-recreate && wait_healthy 180 && ok "release $TARGET actief" || die "niet gezond – sudo $RW_DIR/scripts/status.sh"

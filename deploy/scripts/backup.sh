#!/usr/bin/env bash
# Onmiddellijke databaseback-up (naast de dagelijkse automatische). Optioneel meteen versleuteld naar aparte opslag.
#   sudo /srv/railworld/scripts/backup.sh [--offsite]
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"; need_root
F="$RW_DIR/backups/manual-$(date -u +%Y%m%d-%H%M%S).dump"; db_dump "$F"
dc exec -T db pg_restore -l < "$F" >/dev/null && ok "back-up gecontroleerd: $F ($(du -h "$F" | cut -f1))" || die "back-up onleesbaar"
[ "${1:-}" = --offsite ] && "$HERE/backup-offsite.sh" "$F"; exit 0

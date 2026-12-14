#!/usr/bin/env bash
# Statusbestanden voor het beheerpaneel (de API heeft GEEN toegang tot Docker): containerstatus, schijf, recente logs.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
S="$RW_DIR/logs/status"; mkdir -p "$S"
dc ps -a --format json 2>/dev/null | (command -v jq >/dev/null && jq -s '[.[] | {service: .Service, state: .State, health: .Health, status: .Status}]' || cat) > "$S/containers.json.tmp" && mv "$S/containers.json.tmp" "$S/containers.json"
printf '{"database_mb":%s,"releases_mb":%s,"backups_mb":%s,"free_gb":%s,"at":"%s"}\n' "$(du -sm "$RW_DIR/database" | cut -f1)" "$(du -sm "$RW_DIR/releases" | cut -f1)" "$(du -sm "$RW_DIR/backups" | cut -f1)" "$(df -BG --output=avail "$RW_DIR" | tail -1 | tr -dc 0-9)" "$(date -u +%FT%TZ)" > "$S/storage.json"
for s in api web db backup; do dc logs --no-color --tail 400 "$s" > "$RW_DIR/logs/$s.log" 2>&1 || true; done

#!/usr/bin/env bash
# Overzicht: containers, gezondheid, geheugen/CPU per container, laatste back-up.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
log "release: $(basename "$(readlink -f "$RW_DIR/releases/current")")"; dc ps
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}' $(dc ps -q) 2>/dev/null || true
curl -fsS "http://127.0.0.1:$(envval API_PORT)/api/health" && echo; cat "$RW_DIR/logs/status/backup.json" 2>/dev/null || echo "nog geen back-up"

#!/bin/sh
# 10.0: alle echte dienstregelingen opnieuw importeren (reproduceerbaar). Feeds worden niet in de repo bewaard.
#   DE: https://download.gtfs.de/germany/fv_free/latest.zip en rv_free/latest.zip   BE: tools/import/irail_gtfs.py (iRail-API)
# Gebruik: sh tools/import/import_all100.sh <map-met-feeds> [<git-ref met de gegenereerde DE-regelingen>]
set -e; G=$1; REF=${2:-b78a18c}; cd "$(dirname "$0")/../.."
python3 - "$REF" <<'PY'
import json, subprocess, sys
for r in json.load(open('data/routes/index.json'))['routes']:
    p = 'data/timetables/%s.json' % r['id']; d = json.load(open(p))
    if any(x.get('cc') in ('DE', 'BE') for x in [d.get('source') or {}] + d.get('sources', [])[1:]):
        if (d.get('source') or {}).get('cc') == 'DE': subprocess.run(['git', 'checkout', sys.argv[1], '--', p], check=True)
        elif d.get('sources'):  # grensroute: oorspronkelijke bron behouden, BE-lijnen worden opnieuw toegevoegd
            o = d['sources'][0]; d['source'] = o; d.pop('sources'); d['lines'] = [l for l in d['lines'] if l.get('source') != 'irail']; json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
        else: subprocess.run(['git', 'checkout', sys.argv[1], '--', p], check=True)
PY
python3 tools/import/gtfs_import.py "$G/de_fv.zip" "$G/de_rv.zip" --cc DE --date 20270113 --tag gtfs-de --name "gtfs.de (DELFI e.V.)" --url https://gtfs.de/ --license "CC BY 4.0"
python3 tools/import/gtfs_import.py "$G/be_irail.zip" --cc BE --date 20270113 --tag irail --name "iRail (open data NMBS/SNCB)" --url https://api.irail.be/ --license "open data via iRail (voorwaarden vóór verkoop bevestigen)" --merge
python3 tools/import/local_stock100.py  # 10.0 RC: lokale producten nooit met hogesnelheidsmaterieel
node --import ./tests/three-loader.mjs tools/routegen/netplan100.mjs

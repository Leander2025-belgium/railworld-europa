#!/bin/bash
# Genereert alle 9.0-deel-2-routes (zie routes90b.py) met de juiste landenset per route. Gebruik: bash tools/routegen/gen90b.sh [id ...]
cd "$(dirname "$0")/../.."
ids="$@"; [ -z "$ids" ] && ids=$(node -e "console.log(require('./tools/routegen/routes.json').routes.filter(r=>r.v90b).map(r=>r.id).join(' '))")
for id in $ids; do cc=$(node -e "const r=require('./tools/routegen/routes.json').routes.find(r=>r.id=='$id');console.log(r.cc||r.country)")
  echo "== $id ($cc)"; RW_CC=$cc timeout 900 node tools/routegen/routegen.mjs $id 2>&1 | tail -40 | grep -E "km-kosten|lengte|MISLUKT|stations,"; done

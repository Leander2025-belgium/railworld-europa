#!/usr/bin/env bash
# 10.2 herhaalde geheugenvergelijking 10.1 ↔ 10.2 (identieke omstandigheden, zelfde script, zelfde machine).
# Hervatbaar: elke run schrijft een eigen JSON; bestaande resultaten worden overgeslagen (containerherstart → opnieuw starten).
# Gebruik: tools/bench/memab102.sh <map-10.1> <map-10.2> <uitvoermap> [herhalingen] [rij-seconden]
set -u
A="$1"; B="$2"; OUT="$3"; REPS="${4:-3}"; DRIVE="${5:-120}"; HERE="$(cd "$(dirname "$0")/../.." && pwd)"
mkdir -p "$OUT"
for rep in $(seq 1 "$REPS"); do for scen in kf_high ost_mobile; do for R in webgl2 webgpu; do for V in 101 102; do
  f="$OUT/${scen}_${R}_${V}_r${rep}.json"; [ -s "$f" ] && continue
  d="$A"; [ "$V" = 102 ] && d="$B"
  RENDERER=$R RIJ_S=$DRIVE timeout 1500 node "$HERE/tests/e2e/mem102.cjs" "$d" "$f.tmp" "$scen" 8477 > "$f.log" 2>&1 && mv "$f.tmp" "$f"
  echo "$(date -u +%H:%M:%S) $scen $R $V r$rep → $( [ -s "$f" ] && echo ok || echo FOUT)"
done; done; done; done
echo KLAAR

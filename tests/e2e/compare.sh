#!/bin/sh
# Maakt de vaste set vergelijkingsscreenshots (zelfde camerastandpunten voor elke versie).
# Gebruik: sh tests/e2e/compare.sh <uitvoermap>
OUT="${1:-docs/screenshots/current}"; mkdir -p "$OUT"; cd "$(dirname "$0")/../.."
export NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}"
P() { node tests/e2e/preview.cjs "$OUT/$1.png" "$2" | tail -1 | cut -c1-160; }
S() { node tests/e2e/smoke.cjs "$2" "$OUT" | tail -1 | cut -c1-160; }
P 02-oostende-brugge    'route=oostende-brussel&s=9000&lat=9&h=3.2&yaw=0.25&pitch=-0.02'
P 03-vegetatie          'route=oostende-brussel&s=16000&lat=-14&h=1.7&yaw=-0.9&pitch=0.02'
P 04-spoor              'route=oostende-brussel&s=12000&lat=4.4&h=1.6&yaw=0.12&pitch=-0.18'
P 05-bovenleiding       'route=hamburg-hannover&s=60000&lat=7&h=2&yaw=0.35&pitch=0.12'
P 07-trein-exterieur    'route=oostende-brussel&s=1700&lat=9&h=2.2&yaw=-0.6&pitch=-0.02&trains=nmbs_m6&toff=30'
P 11-bergen             'route=albula&s=60000&lat=60&h=25&yaw=0.3&pitch=-0.04'
P 12-tunnelportaal      'route=albula&s=73100&lat=0&h=4&yaw=0&pitch=0'
S 01-cabine             '{"route":"oostende-brussel","mode":"driver","trainId":"nmbs_am08","from":"oostende","dir":1,"profile":"medium","shots":[["01-cabine","null",3000]]}'
S 06-station            '{"route":"oostende-brussel","mode":"passenger","from":"brugge","profile":"medium","shots":[["06-station","null",3000]]}'
S 08-interieur          '{"route":"hamburg-hannover","mode":"conductor","trainId":"ice4","from":"hamburg-hbf","dir":1,"profile":"medium","shots":[["08-interieur","null",3000]]}'
S 09-nacht              '{"route":"oostende-brussel","mode":"driver","trainId":"nmbs_am08","from":"brugge","dir":1,"profile":"medium","time":79200,"shots":[["09-nacht","window.__game.setCam(\"chase\")",3000]]}'
S 10-regen              '{"route":"oostende-brussel","mode":"driver","trainId":"nmbs_am08","from":"brugge","dir":1,"profile":"medium","weather":"heavyRain","shots":[["10-regen","null",3000]]}'

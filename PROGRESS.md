# PROGRESS — RailWorld Europe 9.0 (9.0-tussenstand) (historisch)

> Historisch document van 9.0. Actuele status van 10.0.0-rc.1: `docs/STATUS-10.0.md`.

Hervatbaar voortgangsbestand. Elke stap noemt het commando waarmee hij opnieuw kan worden uitgevoerd.

## Afgerond in deze ronde
- [x] Spoorweggrafen GB, IT, ES, SE, PL, CZ, HU geïmporteerd (Overture/OSM) → `data/world/network/<cc>.json`; stations samengevoegd in `data/world/stations.json` (29.948).
- [x] 14 treintypes voor die landen (`node tools/trains90.mjs`) — varianten op bestaande vormfamilies (eigen livery/lengtes), **geen** unieke 3D-modellen. Modellen: `node --import ./tests/three-loader.mjs tools/trainmodels/build.mjs <ids>`.
- [x] Compatibiliteit (`src/core/compat.js`): stroomsysteem + treinbeveiliging voor de 7 nieuwe landen.
- [x] 45 routespecificaties (`python3 tools/routegen/routes90b.py`), genereren met `bash tools/routegen/gen90b.sh [ids]`.
- [x] Doorlopende reis Oostende → Frankfurt → München zonder hoofdmenu (`tests/e2e/xfer90.cjs`).
- [x] Streaming bij ~320 km/h (`tests/e2e/speed90.cjs`).
- [x] 105 routes in 9.0 deel 2 (routes90b.py, batches 1–10), waaronder 7 koppelroutes. Elke route is gecontroleerd op omwegen en knikken (kinkcheck: alle routes ok).
- [x] Landgebruik voor alle routes (`overture_corridor.py` + `landcover_raster.mjs`).
- [x] Overstapstations (241), reizen (11), dekking (`tools/coverage.mjs --md`), netwerkdelen (15).
- [x] Bereikbaarheidscontrole van alle stations (`SHARD=k/3 … tools/stationcheck.mjs --all`).
- [x] Documentatie, COMPLETION_REPORT.md en zips.

## Hervatten (als een stap opnieuw moet)
1. `bash tools/routegen/gen90b.sh <id>`, daarna `node --import ./tests/three-loader.mjs tools/routegen/kinkcheck.mjs <id>`.
2. `python3 tools/import/overture_corridor.py --routes <ids>`, daarna `node tools/import/landcover_raster.mjs <ids>`.
3. `git add -A`, daarna `node tools/routegen/connections.mjs`, `node tools/routegen/journeys.mjs`, `node tools/worldpacks/build.mjs` en `node tools/coverage.mjs --md`.
4. `npm test`.

## Niet haalbaar binnen deze omgeving (eerlijk)
Zie COMPLETION_REPORT.md: WebGPU-renderer, 150 unieke handgemodelleerde treinen, 60 unieke cabines, 100 handgebouwde stations,
gelicentieerde audio-opnames, echte GTFS-dienstregelingen, metingen op M4/Safari-hardware, live weer (Open-Meteo niet bereikbaar).

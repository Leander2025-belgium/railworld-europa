# PROGRESS — RailWorld Europe 9.0 (Complete Edition)

Hervatbaar voortgangsbestand. Elke stap noemt het commando waarmee hij opnieuw kan worden uitgevoerd.

## Afgerond in deze ronde
- [x] Spoorweggrafen GB, IT, ES, SE, PL, CZ, HU geïmporteerd (Overture/OSM) → `data/world/network/<cc>.json`; stations samengevoegd in `data/world/stations.json` (29.948).
- [x] 14 treintypes voor die landen (`node tools/trains90.mjs`) — varianten op bestaande vormfamilies (eigen livery/lengtes), **geen** unieke 3D-modellen. Modellen: `node --import ./tests/three-loader.mjs tools/trainmodels/build.mjs <ids>`.
- [x] Compatibiliteit (`src/core/compat.js`): stroomsysteem + treinbeveiliging voor de 7 nieuwe landen.
- [x] 45 routespecificaties (`python3 tools/routegen/routes90b.py`), genereren met `bash tools/routegen/gen90b.sh [ids]`.
- [x] Doorlopende reis Oostende → Frankfurt → München zonder hoofdmenu (`tests/e2e/xfer90.cjs`).
- [x] Streaming bij ~320 km/h (`tests/e2e/speed90.cjs`).

## Openstaand / hervatten
1. Routes controleren op omwegen (km vs. echte lengte) → zie log van `gen90b.sh`.
2. Landgebruik per nieuwe route: `python3 tools/import/overture_corridor.py --routes <ids>` en `node tools/import/landcover_raster.mjs <ids>`.
3. `node tools/routegen/connections.mjs`, `node tools/routegen/journeys.mjs`, `node tools/worldpacks/build.mjs` (na `git add`).
4. `npm test`, e2e-steekproef op een nieuwe route.
5. Documentatie + COMPLETION_REPORT.md bijwerken, zips bouwen.

## Niet haalbaar binnen deze omgeving (eerlijk)
Zie COMPLETION_REPORT.md: WebGPU-renderer, 150 unieke handgemodelleerde treinen, 60 unieke cabines, 100 handgebouwde stations,
gelicentieerde audio-opnames, echte GTFS-dienstregelingen, metingen op M4/Safari-hardware, live weer (Open-Meteo niet bereikbaar).

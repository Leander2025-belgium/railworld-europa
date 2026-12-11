# Ontwikkelen aan RailWorld Europe

Geen build-stap: het spel is pure ES-modules met een meegeleverde three.js (`vendor/`). Alles in deze repository is genoeg om het spel te spelen, te testen en te verpakken.

## Starten
- `npm start` (of `node server.mjs 8080`) en open http://localhost:8080/. Zonder Node: `python3 -m http.server 8080`.
- macOS-spelers: zie `INSTALL-macOS.md`.

## Tests
- Unittests: `npm test` (Node 22). Draaien ook automatisch op GitHub bij elke push (`.github/workflows/tests.yml`).
- E2E (Playwright + Chromium): `cd tests/e2e && node <script>.cjs <uitmap> …`, bv. `smoke.cjs`, `journey81.cjs`, `tunnel81.cjs`, `night90.cjs`, `sidings90.cjs`, `cabs.cjs`, `nav90.cjs`. Zie `TESTS.md`.
- Bereikbaarheid van alle stations: `node --import ./tests/three-loader.mjs tools/stationcheck.mjs --all` (shards met `SHARD=k/n`).

## Data opnieuw genereren
- Spoorgraaf, stations, routes: zie `package.json` (`import:*`, `build:*`) en `tools/import/`, `tools/routegen/`.
- Zijsporen: `node --import ./tests/three-loader.mjs tools/routegen/sidings.mjs`.
- Treinmodellen (GLB): `node --import ./tests/three-loader.mjs tools/trainmodels/build.mjs [trein-id]`; uniciteit: `node tools/trainmodels/uniq.mjs`.
- De ruwe OSM/Overture-corridorbestanden (`data/world/corridor/`, ±3 GB) zitten niet in git: ze zijn alleen nodig om de wereldpakketten in `data/world/lc/` opnieuw te bouwen en worden met `tools/import/overture_corridor.py` opnieuw opgehaald.

## Release
Actions → "Release: full ZIP" → Run workflow. Bouwt en verifieert `RAILWORLD-EUROPE-9.0-FULL.zip`, test het uitgepakte spel en publiceert het als Release.

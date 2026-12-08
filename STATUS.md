# STATUS – RailWorld Europe 7.2 (voor de volgende ontwikkelsessie)

## Voltooid in 7.0
- **Smooth Motion** (`src/core/motion.js`, `Game.frame` / `updateViews` / `updateCamera` in `src/gameplay/game.js`):
  - fysica op een vaste stap van 1/30 s met accumulator; per trein `_sPrev`;
  - weergave geïnterpoleerd met `renderS(sim, alpha)`, met een sprongbeveiliging van 80 m en bij een richtingswissel;
  - updatevolgorde: modus/invoer → wereld (floating origin) → treinen plaatsen → camera → rest → renderen;
  - wagenkanteling uit een verkantingsprofiel `cantAt` (gemiddeld over ±24 m, gecachet per 2 km). Vroeger: getrapte `radiusAt`;
  - geen allocaties meer per frame in de cabinecamera.
- **Cabinecamera**:
  - kunstmatige trilling, zijwaartse en verticale beweging en kanteling zijn elk instelbaar van 0 tot 100 %;
  - preset Stable (standaard) zet alles op 0. Realistic en Cinematic bestaan ook;
  - instelbare cameravloeiendheid voor muisbewegingen en een overgang van 0,35 s bij het wisselen van cameramodus;
  - instelbare camerahoogte en camera-afstand;
  - loopbeweging van de reiziger (`walkBob`) staat standaard uit.
- **Prestaties**:
  - profielen MacBook Air M4 Batterij (30 FPS), Gebalanceerd (60 FPS) en Kwaliteit, plus Mobiel (30 FPS, reizigers begrensd tot 40);
  - FPS-limiet 30, 45, 60, 90 of 120 handmatig instelbaar;
  - dynamische resolutie (×0,5–1) op basis van gemeten frametijd (`App.dynRes` in `src/main.js`, `Renderer.setResScale`).
- **Bedieningsbalk**:
  - nieuwe functierij: deuren, hoorn, licht, wissers, pantograaf, hoofdschakelaar, beveiliging, camera, kaart, hulp;
  - de toetsen komen uit `DRIVER_KEYS` (`src/ui/keyControls.js`), dezelfde tabel die `driver.js` gebruikt;
  - alles is klikbaar en geschikt voor aanraking; knopgrootte is instelbaar;
  - F1 toont een volledig bedieningsoverzicht.
- **Vertrekken**:
  - tractievergrendeling zolang de deuren open zijn;
  - het vak "Trein kan niet vertrekken" toont de redenen: deuren, rem, noodrem, pantograaf, hoofdschakelaar, rijrichting, beveiliging, rood sein.
- **Diagnose** (F3): frametijd p50/p95/max, CPU-tijd per frame, draw calls, driehoeken, chunks, treinen, reizigers, resolutieschaal en profiel. F4 exporteert dit als JSON.

## Voltooid in 7.0 – P1 (treinen en stations)
- **17 GLB-treinfamilies** (was 3), 51 modellen in `assets/trains/` (CC0, eigen geometrie):
  - nieuw: ICE 1, ICE 4, ICE T, KISS-type, FLIRT-type, Coradia-type, Desiro HC-type, Mireo-type, Talent 2-type, S-Bahn 423, IC (BR 101 + rijtuigen + stuurstand), NMBS HLE 18 + M6, EC (BR 193 + rijtuigen), ÖBB Railjet;
  - parametrisch ontwerp `tools/trainmodels/designs7.mjs`: maten, deuren, ruitrijen en strepen uit `carDef`, neusvorm per type (lang/stomp), locomotieven met kop aan beide zijden;
  - lichtere LOD-reeks (`LOD_LITE`, ±1 MB per rijtuig).
- **15 individuele stations** (was 3), `src/stations/landmarks7.js`: Antwerpen-Centraal, Brussel-Zuid, Gent-Sint-Pieters, Brugge, Leuven, Mechelen, Amsterdam Centraal, Rotterdam Centraal, Aachen Hbf, Luxembourg, Paris-Nord, Namur. Bouwstenen: hallen, luifeltypes (vlak, vlinder, golf, boog, paraplu), stationsgebouw (koepel, torens, uurwerk, beelden), puntdak.

## Voltooid in 7.1 – P1/P2
- **31 GLB-treinfamilies / 84 modellen** (`tools/trainmodels/designs7.mjs`, `build.mjs`; `node --import ./tests/three-loader.mjs tools/trainmodels/build.mjs [ids]`).
- **42 routes / 5.034,0 km**: 20 nieuwe specs met `v7: true` in `tools/routegen/routes.json`. Pijplijn per route: `routegen.mjs` → `tools/import/overture_corridor.py --routes` → `tools/import/landcover_raster.mjs` → `connections.mjs`, `journeys.mjs`, `mapdata.mjs`.
- **Weer op oppervlakken**: `src/weather/surfaceFx.js` (`applySurfaceFx`, `updateSurfaceFx`), toegepast in `game.js` (perron, asfalt, beton, terrein) en `osmFeatures.js` (landgebruik). `weatherType()` in `weather.js` vangt onbekende weernamen af.
- **Betreedbare winkels**: `StationView.shop()` in `src/stations/stations.js` (ruimte met vloer, botsvlakken, deur- en binnenpunt in `inter`); winkel in de westwand van de onderdoorgang.
- **Wegverkeer**: `carMesh` (6 types) en volggedrag in `updateCrossing` (`src/world/scenery.js`).

## Voltooid in 7.2 – P3
- **Uitdagingen en eigen scenario's**: `src/gameplay/scenarios.js` (`CHALLENGES`, `evaluateGoals`, `sanitizeScenario`, opslag, `exportJSON` / `importJSON`, `toStartCfg`, `randomService`). Het resultaat verschijnt via `scenarioResult` in `App.finishDrive`.
- **Schermen**: `src/ui/p3.js` (uitdagingen, scenario-editor, livrei-editor, willekeurige dienst). Menuknoppen en de `#p3Screen` staan in `index.html`.
- **Livreien**: `src/trains/liveries.js`. Toegepast in `loadData`. De sjabloonsleutel in `carTemplate` bevat de eigen kleuren; met een eigen livrei wordt geen GLB gebruikt.
- **Fotomodus**: `src/ui/photo.js` (filters, vignet, bijschrift, fotobalk) en `App.savePhoto` in `src/main.js`.

## Belangrijke gewijzigde modules
`src/core/motion.js` (nieuw), `src/gameplay/game.js`, `src/gameplay/driver.js`, `src/trains/view.js`, `src/ui/keyControls.js`, `src/ui/ui.js`, `src/ui/style.css`, `src/main.js`, `src/rendering/renderer.js`, `src/core/settings.js`, `src/passengers/player.js`, `src/passengers/crowd.js`, `tests/v7.test.mjs` (nieuw), `tests/e2e/motion.cjs` (nieuw).

## Teststatus
Zie `TESTS.md` (sectie 7.0).

## Openstaand (niet gedaan in 7.0)
- **P1/P2 uit de 7.0-opdracht:**
  - GLB-modellen voor de resterende procedurele treintypes (nu 31 families);
  - eigen cabines voor de nieuwe GLB-families (ze gebruiken de bestaande cabine-indeling per type);
  - echte geluidsopnames (geen geschikte licentie gevonden);
  - wegverkeer op het volledige OSM-wegennet (nu alleen bij overwegen);
  - WebGPU (zie `LIMITATIONS.md`).
- **Passagiersmodus:** lopen in een rijdende trein werkt in lokale treincoördinaten (bestaand). Liften en roltrappen zijn niet toegevoegd; winkels zijn sinds 7.1 betreedbaar.
- **Deuren:** linker- en rechterdeuren en de deurvrijgave bestonden al. Instaptreden en waarschuwingsgeluiden zijn niet uitgebreid.
- **Mobiel:** alleen getest met een smalle viewport in Chromium. Geen test op een echte iPhone of iPad of in Safari.

## Bekende problemen
- Tests draaien met SwiftShader (software-rendering, vaak < 5 FPS). Prestatiewinst op echte hardware is niet gemeten.
- De labels van de bedieningsbalk, het bedieningsoverzicht en de nieuwe camera-instellingen zijn alleen in het Nederlands.

## Werkwijze tests
- `npm test` draait alle Node-tests.
- E2E: `cd tests/e2e && NODE_PATH=/opt/node22/lib/node_modules node <test>.cjs <uitmap>`. Draai één browsertest tegelijk (SwiftShader is traag).

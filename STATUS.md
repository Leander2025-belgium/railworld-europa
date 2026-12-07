# STATUS – RailWorld Europe 7.0 (voor de volgende ontwikkelsessie)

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

## Belangrijke gewijzigde modules
`src/core/motion.js` (nieuw), `src/gameplay/game.js`, `src/gameplay/driver.js`, `src/trains/view.js`, `src/ui/keyControls.js`, `src/ui/ui.js`, `src/ui/style.css`, `src/main.js`, `src/rendering/renderer.js`, `src/core/settings.js`, `src/passengers/player.js`, `src/passengers/crowd.js`, `tests/v7.test.mjs` (nieuw), `tests/e2e/motion.cjs` (nieuw).

## Teststatus
Zie `TESTS.md` (sectie 7.0).

## Openstaand (niet gedaan in 7.0)
- **P1/P2 uit de 7.0-opdracht:**
  - GLB-modellen voor de overige 43 treintypes (nu 17 families);
  - eigen cabines voor de nieuwe GLB-families (ze gebruiken de bestaande cabine-indeling per type);
  - betreedbare winkels;
  - nieuwe routes (nog 22 routes / 2.605 km);
  - Alpenuitbreidingen (Bernina, Gotthard enz.);
  - echte geluidsopnames;
  - ander AI-wegverkeer;
  - weer met plassen en sneeuwophoping;
  - WebGPU.
- **Passagiersmodus:** lopen in een rijdende trein werkt in lokale treincoördinaten (bestaand). Liften, roltrappen en winkels zijn niet toegevoegd.
- **Deuren:** linker- en rechterdeuren en de deurvrijgave bestonden al. Instaptreden en waarschuwingsgeluiden zijn niet uitgebreid.
- **Mobiel:** alleen getest met een smalle viewport in Chromium. Geen test op een echte iPhone of iPad of in Safari.

## Bekende problemen
- Tests draaien met SwiftShader (software-rendering, vaak < 5 FPS). Prestatiewinst op echte hardware is niet gemeten.
- De labels van de bedieningsbalk, het bedieningsoverzicht en de nieuwe camera-instellingen zijn alleen in het Nederlands.

## Werkwijze tests
- `npm test` draait alle Node-tests.
- E2E: `cd tests/e2e && NODE_PATH=/opt/node22/lib/node_modules node <test>.cjs <uitmap>`. Draai één browsertest tegelijk (SwiftShader is traag).

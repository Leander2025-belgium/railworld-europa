# STATUS – RAILWORLD EUROPE 9.0 (historisch; tussenstand van 9.0)

> Dit is de historische tussenstand van 9.0. De actuele status van 10.0.0-rc.1, met wat volledig af is, wat gedeeltelijk af
> is en wat ontbreekt, staat in **`docs/STATUS-10.0.md`**.

Start: `python3 -m http.server 8080`. Tests: `npm test`, e2e in `tests/e2e/*90.cjs` (zie TESTS.md). Telling: `node tools/coverage.mjs --md`.

## Stand 9.0-tussenstand
| Grootheid | Waarde |
|---|---|
| Speelbare routes | 175 |
| Spoor-km | 26.151 |
| Unieke stations | 3.009 |
| Landen | 15 |
| Netwerkdelen | 15 (hoofdnet: 139 routes, 17.838 km, 12 landen) |
| Overstapstations | 241 |
| Treinen | 76 catalogustreinen, ±25 vormfamilies |

## Route toevoegen (pipeline)
1. Zet de specificatie in `tools/routegen/routes90b.py` (`spec(...)`), en voer daarna `python3 tools/routegen/routes90b.py` uit.
2. Genereer met `bash tools/routegen/gen90b.sh <id>`. Controleer daarbij:
   * het log op omwegen (km-kosten tegenover vogelvlucht; `segcheck.mjs` vergelijkt met de vrije kortste route);
   * de geometrie met `node --import ./tests/three-loader.mjs tools/routegen/kinkcheck.mjs <id>`.
3. Bij een omweg: zet de vias anders met `python3 tools/routegen/setvia.py <id> 'A|B' ['majors']` of gebruik een spoortussenpunt `{wp:[lon,lat]}`. Bij knikken: `keepLoops` / `noSmooth` in `via_overrides.json`.
4. Landgebruik: `python3 tools/import/overture_corridor.py --routes <ids>`, daarna `node tools/import/landcover_raster.mjs <ids>`.
5. Voer `git add` uit, daarna:
   * `node tools/routegen/connections.mjs`
   * `node tools/routegen/journeys.mjs`
   * `node tools/worldpacks/build.mjs`
   * `node tools/coverage.mjs --md`
   * `npm test`

## Volgende stappen (prioriteit)
1. Verbinden van de losse delen:
   * Polen: de grensbrug Frankfurt (Oder)–Słubice ontbreekt in de graaf. Herstel ze in de import of voeg het stuk handmatig toe uit OSM.
   * Groot-Brittannië: een route Euston ↔ King's Cross bestaat niet als spoorlijn. Een koppeling via Peterborough–Nuneaton of Doncaster–Manchester is wel mogelijk.
   * Parijs: de kopstations zijn in werkelijkheid niet met elkaar verbonden; een koppeling kan via de LGV Interconnexion (Marne-la-Vallée).
2. Een WebGPU-renderer, alleen met echte GPU-hardware om te testen.
3. Meting op een MacBook Air M4 en in Safari.
4. Echte GTFS-feeds (bijvoorbeeld NMBS, NS, DB, SBB) in plaats van patroondienstregelingen.

---

# Eerder: STATUS 9.0 deel 1

Start: `python3 -m http.server 8080`. Tests: `npm test`, e2e in `tests/e2e/*90.cjs` (zie TESTS.md).

## Voltooid in 9.0 (per fase)
| Fase | Taak | Modules |
|---|---|---|
| 1 Motor | auto-exposure, profiel Extreme Reality, geen rendering in een verborgen tabblad, test framerate-onafhankelijkheid | `src/rendering/eyeAdapt.js`, `src/core/settings.js`, `src/main.js`, `tests/p90.test.mjs` |
| 2 Netwerk | 28 nieuwe routes en landgebruik, omwegcontrole, uitsluiting van stedelijke tunnels | `tools/routegen/routes90.py`, `routes.json`, `src/world/network.js` |
| 3 Stations/voetgangers | navigatiedoelen, derdepersoonscamera, bereikbaarheidsrapport voor alle 70 routes | `src/gameplay/assist.js`, `src/passengers/player.js`, `tools/stationcheck.mjs` |
| 5 Weer | motregen, hagel, rijp; geografisch live weer | `src/weather/weather.js`, `src/weather/surfaceFx.js` |
| 7 Prestaties | wereldpakketten en offline spelen | `src/world/packs.js`, `sw.js`, `tools/worldpacks/build.mjs` |
| 8 QA/docs | Control Center 3.0, e2e-tests, documentatie | `tools/control/index.html`, `tests/e2e/*90.cjs` |

## Volgende stappen (prioriteit)
1. Meer routes met de bestaande pipeline: `tools/routegen/routes90.py` toont het patroon. Controleer altijd het routelog op omwegen (km-kosten tegenover vogelvlucht).
2. Nieuwe landen (IT, CZ, PL): `tools/import/overture_rail.py` en `build_network.py` per land. Vraagt veel schijf en tijd.
3. Een WebGPU-renderer, alleen met echte GPU-hardware om te testen.
4. Meting op een MacBook Air M4 en in Safari.

---

# Eerder: STATUS 8.1

Start: `python3 -m http.server 8080` in deze map, open `http://localhost:8080`. Tests: `npm test`. Bereikbaarheidsrapport: `node --import ./tests/three-loader.mjs tools/stationcheck.mjs --all`.

## Voltooid in 8.1
| Taak | Modules |
|---|---|
| Tunnels: geen wit scherm meer; donkere mist; vloeiende in- en uitrit; koplamp aan de neus, gedimd in de tunnel | `src/world/tunnelLight.js`, `src/gameplay/game.js` (`updateAtmosphere`, koplamp) |
| Centrale loop-engine voor stations: maaiveld, trapgaten (boven en onder trappen), zwevende blokken, ruimtelijke index | `src/stations/walk.js` (`finalizeWalk`, `nearFloors`, `nearBlocks`) |
| Onzichtbare muren weg: perronrandblokken, trapleuning, voetbrug en trap in Hamburg, binnengevel van kopstations | `src/stations/stations.js`, `src/stations/concourse.js` |
| Loopparameters centraal (`WALK`); optrekken/uitlopen; wandelsnelheid en sprint instelbaar | `src/passengers/player.js`, `src/core/settings.js`, `src/ui/ui.js` |
| Instappen vanaf het perron hersteld (interieurs aanmaken); alleen bij stilstand en open deur | `src/gameplay/passenger.js` (`boardAt`) |
| Treininterieurs: gangpad ≥ 0,62 m; dubbeldeksdoorgang en trapgat; oog onder het plafond; geen zetels in het toilet of de trap | `src/trains/interior.js`, `src/passengers/player.js` (`eyeWorld`) |
| Navigatie naar je perron (pijlen en HUD); bereikbaarheids- en wandelrapport van alle stations | `src/stations/nav.js`, `src/gameplay/assist.js`, `tools/stationcheck.mjs` |
| Knop Speler herstellen; ontwikkelaarsmodus voor botsingen | `src/gameplay/assist.js`, `index.html`, `src/ui/ui.js` |

## Teststatus 8.1
Zie TESTS.md, sectie 8.1. In het kort:
* `npm test`: 155/155 geslaagd;
* stations: 782/782 bereikbaar en belopen;
* e2e-reis Brugge → Oostkamp: 10/10 controles geslaagd;
* tunnels: Noord-Zuid en ICE geslaagd, Anderlecht niet afgerond;
* regressies lift en motion: geslaagd.

Safari is niet getest.

## Open voor 8.2
* Safari/WebKit en echte toestellen testen (M4-Mac, iPhone).
* NPC-reizigers volgen nog hun eigen knooppuntpaden (`crowd.js`), niet de nieuwe navigatie, en gebruiken geen liften.
* Een tunnel-e2e voor Oostende–Brussel met een kortere aanloop.

## Historie: status 8.0
## Voltooid per fase
### P0 – stabiliteit
| Taak | Modules |
|---|---|
| Geen haarspelden/sprongen in de geometrie; meetscript | `src/world/routeCore.js` (`_dropHairpins`), `tools/geomcheck.mjs` |
| Externe camera's geïnterpoleerd en gedempt (volg/zij/drone) | `src/gameplay/game.js` (`updateCamera`) |
| Pijltjestoetsen ongewijzigd; toetsen los bij focusverlies/tabwissel | `src/core/input.js` (`releaseAll`) |
| M4-profielen + adaptieve kwaliteit L0–L3 met hysterese; 10 fps bij pauze/verborgen | `src/core/settings.js` (`ADAPT`), `src/main.js` (`dynRes`, lus) |
| Mobiel/iPad: pinch, sleep-kijken, joystick-reset, compacte HUD, draaihint | `src/core/input.js`, `src/ui/ui.js`, `src/ui/style.css`, `index.html` |
### P1 – immersief
| Taak | Modules |
|---|---|
| 9 cabinevarianten (15 cabines in totaal) | `src/trains/cabVariants.js`, `src/trains/cab.js` |
| Extra detail op alle 84 GLB-modellen (31 families) | `tools/trainmodels/car.mjs` (`addDetails`), `assets/trains/` |
| Interieurs: 1e klas, restaurant/bistro, slaaprijtuig | `src/trains/interior.js` |
| Slapen in de nachttrein (tijd versnellen tot de volgende halte) | `src/gameplay/passenger.js` |
| Grand Station: Antwerpen-C, Frankfurt Hbf, Oostende, Luik-Guillemins (eindpunt) | `src/stations/concourse.js`, `src/stations/stations.js` |
| Liften, roltrappen, trappen | `src/stations/vertical.js`, `src/passengers/player.js` |
| Winkels met openingsuren, lokale munt, portemonnee | `src/gameplay/shops.js`, `src/ui/ui.js` (`shop`) |
| Alpen: weiden, rots, puin, sneeuw- en boomgrens | `src/world/terrainCore.js`, `src/world/vegetation.js` |
### P2 – wereld
| Taak | Modules |
|---|---|
| Vrije internationale reisplanner (tot 5 delen, aansluitingscontrole) | `src/gameplay/planner.js`, `src/ui/p3.js` (`journeyPlanner`) |
| Netwerk | ongewijzigd: 42 routes, ≈ 5.034 km (doel 10.000 km/70 routes niet gehaald) |
### P3 – extra's
| Taak | Modules |
|---|---|
| Eigen livreien op GLB-modellen (vertexkleuren herkleuren) | `src/trains/glbTrains.js` (`liveryModelFor`), `src/trains/builder.js` |
| Fotomodus: scherptediepte, 14–200 mm, camerapad, PNG tot 3×, balk verbergen | `src/ui/photo.js`, `src/rendering/renderer.js` (`setDof`), `src/main.js` (`savePhoto`) |
| Museum-showroom (hal, sfeer, GLB, livrei-voorbeeld, PNG) | `src/ui/museum.js`, `src/ui/ui.js` |
| Loopbaan-opdrachten (3 per dag) | `src/gameplay/contracts.js`, `src/ui/ui.js` (`career`), `src/main.js` (`finishDrive`) |
| 4 nieuwe uitdagingen | `src/gameplay/scenarios.js` |

## Minimale acceptatie
| # | Eis | Stand |
|---|---|---|
| 1 | Geen bewegingsregressie | e2e `motion.cjs` geslaagd (Stable: camLocalSd 0, stepRatio 1, 0 stilstaande frames) |
| 2 | Betere prestaties/geheugen | adaptieve trappen + pauze-begrenzing; geen nieuwe meting op echte hardware |
| 3 | ≥ 5 verbeterde treinfamilies | alle 31 GLB-families kregen extra detail |
| 4 | ≥ 5 vernieuwde cabines | 9 varianten |
| 5 | ≥ 3 vernieuwde interieurs | 1e klas, restaurant/bistro, slaaprijtuig |
| 6 | ≥ 3 gedetailleerde stations | 4 Grand Stations |
| 7 | Verticale verplaatsing in een station met meerdere niveaus | lift + roltrappen (unit + e2e) |
| 8 | Eigen livreien op GLB | ja (unit-test op het echte ICE 3-GLB) |
| 9 | Betere bergen | ja (Alpen-kleuring, sneeuw- en boomgrens) |
| 10 | Alle routes en modi behouden | ja (42 routes, alle modi; bestaande tests groen) |

## Teststatus
Uitgevoerd op 8 december 2026 in een Linux-container (Node 22, Chromium met SwiftShader-softwarerendering; ~1–2 fps). Niet getest op echte GPU's, macOS, iPad of telefoons.

| Test | Resultaat |
|---|---|
| `npm test` (unit/integratie) | **146/146 geslaagd** (o.a. nieuw `tests/p80.test.mjs`: geometrie alle routes, adaptieve trappen, toetsen loslaten, GLB-livrei, lift/roltrap, winkels, Grand Station, bergen, planner, fotomodus, opdrachten, kopstations op echte routes) |
| e2e `motion.cjs` (Stable + Realistic) | geslaagd – Stable: camLocalSd 0, stepRatio 1, 0 stilstaande frames |
| e2e `chase.cjs` (volg/zij/drone × 60 fps/30 fps/variabel) | **9/9 geslaagd** – max. schok 0,0011 m, rol 0° (screenshot: time-out onder SwiftShader) |
| e2e `keyboard.cjs` (pijltjestoetsen per trein) | **14/14 geteste treinen geslaagd**; de overige 46 niet uitgevoerd (tijdslimiet 900 s) – geen fout, niet getest |
| e2e `cabs.cjs` (5 nieuwe cabinevarianten) | **5/5 geslaagd** (GLB + variant geladen, schermen, bedieningselementen) |
| e2e `lift.cjs` (Brugge) | geslaagd – lift roepen/instappen/rijden/uitstappen; roltrap onderdoorgang → perron |
| e2e `grandstation.cjs` (Antwerpen-C, Frankfurt Hbf) | **2/2 geslaagd** – roltrap naar galerij (1,46 → 5,36 m), winkelvenster; criterium gecorrigeerd (perronroltrappen tellen mee) en herberekend op dezelfde meetdata |
| e2e `p3photo.cjs` (museum + fotomodus) | geslaagd – museumhal/GLB/sfeer/livrei, scherptediepte, 50 mm, camerapad, 2×-PNG (675×420 uit 337×210), herstel bij verlaten |

Door de e2e-tests gevonden en opgelost: onderdoorgangswand blokkeerde trap en roltrap (al aanwezig in 7.x); showroom-canvas was onzichtbaar in de collectie (al aanwezig in 7.x); Grand Station werd niet gebouwd op echte routes (uitloopspoor); ontbrekende vertaling `msg.start.free`.

Resultaten en screenshots: `docs/tests-8.0/p0`, `p1`, `p3`.

## Open taken
* Netwerk uitbreiden naar 10.000 km / 70 routes met echte OSM/DEM-data (routegenerator `tools/routegen`).
* Cabines: nog 5 varianten om 20 te halen; meer knop-voor-knop-detail.
* NPC-reizigers laten liften en roltrappen gebruiken.
* Toetsenbord-e2e over alle 60 treinen (nu 14 binnen de tijdslimiet van 900 s).
* Prestatiemeting op een echte M4 en iPad.

## Bekende problemen
* Krappe bogen uit de brondata: Bernina (R ≈ 26 m), Gouvy – Luik bij Angleur (R ≈ 45 m).
* Scherptediepte gebruikt een eenvoudigere pijplijn (geen GTAO/bloom) zolang ze aan staat.
* Zie `LIMITATIONS.md` voor de volledige lijst.

## Volgende prioriteit
1. Echte routes toevoegen (P2-doel km/routes).
2. Prestatiemeting op doelhardware; trappen afstellen.
3. Meer cabinevarianten en NPC-gebruik van verticaal transport.

## Historie: status 7.2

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

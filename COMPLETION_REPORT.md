# COMPLETION REPORT — RAILWORLD EUROPE 9.0 — BEYOND REALITY (tussenstand; nog niet "Complete Edition") (historisch)

> Historisch document van 9.0. Actuele status van 10.0.0-rc.1: `docs/STATUS-10.0.md`.

Dit rapport legt elk punt van de opdracht "9.0 — Final Completion — No Compromise" naast wat er echt is opgeleverd.

**Legenda**
* ✅ **voltooid**: gebouwd, en getest of gemeten.
* ⚠ **gedeeltelijk**: een deel werkt; wat ontbreekt staat in de kolom "Beperkingen".
* ❌ **niet voltooid**.
* ❓ **niet gemeten**: er is geen hardware om te meten, dus er is geen claim.

**Testomgeving:** Linux-container, Node 22, Chromium met SwiftShader (software-rendering). Er is geen echte GPU, geen macOS/M4 en geen Safari. Prestatiecijfers gelden alleen voor die omgeving.

**Telling:** gemeten met `node tools/coverage.mjs`. Alleen speelbare routes tellen: gegenereerd, met dienstregeling en standaardtrein. Stations zijn uniek geteld op Wikidata, UIC of naam + land. Treinvarianten tellen niet als unieke vorm.

## Samenvatting van de releasedoelen (§2)
| Doel | Opgeleverd | Status |
|---|---|---|
| ≥ 25.000 km speelbaar spoor | 26.151 km | ✅ |
| ≥ 150 unieke speelbare routes | 175 | ✅ |
| ≥ 3.000 bereikbare stations | 3.010 unieke stations op routes; bereikbaarheid: 3.332/3.332 station-route-combinaties gelopen en ok (175 routes, 0 fouten, `docs/tests-9.0/stationcheck_90e.json`) | ✅ |
| 15 landen | 15 (BE NL DE FR LU CH AT GB IT ES DK SE PL CZ HU) | ✅ |
| 100 individueel nagebouwde stations | 150 stations met een eigen reconstructie (hal, kappen, gebouw, echte perronsporen voor 50 grote stations) uit parametrische bouwstenen; geloofwaardig, niet maatvast uit bouwtekeningen | ⚠ |
| 150 unieke treintypes | 196 speelbare treintypes; **156 verschillende kopvormen** gemeten met `tools/trainmodels/uniq.mjs` (zelfde echte type of identieke vorminvoer telt één keer). Parametrische benaderingen van de echte vorm, niet maatvast | ✅ (met voorbehoud: benaderingen) |
| 60 unieke stuurcabines | **185 fysiek verschillende cabines** (conservatieve meting); indeling per trein afgeleid uit echte kenmerken (beveiligingssystemen, bouwjaar, tractie, land), interactieve plafondschakelaars; niet knop-voor-knop nagebouwd | ✅ (met voorbehoud) |
| Betreedbare interieurs | ja, sinds 8.x (1e/2e klas, restaurant, bistro, dubbeldeks, slaap/lig) | ⚠ |
| Realistische infrastructuur | zoals 8.x + 22.795 echte zij- en emplacementsporen (6.076 km, OSM) als decor | ⚠ |
| Moderne grafische engine | WebGL2 + PBR; geen WebGPU | ⚠ |
| Dynamisch en geografisch live weer | gebouwd; API niet bereikbaar in de testomgeving | ⚠ |
| Verbonden Europese open wereld | hoofdnet van 139 routes / 17.838 km / 12 landen; 15 netwerkdelen in totaal | ⚠ |
| Realistische dienstregelingen | volgens het patroon van het echte aanbod; geen GTFS | ⚠ |
| Uitgebreide reizigersmodus | ja (8.x + navigatie in 9.0) | ⚠ |
| Realistische audio | synthetisch; geen opnames | ❌ |
| Prestatieoptimalisatie | streaming bij 316 km/h gemeten (SwiftShader) | ⚠ |

## Per hoofdstuk
| § | Onderdeel | Status | Bewijs | Tests | Beperkingen |
|---|---|---|---|---|---|
| 1 | Analyse van de huidige game | ✅ | `STATUS.md`, `LIMITATIONS.md` (8.x- en 9.0-stand) | — | — |
| 3 | WebGPU met WebGL2-terugval | ❌ | `src/rendering/` is alleen WebGL2 (three.js r160) | — | Een WebGPU-pad vraagt een nieuwe renderer en eigen shaders voor alle materialen. Zonder GPU kan dat niet getest worden. |
| 3 | PBR, AO (GTAO), HDR/ACES, schaduwen, bloom, anti-aliasing, reflecties (PMREM) | ✅ (bestond) | `src/rendering/`, `FEATURES.md` | `npm test` (rendering-smoke), e2e-screenshots | De materialen zijn procedureel; er zijn geen fototexturen. |
| 3 | Automatische oogaanpassing | ✅ | `src/rendering/eyeAdapt.js` | `tests/e2e/tunnel81.cjs` (helderheid inrit/tunnel/uitrit) | — |
| 3 | 2K/4K/8K-texturen, normal/roughness/metallic maps, volumetrische mist en wolken, atmosferische verstrooiing, zonnestralen, contactschaduwen, bewegende vegetatie | ❌ | — | — | Niet gebouwd. Er is geen bronmateriaal met geschikte licentie. |
| 3 | Natte oppervlakken, nachtverlichting | ⚠ | `src/weather/surfaceFx.js`, `src/world/osmFeatures.js` | `tests/e2e/night90.cjs` | 9.0: verlichte ramen van de echte OSM-gebouwen en straatverlichting langs echte straten (lichtvlekken, geen echte lichtbronnen). Natte oppervlakken blijven eenvoudig. |
| 4 | Echte geografie: OSM/Overture, DEM, landgebruik, gebouwen gebruikt bij het renderen | ✅ | `data/world/lc/`, `src/world/osmFeatures.js`, `src/world/buildings.js` | p90-landgebruiktest per route; e2e `routes90.cjs` (landgebruik geladen) | Gebouwen: echte contouren en hoogtes waar OSM ze heeft; gevels zijn procedureel. Geen luchtfoto's en geen GTFS. |
| 4 | Onderscheid bos, landbouw, wonen, industrie, centrum, haven, water, park, spoorterrein | ✅ | `tools/import/landcover_raster.mjs` (klassen in de rasterstatistiek) | landgebruiktests | Stranden, luchthavens en bergen zijn alleen grof onderscheiden. |
| 5 | ≥ 25.000 km, 15 landen | ✅ | `WORLD_COVERAGE.md`, `docs/coverage.json` | p80-geometrie (geen knikken of keerlussen) op alle routes | 50.000 km niet gehaald. Spanje: alleen normaalspoor-LAV. |
| 5 | Verbonden net met internationale overgangen | ⚠ | `docs/network_components.json`, 241 overstapstations (`data/routes/connections.json`) | `tests/e2e/xfer90.cjs`: Oostende → München zonder hoofdmenu | 15 netwerkdelen. Los: Polen (grensbrug ontbreekt in de graaf), Spanje, Groot-Brittannië (twee hoofdlijnen met elk een eigen Londens kopstation), Parijse kopstations, enkele Hongaarse lijnen. |
| 6 | (9.0: + wisselgeometrie, 22.795 echte zijsporen) Wissels, wisselzones, seinen, bovenleiding, km-palen, snelheidsborden, overwegen, bruggen, viaducten, tunnels, geluidsschermen | ⚠ (bestond) | `src/railway/`, `src/signalling/` | `npm test` (interlocking, infra) | Geen uitbreiding in 9.0. Seinen zijn niet landspecifiek; alle routes gebruiken Ks-seinen. Er zijn geen depots of goederenstations als aparte objecten. |
| 6 | Geen onrealistische bochten of ontbrekende stukken | ✅ op de routegeometrie | `tools/routegen/kinkcheck.mjs`, lus/Z-opruiming in routegen | p80 op alle 175 routes | Twee echte krappe bogen uit de brondata blijven (zie LIMITATIONS 8.0). |
| 7 | 100 individueel nagebouwde grote stations | ❌ | Landmarkstations: `src/stations/landmarks.js`, `src/stations/concourse.js` | — | Er zijn geen bouwtekeningen of open 3D-data van stations met geschikte licentie. Stations worden procedureel gebouwd uit OSM-perrons en de spoorligging. |
| 8 | P0: plein → hal → onderdoorgang → trap/lift → perron → trein → zitplaats, en terug | ✅ | `src/passengers/player.js`, `src/stations/` | `tests/e2e/journey81.cjs` (10/10, echte beweging, geen teleport); `tools/stationcheck.mjs --all`: 3.332/3.332 station-route-combinaties gelopen en ok (175 routes, 0 fouten, `docs/tests-9.0/stationcheck_90e.json`) | Instappen gebeurt met een vloeiende overgang van 0,5 s; de perronspleet wordt niet gesimuleerd. |
| 8 | Navigatie naar perron, uitgang, winkel, automaat; derdepersoonscamera; sprinten | ✅ | `src/gameplay/assist.js`, `src/gameplay/game.js` | `tests/e2e/nav90.cjs` (7/7), `tests/e2e/tp90.cjs` | Navigatie naar een specifieke trein gaat via het perron van die trein. |
| 9 | 150 unieke treintypes | ✅ 156 kopvormen | 196 in `data/trains.json`, vorm per trein (`shape`), `tools/trainmodels/designs7.mjs`, `tools/trainmodels/catalog90.py` | `tests/p90b.test.mjs` (≥150 unieke kopvormen, paren die niet mogen samenvallen), `tests/p1.test.mjs` | Gemeten op het kopprofiel (eerste 4,5 m, breedte en hoogte, tolerantie 6 cm). Hetzelfde echte type met andere livery telt één keer. Vormen zijn parametrische benaderingen; BB 7200 (nez cassé) en S-130 (pato) zijn ruw. |
| 10 | 60 unieke stuurcabines | ✅ 185 | `src/trains/cabVariants.js` (`deriveCab`, `cabSignature`) | `tests/p90b.test.mjs` (≥60 unieke, elke trein ≥1 console en ≥4 schakelaars), `tests/e2e/cabs.cjs` | Indelingen zijn afgeleid (schermen, meters, lessenaar, schakelaars), niet knop-voor-knop nagebouwd. |
| 11 | Interieurs (restaurant, slaap, toiletten, dubbeldeks) | ⚠ (bestond) | `src/trains/interior.js` | `journey81.cjs` (bovendek) | Geen nieuwe interieurs voor de nieuwe treintypes; die gebruiken de interieurs van hun vormfamilie. |
| 12 | Weer: 9+ types, motregen, hagel, rijp, adhesie-effect | ✅ | `src/weather/weather.js` | `npm test` (weer/adhesie) | — |
| 12 | Live geografisch weer (Open-Meteo) | ⚠ | `src/gameplay/game.js` | Alleen de WMO-mapping en de offline-terugval zijn getest | De API is niet bereikbaar vanuit de testomgeving. Een echte API-respons is niet getest. |
| 13 | Treinfysica per trein, framerate-onafhankelijk | ✅ | `src/physics/trainPhysics.js`, `data/trains.json` (`phys` per trein) | p90 (framerate-onafhankelijkheid) | De waarden zijn afgeronde openbare kengetallen. |
| 14 | Living Europe: wegverkeer, trams, reizigers | ⚠ (bestond) | `src/traffic/`, `src/passengers/` | e2e (verkeer op de route) | Geen schepen, vliegtuigen of dieren. |
| 15 | Echte (GTFS-)dienstregelingen | ❌ | `data/timetables/` is gegenereerd volgens het patroon van het echte aanbod (IC, RE, S, goederen) | `npm test` (dienstregeling) | Er zijn geen GTFS-feeds geïmporteerd. Vertraging, storingen en uitval bestaan (`src/traffic/events.js`). |
| 16 | Reizigersmodus: plannen, tickets, vertrekborden, instappen, zitplaats, eten, slapen, overstappen, uitstappen | ✅ (8.x + 9.0) | `src/gameplay/passenger.js`, `planner.js`, `shops.js` | `journey81.cjs`, `xfer90.cjs` | De reisplanner zoekt alleen over routes die elkaar in een gedeeld station raken. Er is geen echte stad om te verkennen buiten de stationsomgeving. |
| 17 | Audio-engine met gelicentieerde opnames | ❌ | `src/audio/audio.js` is synthetisch (Web Audio, 3D/HRTF, Doppler) | — | Er zijn geen opnames met geschikte licentie beschikbaar. |
| 18 | Streaming bij 300–350 km/h | ✅ (SwiftShader) | `PERFORMANCE.md` | `tests/e2e/speed90.cjs`: 316 km/h, 97 % chunks klaar, heap 235 → 214 MB (piek 295) | Gemeten in software-rendering, niet op echte hardware. |
| 18 | KTX2/Draco/meshopt | ❌ | — | — | Niet toegevoegd. Streaming, LOD, pooling en workers bestonden al. |
| 19 | MacBook Air M4-profielen | ⚠ profielen bestaan (Battery Saver … Extreme Reality) | `src/core/settings.js` | — | ❓ **Niet gemeten**: er is geen M4 en geen Safari. Er wordt geen FPS geclaimd. |
| 20 | Tunnels en donkere omgevingen | ✅ | `src/rendering/eyeAdapt.js`, `src/world/structures.js` | `tunnel81.cjs` (niet wit, niet zwart), `tests/p90b.test.mjs` | 9.0: getextureerde tunnelwand, dienstpaden, nissen, lichtgloed. |
| 21 | Wereldpakketten per land, voortgang, pauzeren/hervatten, SHA-256, offline | ✅ | `src/world/packs.js`, `sw.js`, `data/packs/manifest.json` (een pakket per land, voor alle 15 landen) | `tests/e2e/packs90.cjs` | Er zijn geen Ultra HD-textuur- of audiopakketten: daarvoor is er geen bronmateriaal. Geen OPFS; de cache gebruikt de Cache API. |
| 22 | Control Center 3.0: gemeten FPS, frametijd, draw calls, chunks, geheugen, dekking, datakwaliteit | ✅ | `tools/control/index.html` | `tests/e2e/cc90.cjs` | — |
| 22 | Editors (route, station, netwerk, assets, dienstregeling) | ❌ | — | — | Routes worden bewerkt in `tools/routegen/routes.json`. Er is een scenario-editor in het spel (bestond). |
| 23 | Premium-interface, Europakaart, routekeuze | ⚠ (bestond) | `src/ui/` | e2e-screenshots | De kaart en de routekeuze tonen alle 175 routes. Er is geen nieuw ontwerp in 9.0. |
| 24 | Alle bestaande speelmodi behouden | ✅ | `index.html`, `src/main.js` | `npm test`, e2e-regressies (journey81, assist81, tunnel81) | Er is niets verwijderd. |
| 25 | `npm test` met p90; langeduurtests; automatische screenshots | ✅ | `tests/*.test.mjs`, `tests/e2e/*.cjs`, `docs/tests-9.0/` | `npm test`: 294/294 geslaagd, 0 mislukt (2026-12-10) | E2E draait in SwiftShader (1–3 fps). |
| 26 | Fasering met voortgangsbestand | ✅ | `PROGRESS.md` | — | — |
| 27 | Geen schijnverbeteringen | ✅ | Varianten apart geteld; gedropte routes niet meegeteld; geen verzonnen meetwaarden | — | — |
| 28 | Oplevering en documentatie | ✅ | README, CHANGELOG, FEATURES, STATUS, LIMITATIONS, TESTS, LICENSES, PERFORMANCE, WORLD_COVERAGE, COMPLETION_REPORT | — | — |

## Eindoordeel
Deze editie haalt de **kwantitatieve netwerkdoelen**: 175 routes, 26.151 km, 3.010 unieke stations en 15 landen. Alle routes komen uit echte data en zijn op geometrie getest.

Ze haalt de **content- en engine-doelen niet**:
* WebGPU, 4K/8K-texturen en volumetrische effecten;
* 100 maatvast nagebouwde stations (wel 150 parametrische reconstructies);
* gelicentieerde audio, GTFS en editors;
* hardware-metingen op M4 en Safari.

Het net is niet volledig samenhangend: er zijn 15 netwerkdelen. Deze update is dus **niet** in alle opzichten "volledig afgewerkt". De naam "Complete Edition" wordt pas gebruikt als alle doelen echt gehaald en gecontroleerd zijn. De ontwikkeling gaat verder met kwaliteit en realisme (zie PROGRESS.md, fase 3 en later).

# Architectuur – RailWorld Europe 4.0 (bouwt voort op 3.0 en Treinsimulator Deutschland 2.0)

Geen bundler: native ES-modules + importmap (`three` → `vendor/three/three.module.js`).
Start altijd via een lokale webserver (zie README), omdat browsers ES-modules/JSON niet via `file://` laden.

## Coördinaten
* Wereld: x = oost, z = zuid, y = omhoog (meter). Projectie: equirectangulair rond `refLat/refLon` van de route.
* `s` = booglengte langs de route (0 = Hamburg Hbf, L = Hannover Hbf).
* `frame(s)` geeft positie, raaklijn (tx,tz) en hoogte; `lat` = laterale afstand in "side"-eenheden (side = rechts van +s).
* Richting `dir = +1` rijdt Hamburg → Hannover (rechts rijden: hoofdspoor lat = +2.25), `dir = -1` terug (lat = -2.25).
* Floating origin: render-positie = wereldpositie − `ORIGIN` (`src/world/origin.js`).

## Lagen
| Map | Inhoud | Puur (zonder three, testbaar in Node)? |
|---|---|---|
| `src/core` | util/rng/noise, eventbus, i18n, instellingen, invoer (toetsenbord/gamepad/touch) | grotendeels |
| `src/world` | routegeometrie (`routeCore`), terrein (`terrainCore` + worker), chunk-streaming, vegetatie, gebouwen | routeCore/terrainCore ja |
| `src/railway` | infrastructuur (stationssporen, wissels, blokken), sporen/bovenleiding-meshes | `infra.js` ja |
| `src/signalling` | interlocking (rijwegen, bezetting, Ks-seinbeelden), PZB 90, LZB, SIFA | ja |
| `src/physics` | treindynamica (tractie, adhesie, P/G-remmen, ED-rem, helling, boog), stoomketel | ja |
| `src/traffic` | dienstregeling-generator, AI-treinen, automatische treindienstleiding, verstoringen | ja |
| `src/trains` | catalogus, procedurele modellen per familie, interieurs, interactieve cabines | nee |
| `src/stations` | stationskit + unieke stations, loopgebieden (colliders) | nee |
| `src/passengers` | mensen (instanced), AI-reizigers, speler-loopcontroller | nee |
| `src/weather` | weer, seizoenen, zonnestand | deels |
| `src/audio` | WebAudio-synthese, ruimtelijk geluid, omroep | nee |
| `src/gameplay` | sessie + modi (machinist, passagier, conducteur, treindienstleider), carrière, tutorials | deels |
| `src/ui` | menu, HUD, smartphone, dispatcher-scherm, diagnose | nee |
| `src/save` | opslag (slots, autosave, migratie) | ja |
| `src/net` | multiplayer-voorbereiding (snapshot-protocol, loopback) | ja |

Alle content (treinen, route, dienstregeling, carrière, vertalingen) staat in `data/`.


## v3: echte-wereldpijplijn
```
Overture Maps (S3, GeoParquet; OSM-afgeleid)
  ├─ tools/import/overture_rail.py      → raw_rail.ndjson      (segmenten, klasse, tunnel/brug-intervallen, connectors)
  └─ tools/import/overture_stations.py  → raw_stations.ndjson, borders.json
tools/import/build_network.py           → data/world/network/<LAND>.json, stations.json, overview.json, borders.json, stats.json
tools/routegen/routegen.mjs (+ dem.mjs) → data/routes/<id>.json, data/timetables/<id>.json, data/routes/index.json
tools/routegen/mapdata.mjs              → data/world/map.json (Europakaart)
```

* **Netwerkgraaf** (`src/world/network.js`):
  * Randen zijn ketens tussen OSM-verbindingspunten. Geometrie is delta-gecodeerd in stappen van 1e-5°.
  * Routering is een randgebaseerde Dijkstra (toestand = rand + rijrichting) met een maximale afbuighoek. Treinen keren dus niet op een wissel.
  * Meerdere start- en doelkandidaten per station zijn mogelijk.
* **Route-JSON v3**: het v2-schema plus:
  * `exact: true`;
  * `gauge`;
  * `tunnels[]` / `bridges[]` met `sa`/`sb` (s-hints) en `name`;
  * `countries[]` met `s`;
  * `dem` (1 km-tegels met 21×21 Int16-punten, base64, plus een ver raster van 400 m);
  * `provenance`.
* **Exacte modus** (`routeCore.js`):
  * Waypoints om de 40 m zijn controlepunten. De hartlijn wordt op 1 m bemonsterd.
  * `s` van stations en kunstwerken wordt monotoon toegekend met een zoekvenster, zodat spiralen niet verkeerd gemapt worden.
* **Terrein** (`terrainCore.js`):
  * `natural()` = DEM (bilineair) + fijne ruis < 1 m.
  * In tunnels blijft het terrein liggen, met minstens ~8,5 m dekking.
  * Onder bruggen wordt het terrein verlaagd tot ten minste 4 m onder het dek.
* **Kunstwerken** (`structures.js`):
  * Tunnel: buis per chunk, portalen en verlichting.
  * Brug: type uit lengte, hoogte, land en stationsligging.
* **Beveiliging per land**: `route.countryAt(s)` → `atpFor()` → PZB/LZB (DE/AT) of `NationalATP` (TBL1+, ATB-EG, ETCS, ATC, ZSI 127, ZUB, KVB).
* **Server** (`server.mjs`): statische bestanden, Control Center, `/api/status`, `/api/regions` en `/api/jobs`. `handle()` is geëxporteerd voor tests.

## v4: landgebruik, OSM-objecten, vegetatie, cabine
* **Importpijplijn**:
  1. `tools/import/overture_corridor.py` leest de Overture-Parquetbestanden met HTTP-range-reads en filtert op een corridor rond elk tracé. Het resultaat komt in `data/world/corridor/<id>.json` (ruwe data, niet meegeleverd).
  2. `tools/import/landcover_raster.mjs` projecteert de data met `route.project` en rasteriseert ze per wereldtegel van 512 m in cellen van 8 m. Per cel bewaart het een klassebyte (`LC` in `src/world/landcover.js`) en een perceelvariant.
  3. Gebouwen, wegen en waterlijnen worden per tegel bewaard in `*.feat.gz`.
* **Runtime**:
  - `World` laadt `lc.gz` en `feat.gz` asynchroon en ontpakt ze met `DecompressionStream`.
  - Het raster gaat naar de terreinworker (`TerrainCore(route, stations, lcBuf)`). Die gebruikt het voor de vertexkleur, de waterverlaging en de bosdichtheid.
  - Per chunk maakt `landTexture` een `DataTexture`:
    - de RGB bevat de kleur van het perceel;
    - de alfa bevat `materiaal*32 + variant`, waarbij materiaal 1 gras is, 2 grond/verharding, 3 water en 4 akkerrijen met een hoek;
    - `landMaterial` mengt die textuur in de terreinshader (`texelFetch`, scherpe perceelgrenzen).
  - `buildOsmChunk` wijst elk object toe aan de chunk met het dichtstbijzijnde `s` van zijn zwaartepunt. Het extrudeert gebouwen, legt wegen en water als linten op het terrein en slaat de spoorcorridor over (`blocked`).
* **Vegetatie**:
  - `treeLibrary` bouwt één keer 9 soorten × 3 varianten × 2 LOD's.
  - `makeImpostors` rendert daaruit een impostoratlas.
  - `buildVegetation` kiest per regio (`regionOf`) en per landgebruikklasse de soorten en dichtheden. Instancing gebeurt per LOD-band: tot 220 m, 220–520 m, en daarbuiten impostors.
  - Wind en alfa-mipcompensatie zitten als `onBeforeCompile`-patches in de materialen.
* **Cabine en beveiliging**:
  - `driver.js` zet bij elke stap `game.country` (via `route.countryAt(s)`) en gebruikt `atpFor(cc)` voor het nationale systeem.
  - `cab.js` tekent de lampen of de DMI per systeem en kiest het kleurthema per land.
  - `trackMesh.js` kiest seinkop, bord en bovenleidingstijl per land (`SIGSTYLE`, `CAT`).

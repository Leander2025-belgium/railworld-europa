# Architectuur – RailWorld Europe 3.0 (bouwt voort op Treinsimulator Deutschland 2.0)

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

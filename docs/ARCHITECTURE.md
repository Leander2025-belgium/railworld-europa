# Architectuur – Treinsimulator Deutschland 2.0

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

# RailWorld Europe 10.0.0-rc.1 – eindvalidatie

- **Branch:** `next-generation-100`.
- **Gevalideerde commit:** `1bdea99`. De documentatiecommit staat erbovenop, zie het eindrapport.
- **Referentieversie:** 9.8.0 (`main`, tag `v9.8.0`). Die blijft onaangeroerd als herstelversie.

Alle cijfers hieronder zijn echte metingen in de ontwikkelcontainer: Linux, 4 vCPU en headless Chromium met SwiftShader (softwarerendering). Er is **geen echte GPU, telefoon of tablet** gebruikt. Mobiele tests zijn **emulatie** (Playwright-apparaatprofielen) en geen hardwaretest.

## 1. Eenheidstests en servertests

| Test | Resultaat |
|---|---|
| `npm test` (695 tests, incl. nieuwe `glbbody100`) | **695/695** geslaagd |
| `platform-server` `npm test` (PostgreSQL-testcontainer) | **52/52** |
| `multiplayer-server` `npm test` | **11/11** |
| Belastingstest multiplayer (`multiplayer-server/tools/loadtest.mjs 10 30`, lokaal) | 10 sessies / 80 spelers, 0 fouten, RTT p50 4,6 / p95 9,3 / p99 16,6 ms. Gemeten terwijl de QA parallel draaide; server en bots in één proces. Dit is **geen** capaciteitsclaim voor een productieserver. |

## 2. Verkeersregressie (AI-verkeer, alle 175 routes)

- **Script:** per route 1 uur werkdag + 1 uur zondag met een geforceerde ingekorte rit (`allroutes100`).
- **Data:** `allroutes100_rc.json` (10.0) en `allroutes98_baseline.json` (9.8, zelfde script).

| | 9.8 | 10.0.0-rc.1 |
|---|---|---|
| Roodseinpassages (SPAD) | 0 | **0** |
| Lange blokkades (> 10 min voor een sein) | **78** | **0** |
| Fouten | 0 | 0 |
| Momentopname stilstaande treinen buiten een station | 159 | 109 |
| Aankomsten | – | 27 299 |

Opgeloste oorzaken staan in `docs/TIMETABLES-RAILPHONE-10.0.md`, onder "Impasses": Niederrad, Dachau, inzet in de wisselzone, Brussel-Zuid, Fulda–Hannover, Magdeburg, Bernina en Ronco Scrivia.

## 3. Doorgaande ritten van 4 uur (`tools/longdist971.mjs`, SIM_H=4)

| | 9.8 | 10.0.0-rc.1 |
|---|---|---|
| Trajecten (samengestelde reizen) | 9 | 9 |
| SPAD | 0 | **0** |
| Lange blokkades | 0 | **0** |
| Stilstaand aan het einde | 5 | 1 |
| Voltooide doorgaande treinen | 22 | **27** |
| Bereikbare reizen | – | 8/8 |

## 4. QA van alle routes in de echte game (`tests/e2e/qa100.cjs`)

- **Werkwijze:** elke route start in de machinistmodus, rijdt ongeveer 20 s op 4× tijd, en dan volgt een screenshot.
- **Geslaagd betekent:** geen JS-fout, geen foutvenster, meer dan 1 station en een lichtbron actief.

| Renderer | Geslaagd | JS-fouten | Gem. laadtijd (SwiftShader) |
|---|---|---|---|
| WebGL2 | **175/175** | 0 | 11,9 s |
| WebGPU | **175/175** | 0 | 18,9 s |

Data: `qa100_webgl2.json`, `qa100_webgpu.json`.

## 5. End-to-endtests in de browser

Alle tests draaiden op commit `1bdea99`: headless Chromium, SwiftShader, Playwright.

| Test | Wat | Resultaat |
|---|---|---|
| `validate-osm` | snelheden tegen OSM (32 trajecten) | geslaagd |
| `europlan100` | RailPhone 3.0-reisplanner in de game: zoeken, kiezen, starten | geslaagd |
| `trainmodels` | alle treinmodellen: exterieur, interieur, cabine (730 renders / 363 modellen) | geslaagd, 0 fouten |
| `glbtrains` | Blender-GLB-treinen (LOD's, materialen; ICNG opnieuw gebouwd) | geslaagd |
| `cab96` | interactieve cabines | geslaagd |
| `station98` WebGL2 / WebGPU | stations, reizigers | geslaagd / geslaagd |
| `sound98` WebGL2 / WebGPU | Sound Engine 3.0 (echte samples, wisselklikken, ...) | geslaagd / geslaagd |
| `mp97` | multiplayer: 2 spelers, gescheiden sessies, chat, posities | ALLES GESLAAGD |
| `cj971` | doorgaande reis Köln → Frankfurt (kopmaken) → München met save/load | geslaagd (10/10 controles) |
| `hud971` | HUD op 1024×600 … 2560×1440 | geslaagd |
| `pzb971` | PZB 1000 Hz | geslaagd |
| `journey93` | reizigersreis (station → trein → bestemming) | ALLES GESLAAGD |
| `seamless100` / `seamcross100` | Seamless World 2.0: routeovergang tijdens het rijden, zonder laadscherm | geslaagd / geslaagd |
| `webgpu90` / `webgl90` | renderers | geslaagd / geslaagd |
| `mobile95` WebGL2 / WebGPU | **emulatie** iPhone, Pixel, iPad (geen echte toestellen) | ALLES GESLAAGD / ALLES GESLAAGD |
| `mem971` WebGL2 / WebGPU | geheugen bij de routeovergang (geometrie, texturen, heap) | geslaagd / geslaagd |

Unit-, server- en sandboxtests: zie §1 en §6. Cloud saves zijn gedekt door de platform-servertests (52/52) en door de sandbox. Daar bleven saves en saveversies bij update, rollback en herinstallatie identiek.

## 6. Installatie, update, rollback en herinstallatie (lokale Docker-sandbox, nooit de productieserver)

Doorlopen stappen:
1. 9.8.0 → update naar 10.0.0-rc.1;
2. rollback naar de 9.8-release;
3. opnieuw een update;
4. herinstallatie (`install.sh --yes --no-cron`).

| Stap | rc | Versie | Gegevens t.o.v. vóór de test |
|---|---|---|---|
| update | 0 | 10.0.0-rc.1 | identiek |
| rollback | 0 | 9.8.0 | identiek |
| update | 0 | 10.0.0-rc.1 | identiek |
| herinstallatie | 0 | 10.0.0-rc.1 | identiek |

- **Vergeleken gegevens:** alle tabellen (gebruikers, licenties, saves, saveversies, bestellingen, ...), de mail-outbox, downloads, de multiplayerinstelling (`MP_ENABLED=0`, blijft uit) en de ondertekeningssleutel (fingerprint).
- **Eerste herinstallatiepoging:** die stopte correct bij de voorbereidende controle, omdat de testcontainer te weinig schijfruimte had (9 GiB vrij, ~11 GiB nodig). Er werd niets gewijzigd. Na het opruimen van eigen testbestanden en de Docker-buildcache slaagde ze.

## 7. Prestaties t.o.v. 9.8

- **Meting:** deterministisch, zelfde camera en route, SwiftShader. Details in `docs/PERFORMANCE-10.0.md`.
- **Draw calls:** 2545 tegenover 4421 in 9.8 (**−42 %**).
- **Driehoeken:** 6,08 M tegenover 14,05 M in 9.8 (**−57 %**).
- **Doel:** ≥ 30 % gehaald.
- **Wat dit niet is:** dit zijn rendertellingen, geen FPS. FPS op echte hardware is niet gemeten.

## 8. Niet of slechts gedeeltelijk getest

- **iOS Safari en Android Chrome op echte toestellen:** niet beschikbaar. Er is alleen emulatie getest (Chromium met apparaatprofielen iPhone, Pixel en iPad, WebGL2 + WebGPU).
- **Externe toegang via het echte netwerk** (Cloudflare/Tailscale): niet getest. De productieserver is bewust niet aangeraakt.
- **Reisplanner:** de verbindingen kloppen met de geïmporteerde dienstregelingen. Internationale rechtstreekse treinen die over meerdere routes lopen (bv. Eurostar Amsterdam–Brussel, ICE Amsterdam–Frankfurt) zitten echter nog niet als doorgaande rit in het netwerk. Daardoor kost Amsterdam–Brussel 3 overstappen (07:10 → 11:11) en Amsterdam–München 9 (07:10 → 20:37). Dat is een bekende beperking voor 10.x, geen verzonnen verbinding.

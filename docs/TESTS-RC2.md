# RailWorld Europe 10.0.0-rc.2 – testverslag

Branch `next-generation-100`. Alle browsertests: headless Chromium met **SwiftShader (softwarerendering)**, Playwright. Geen echte
GPU, geen Mac, geen telefoon: niets hieronder is een hardwaremeting. Desktopbuilds zijn gebouwd en gestart op GitHub-runners.
Ruwe resultaten: `docs/tests-rc2/`. Screenshots: `docs/screenshots-rc2/`.

## 1. Eenheids- en servertests

| Test | Resultaat |
|---|---|
| `npm test` (game) | **722 / 722** geslaagd (commit 67152a2) |
| CI "Tests" op GitHub | geslaagd op elke push van deze fase |
| `multiplayer-server` | 11 / 11 |
| `platform-server` (tegen een tijdelijke lokale PostgreSQL 16) | 52 / 52 |
| Multiplayer-belastingstest 10 sessies × 8 spelers, 30 s | 0 fouten, RTT p50 3,3 / p95 8,2 / p99 15,6 ms — lokaal, één proces; **geen capaciteitsclaim** |
| Taalcontrole (`tools/i18n/check.mjs`) | 0 ontbrekende sleutels in FR/DE/EN; geen nieuwe hardgecodeerde teksten (395, gelijk aan RC1) |
| GLB-validatie (`tools/trainmodels/validate_rc2.mjs`) | 363 modellen, 0 fouten, 363/363 met 3 LOD's |
| Windows-bestandsnamen (`tests/winpaths_rc2.test.mjs`) | geslaagd |

## 2. Verkeersregressie (AI-verkeer, alle 179 routes, `allroutes100`)

Per route 1 uur werkdag + 1 uur zondag met een geforceerde ingekorte rit.

| | 10.0.0-rc.1 (175 routes) | 10.0.0-rc.2 (179 routes) |
|---|---|---|
| Roodseinpassages (SPAD) | 0 | **0** |
| Lange blokkades (> 10 min voor een sein) | 0 | **0** |
| Fouten | 0 | **0** |
| Momentopname stilstaande treinen buiten een station | 109 | 109 |
| Aankomsten | 27 299 | 27 493 |

## 3. Doorgaande ritten van 4 uur simulatietijd (`tools/longdist971.mjs`, SIM_H=4)

8 samengestelde trajecten, alle 8 bereikbaar; SPAD 0; lange blokkades 0; 1 trein stilstaand aan het einde; 27 voltooide
doorgaande treinen (`docs/tests-rc2/longdist_rc2.json`).

## 4. Browsertests (end-to-end)

| Test | Wat | Resultaat |
|---|---|---|
| `seamdrive_rc2` | echte trein over 7 routegrenzen | **7 / 7** geslaagd (na testfix Paris–Montpellier), zie `docs/SEAMLESS-RC2.md` |
| `stationload100` (DET=1) | draw calls / driehoeken zware stationsscène | 2540 / 6,11 M: −43 % / −56 % t.o.v. 9.8 (`docs/PERFORMANCE-10.0.md`) |
| `seamcross100` RC1 en RC2, WebGL2 en WebGPU | 300 km/h over de grens, geheugen | 4 / 4 geslaagd |
| `taa_rc2` WebGL2 | TAA aan/uit, tekenaanroepen | geslaagd (+2) |
| `taa_rc2` WebGPU (`?gpuOffscreen`) | idem | geslaagd (+1), 0 fouten — zie `docs/GRAPHICS-RC2.md` |
| `station6_rc2` | 7 + 2 + 1 stations binnen/buiten | geslaagd |
| `lang_rc2` | NL/FR/DE/EN zonder herstart, HUD, notatie | geslaagd, 0 JS-fouten |
| `mp97` | multiplayer: 2 spelers, lobby, chat, sync, servervalidatie, herverbinden | ALLES GESLAAGD |
| `packs90` | wereldpakket installeren/pauzeren/verifiëren/herstellen/verwijderen, **offline** laden via service worker | geslaagd |
| `live91` WebGL2 / WebGPU (met lokale API Hub) | Live, **Offline World (0 netwerkverzoeken)**, Simulatie, zonder hub, kaart | geslaagd / geslaagd |

Opmerking `live91`: zonder draaiende API Hub falen de live-controles (verwacht: de test vraagt een echte hub). Met `node server.mjs 8099`
lokaal slagen alle controles in beide renderers.

## 5. QA van alle routes in de echte game (`tests/e2e/qa100.cjs`)

Volgt (loopt).

## 6. Duurtest 4 uur in echte tijd (`tests/e2e/soak4h_rc2.cjs`)

Volgt (loopt).

## 7. Installatie, update, rollback en herinstallatie (lokale Docker-sandbox in de testcontainer, nooit de productieserver)

Met de echte scripts (`deploy/scripts/update.sh`, `rollback.sh`, `install.sh --yes --no-cron`) op een sandbox met testgegevens
(102 gebruikers, 101 licenties, 101 saves met 955 saveversies, 40 bestellingen, mail-outbox, downloads):

| Stap | rc | Versie daarna | Gegevens t.o.v. vóór de test |
|---|---|---|---|
| update 10.0.0-rc.1 → rc.2 | 0 | 10.0.0-rc.2 | identiek |
| rollback naar rc.1 | 0 | 10.0.0-rc.1 | identiek |
| opnieuw update | 0 | 10.0.0-rc.2 | identiek |
| herinstallatie | 0 | 10.0.0-rc.2 | identiek |

Vergeleken: alle tabellen (aantallen + inhoudshash), mail-outbox, downloads, multiplayerinstelling (`MP_ENABLED=0`, blijft uit) en de
vingerafdruk van de ondertekeningssleutel. Logs en momentopnames: `docs/tests-rc2/sandbox/`.

## 8. Desktopbuilds (Build Factory, GitHub-runners)

| Platform | Gebouwd | Gestart op de runner | Gebruikersgegevens bij update | Opmerking |
|---|---|---|---|---|
| Windows x64 (NSIS-EXE) | ja | ja: stil installeren, starten, controles, verwijderen | behouden (ook na verwijderen) | softwarerendering op de runner |
| Linux (AppImage + DEB) | ja | ja: AppImage starten; DEB installeren, herinstalleren, verwijderen | behouden | softwarerendering op de runner |
| macOS Apple Silicon (DMG + ZIP, niet ondertekend) | ja | zie onder | zie onder | |

## 9. Niet getest

- Echte hardware (GPU, MacBook, telefoons): niet beschikbaar. Geen FPS-cijfers.
- Externe toegang via het echte netwerk, de productieserver (Wheaterflow) en echte betalingen: bewust niet aangeraakt.

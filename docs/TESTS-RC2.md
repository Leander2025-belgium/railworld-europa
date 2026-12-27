# RailWorld Europe 10.0.0-rc.2 – testverslag

Branch `next-generation-100`. Alle browsertests: headless Chromium met **SwiftShader (softwarerendering)**, Playwright. Geen echte
GPU, geen Mac, geen telefoon: niets hieronder is een hardwaremeting. Desktopbuilds zijn gebouwd en gestart op GitHub-runners.
Ruwe resultaten: `docs/tests-rc2/`. Screenshots: `docs/screenshots-rc2/`.

## 0. Eindvalidatie op de definitieve spelcode (commit 2518505, 27 december 2026)

Alle tests hieronder draaiden op commit `2518505` (laatste visuele correcties). De releasecommit verschilt daarvan alleen in
documentatie, testresultaten, `tests/e2e/qa100.cjs` (map voor captures aanmaken) en `platform/desktop/build-request.txt`:
geen spelcode. SwiftShader, geen hardware. Ruwe data: `docs/tests-rc2/eind/`, sandbox: `docs/tests-rc2/sandbox-eind/`.

| Test | Resultaat |
|---|---|
| Unittests (`npm test`) | **738/738** |
| Alle 180 routes, WebGL2 (`qa100`) | **180/180** geslaagd; laadtijd mediaan 11 s (max 21 s), JS-heap mediaan 252 MB (max 578 MB) |
| Alle 180 routes, WebGPU (`qa100`, beelden via `renderer.capture()`) | **178/180**; mislukt: `bologna-firenze` en `praha-ceske-budejovice`, beeld bijna zwart (zie hieronder); JS-heap mediaan 327 MB (max 747 MB) |
| 8 naadloze reizen, WebGL2 (`seamdrive_rc2`) | **8/8**, o.a. Paris–Brussel (Eurostar, 295 km/h op de aanloop) |
| 8 naadloze reizen, WebGPU | **8/8** |
| Grensovergang met geheugenmeting (`seamcross100`) | geslaagd in beide renderers (zie geheugenrapport) |
| Vieruurstest in echte tijd, WebGL2 (`soak4h_rc2`, Paris–Montpellier) | **geslaagd**: 240 metingen, 2 ritstarts, 0 fouten, 0 noodremmingen; JS-heap mediaan 1e uur 465 MB → laatste uur 501 MB (+7,7 %, grens +10 %), max 655 MB; geometrieën 1699 → 1653, texturen 290 → 289; 0 oude werelden in het geheugen |
| Nieuwe rit in dezelfde pagina (`restart_rc2`) | geslaagd: oude Game vrijgegeven, geen extra luisteraars, heap 535 → 560 MB over ritten 2–4 (< +10 %) |
| Vier talen (`lang_rc2`) | geslaagd: NL/FR/DE/EN wisselen zonder herstart, 0 fouten |
| AI-verkeer, alle 180 routes (`allroutes100`, 1 u werkdag + 1 u zondag) | **0 roodseinpassages, 0 lange blokkades (> 10 min), 0 fouten**, 27 501 aankomsten, 109 stilstaande treinen buiten een station op het meetmoment (zelfde als RC1/RC2) |
| Doorgaande ritten, 4 u simulatietijd (`longdist971`) | 8/8 trajecten bereikbaar; 0 roodseinpassages, 0 lange blokkades; 27 voltooide doorgaande treinen; 6 961 aankomsten; 1 trein stilstaand aan het einde |
| Multiplayer, lokaal (`mp97`) | geslaagd: lobby, rollen, sessietrein, deuren, positiesync, chat, servervalidatie, opnieuw verbinden |
| Wereldpakketten en offline laden (`packs90`) | geslaagd: installeren, pauzeren/hervatten, SHA-256, herstel na beschadiging, verwijderen, offline via de service worker |
| Live/Offline/Simulatie tegen een lokale API Hub (`live91`, beide renderers) | geslaagd in WebGL2 en WebGPU; Offline doet 0 verzoeken naar de hub |
| Installatie, update, rollback, update, herinstallatie (lokale Docker-sandbox) | alle stappen rc=0; gebruikers (102), licenties (101), saves (101/955 versies), bestellingen, apparaten, instellingen, downloads en ondertekeningssleutel **identiek** voor en na elke stap |

**WebGPU-tunnelstart (2 mislukte routes).** Beide routes starten in een tunnel (Bologna Centrale AV ligt ondergronds; Praha hl.n. bij de
Vinohradytunnels). In WebGPU wisselt het beeld daar tussen twee toestanden: gemiddelde helderheid ~24 (geslaagd) of ~7 (bijna zwart,
de test keurt dat af). In WebGL2 is het altijd ~37. Herhaald voor `bologna-firenze` in drie reeksen: 1 van 3, 1 van 4 en 1 van 4 runs bijna zwart; voor
`praha-ceske-budejovice` 0 van 3. Tunnelfactor, belichting, mist, toonafbeelding en omgevingskaart waren in beide toestanden gelijk
(gelogd); de oorzaak is **niet gevonden**. In de eerdere RC2-run gaf dezelfde route in WebGPU 75 % donkere pixels (geslaagd, dezelfde "heldere" toestand). De
testgrens is niet verlaagd. Staat op de lijst voor 10.1.

**Sandbox:** de eerste herinstallatie werd door de voorbereidende controle geweigerd (10 GiB vrij, ~11 GiB nodig) — terecht; na het
opruimen van oude testmappen slaagde ze. Eén nieuwe interne melding in de uitgaande mailmap ("laatste back-up ouder dan 30 uur", aan het
testadres van de sandbox, niet verzonden): de sandbox had een dag stilgestaan.

## 1. Eenheids- en servertests

| Test | Resultaat |
|---|---|
| `npm test` (game) | **724 geslaagd, 0 mislukt, 2 overgeslagen** van 726 (commit 80698b9). De 2 overgeslagen zijn importtests van de assetpipeline die alleen draaien als `tools/assetpipeline/node_modules` geïnstalleerd is (niet in deze werkmap); geen regressie |
| CI "Tests" op GitHub | geslaagd op elke push van deze fase |
| `multiplayer-server` | 11 / 11 |
| `platform-server` (tegen een tijdelijke lokale PostgreSQL 16) | 52 / 52 |
| Multiplayer-belastingstest 10 sessies × 8 spelers, 30 s | 0 fouten, RTT p50 3,3 / p95 8,2 / p99 15,6 ms — lokaal, één proces; **geen capaciteitsclaim** |
| Taalcontrole (`tools/i18n/check.mjs`) | 0 ontbrekende sleutels en teksten in FR/DE/EN; hardgecodeerde kandidaten 395 → **371** (nog niet alles vertaald, zie `docs/LANGUAGE-RC2.md`) |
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
| `station6_rc2` | 27 stations binnen/buiten | 26 / 27, na winkelfix Luxembourg 8 / 8 herhaald; beelden en eigen beoordeling in `docs/STATIONS-RC2.md` |
| `seamdrive_rc2` WebGPU | dezelfde 7 grenzen, beelden via `renderer.capture()` | **7 / 7** geslaagd |
| `restart_rc2` (nieuw) | 4 ritten in één pagina: oude rit vrijgegeven, geen extra luisteraars, heap stabiel | geslaagd (416/529/541/538 MB) |
| `lang_rc2` | NL/FR/DE/EN zonder herstart, HUD, notatie | geslaagd, 0 JS-fouten |
| `mp97` | multiplayer: 2 spelers, lobby, chat, sync, servervalidatie, herverbinden | ALLES GESLAAGD |
| `packs90` | wereldpakket installeren/pauzeren/verifiëren/herstellen/verwijderen, **offline** laden via service worker | geslaagd |
| `live91` WebGL2 / WebGPU (met lokale API Hub) | Live, **Offline World (0 netwerkverzoeken)**, Simulatie, zonder hub, kaart | geslaagd / geslaagd |

Opmerking `live91`: zonder draaiende API Hub falen de live-controles (verwacht: de test vraagt een echte hub). Met `node server.mjs 8099`
lokaal slagen alle controles in beide renderers.

## 5. QA van alle routes in de echte game (`tests/e2e/qa100.cjs`)

Per route: echte game, machinistmodus, standaardtrein, ±20 s rijden met ×4, controles: geen JS-fouten, geen rijrapport (rit niet
onverwacht beëindigd), > 1 station, landgebruik geladen. SwiftShader, profiel Laag.

| Renderer | Code | Routes | Geslaagd | JS-fouten | Laadtijd mediaan / max | Heap max |
|---|---|---|---|---|---|---|
| WebGL2 | e940bca | 179 | **179** | 0 | 16 s / 26 s | 599 MB |
<!-- QA-WEBGPU -->

WebGL2 draaide op e940bca; daarna veranderden alleen vertalingen, de lekfix (opruimen bij een nieuwe rit) en de winkelplaatsing in
stationshallen. Een eerste WebGPU-ronde (71 routes, 71 geslaagd) is afgebroken omdat de beelden daarin paginascreenshots waren (bij
`?gpuOffscreen` alleen de HUD). WebGPU is daarna volledig opnieuw gedraaid met een beeldcontrole: `renderer.capture()` + `shotChecked`,
een zwart/egaal beeld of een beeld dat niet uit de readback komt telt als fout.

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

## 8. Desktopbuilds (Build Factory-run 51993306835, commit 80698b9 = eindcode RC2, GitHub-runners; eerder ook 51972089700 op 1554ded)

| Platform | Gebouwd | Gestart op de runner | Grafisch op de runner | Gebruikersgegevens |
|---|---|---|---|---|
| Windows x64 (NSIS-EXE, 4 talen) | ja | ja: stil installeren, starten (met en zonder server), licentie- en padcontroles, verwijderen | WebGL2 via **SwiftShader** (runner heeft geen GPU) | behouden bij update én na verwijderen |
| Linux x64 (AppImage + DEB) | ja | ja: AppImage starten; DEB installeren, herinstalleren, verwijderen (purge) | WebGL2 via **SwiftShader** | behouden bij update, herinstallatie en purge |
| macOS Apple Silicon (DMG + ZIP) | ja, **niet ondertekend/genotariseerd** | ja: DMG koppelen, app kopiëren, starten (met en zonder server), controles | WebGL2 via **Metal** (`ANGLE Metal Renderer: Apple Paravirtual device` = virtuele GPU van de runner, geen echte Mac-GPU) | behouden bij update |

Gebruikersmap zoals de app hem zelf meldt: Windows `%APPDATA%\railworld-europe`, Linux `~/.config/railworld-europe`, macOS
`~/Library/Application Support/railworld-europe`. **Correctie t.o.v. eerdere runs:** de update-test schreef zijn controlebestand eerder
in `…/RailWorld Europe`, een map die de app niet gebruikt; die test bewees dus niets. Sinds commit 2c87b3b meldt de starttest de echte
map (`userData`/`defaultUserData`) en controleert de workflow ook dat de nieuwe versie exact die map gebruikt.

Niet getest: starten op een echte Mac, Windows-pc of Linux-pc met GPU; Gatekeeper-gedrag van de niet-ondertekende app op een echte Mac
(eerste start via rechtsklik → Open, zie INSTALL.md); automatische updates via een updateserver (er is geen updateserver ingesteld).
Een eerdere macOS-run (51968989557) werd door GitHub geannuleerd: geen runner beschikbaar (capaciteit), geen buildfout.

## 9. Niet getest

- Echte hardware (GPU, MacBook, telefoons): niet beschikbaar. Geen FPS-cijfers.
- Externe toegang via het echte netwerk, de productieserver (Wheaterflow) en echte betalingen: bewust niet aangeraakt.

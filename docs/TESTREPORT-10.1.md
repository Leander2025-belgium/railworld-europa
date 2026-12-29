# RailWorld Europe 10.1 — testrapport eindvalidatie

**Omgeving.**
- Ontwikkelcontainer: headless Chromium met **SwiftShader-softwarerendering**. Er is geen echte GPU gebruikt.
- Desktopbuilds: GitHub-runners (virtuele machines).

Niets in dit rapport is een hardwarebenchmark. FPS en frametijden zijn alleen onderling vergelijkbaar onder dezelfde belasting.

**Gamecode.**
- De eindvalidatie liep op gamecode **5f5b647**.
- Daarna wijzigde alleen `src/net/mpGame.js` (multiplayer-positieherhaling, d56082e). Die code draait alleen in een
  multiplayersessie. De multiplayertest `mp97_2` en de 10.1-geheugenmetingen draaiden op deze definitieve code.
- De desktopfix (2e3d9de) raakt alleen `platform/desktop` en niet de gamecode.

**Resultaten.**
- Ruwe resultaten per test: `docs/tests-10.1/final/<naam>/` (log, rc, json). Ze worden meteen na elke test gecommit, zodat
  een herstart van de container geen voortgang wist.
- Mislukte pogingen blijven bewaard. Er is **geen enkel testcriterium verlaagd**.

## Overzicht

| Test | Renderer | Resultaat | Wat |
|---|---|---|---|
| `npm_test` | — | geslaagd (793/793; na de desktopfix 795/795) | unit- en integratietests |
| `qa_gl` | WebGL2 | geslaagd, **185/185 routes** | elke route laden, rijden, beeld, fouten |
| `qa_gpu` | WebGPU | geslaagd, **185/185 routes** | idem |
| `allroutes` | WebGL2 | geslaagd | alle routes en reizen starten |
| `longdist` | WebGL2 | geslaagd | lange doorgaande reizen |
| `lang` | WebGL2 | geslaagd | NL/FR/DE/EN in het spel |
| `packs90` | WebGL2 | geslaagd | wereldpakketten en offline |
| `live91_gl` / `live91_gpu` | beide | geslaagd | **echte** livegegevens (overdag) |
| `live101fixed` | beide | **mislukt** (eerste poging) | WebGPU `allFromFixture`: de opname miste het periodieke voertuigverzoek |
| `live101fixed_2` | beide | geslaagd | vaste testklok + testdienstregeling: overdag, nacht (03:30) en diepe nacht (01:30) |
| `depth101` | beide | geslaagd | dieptekopie, GTAO-normalen |
| `te7shots_gl` / `te7shots_gpu` | beide | geslaagd | Train Experience 7.0 en het plafond van de TGV Duplex (`ceilLit`) |
| `cab96` | WebGL2 | geslaagd | cabineschermen en interactieve cabine |
| `menu101` | Chromium/WebKit/Firefox | geslaagd | hoofdmenu, 9 scenario's |
| `walk92_m6` / `walk92_tgv` | WebGL2 | geslaagd | door de trein lopen |
| `trainmodels` | WebGL2 | geslaagd | alle treinmodellen |
| `life93` | WebGL2 | geslaagd | Life Simulation en RailPhone |
| `mobile_gl` / `mobile_gpu` | beide (emulatie) | geslaagd | mobiele weergave (Playwright-emulatie, geen echt toestel) |
| `mem_gl` / `mem_gpu` | beide | geslaagd | geheugen bij een langere rit met routewissel |
| `memab_1002_*` / `memab_101_*` | beide, 3+3 runs | alle 12 geslaagd | geheugenvergelijking 10.0.2 tegen 10.1 (`docs/MEMORY-10.1.md`) |
| `channel101` | beide | geslaagd (11/11 per renderer) | Kanaaltunnel, Eurostar, internationale reizen; rit tot 2 km diep in de tunnel |
| `seamdrive_gl` | WebGL2 | **mislukt** (6/8) | alleen `crossed` op 2 reizen, zie hieronder |
| `seamdrive_gl_2` | WebGL2 | geslaagd (8/8) | herhaling met minder belasting |
| `seamdrive_gpu` | WebGPU | geslaagd (8/8) | overgang tijdens het rijden zonder laadscherm |
| `mp97` | WebGL2 | **mislukt** | echte fout in 10.1, opgelost (zie hieronder) |
| `mp97_2` | WebGL2 | geslaagd | na de fix, definitieve code |
| `tunnel_matrix` | beide | **mislukt: 28/30** | zie hieronder |

## Mislukte tests: oorzaak en afhandeling

### `tunnel_matrix`: 28 van 30
**Opzet.**
- Bologna–Firenze en Praha–České Budějovice, start in een tunnel.
- Combinaties van tijd, weer en kwaliteitsprofiel.
- 362 tunnelmetingen.

**Uitkomst.**
- Geen zwart beeld en geen fouten.
- 2 gevallen mislukten: Bologna–Firenze 20:30, regen, profiel Ultra. Daar was de helderheid van WebGPU ten opzichte van
  WebGL2 0,58, onder de grens van 0,6.

**Oorzaak.**
- De WebGL2-schermafbeeldingen van deze test bevatten de HUD, de WebGPU-opnames niet.
- Zonder HUD gemeten: Bologna 0,91 en Praha 0,94 (`docs/tests-10.1/final/tunnel_zonder_hud/`).

**Afhandeling.** Het criterium en de test zijn **niet** aangepast, dus de matrix blijft als 28/30 geregistreerd.

### `live101fixed`, eerste poging
De opgenomen hubantwoorden misten het periodieke voertuigverzoek dat WebGPU doet. Daarom is de opnamemodus aangepast: die wacht
nu op `liveWorld.vehAt`. Daarna is de opname opnieuw gemaakt. `live101fixed_2` slaagde in beide renderers.

### `seamdrive_gl`, eerste poging
oostende-frankfurt en paris-brussel haalden binnen de tijdslimiet van 900 s niet de vereiste 2500 m voorbij de grens: ze
kwamen tot 567 m en 2205 m. Tegelijk draaiden vier testwachtrijen. Alle andere controles slaagden.

De herhaling met dezelfde criteria (`seamdrive_gl_2`) slaagde 8/8. De WebGPU-run slaagde ook 8/8.

### `mp97`: echte fout in 10.1, opgelost
**Symptoom.** De machinist zag de stilstaande reiziger niet. Dit was reproduceerbaar.

**Vergelijking.** Dezelfde test op 10.0.2 slaagt.

**Oorzaak.**
- Een speler verstuurde zijn positie alleen bij beweging.
- In 10.1 wacht de start achter het laadscherm op de eerste belichtingsmeting.
- Wie later klaar was met laden, miste daardoor de enige positiemelding.

**Fix.** Een stilstaande speler herhaalt zijn positie elke 2 s (d56082e). Dat blijft ruim binnen de berichtenlimiet van de
server; de servercode is ongewijzigd.

**Bewijs.**
- `mp97_2` slaagde.
- Analyselogs in `docs/tests-10.1/final/mp97_analyse/`.

## Gevonden in de Build Factory: macOS-app meldde zich als `linux-deb`
De starttest op de macOS-runner slaagde (DMG koppelen, app starten, gebruikersgegevens behouden bij een update). In het
resultaat stond echter `"platform": "linux-deb"`. Een updatecontrole zou op macOS daardoor een Linux-pakket aanbieden.

**Opgelost in 2e3d9de.**
- Het platform heet nu `macos-arm64`.
- Op macOS wordt niet automatisch bijgewerkt: de updateserver kent nog geen macOS-pakket. Er verschijnt een melding in 4 talen.
- Regressietest: `tests/desktop101.test.mjs`.

## Niet getest of niet gehaald
- Echte GPU's, een echte Mac, een echte iPhone en een echte Safari: niet beschikbaar.
  - De macOS-build is gebouwd en gestart op een macOS-runner van GitHub (virtuele machine). De app is niet ondertekend.
- Geheugendoel ≥ 15 % minder piek: **niet gehaald**. Piek WebGL2 −10 %, WebGPU −4 % (`docs/MEMORY-10.1.md`).
- Overgangen boven 60 km/h: alle grenzen liggen in stations met 60 km/h. Er is niet getest op hogere snelheden.
- Ontbrekende pantograafposities: niet opgelost (`docs/TRAINS-10.1.md`).
- Ontbrekende doorgaande Eurostar-reizen: zie `docs/CONNECTED-EUROPE-10.1.md`.

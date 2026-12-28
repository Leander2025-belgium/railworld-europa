# Testoverzicht – RAILWORLD EUROPE (10.0.0-rc.1 op `next-generation-100`; 9.8 op `main`, tag `v9.8.0`; oudere secties onderaan)


## 10.0.2 – Module Graph Hotfix (2026-12-28, ontwikkelcontainer; HTTP/2-voorkant; geen echte Safari, geen productieserver)

Details: `docs/STARTUP-10.0.2.md` §5. Ruwe resultaten: `docs/tests-10.0.2/`.

- **Oorzaak gereproduceerd:** 226 gelijktijdige moduleverzoeken → 64 × 200 en 162 × 503 (nginx `limit_conn 64`).
  Playwright-WebKit via HTTP/2 → `Stage code · src/main.js`.
- **`npm test`:** 748/748, met de nieuwe regressietest `tests/boot1002.test.mjs`.
- **`menu101`:** 30/30 in Chromium, WebKit en Firefox. Nieuw: het exacte bestand en de importketen worden gecontroleerd, en
  `s10` test een syntaxfout met bestand en regel.
- **Echte update 10.0.1 → 10.0.2:** rc 0, database ongewijzigd.
- **`h2burst1002`:** vóór de update MISLUKT, na de update OK (226/226 en 3 engines × normaal/`?safe`), na rollback MISLUKT, na
  roll-forward OK.

## 10.0.1 – Startup & Stability Hotfix (2026-12-28, ontwikkelcontainer; geen echte Safari, geen echte GPU, geen productieserver)

Details: `docs/STARTUP-10.0.1.md` §3. Resultaatbestanden: `docs/tests-10.0.1/`.

| Test | Resultaat |
|---|---|
| `npm test` | 743/743 (ook GitHub CI) |
| `tests/e2e/menu101.cjs` (9 scenario's × Chromium/WebKit/Firefox) | 27/27 |
| Routes (`qa100.cjs`, 6 routes) | WebGL2 6/6, WebGPU 6/6, 0 JS-fouten |
| Update RC2 → 10.0.1 met `update.sh` op de lokale testinstallatie | geslaagd; accounts, licenties, saves, instellingen en bestellingen identiek; geen configuratiewijziging buiten `RELEASE_ID` |
| `rollback.sh` naar RC2 en terug | geslaagd |
| Bestaande browsercaches RC2 → 10.0.1 (`webupdate101.cjs`) | WebKit en Firefox geslaagd. Chromium: alles geslaagd behalve de service worker, door het zelfondertekende testcertificaat |

## 10.0.0-rc.1 NEXT GENERATION – eindvalidatie (2026-12-26, ontwikkelcontainer, SwiftShader; mobiel = emulatie)

Volledig rapport: `docs/tests-10.0/TESTREPORT-10.0.md`. Gevalideerde commit: `1bdea99` (branch `next-generation-100`).
Niets is op echte hardware of op de productieserver getest.

| Onderdeel | Resultaat |
|---|---|
| `npm test` | 695/695 |
| Platformserver / multiplayerserver | 52/52 / 11/11 |
| 175 routes, AI-verkeer (werkdag + zondag) | 0 SPAD, **0 lange blokkades** (9.8: 78), 0 fouten, 27 299 aankomsten |
| Doorgaande ritten van 4 uur | 0 SPAD, 0 lange blokkades, 27 doorgaande treinen voltooid (9.8: 22) |
| QA alle routes in de game | WebGL2 175/175, WebGPU 175/175, 0 JS-fouten |
| e2e in de browser (23 tests, o.a. treinmodellen, geluid, multiplayer, Seamless, mobiel) | 23/23 geslaagd |
| Sandbox: update 9.8 → 10.0, rollback, update, herinstallatie | rc 0 bij elke stap, gebruikersgegevens identiek |
| Prestaties t.o.v. 9.8 (deterministisch, rendertellingen) | −42 % draw calls, −57 % driehoeken |
| Mobiel iOS Safari / Android Chrome | **alleen emulatie** (Chromium-apparaatprofielen); echte toestellen niet getest |

## 9.8 Realism & Immersion – grafische fase (2026-12-22, ontwikkelcontainer, SwiftShader; mobiel = emulatie)

Resultaten: `docs/tests-9.8/` en `docs/visual-9.8/`. Niets is op echte hardware of op de productieserver getest; de
Wheaterflow-server is niet aangeraakt.

| Onderdeel | Resultaat | Bron |
|---|---|---|
| Unit- en integratietests (`npm test`) | 598/598 geslaagd (na de laatste codewijziging) | `npm test` |
| Nieuwe regressietests grafische fase (`tests/graphics98.test.mjs`) | 7/7: GLB-structuur, LOD's en SHA-256 van de nieuwe modellen, perroninrichting, cabinenachtstand + eigen paneelmateriaal, terreinmacro GLSL+TSL, gevels, materialenbibliotheek, waterkaart | idem |
| Platformserver (accounts, licenties, bestellingen, cloud saves, downloads) | 52/52 | `reg98/summary.log` |
| Multiplayerserver | 11/11 | idem |
| 175 routes (werkdag + zondag) | 175/175 zonder fouten, 0 SPAD, 19 321 aankomsten (9.7.1: 19 203) | `allroutes98_graphics.json` |
| Lange doorgaande reizen (4 u) | 5 797 aankomsten, 0 SPAD, 0 lange wachttijden, 22 doorgaande reizen voltooid (9.7.1: 5 804 / 0 / 0 / 24) | `longdist98_graphics.json` |
| OSM-trackside-import (kilometerpalen/wissels) | onvolledig: 98/178 routes; rest geblokkeerd door storing van alle openbare Overpass-servers (HTTP 502 / database niet beschikbaar), zie LIMITATIONS | `docs/infra/osm-trackside-report.json` |
| OSM-snelheden valideren | geslaagd | `reg98/osm.tail.log` |
| TBL1+ / PZB 1000-500 Hz (`pzb971`) | geslaagd | `reg98/pzb971.tail.log` |
| HUD 7.1 (`hud971`) | geslaagd | `reg98/hud971.tail.log` |
| Doorgaande reis + opslaan/laden (`cj971`), reis 93 (`journey93`) | geslaagd | `reg98/` |
| Station Experience 2.0 (`station98`) | geslaagd in WebGL2 en WebGPU | `reg98/` |
| Sound Engine 2.0 (`sound98`) | geslaagd (WebGL2) | `reg98/` |
| WebGPU- en WebGL2-rooktest (`webgpu90`) | geslaagd in beide | `reg98/` |
| Mobiel (`mobile95`, emulatie) | geslaagd in WebGL2 en WebGPU | `reg98/` |
| Geheugen bij lange rit (`mem971`) | geslaagd: WebGL2 12 min, WebGPU 6 min (geometrie, texturen, heap stabiel) | `reg98/` |
| Sandbox-update 9.8 → rollback → update (`/srv/railworld`, container) | 3× rc=0; accounts, licenties, bestellingen, cloud saves, downloads, mailuitvoer, MP-instellingen (uit) en ondertekeningssleutel identiek vóór/na | `sandbox-graphics/` |
| Routegegevens-update zonder volledige release (`route-data-update.sh`, sandbox) | 2× bijwerken + 2× terugdraaien rc=0; route en manifest correct gewisseld; alle gebruikersgegevens identiek; verkeerde versie en gemanipuleerd pakket geweigerd | `routedata/` |
| Routegegevens-tool (`tests/routedata98.test.mjs`) | 5/5: bouwen, controleren, installeren, terugzetten, weigeren bij codewijziging of verouderd manifest | `npm test` (598/598) |
| Visuele vergelijking 9.7.1 ↔ 9.8, 44 standpunten | WebGL2 en echt WebGPU (`backend: webgpu` gecontroleerd), geen renderfouten | `docs/visual-9.8/` |
| Renderbelasting per profiel | zie PERFORMANCE.md (geen fps-claims) | `perf98/` |

- **Na de merge naar `main` (5156a5a, boom identiek aan `realism-immersion-98` c3431a2):**
  - CI "Tests" en "Audio: licenties controleren" groen;
  - lokaal platform 52/52 en multiplayer 11/11;
  - volledig ZIP uit `main` gebouwd (3 542 bestanden, 175 routes, 364 treinmodellen), manifest gecontroleerd;
  - uitgepakt spel gestart: M7 Oostende, AM08 Brugge, ICE 3neo Köln en ICE 406 Brussel-Zuid starten in WebGL2 en in WebGPU, zonder JS-fouten.
- 175 routes en lange reizen liepen op de grafische commits van fase 1–2 (simulatie sindsdien niet gewijzigd: alleen
  materialen, cabinedecor en scripts). De e2e-reeks liep op commit 579e85b. Daarna veranderden alleen: één regel in `src/city/cityAssets.js` (kloon van de
  waterkaart, beeld identiek), tests, documentatie, OSM-routedata en het pakketmanifest; `npm test` is daarna opnieuw gedraaid.
- Fouten gevonden en hersteld tijdens deze fase: beton/donker beton stond per ongeluk in commentaar (perronranden zonder scan),
  donkere cabinelessenaar 's nachts, gedeeld paneelmateriaal lekte naar andere cabines, waterkaart-kloon in commentaar,
  en de eigen WebGPU-opnames/metingen vielen stil terug op WebGL2 (scripts hersteld, alles opnieuw opgenomen).
- CI-runs "Tests" op tussenliggende commits faalden alleen op een verouderd wereldpakketmanifest na OSM-botcommits; telkens
  hersteld met `node tools/worldpacks/build.mjs`.

## 9.7.1 Continuous Journey & Stability (2026-12-20/21, ontwikkelcontainer, SwiftShader; mobiel = emulatie)

Alle resultaten en beelden: `docs/tests-9.7.1/`. Niets is op echte hardware of op de productieserver getest.

**Bestaande suites (moeten blijven slagen)**

| Suite | Resultaat |
|---|---|
| `npm test` (unit) | **534/534** geslaagd (9.7: 517; +17 in `tests/cj971.test.mjs`) |
| `platform-server` (PostgreSQL 16) | **52/52** geslaagd |
| `multiplayer-server` | **11/11** geslaagd (9.7: 9; +2 stabiliteitstests) |

**De 16 gevraagde tests (§19)**

| # | Test | Waar | Resultaat |
|---|---|---|---|
| 1 | Köln–Frankfurt → München | unit `cj971` (planning: 2 delen, kopmaken Frankfurt Hbf) + e2e `cj971`/`cj971drive` | geslaagd (natuurlijke overgang in Frankfurt met dezelfde ICE 119, `cj971drive.json`) |
| 2 | Samengestelde internationale rit | unit `cj971` (Oostende → München, BE → DE, 1 keerpunt) + `tools/longdist971.mjs` | geslaagd |
| 3 | Treintoestand bij een overgang | e2e `cj971` (zelfde trein, fysica/energie/km/rapport) + unit (rapport, warme start) | geslaagd |
| 4 | Reizigers bij een overgang | unit `cj971` + e2e `cj971` (`pax`) | geslaagd |
| 5 | Opslaan/laden tijdens een samengestelde rit | e2e `cj971` (`saveLoad`) | geslaagd |
| 6 | Dynamische ETA | unit `cj971` (≥ 75 % binnen 20 % van de AI-machinist) | geslaagd |
| 7 | PZB 1000 Hz | e2e `pzb971` (live waarden in uitleg, HUD en herstelstappen) | geslaagd (`pzb971.json`) |
| 8 | PZB 500 Hz | e2e `pzb971` (25 km/h, daarna 45 km/h) | geslaagd (`pzb971.json`) |
| 9 | Vier HUD-modi | unit `cj971` + e2e `hud971` (19 controles, o.a. geen afknippen op 1024×600, toetsenbalk weg in Immersive, cloudregel pauzemenu) | geslaagd |
| 10 | Geometriedetectie | unit `cj971` (keerlus Köln–Frankfurt) + `tools/geometry971.mjs` op 175 routes | geslaagd |
| 11 | Lange rit zonder geheugengroei | e2e `mem971`, 12 min per renderer (zie PERFORMANCE.md) | geslaagd in WebGPU en WebGL2 (WebGPU faalde vóór de fix) |
| 12 | WebGL2 + WebGPU | `mem971` in beide; `webgpu90` Köln–Frankfurt in beide; `mobile95` in beide | geslaagd in beide renderers (`webgpu-kf/`, `webgl2-kf/`, `mem971_*.json`, `mobile-*/`) |
| 13 | Mobiele bediening | e2e `mobile95` (iPhone 13, Pixel 7, iPad Pro 11; aanraakhendel, panelen, geen overlap) in WebGL2 en WebGPU | geslaagd – **emulatie**, geen echt toestel |
| 14 | M7: instappen, trap, zitten, uitstappen | unit `cj971` (stoelen op beide dekken, bezetting proportioneel, vrije stoel bovendek) + e2e `journey93` | geslaagd in WebGL2 en WebGPU (stad → station → perron → instappen → trap → bovendek → zitten (E) → Brugge → uitgang; `journey93-*/`) |
| 15 | MP: opnieuw verbinden + synchronisatie | `multiplayer-server/test/stability971.test.mjs` (proxy met 120 ms + jitter, 3 onderbrekingen, stil gat van 6 s → waakhond) | geslaagd (lokaal) |
| 16 | Serverupdate + terugdraaien | sandbox 9.7.0 → 9.7.1 → rollback → 9.7.1 (`docs/tests-9.7.1/sandbox/`) | geslaagd: 17 tabellen, .env, config, sleutel-hash, migraties, mailwachtrij, downloads en MP-instellingen identiek na elke stap; nog eens bijgewerkt naar de definitieve code (rc=0, identiek) |

**Regressies**

| Test | Resultaat |
|---|---|
| 175 routes, werkdag, 1 u AI-verkeer om 8u (`traffic175_971.json`) | 0 SPAD's, 0 fouten, 10 315 aankomsten (9.7: 10 318) |
| 175 routes, zondag, 1 u + geforceerde ingekorte rit | 0 SPAD's, 0 fouten, 8 888 aankomsten (9.7: 8 898), ingekorte rit op 157 routes (9.7: 157) |
| OSM-snelheidsprofielen (`validate-osm-971.jsonl`) | 32/32 ok, overal 0 SPAD's |
| Lange afstand (`longdist971.json`, 8 doorgaande reizen, 4 gesimuleerde uren per samengesteld deel) | alle 8 bereikbaar; 0 SPAD's; 0 treinen > 10 min voor een sein; de doorgaande EC rijdt op elk deel volledig door (2–4 ritten) |
| Speed 6.1-audit | geen corridor boven zijn gedocumenteerde maximum (unit) |

**Gevonden en opgelost tijdens het testen**
- WebGPU-geheugenlek bij verwijderde chunks (`mem971`): 1 807 → 2 321 MB heap tussen Q3 en Q4, na de fix 429 → 419 MB.
- Samengestelde dienstregeling (lange-afstandsregressie, bestond al in 9.7):
  - Amsterdam → Brussel: 20 aankomsten in 4 u en 70 vastgelopen treinen; na de fix 1 542 aankomsten en 0 treinen die lang wachten;
  - ook Oostende → Frankfurt (13 → 0) en Brussel → Frankfurt (14 → 0).
- Zichtbare zitbezetting te vol na de eerste 9.7.1-versie (`journey93`: speler vond geen stoel op het bovendek). Nu proportioneel.

**Vergelijkingsbeelden 9.7 | 9.7.1 (§20):** 15 paren in `docs/tests-9.7.1/vergelijking/`.
- Opvallend: Frankfurt oogt in 9.7.1 helderder. De oorzaak is niet onderzocht.
- In het zijaanzicht van de vakwerkbrug loopt het terrein onder de brug door; dat was in 9.7 al zo.

## 9.7 – regressie op de mergecommit (2026-12-20, SwiftShader)

Volledige herhaling op de mergecommit van `living-railway-97` in `main` (boom identiek aan de branch; de definitieve merge verschilt alleen in documentatie).

| Onderdeel | Resultaat |
|---|---|
| `npm test` | **517/517** geslaagd |
| `platform-server` (PostgreSQL 16) | **52/52** geslaagd |
| `multiplayer-server` | **9/9** geslaagd (nieuw: `X-Real-IP` alleen achter de proxy) |
| `e2e-cc97` | geslaagd |
| `shunt92` | geslaagd, 0 JS-fouten (de 404 op `transit/brugge.json` uit P2 is opgelost) |
| `journey93`, `tram93`, `tram97`, `p2ui97`, `living97`, `career97`, `studio97`, `pzb961`, `hud961`, `doors962`, `xo92`, `tunnel81`, `m7` (WebGL2 en WebGPU), `texleak`, `field_nacht`, mobiel (emulatie, geen echte hardware) | geslaagd (deels in de eerste mergerun, met dezelfde code) |
| `mp97` | **4/4 geslaagd** na een testcorrectie. Eerder faalde de stap "herverbinden" in een deel van de runs (2/3, 2/4, 3/4, 1/2). Diagnose: de wachtstap controleerde `state === 'online'` al vóór het `close`-event van de gesloten verbinding afging, dus de test las de status te vroeg (na 0,4–1,3 s i.p.v. na het herverbinden); 3 s later was de client telkens weer `online`. De test wacht nu eerst op `close` en eist daarna `online` én een `resumed`-event (strenger dan voorheen). Herverbonden na 1,6–2,5 s. Daarnaast is een echte clientfout (geen time-out op de handshake) gevonden en hersteld, met een unittest |
| Sandbox-update en multiplayerbeheer | geslaagd; zie `docs/UPDATE-97.md` en `docs/MULTIPLAYER-97.md` |

## 9.7 P3 – multiplayer-alpha, Control Center 4.0, Store 4.0, website 4.0 (2026-12-20, SwiftShader)

| Onderdeel | Test | Resultaat |
|---|---|---|
| Unit tests | `npm test` | **514/514** geslaagd (na de laatste aanpassingen aan `mpClient`/`mpui`) |
| Multiplayerserver | `multiplayer-server`: `npm test` | 8/8 geslaagd (o.a. rollen, snelheidslimieten, hervatten, `/health` zonder codes of namen) |
| Multiplayer end-to-end | `e2e/mp97` (2 browsers, lokale server) | geslaagd in run 5 en 6; latere herhalingen faalden soms op het herverbinden door een timingfout in de test zelf (opgelost; zie de mergesectie hierboven). Eerdere runs faalden op de lobbychat en het herverbinden; die fouten zijn opgelost (zie hieronder). Gecontroleerd: lobby + chat, machinist en reiziger in dezelfde trein, treinsynchronisatie tijdens het rijden (s 2000 ↔ 1998), herverbinden na ~3,6 s, totalen in `/health`, 0 JS-fouten |
| Belasting multiplayer | `multiplayer-server/tools/loadtest.mjs`, lokaal | tot 25 × 8 bots zonder fouten; zie `PERFORMANCE.md`. **Geen capaciteitsclaim** (één proces, geen netwerk) |
| Platformserver | `platform-server`: `npm test` (PostgreSQL 16) | **52/52** geslaagd (volledige herhaling). Eerst faalde 1 test: de migratietest verwachtte alleen 006. Die verwachting is aangepast voor de nieuwe migratie 007; de test weigert nu ook een ongeldig meldingsniveau |
| Control Center 4.0 | `cc97.test` (3), `e2e-cc97` (Playwright) | geslaagd. Meldingencontrole opende 3 echte meldingen in de container (o.a. schijf 93 % vol), 1 mail via het testtransport, bevestigen werkt; multiplayer- en softwareversiekaarten |
| Store 4.0 | `store97.test` (3) | geslaagd: PDF alleen voor eigen bestellingen, beheer-PDF, boekhoudexport (betalingen +, terugbetalingen −) met auditlog; PDF visueel gecontroleerd |
| Website 4.0 | `e2e-cc97` (zelfde run) | geslaagd: routes (175 rijen), treinen (196), handleiding met toetsenoverzicht; mobiel geen horizontale scroll |
| Regressie spel | `journey93`, `pzb961`, `doors962`, `shunt92`, `xo92`, `career97`, `tram93`, `p2ui97` | alle geslaagd; pzb961 (Berlijn–Hannover ICE 3): 0 PZB-ingrepen, 0 keer HUD boven PZB, gelijk aan P0 |
| Serverupdate en rollback | sandbox 9.6.2 → 9.7 → rollback → 9.7 (migratie 007) | geslaagd, gegevens identiek; **gevonden en hersteld:** `update.sh` gaf rc=1 na een geslaagde update. Zie `docs/UPDATE-97.md` |

**Opgeloste fouten uit deze runs:**
- herverbinden bleef hangen op tabbladen op de achtergrond (timers vertraagd) → de client probeert opnieuw bij versturen, `online` en `visibilitychange`;
- dubbele herverbindingspoging na een mislukte poging → `onclose` herverbindt alleen vanuit `online`;
- een belofte bleef hangen als de verbinding sloot vóór de welkomstboodschap → wordt nu afgewezen;
- de lobbychat wiste getypte tekst bij elke nieuwe weergave → concept en focus blijven behouden;
- de multiplayer-HUD overlapte het snelheidspaneel → verplaatst naar rechtsonder.

Beelden, JSON en logboek: `docs/tests-9.7/p3/`.

## 9.7 P2 – loopbaan, maatschappij, leven, openbaar vervoer, Studio (2026-12-20, SwiftShader)

| Onderdeel | Test | Resultaat |
|---|---|---|
| Unit tests | `npm test` | **514/514** geslaagd (+11 `p2_97`, +5 `studio97`) |
| Loopbaan 4.0 | `e2e/career97` | geslaagd: theorie via UI, dienst treindienstleider 11 speelmin, score 65, loon € 129,60, 0 JS-fouten |
| Maatschappij + RailPhone-apps | `e2e/p2ui97` | geslaagd: 7 dagen, 84 ritten, 30 576 reizigers; Ik/Agenda/Historiek/Statistieken; 0 JS-fouten |
| Tram Gent (OSM) | `e2e/tram97` | geslaagd: T4 in- en uitstappen aan echte haltes, € 2,50, lijnkleur in beeld, planner T4 + T2, 0 JS-fouten |
| Kusttram (regressie) | `e2e/tram93` | geslaagd (instappen, meerijden, besturen, afstappen) |
| Studio | `e2e/studio97` | geslaagd: validatie blokkeert, undo/redo, in het spel sneeuw + snelheidsbeperking km 12 + eigen diensten + eigen haltes 90 s |

Beelden en JSON: `docs/tests-9.7/p2/`.

## 9.7 P1 – regressierun na P1 (2026-12-19/20, zelfde omgeving: SwiftShader, mobiel = emulatie)

| Onderdeel | Test | Resultaat |
|---|---|---|
| Unit tests | `npm test` | **498/498** geslaagd (P0: 483; +15 in `tests/p1_97.test.mjs`) |
| Platformtests | `platform-server`: `npm test` (PostgreSQL 16) | 46/46 geslaagd |
| 175 routes, werkdag, 1 u AI-verkeer om 8u | Node-simulatie | 0 SPAD's, 10 318 aankomsten (identiek aan P0), 0 fouten |
| 175 routes, zondag, 1 u, met geforceerde ingekorte rit na 10 min | Node-simulatie | 0 SPAD's, 8 898 aankomsten (minder ritten: 17 844 i.p.v. 21 248 over de hele dag), ingekorte rit gestart op 157 routes, 0 fouten |
| Ingekorte rit | unit `p1_97` (Hamburg–Hannover) | trein eindigt in Celle i.p.v. Hannover (−191 m vanaf het stationsmidden, binnen het perron), 0 SPAD's |
| OSM-snelheidsprofielen | `validate-osm` | 26/26 ok, overal 0 SPAD's |
| PZB | `e2e/pzb961` (Berlin–Hannover, 20 min) | 257,3 km, 0 dwangremmingen, 0 HUD > PZB, 0 JS-fouten |
| HUD | `e2e/hud961` | geslaagd, 0 fouten |
| M7 WebGL2 / WebGPU | `e2e/m7_96` | beide ALLES GESLAAGD, 0 fouten |
| Textuurlek | `e2e/texleak95` (8 min, 15,7 km) | geen lek: 172 → 188 → 185 renderer-texturen |
| Mobiel (emulatie) | `e2e/mobile95` WebGL2 / WebGPU | 30/30 en 30/30 |
| Veldtest M7 Oostende → Brugge | `e2e/field962` 22u lichte regen / 13u zware regen | beide geslaagd, 0 JS-fouten |
| Living Passengers | `e2e/living97` | geslaagd: 544 reizigers, 0 fout in wagen/zitplaats, 103 uitstappers Brugge = register |
| Tunnel | `e2e/tunnel81` | geslaagd: geen wit/zwart scherm, koplamp aan in de tunnel |
| Lucht bij sneeuw/regen (na fix `829d083`) | pixelmeting chase-beeld | lucht neutraal grijs ≈ (102,103,103), sneeuwvlak ≈ 160; heldere lucht ongewijzigd; `npm test` en `m7_96` (WebGPU, fysieke lucht) opnieuw geslaagd |
| Vergelijkingsbeelden | `e2e/compare_versions` 9.6.2 ↔ 9.7 | 39 paren in `docs/tests-9.7/p1/vergelijking/` met beschrijving per beeld (ook waar geen verschil is) |
| Doorkijk M7 | probe (WebGL2, WebGPU bij regen) | zetels, reizigers en trappen zichtbaar door de ramen, 0 fouten |

Ruwe uitvoer is niet in de repo gezet (grote JSON-logs); de beelden staan in `docs/tests-9.7/p1/`.

## 9.7 The Living Railway Revolution (branch `living-railway-97`, 2026-12-19)
Alles is werkelijk uitgevoerd in de ontwikkelomgeving: Linux-container, Node 22, Chromium met **SwiftShader (software-rendering)**.
Mobiele tests zijn **emulatie** (Playwright-toestelprofielen), geen echte hardware. Er is geen echte GPU getest.
Ruwe resultaten en beelden: `docs/tests-9.7/`.

**Regressielijst §36**

| Onderdeel | Test | Resultaat |
|---|---|---|
| Unit tests | `npm test` | 483/483 geslaagd (was 475 in 9.6.2; +8 voor 9.7) |
| Platformtests | `platform-server`: `npm test` (PostgreSQL 16) | 46/46 geslaagd; nieuw: `mail97` (4), migratie 9.6.2→9.7 |
| 175 routes, 1 u AI-verkeer om 8u | Node-simulatie | SPAD's 0 → 0, aankomsten 10 341 → 10 318 (−0,2 %), geen fouten |
| OSM-snelheidsprofielen | `tools/speed/validate-osm.mjs` | 26/26 routes ok, 0 SPAD's (incl. Brussel–Keulen, 21 aankomsten) |
| PZB + HUD | `e2e/pzb961` (Berlin–Hannover, 20 min, 257 km), `e2e/hud961` | 0 PZB-noodremmingen, HUD nooit boven de PZB-bewaking; HUD-opnamen desktop/tablet/telefoon |
| ETCS, warmStart, beveiliging per land | unit tests `signalling92`, `authority961` (incl. protFleet), `details962` | geslaagd (deel van `npm test`) |
| Brussel–Keulen, internationale overgang BE→DE | `validate-osm` (route brussel-koeln) | 0 SPAD's |
| Oostende–Brugge M7, in-/uitstappen, zitten, staan, overstap | `e2e/living97` | alle 6 stappen geslaagd, 0 JS-fouten (zie hieronder) |
| Conducteur, deuren, uitstappen, dag/nacht/regen | `e2e/field962` (22u helder, 13u lichte regen) | beide geslaagd, 0 JS-fouten |
| M7 exterieur/interieur, WebGL2 en WebGPU | `e2e/m7_96` | beide geslaagd, 0 fouten |
| Lange rit, geheugen | `e2e/texleak95` (8 min, 18,7 km) | geen lek: 172 → 186 → 177 renderer-texturen |
| Mobiel WebGL2 en WebGPU (emulatie: iPhone 13, Pixel 7, iPad Pro 11) | `e2e/mobile95` | 30/30 en 30/30 geslaagd |
| Tunnel | `e2e/tunnel81` (Brussel–Antwerpen), 9.6.2 en 9.7 | beide geslaagd: geen wit of zwart scherm, koplamp aan; in de tunnel is het spoor gelijkmatiger verlicht (geen fel vlak meer) |
| Cloud Save | unit `cloudsave94`, `living97` | geslaagd; recent/favorieten gesynchroniseerd, v1 blijft werken |
| Account, licentie, winkel-testmodus, downloadcentrum, SMTP-testtransport | platformtests | geslaagd |
| DB-back-up, serverupdate en rollback | sandbox 9.6.2 → 9.7 → 9.6.2 → 9.7 | geslaagd; dump vóór elke update; zie `docs/UPDATE-97.md` |
| Multiplayer multi-client en reconnect | – | in P0 nog niet aanwezig; zie de P3-sectie bovenaan |

**Living Passengers 7.0 in de echte game** (`tests/e2e/living97.cjs`, M7 Oostende → Gent-Sint-Pieters, 8u):
- 544 reizigers in het register; 339–347 NPC's in de wagens, 0 in de verkeerde wagen of op de verkeerde zitplaats.
- Brugge: 96–103 uitstappers (verschilt per run door de vraagvariatie), 0 aan een verkeerd station, 30 zichtbaar uitstappend
  plus 4–7 zichtbare overstappers naar hun aansluiting.
- Na Brugge: treinmassa = leeggewicht + reizigers (bv. 448,3 t gemeten = 448,3 t verwacht), 279–283 identiteiten behouden.
- Zichtbare instappers: 1–2 van 4–6 stappen zelf in vóór vertrek; de rest wordt bij vertrek in het register ingestapt.

**Vergelijking 9.6.2 ↔ 9.7** (§37, `tests/e2e/compare_versions.cjs` met `SET=v97`, identieke standpunten):
27 beeldparen plus tunnel (2) en hoofdmenu/HUD/RailPhone/mobiele HUD (4) in `docs/tests-9.7/vergelijking/` (M7 cabine/achtervolg/drone/voor/zij, beide dekken, Oostende, Brugge,
Antwerpen, Luik, Frankfurt, landschap, nacht, regen, sneeuw), plus de koplampvergelijking in `docs/tests-9.7/licht/`
en hoofdmenu/RailPhone/mobiele HUD in `docs/tests-9.7/ui/`. Zichtbare verschillen:
- in machinistmodus zitten er nu reizigers in de M7 (in 9.6.2 leeg);
- 's nachts is het spoor vóór de trein niet meer wit overbelicht.
De andere standpunten zijn vrijwel identiek; 9.7 wijzigt geen stations, landschappen of weer.

Alle resultaten zijn echt uitgevoerd in de ontwikkelomgeving: Linux-container, Node 22, Chromium met **SwiftShader (software-rendering)**. Er is geen echte GPU, geen Safari, geen macOS/M4, geen Windows en geen smartphone gebruikt. FPS-waarden uit deze omgeving zeggen niets over echte hardware.

## 9.6.2 The Details Update (2026-12-19)
Ruwe resultaten en beelden: `docs/tests-9.6.2/`. "9.6.1" = `main` op `a00bbfe`, getest met dezelfde scripts. Alles is werkelijk uitgevoerd in de ontwikkelomgeving: Chromium met SwiftShader en de Node-simulatie.

**1. Unittests:** `npm test` geeft **475/475** geslaagd. Daarvan zijn er 22 nieuw in `tests/details962.test.mjs`. Ze dekken:
- displays en borden;
- omroeptaal en de wachtrij;
- deurprofielen en de selectieve vrijgave;
- kust en vogels;
- oogaanpassing in tunnels;
- `warmSafeSpeed`, meervoudige tractie en `aheadDown`;
- recente ritten, favorieten, handleiding en ritsamenvatting;
- de bloom-grens.

**2. Nieuwe e2e-tests (Chromium/SwiftShader), alle geslaagd, 0 JS-fouten**

| Script | Wat | Resultaat |
|---|---|---|
| `displays962.cjs` | frontdisplay, zijkant, binnen, hal- en perronborden (Oostende) | geslaagd |
| `light962.cjs` | koplampen aan de kop in rijrichting, rode sluitseinen, dim/groot/uit, nachtcabine, leeslamp | geslaagd |
| `doors962.cjs` | vrijgave, waarschuwing, sluiten, geen tractie bij open deuren, conducteur, instappen | geslaagd |
| `qol962.cjs` | menu "9.6.2", HUD-schaal, laadscherm met ritgegevens, recente ritten, omroepen, bevestiging bij verlaten | geslaagd |
| `field962.cjs` | veldtest Oostende → Brugge met de M7 (zie punt 3) | dag en nacht geslaagd |

- **Laadscherm:** "Oostende → Brugge · 21,9 km · 2 stations · Weer: Lichte regen".
- **Omroepen in het spel:** eerst het station (`dp|oostende|IC 507`), na het instappen de trein (`wel|IC 507`).

**3. Veldtest Oostende → Brugge** (M7, machinist, offline dienstregeling, verkeer aan, lichte regen)
- **Dag** (13 h) en **nacht** (22,5 h).
- De vertrekprocedure verloopt via de autopiloot, met automatische deuren.

| Stap | Dag | Nacht |
|---|---|---|
| Vertrekbord in de hal, perronbord | ok | ok |
| Frontdisplay | ok, "DPF … → Brugge" | ok |
| Beneden- en bovendek, cabine | ok | ok |
| Vertrek | sluitwaarschuwing, deuren dicht, geen tractie met open deuren | idem |
| Rit | max. 157 km/h, 0 noodremmingen | idem |
| Stop in Brugge | 10 deuren open, alle aan één kant, 0 naast het perron | idem |
| Uitstappen | 12 reizigers | idem |
| JS-fouten | 0 | 0 |

De eerste nachtrun gaf één fout van het testscript zelf. De zwartdetector keurde het donkere perronbeeld af, terwijl de borden duidelijk leesbaar waren. Nu geldt 's nachts alleen nog het spreidingscriterium, en de herhaalde nachtrun is volledig geslaagd.

**4. Vergelijking 9.6.1 vs 9.6.2:** 21 beeldparen in `docs/tests-9.6.2/vergelijking/`. Telkens hetzelfde standpunt, uur en weer.
- 01–08: Oostende, overdag, 13 h. Cabine, volgcamera, trein (voor, zij, achter), perron, overzicht en interieur.
  - Te zien in 9.6.2: het binnendisplay toont rit en bestemming (in 9.6.1 leeg); deurknoppen en donkere deuropeningen; het perronbord.
- 09–14: Oostende 's nachts, 22,5 h.
  - Te zien: koplampen alleen aan de kop en rode sluitseinen achteraan; natte spoorstaven die het licht spiegelen; een verlicht binnendisplay.
- 15–17: zware regen.
- 18–19: Luik-Guillemins (Brussel–Keulen).
- 20–21: Frankfurt Hbf 's nachts.
  - In 9.6.1 was het beeld aan de achterkant volledig wit: de koplampspot zat op de verkeerde kop.
  - In de eerste 9.6.2-opname was het beeld aan de voorkant wit. Oorzaak: de bloom-pass smeerde de overbelichte grond over het hele scherm.
  - Die bug is gevonden dankzij deze vergelijking en opgelost (`bloomCap`, WebGL2 en WebGPU). Paren 20 en 21 zijn daarna opnieuw opgenomen.
  - Paar 20 toont nu de trein, het perron en de stad. Er blijft wel een sterke koplampgloed over het grote, verlichte grondvlak vóór de trein.
  - Een strengere grens (1,0 in plaats van 1,5) is uitgeprobeerd, maar veranderde daar weinig aan. Zie `LIMITATIONS.md`.
- Er zijn geen fouten in de logs van beide versies.

**5. Regressie verkeer en beveiliging (Node-simulatie)**

| | 9.6.1 | 9.6.2 |
|---|---|---|
| 175 routes × 1 speeluur: SPAD's | 2 | **0** |
| idem: aankomsten | 10 191 | 10 341 |
| idem: fouten | 0 | 0 |
| Brussel–Keulen, 2 h: vastgelopen treinen | 12 | **0** |
| Brussel–Keulen, 2 h: aankomsten | 32 | 44 |
| warmStart-SPAD osnabrueck-amersfoort / rotterdam-amsterdam | 1 / 1 | 0 / 0 |

- Grootste dalingen in aankomsten per route: rotterdam-amsterdam −4, en praha-ceske-budejovice, warszawa-gdansk en zuerich-st-gallen elk −2.
- Grootste stijgingen: bern-lausanne +25, gotthard +18, leipzig-hof +17.
- **Beveiliging (protFleet):** 19 routes × 30 min, 0 dwangremmingen en 0 overtredingen, gelijk aan 9.6.1.
- **validate-osm:** 26 routes, overal `spad: 0`.

**6. PZB/HUD-regressie (DE, in-game)**
- **`pzb961.cjs`** (München–Garmisch, Desiro HC, realistisch, 25 speelminuten): 22,2 km, **0 dwangremmingen**, **0 beeldframes met HUD > PZB**, 0 JS-fouten. In 9.6.1 was dat 23,4 km, met ook 0 en 0.
- **`hud961.cjs`** (zelfde route en trein, label 962):
  - 1000 Hz-bewaking: HUD 100 / PZB 158 km/h.
  - Dwangremming: **HUD 97 / PZB 97**, met diagnosepaneel.
  - Stilstand en na Frei: 85 / 85.
  - Beelden op desktop, tablet en telefoon in `docs/tests-9.6.2/hud/`.

**7. WebGPU, mobiel, geheugen**
- **`m7_96.cjs webgpu`:**
  - M7 met 5 GLB-rijtuigen, interieur met 88 zitplaatsen per rijtuig, trap naar het bovendek;
  - renderer `webgpu`, 0 fouten, 9 beelden zonder zwart beeld.
- **Bloom-fix in beide renderers gecontroleerd:** Frankfurt Hbf 's nachts, camera 20 m vóór de trein.
  - Vóór de fix: volledig wit beeld.
  - Na de fix: trein, perron en stad zichtbaar.
- **`mobile95.cjs`** (WebGL2-emulatie: iPhone 13, Pixel 7 en iPad Pro 11, alle in landschapsmodus): alle controles geslaagd, 0 JS-fouten. Gecontroleerd:
  - aanraakbediening;
  - HUD binnen beeld, zonder overlap;
  - routeprofiel;
  - tractie en rem via de touch-hendel;
  - beeld niet zwart.
- **Frametijden** (SwiftShader-emulatie, **geen telefoonmeting en geen fps-claim**). 9.6.1 en 9.6.2 zijn direct na elkaar gemeten in dezelfde container:

| Toestel | 9.6.1 | 9.6.2 |
|---|---|---|
| iPhone 13, mediaan | 166,8 ms | 183,3 ms |
| Pixel 7, mediaan | 183,3 ms | 183,3 ms |
| iPad Pro 11, mediaan | 1117 ms | 1133 ms |

  - Tijdens de 9.6.2-meting liep gedeeltelijk nog een ander browserproces, dus het kleine verschil is niet betrouwbaar.
  - Deze container is veel trager dan bij de 9.6-meting (toen 16,7 ms, de vsync-grens). Daarom zijn de cijfers niet te vergelijken met die uit 9.6.
- **`texleak95.cjs`** (8 minuten, 21,3 km):
  - het aantal texturen in de renderer blijft vlak, 172 → 180;
  - de verweesde texturen groeien niet (6–18, aan het einde 11);
  - geen nieuw lek, vergelijkbaar met 9.5 na de fix (166 → 177).

**8. Sandbox-update en rollback:** zie `docs/UPDATE-962.md`.
- update → rollback → update: elke stap geslaagd;
- 17 tabelhashes, sleutel en configuratie telkens identiek;
- de winkel blijft gesloten; login en cloud save werken.

**Niet getest:** echte GPU, Safari, macOS, Windows, echte telefoons en echte spelers; de echte Wheaterflow-server (bewust niet aangeraakt).

## 9.6.1 Intelligent Driving System (2026-12-15)
Ruwe resultaten en beelden: `docs/tests-9.6.1/`. "9.6" = `main` op `e4e5d31` met dezelfde testscripts. Alles is werkelijk uitgevoerd.

**1. Reproductie van het PZB-probleem (in-game, Chromium/SwiftShader)**
- **Opzet:** `tests/e2e/pzb961.cjs`, munchen-garmisch, Desiro HC (Zugart O), vanaf München Hbf, 25 speelminuten, moeilijkheid realistisch.
- **De bot volgt de HUD** en bedient Wachsam en Frei zoals een speler.
- **Controle per beeldframe:** de HUD-limiet ligt nooit boven de actuele PZB-bewakingssnelheid.

| | 9.6 | 9.6.1 |
|---|---|---|
| PZB-dwangremmingen | **5** (telkens restriktiv 25 km/h, HUD toonde 140) | **0** |
| Beeldframes met HUD > PZB | ≥ 20 (max. verschil **115 km/h**) | **0** |
| Afgelegd | 23,6 km | 23,4 km |
| SIFA-meldingen (autopiloot) | 5 | 0 |
| JS-fouten | 0 | 0 |

**Zelfde controle met ICE 3 op Berlin–Hannover** (vanaf Berlin Hbf, 20 speelminuten, 32,9 km): 0 dwangremmingen en 0 beeldframes met HUD > PZB.

**2. HUD 6.0 en noodremdiagnose (beelden 9.6 vs 9.6.1)**
- **Script:** `tests/e2e/hud961.cjs`. De autopiloot rijdt naar open baan; daarna volgt handmatig een 1000 Hz-beïnvloeding. De bot remt bewust niet, waarop een echte PZB-dwangremming volgt; dan stilstand en Frei.
- Beelden op desktop (1366×768), tablet en telefoon.

| Moment | 9.6 HUD / PZB (km/h) | 9.6.1 HUD / PZB (km/h) |
|---|---|---|
| 1000 Hz-bewaking | 100 / 159, "Volgende limiet —" | 100 / 159, "Volgende 85 km/h · PZB-curve", remmoment |
| Dwangremming | **140 / 97** | **96 / 96** + diagnosepaneel (oorzaak, zone, snelheden, remdruk, stappen) |
| Stilstand en na Frei | 140 / 85 | 85 / 85 |

- Beginner toont daarnaast een uitleg: "PZB 1000 Hz: voorsein 'stop verwachten'. Rem binnen 21 s tot 85 km/h …".
- 0 JS-fouten in alle drie de runs.
- Bestanden: `96_realistic_*`, `961_realistic_*`, `961_beginner_*`.

**3. Beschermde AI-vloot (Node)**
- **Script:** `tests/protFleet.mjs`. Elke AI-trein krijgt het beveiligingssysteem van zijn positie met echte magneten en bakens. De AI rijdt op de Speed Authority.
- 30 speelminuten per route, 19 routes.
- In 9.6 volgt dezelfde AI de 9.6-limieten zonder Authority, zoals de 9.6-HUD en -autopiloot.

| Route | Systemen | Dwangremmingen 9.6 | 9.6.1 | Sneller dan de bewaking (9.6.1) |
|---|---|---|---|---|
| hamburg-hannover | PZB | 45 | 0 | 0 |
| munchen-garmisch | PZB | 13 | 0 | 0 |
| berlin-hannover | PZB | 47 | 0 | 0 |
| brussel-koeln | TBL1+/PZB | 3 | 0 | 0 |
| oostende-brussel | TBL1+ | 0 | 0 | 0 |
| antwerpen-rotterdam | TBL1+/ATB-EG | 0 | 0 | 0 |
| luxembourg-troisvierges | KVB | 4 | 0 | 0 |
| kobenhavn-odense | ATC | 9 | 0 | 0 |
| garmisch-innsbruck | PZB | 14 | 0 | 0 |
| albula | ZSI 127 | 5 | 0 | 0 |
| basel-zuerich | ZUB | 0 | 0 | 0 |
| paris-lille | TVM 430/KVB | 42 | 0 | 0 |
| london-birmingham | AWS/TPWS | 0 | 0 | 0 |
| milano-bologna | SCMT/ETCS L2 | 6 | 0 | 0 |
| madrid-zaragoza | ETCS L2/ASFA | 8 | 0 | 0 |
| stockholm-hallsberg | ETCS L2/ATC-2 | 6 | 0 | 0 |
| warszawa-krakow | ETCS L2/SHP | 7 | 0 | 0 |
| praha-ceska-trebova | LS | 49 | 0 | 0 |
| wien-budapest | EVM/PZB | 25 | 0 | 0 |
| **Totaal** | 16 systemen | **283** | **0** | **0** |

**4. Unit- en scenariotests**
- `tests/authority961.test.mjs` (19 tests, in `npm test`).
- **Zugart per trein:** ICE 3, ICE 4, BR 146, NMBS M7, Desiro HC, TGV.
- **Scenario's:**
  - 140 → stop bij rood met Zugart O, M en U, waarbij de bestuurder de Authority volgt: 0 dwangremmingen;
  - een echte overschrijding geeft nog steeds een dwangremming;
  - Wachsam (bevestigen en te laat);
  - vertrek onder restriktiv (85/70 wisselend, einde na 1250 m);
  - 140 → 45-aankondiging (500 Hz-doel);
  - nadering van rood met 2000 Hz en Befehl;
  - Frei geldig en ongeldig, met reden; herstel na noodremming;
  - opslaan en hervatten tijdens bewaking (snapshot/restore);
  - LZB-onderdrukking;
  - systeemkeuze per positie (overgangen);
  - TBL1+/AWS/ASFA-bakens en LS/EVM-codes;
  - lange trein (staart in lagere zone);
  - remassistent en adhesie: droog, nat, sneeuw, blad, ijs;
  - Signalhaltfall: de test faalt zonder de fix;
  - HUD-broncontroles: de HUD rekent zelf niets uit, de live limiet per frame, en SIFA onder de autopiloot.
- **Beschermde vloot in de testsuite:** hamburg-hannover 1200 s, munchen-garmisch 1800 s, brussel-koeln 1200 s; 0 dwangremmingen en 0 keer boven de bewaking.

**5. Berlin–Hannover (SPAD-onderzoek)**
- **Oorzaak:**
  - instapsein S310 (Schönhausen (Elbe)) bleef groen na de passage van ICE 5104;
  - RE 5154 volgde het bezette perronspoor op;
  - de treinen reden op ~30 m van elkaar;
  - blokseinen S380/S384/S385 vielen 200–420 m vóór de volger (117 km/h) op rood.
- **Fix:** Signalhaltfall.
- **Met de OSM-snelheden:** 0 SPAD bij start om 06, 08, 12, 16 en 19 u. `validate-osm`: ok, 41 zones, 0 SPAD, 139 aankomsten. Daarom zijn de OSM-snelheden terug: `docs/speed/validated-961.json` telt 26 routes.

**6. Regressie**
- **25 OSM-routes** (`validate-osm`), 9.6 vs 9.6.1: alle geslaagd, SPAD 0 → 0, aankomsten 1350 → 1350.
- **Alle 175 routes met dienstregeling** (1 u AI vanaf 08:00):
  - SPAD's **8 → 2**, aankomsten **10156 → 10191**, 0 fouten;
  - opgelost: hamburg-berlin, lodz-warszawa, warszawa-gdansk, warszawa-poznan;
  - de 2 resterende (osnabrueck-amersfoort, rotterdam-amsterdam) vallen in de eerste fysicastap na de warme start (zie `LIMITATIONS.md`);
  - het aantal aankomsten verschilt op 11 routes met −3 tot +17.
- **`npm test`:** 453/453.
- **Platformtests met echte PostgreSQL 16:** 41/41.
- **Browser-e2e (WebGL2, SwiftShader):**
  - `hud90`: alle controles geslaagd (5 resoluties × 3 lay-outs, overschrijdingswaarschuwing, alle camera's, 0 fouten);
  - `m7_96`, `career96`, `sound96` en `cab96` (M7/ICE/TGV + GSM-R): alle geslaagd;
  - `texleak95`: geen lek; 168 → 183 → 184 renderer-texturen over 8 min (19,5 km), 0 JS-fouten.
- **Sandbox-update 9.6 EA → 9.6.1** (`deploy/scripts/update.sh` in Docker): geslaagd. Alle 17 tabelhashes, de sleutel en de configuratie zijn identiek; de winkel blijft dicht en de cloud save is leesbaar. Rollback en opnieuw updaten geven ook alles identiek (zie `docs/UPDATE-961.md`).

## 9.6 Early Access – regressie vóór de merge naar `main` (2026-12-15)
| Test | Script | Resultaat |
|---|---|---|
| Eenheids- en integratietests (game) | `npm test` | **434/434** geslaagd, 0 overgeslagen |
| Platformtests (echte PostgreSQL 16) | `cd platform-server && npm test` | **41/41** |
| Validatie OSM-snelheden (26 geïmporteerde routes) | `tools/speed/validate-osm.mjs` | 25 geslaagd (0 SPAD); Berlin–Hannover 3 SPAD → teruggezet naar 9.5 (daarmee 0 SPAD) |
| M7, Career/RailPhone, echte geluiden | `m7_96`, `career96`, `sound96` (WebGL2) | alle drie geslaagd (M7 0 JS-fouten; ritloon 50 → 75; 10/10 geluiden gedecodeerd) |
| Cabine M7/ICE/TGV + GSM-R | `cab96` | geslaagd: M7 (BE), ICE (DE), TGV (FR) – geen storing in normale stand, juiste storingen bij pantograaf neer en noodrem, GSM-R-antwoord in de landstaal |
| Textuurlek (8 min) | `texleak95` | geen lek: 170 → 184 → 175 renderer-texturen over 8 min (19 km), 0 JS-fouten |
| **Sandbox-update 9.5 → 9.6 EA** | `deploy/scripts/update.sh` in Docker | geslaagd; alle 17 tabelhashes, sleutel en config identiek; winkel dicht; cloud save leesbaar; rollback en opnieuw updaten ook identiek (zie `docs/UPDATE-96.md`) |

## 9.6 Beyond Reality (2026-12-15)
**Omgeving:** de ontwikkel-sandbox (Linux, Node 22, Chromium met **SwiftShader**: software-rendering, geen GPU). Telefoons en tablets zijn **emulaties**. Er zijn geen metingen op echte hardware.

| Test | Script | Renderer | Resultaat |
|---|---|---|---|
| Eenheids- en integratietests | `npm test` | – | **434 tests: 434 geslaagd, 0 mislukt, 0 overgeslagen** |
| Treinimport, cabinestoringen, GSM-R-antwoorden | `tests/import96.test.mjs` | – | 3/3 |
| M7 exterieur, cabine, beneden- en bovendek, trap, tussenverdieping, portaal | `tests/e2e/m7_96.cjs` | WebGL2 + WebGPU | alles geslaagd, 0 JS-fouten (9.5-vergelijking in `docs/tests-9.6/m7/`) |
| Statusscherm, storingen, GSM-R op M7, ICE, TGV | `tests/e2e/cab96.cjs` | WebGL2 | OK. De seinpost antwoordt in NL, DE en FR op basis van het echte rode sein. |
| Zwevende bomen en lantaarns (Oostende–Brussel, 4 punten) | `tests/e2e/floating96.cjs` | WebGL2 | Bomen: 0/9118 (9.5 en 9.6). Lantaarns: 139/3196 → **1/3196** (max. 0,35 m). |
| Referentie Oostende–Brugge (4 punten × 2 camera's) | `tests/e2e/ref96.cjs` | WebGL2 | 16 beelden, geen enkel zwart. Het landschap is visueel vrijwel gelijk aan 9.5 (zie LIMITATIONS). |
| Career 2.0: Jobs-app en ritloon naar de Bank | `tests/e2e/career96.cjs` | WebGL2 | OK. Saldo 50 → 75 € na een rit met €25 loon. |
| Echte geluiden laden en decoderen | `tests/e2e/sound96.cjs` | – | 10/10 gedecodeerd, lengtes zoals geknipt |
| Mobiel: iPhone 13, Pixel 7, iPad Pro 11 | `tests/e2e/mobile95.cjs` | **WebGL2 en WebGPU apart** | beide **ALLES GESLAAGD** (`docs/tests-9.6/mobiel/`) |

Uitvoeren: `NODE_PATH=/opt/node22/lib/node_modules node tests/e2e/<script> <uitmap> [webgl2|webgpu]`.

**Niet uitgevoerd in 9.6:**
- de volledige QA-reeks van 30 scenario's uit §35;
- metingen op echte GPU's, Safari of telefoons;
- een geheugentest over een lange rit (`mem95.cjs` niet opnieuw gedraaid).

## 9.5 Ultimate Realism & Platform (2026-12-14)
**Omgeving:** tenzij anders vermeld, de ontwikkel-sandbox (Linux-container, Node 22, Chromium met **SwiftShader**: software-rendering, geen echte GPU). Telefoons en tablets zijn **emulaties** (Playwright-apparaatprofielen). De desktopbuilds zijn getest op **echte GitHub-runners** (Windows Server en Ubuntu, zonder GPU). Niets is getest op Wheaterflow, op een echte telefoon of op macOS. WebGPU en WebGL2 zijn voor de mobiele test **apart** uitgevoerd (allebei met SwiftShader). De andere 9.5-browsertests liepen alleen met WebGL2.

| Test | Script | Omgeving | Resultaat |
|---|---|---|---|
| Unit- en integratietests game (incl. `speed95` 9, `desktop95`, `trains95` 4) | `npm test` | sandbox | 431 tests: 430 geslaagd, 0 mislukt, 1 overgeslagen |
| Platformtests (echte PostgreSQL 16), incl. `downloads95`, `store95`, `migrate` | `cd platform-server && npm test` | sandbox | 41/41 |
| Download Center in de browser: Control Center-upload 40 MB in 3 stukken (SHA server = browser), publiceren, downloadpagina NL/EN/FR/DE met OS-detectie, download via tijdelijke link met juiste SHA | `platform-server/test/e2e-downloads95.mjs` | sandbox, Chromium | 8/8 |
| Download Center API: rechten, tijdelijke/vervalste/verlopen links, intrekken, limieten, hervatten | `platform-server/test/downloads95.test.mjs` (in `npm test`) | sandbox | geslaagd |
| nginx: tijdelijke link 200 + SHA, Range 206, vervalst 403, `/_protected_downloads/` van buiten 404 | handmatig via poort 8094 | sandbox (Docker Compose) | geslaagd |
| Desktopapp end-to-end (10 stappen): poort, 401 vóór login, login, menu, BE-route gestreamd + gecachet, IT 403, offline token + vastgepinde sleutel, geen privésleutel, offline start met server uit, niet-gedownloade route geweigerd | `platform-server/test/e2e-desktop95.mjs` | sandbox, Electron, Xvfb, SwiftShader | 10/10 |
| Linux AppImage + DEB lokaal: starttest standalone en met server; DEB installeren, `.desktop`, verwijderen zonder resten | `npm run dist:linux` + `--smoke-test` | sandbox | geslaagd |
| **Build Factory run 2:** tests; Windows EXE stil installeren → starttest standalone en met server → verwijderen → map en Startmenu-snelkoppeling weg; Linux AppImage-start, DEB install/start/purge; checksums + manifest | `.github/workflows/build-factory.yml` | **echte** GitHub-runners | alle jobs geslaagd; niet ondertekend |
| Eurostar 16 rijtuigen 389,5 m, NS VIRM 6 rijtuigen 162,2 m in het spel, 0 JS-fouten; beelden niet zwart | Playwright, `docs/tests-9.5/game-*.png` | sandbox | geslaagd |
| Mobiel: aanraakbediening, rij-HUD binnen beeld, 0 overlap HUD ↔ knoppen, ℹ → routeprofiel 20 km zonder overlap, hendel met echte touch-events → tractie/rem, beeld niet zwart, 0 JS-fouten (iPhone 13, Pixel 7, iPad Pro 11, liggend) | `tests/e2e/mobile95.cjs` (WebGL2 en WebGPU apart) | **emulatie** | geslaagd met WebGL2 én WebGPU; na het oplossen van een overlap op telefoons (zie CHANGELOG) |
| Geheugen en texturen over een rit van 42,7 km (×16), plus classificatie van verweesde texturen vóór en na de fix | `tests/e2e/mem95.cjs`, `tests/e2e/texleak95.cjs` | sandbox | lek gevonden en opgelost; zie `PERFORMANCE.md` 9.5 |
| Serverupdate 9.4.1 → 9.5 met `update.sh` (101 accounts, 101 licenties, 100 saves): back-up, migraties 004 + 005, hashes van gegevens en sleutel gelijk, winkel dicht; de eerste poging zonder proxy rolde automatisch terug | handmatig, `docs/UPDATE-95.md` | sandbox (Docker Compose) | geslaagd |
| Store 3.0 in de browser: Control Center-kaart "Betaaltermijn" opslaan + "Nu controleren" | Playwright, `docs/tests-9.5/cc-store-terms.png` | sandbox | geslaagd |

**Niet uitgevoerd:** de volledige lijst van 28 praktijktests uit de opdracht (alleen de hierboven genoemde zijn gedaan), WebGPU voor de overige tests, echte telefoons, macOS, echte GPU, de echte server en echte SMTP.

## 9.4.1 Store & bankoverschrijving (2026-12-14)
| Test | Script | Resultaat |
|---|---|---|
| Platform: alle tests (echte PostgreSQL 16) | `cd platform-server && npm test` | 34/34 |
| Rechten (speler/support/admin/eigenaar), 2FA-stap, IBAN/OGM, bestelling, bevestigen, bedrag/mededeling verkeerd | `test/store.test.mjs` | geslaagd |
| Dubbele bevestiging (opeenvolgend en 8 gelijktijdig) | `test/store.test.mjs` | precies 1 betaling, 1 licentie, 1 auditregel; DB weigert 2e betaling |
| Echte verkoop pas als alles in orde is; demo 1×; databronnen geblokkeerd | `test/store-live.test.mjs` | geslaagd |
| Migratie 9.4 → 9.4.1 met bestaande gegevens, idempotent | `test/migrate.test.mjs` | geslaagd |
| Game | `npm test` | 414 tests: 413 geslaagd, 0 mislukt, 1 overgeslagen |
| Browserflow (bank instellen, openen in testmodus, bestellen, Mijn bestellingen, bevestigen, licentie actief), 0 JS-fouten | Playwright, `docs/tests-9.4.1/` | geslaagd |
| Update van de sandbox-installatie met `deploy/scripts/update.sh` (101 accounts, 101 licenties, 100 saves) | handmatig | geslaagd: back-up vooraf, 003 toegepast, gegevens-hashes en ondertekeningssleutel ongewijzigd, winkel dicht, `/api/status` v9.4.1 |

## 9.4 Online Platform (2026-12-14)

**Omgeving:** de sandbox, met Chromium en SwiftShader (software-rendering, geen echte GPU). Telefoons zijn **emulaties** (Playwright-apparaatprofielen), geen echte toestellen. De server draaide als Docker Compose-installatie in de sandbox, niet op de echte Wheaterflow-server.

| Test | Script | Resultaat |
|---|---|---|
| Unit- en integratietests game | `npm test` | 414 tests: 413 geslaagd, 0 mislukt, 1 overgeslagen |
| Unit- en API-tests platform (echte PostgreSQL) | `cd platform-server && npm test` | 22/22 |
| Stationstalen BE/CH, borden, alle sleutels per land | `tests/announce94.test.mjs` | 3/3 |
| Downloads: stilstand → opnieuw, 403 niet herhaald, pauze | `tests/packs94.test.mjs` | 4/4 |
| Docker: preflight, install, update, rollback, back-up, herstel, rooktest via nginx | `deploy/scripts/*`, `platform-server/test/deploy-smoke.mjs` | zie `docs/tests-9.4/server-deploy.md`; update + automatische rollback opnieuw getest na de pool-fix |
| Belastingstest 1–100 VU's (lokaal) | `platform-server/test/loadtest.mjs` | 100 VU's: 0 % fouten na de fix. Zie `docs/tests-9.4/loadtest.md`. **Geen spelercapaciteit.** |
| Website, account, 2FA, Control Center, online-poort, cloud-conflict pc ↔ iPhone-emulatie | browserscripts in de sandbox | schermafbeeldingen in `docs/screenshots-9.4/`; `main.js` laadt niet vóór het inloggen; vergrendelde route → 403 |

| e2e (echte invoer, controle op zwart beeld en actieve renderer) | WebGL2 | WebGPU |
|---|---|---|
| `journey93`: Oostende stad → station → perron → M7 bovendek → Brugge → plein | ✅ | (9.3 ✅; niet herhaald in 9.4) |
| `walk93`: plein → station → stad → winkel → aankoop → terug | ✅ | (9.3 ✅; niet herhaald in 9.4) |
| `controls93`, bijgewerkt voor de Mobile Edition: desktop W/D/N/Escape; Pixel 7: joystickzone met echte touch, RailPhone 📱/✕, rijhendel omhoog → tractie 96 %, omlaag → rem 96 % | ✅ 17/17 | ✅ 17/17 |
| `hud90`: 5 resoluties (1920×1080 tot 844×390) × 3 HUD-modi, overlapcontrole, overspeed-waarschuwing, alle camera's | ✅ | ✅ |
| `mem94`: 15 min rijden met autopilot ×16 (27,5 km Oostende → Brugge → verder); geometrieën, texturen, scène-objecten en JS-heap (`docs/tests-9.4/mem94_webgl2.json`) | ✅ heap 538–714 MB, schommelt en zakt terug (eind 605 MB); geometrieën dalen op de open lijn (1500 → 1035) en stijgen in Brugge door de stadslaag. ⚠ Texturen 181 → 356, maar deels terug; een lek is niet uitgesloten (zie LIMITATIONS) | niet uitgevoerd |

**Gevonden en opgelost in 9.4:**
- deadlock in de verbindingspool bij gelijktijdige eerste cloud saves (belastingstest);
- nginx gaf 503 in plaats van 429 bij een snelheidslimiet;
- `controls93` zocht nog de oude 9.3-touchbediening (de test is bijgewerkt; de nieuwe bediening werkt);
- de fouten in F15 (zie `CHANGELOG.md`).

**Niet getest:** echte GPU's, Safari/iOS, echte telefoons, Windows/macOS-desktop, de echte server, Cloudflare Tunnel, echte SMTP, echte betalingen (bewust).

## 9.3 Open World Life (2026-12-14)
Zelfde omgeving: Chromium met SwiftShader, geen echte GPU. WebGL2 en WebGPU zijn apart getest. Elke 9.3-e2e-test controleert nu ook:
- dat de gevraagde renderer echt actief is (`renderer actief`);
- dat het beeld niet zwart is (helderheid, spreiding en aandeel donkere pixels).

Een test faalt als de speler vastzit, een stap niet echt uitgevoerd is, de scène zwart blijft of er JS-fouten zijn. Alle stappen gebruiken echte invoer (toetsen, touch, E) of de spelfuncties die de UI ook gebruikt. Teleporteren telt niet als lopen.

| Verplichte praktijktest (opdracht §18) | Script | WebGL2 | WebGPU |
|---|---|---|---|
| 1. Appartement → station Oostende | `life93` | ✅ te voet, 160 m pad, stad → station zonder teleport | ✅ |
| 2. RailPhone-ticket | `life93` | ✅ Oostende → Brugge, € 8,40 spelgeld | ✅ |
| 3. Perron vinden | `journey93` | ✅ Perron 1 via navigatie (max. stap 0,05 m) | ✅ |
| 4. Instappen in een M7 | `journey93` | ✅ IC 505, open deur | ✅ |
| 5. Naar boven en zitten | `journey93` | ✅ trap naar het bovendek (y 2,63), zitplaats 55 met E | ✅ (screenshot toont het bovendek met reizigers) |
| 6. Reizen naar Brugge | `journey93` | ✅ zittend gereden tot halte Brugge | ✅ |
| 7. Uitstappen | `journey93` | ✅ opgestaan (E), uitgestapt, naar het stationsplein | ✅ |
| 8–9. Winkel en virtuele aankoop | `walk93` | ✅ boekhandel (fictieve naam), postkaart € 1,20 spelgeld | ✅ |
| 10. Hotel boeken en inchecken | `life93` | ✅ geboekt, te voet naar het hotel, ingecheckt, geslapen tot 07:00 | ✅ |
| 11. Tram in Oostende | `tram93` | ✅ meegereden met ticket en zelf bestuurd | ✅ |
| 12. Trein besturen zoals in 9.2 | `pro92 ride`, `keyboard`, `hud90` | ✅ rit aangekomen; 6/6 treinen via toetsenbord; HUD en alle camera's | ✅ `pro92 ride`, `hud90` |
| 13. Opslaan en herstellen | `life93` | ✅ open-wereldtoestand in de save, herstel van positie | ✅ |
| 14. Live en Offline | `live91`, `life93` | ✅ overdag 10/10 checks (echte iRail-vertrekken, kaart met GPS-, geschatte, geplande en gesimuleerde posities, Offline zonder netwerkverzoeken, nette melding zonder hub); slapen geweigerd in Live | ✅ 10/10 |
| 15. WebGPU en WebGL2 apart | alle bovenstaande | ✅ | ✅ |
| 16. Desktop- en mobiele bediening | `controls93` | ✅ W/D lopen, N RailPhone, Escape sluit; mobiel (Pixel 7): joystick met echte touch, 📱/✕, ▲ tractie, Rem+ | ✅ |

| Overige test | WebGL2 | WebGPU |
|---|---|---|
| `npm test` (unit) | **401 geslaagd, 0 mislukt, 1 overgeslagen** (geluidsmanifest: geen geluidsfragmenten, zie LIMITATIONS §14). Nieuw: `p93` test 7 (M7-trap op/af, elke zitplaats bereikbaar) | — |
| `station40` (5 stations, dag en avond, standpunt vanuit de stad) | ✅ Oostende, Brugge, Gent-Sint-Pieters, Brussel-Zuid, Antwerpen-Centraal | ✅ alle 5 |
| `city93` Brugge (echte straatbeelden) | ✅ 34 825 gebouwen, 2 422 winkels geladen | niet gedraaid |
| Stationsknopen (node, `tools/stationcheck.mjs`) | ✅ alle knopen bereikbaar, identiek aan vóór de nieuwe modellen | — |
| ZIP (`package_full.py --version 9.3`) | ✅ 2 298 bestanden, 175 routes, 361 treinmodellen, CRC/SHA na teruglezen; uitgepakt gestart (`node server.mjs`), route Oostende–Brussel geladen, 0 JS-fouten | — |

**Vergelijking met 9.2:** `SET=v93 node tests/e2e/compare_versions.cjs <map> <uit> <label>`. Identieke vaste standpunten in `main` (9.2) en `open-world-93`. Op de beelden zijn de nieuwe gebouwen voor Brugge, Gent-Sint-Pieters, Brussel-Zuid en Antwerpen-Centraal duidelijk te zien; de 9.2-modellen staan ernaast.

**Gevonden en opgelost tijdens het testen:**
- M7: de botsing onder de trap blokkeerde de trap zelf, waardoor het bovendek onbereikbaar was.
- M7: de zetels naast het trapgat hadden een gangpad van 0,37 m en waren onbereikbaar.
- De zitcamera keek in de eigen rugleuning.
- Escape opende het pauzemenu in plaats van de RailPhone te sluiten.
- Testfouten:
  - WebGPU-screenshots waren zwart omdat de test de paginascreenshot gebruikte in plaats van `renderer.capture()`; dat werd vroeger niet opgemerkt.
  - Het stadsstandpunt van `station40` lag bij Gent en Brussel-Zuid in een echt OSM-gebouw.

**Omgevingsafhankelijk:** `live91` faalde 's nachts (01:17 Brusselse tijd): zonder vertrekken was het bord leeg. Overdag geslaagd in beide renderers.

**Bekende fouten die niet opgelost zijn:** zie LIMITATIONS §20. De zwevende bovenleidingdraden bij de passagiersstart in Oostende komen met hetzelfde beeld ook in 9.2 voor.

## 9.2 vervolg – ontbrekende onderdelen (2026-12-13)
Zelfde omgeving (Chromium + SwiftShader, geen echte GPU). WebGL2 en WebGPU apart getest.

| Test | WebGL2 | WebGPU |
|---|---|---|
| `npm test` (unit) | **394 geslaagd, 0 mislukt**. Nieuw: `crossover92` (5: data, overlopen met traject en vrijgave in beide richtingen, openrijden, flankbescherming en 'wissel bezet', weigering bij halte), `atp92ext` (5: TBL1+, ATB-EG + Vv, KVB, ZUB) | — |
| `xo92`: overloopwissel X3 op Oostende–Brussel omleggen, tegenspoor op, terug via X4 | ✅ traject vastgelegd; tegenspoor max. 39,2 km/h (grens 40), HUD-chip, lat −2,25 m; terug via X4, traject vrijgegeven, grens weer 110; 0 tegentreinen in het traject, geen JS-fouten | ✅ max. 39,4 km/h, verder identiek |
| `walk92`: kopmaken te voet in een NMBS M7 (6 voertuigen) | ✅ geweigerd met rijrichting ≠ 0; door 5 rijtuigen gelopen (82 s speltijd, doorgangen, trappen M7) zonder teleport; achterste stuurpost ingenomen; 25 m teruggereden | ✅ identiek |
| `pro92` (regressie na de ATP-uitbreiding) | ✅ alle 4: rit aangekomen (14,7 spelminuten, 451 kWh, geen STS); koude start OK; rood: 23,8 km/h, TBL1+-noodrem, 36,2 m voorbij het sein; 4 viewports OK. De rit bevat net als vóór de uitbreiding één 'pzb'-gebeurtenis; de oorzaak daarvan is niet onderzocht. | — |

**Gevonden en opgelost:**
- Na het starten van het lopen keek de speler naar de cabinewand: `setCam('fp')` zette de kijkrichting terug op 0.
- M7-dubbeldekker onbegaanbaar: onder de trap was het gangpad 0,30 m (dubbele zitrij), de stoelbotsing stak in het gangpad (0,34 m vrij) en na een doorgang kwam de speler op het verkeerde niveau. Dat gold ook in de passagiersmodus. Nu: één zitplaats onder de trap, de botsing aan de gangpadzijde begint op 0,27 m, en het niveau wordt overgenomen.
- `xo92` vond eerst geen haalbaar traject: doorrijden door stations werd geweigerd, en haltes achter de trein telden mee. Nu worden alleen haltes vóór de uitrit geweigerd.

**Opmerking:** in `xo92` staat in het rapport één TBL1+-ingreep "rood sein gepasseerd". Die komt van de test zelf: die verplaatst de trein in één keer voorbij het rode uitrijsein van Oostende en wist de ingreep daarna. Het gaat niet om een fout in de overloopwissels.

## 9.2 Railway Simulation Pro (2026-12-13)
Alle tests zijn uitgevoerd in de container met Chromium en SwiftShader. Er is geen echte GPU gebruikt. Onder SwiftShader loopt de speltijd ongeveer 0,3× zo snel als de echte tijd; de tests versnellen de tijd waar dat nodig is. WebGPU en WebGL2 zijn **apart** getest. Resultaten en screenshots: `docs/tests-9.2/`.

| Test | WebGL2 | WebGPU |
|---|---|---|
| `npm test` (unit) | **384 geslaagd, 1 overgeslagen, 0 mislukt**. Nieuw: `physics92`, `signalling92`, `network92` (8), `cab92` (4), `ownapis92` (5), `events92` (5), `sound92`, `live92` (3), `perf92` | — |
| `pro92 ride`: volledige rit Oostende → Brugge, NMBS M7, autopiloot | ✅ aangekomen; 14,7 spelminuten, geen STS, 0 min vertraging, 451 kWh netto, geen JS-fouten | ✅ identiek (451 kWh) |
| `pro92 cold`: Expert-koude start vanaf een uitgeschakelde trein (hoofdreservoir 2 bar) | ✅ pantograaf geweigerd zolang niet klaar; batterij → stuurpost → … → remproef OK → klaar; 40 km/h bereikt en gestopt | ✅ identiek |
| `pro92 red`: vertrek tegen een rood uitrijsein (TBL1+) | ✅ trein rijdt weg (max. 23,7 km/h); TBL1+ geeft **noodrem aan het sein**; stilstand 36,2 m voorbij het sein, binnen de doorschietlengte; de STS is geregistreerd | ✅ 24,4 km/h, 36,3 m |
| `pro92 res`: HUD op 1920×1080, 1280×720, 1024×768 en 390×844 | ✅ geen horizontale overloop; panelen in beeld | ✅ |
| `shunt92`: wissel omleggen, zijspoor in, koppelen, uittrekken, ontkoppelen, kopmaken | ✅ W3 omgelegd; ZS3 ingereden (max. 9,5 km/h); 6 → 13 voertuigen (440 → 608 t); ≥ 40 m uitgetrokken; terug naar 6; cabine achter | ✅ alle stappen, max. 9,2 km/h; geen JS-fouten |
| Regressie `live91` (Live, Offline, Simulatie, zonder hub, live-kaart) tegen een echte hub | ✅ **10/10** | ✅ **10/10** |
| Regressie `packs90` (wereldpakket LU: installeren, pauzeren, hervatten, SHA-256-controle, herstel, verwijderen, offline laden) | ✅ geslaagd | — |
| Regressie `desktop90` (Electron-schil onder xvfb: rw://-protocol, platformdetectie, rit starten) | ✅ geslaagd (webgl2) | — |
| `tools/stationcheck.mjs`: looproutes van plein naar perron | ✅ Oostende 4/4, Brugge 4/4, Gent-Sint-Pieters 6/6, Brussel-Zuid 12/12, Antwerpen-Centraal 4/4, Luik-Guillemins 4/4 (geen blokkades of onoverbrugbare hoogteverschillen) | n.v.t. (geen rendering) |

**Gevonden en opgelost tijdens deze tests:**
- Het eerste `red`-scenario slaagde ten onrechte: de trein bewoog niet, omdat de M7 via de tractiehendel rijdt. Het scenario eist nu dat de trein rijdt én dat de beveiliging ingrijpt.
- Een uitgeschakelde trein toonde 80 kW hulpbedrijven. Die zijn nu 0 kW zonder hoofdschakelaar.
- De opstartchecklist werd afgeknipt. Ze toont nu de voortgang en de volgende 3 stappen.
- WebGPU-screenshots in offscreen-modus tonen alleen de HUD. De 3D-scène wordt daarom apart uitgelezen (`*_3d.png`).

**Niet uitgevoerd in 9.2:**
- FPS-metingen op echte hardware (M4, Windows-GPU, Safari).
- Live-tests tegen OVFlow- en Wheaterflow-servers: de endpoints zijn onbekend. De adapters zijn alleen getest met een nagebootste server (`ownapis92`).

## 9.1 Live Europe (2026-12-13)
Alle live-tests gebruiken **echte** internetbronnen via de RailWorld API Hub. De resultaten hangen af van het moment: aantallen en vertragingen zijn momentopnamen.

| Test | Resultaat |
|---|---|
| `npm test` | **340 geslaagd, 1 overgeslagen, 0 mislukt**. Nieuw: `tests/hub91.test.mjs` (11 tests: protobuf/GTFS-RT, ZIP via Range, CSV, zomertijd, interpolatie, cache, fetcher, hub-endpoints, bronnen). |
| `node tools/live/hubcheck.mjs` (echte bronnen) | **9/9 geslaagd**: Open-Meteo, iRail-bord Brussel-Zuid (echte vertragingen en perrons), OVapi-borden Amsterdam C. en Utrecht, gtfs.de-bord Köln Hbf, voertuigen NL/BE/DE, meldingen, statistiek. Ontbrekende sleutels: `RW_OPENMETEO_KEY` (nodig voor commercieel gebruik), `RW_WEATHERFLOW_TOKEN` + `RW_WEATHERFLOW_STATION`. |
| Voertuigen (koude cache) | NL ±2.030–2.040 GPS-posities (bus/tram/metro/veer) + ±380–390 geschatte treinen, DE ±230 geplande, BE 23–25 geschatte. iRail heeft koud ±20 s nodig. De hub geeft na 12 s de bronnen die al klaar zijn en meldt iRail als "wordt geladen"; de volgende aanvraag (±10 s later) bevat België binnen 1 s. |
| e2e `live91.cjs` **WebGPU** | **10/10**: actieve backend webgpu, echte klok (afwijking < 10 s), weer via de hub, 12 echte iRail-vertrekken op het bord met LIVE-label, drukte uit live gegevens (factor 1,11, 19 vertrekken binnen 30 min), kaart met alle vier soorten (GPS 2.034, geschat 391, gepland 235, gesimuleerd 9), Offline zonder één netwerkverzoek, Simulatie zonder bordaanvragen, zonder hub nette melding, geen JS-fouten. |
| e2e `live91.cjs` **WebGL2** | 9/10 in dezelfde run. Alleen `liveWeatherViaHub` faalde: Open-Meteo antwoordde op dat moment pas na 60,7 s (gelijktijdige Docker-build), waardoor ook de directe terugval binnen 6 s mislukte. Het spel viel netjes terug op standaardweer met een melding. Daarna is de weertime-out van de hub verkort (6 s, 1 herhaling). **Herhaling met koude hub-cache: 10/10** (GPS 2.040, geschat 382, gepland 223, gesimuleerd 6; BE 30). |
| Regressie (na de 9.1-wijzigingen, per renderer apart) | `smoke` geslaagd, geen JS-fouten · `webgpu90` WebGPU (actief: webgpu) **geslaagd** en WebGL2 (actief: webgl2) **geslaagd** · `hud90` WebGL2 en WebGPU geslaagd, geen mislukte controles · `windshield90` beide geslaagd · `journey81` **10/10** (instappen gebruikt de gesimuleerde dienst, onveranderd) · `motion` Stable + Realistic geslaagd. Niet opnieuw gedraaid: impostor90, godrays90, precip90, night90, look90, tunnel81, keyboard, quality90 (deze code is in 9.1 niet gewijzigd). |
| Docker `hub` | Image gebouwd (239 MB), container `(healthy)`, weer 8/8 HTTP 200, BE-bord OK, cache op het volume `/data` geschreven. |
| Docker `full` (spel + hub) | Image gebouwd (4,43 GB, /app 2,2 GB), container `(healthy)`. Spel geladen **vanuit de container**: Oostende–Brussel in Live World (WebGL2), 12 echte iRail-vertrekken, weer via de hub, geen JS-fouten. Niet getest op de HP EliteDesk zelf. |

## 9.0 deel 2 + fase 3 (2026-12-10)
| Test | Resultaat |
|---|---|
| `npm test` | **294/294** geslaagd, 0 mislukt. Geometrie, landgebruik en compatibiliteit gecontroleerd op alle 175 routes. Log: `docs/tests-9.0/npm_test_90d2.log`. |
| `tools/stationcheck.mjs --all` (3 shards) | **3332/3332** station-route-combinaties volledig bewandeld (3.010 unieke stations, 175 routes), 0 fouten. Rapport: `docs/tests-9.0/stationcheck_90e.json`. |
| e2e `tests/e2e/look90.cjs` (fase 3 grafiek) | gent-kortrijk-lille, profiel medium: 11 u (cabine en achtervolgcamera) en 20,6 u, geen JS- of shaderfouten. 20 gescande PBR-sets geladen, terreinlagen actief. Screenshots: `docs/tests-9.0/phase3/`. |

## 9.0 (deel 1)
| Test | Resultaat |
|---|---|
| `npm test` (unit- en integratietests, inclusief nieuwe `tests/p90.test.mjs`) | **183/183** geslaagd. Daarin: geometrie (geen keerlussen of sprongen) op alle 70 routes, landgebruik op alle 70 routes, compatibele standaardtrein per route, weer, profielen, auto-exposure, framerate-onafhankelijke fysica (30/60/144 fps en haperend). |
| `tools/stationcheck.mjs --all` (bereikbaarheid) | **1276/1276 stations** volledig bereikbaar, waarvan 494 op de nieuwe routes. Elk perron is bewandeld met Player.update (1/30 s). Rapport: `docs/tests-9.0/stationcheck.json`. |
| `tests/e2e/routes90.cjs` (8 nieuwe routes in de echte game, machinist, 20 s rijden) | **8/8**: Köln–Dortmund, Brussel–Charleroi, Paris–Lyon, Salzburg–Wien, Basel–Zürich, Utrecht–Eindhoven, Frankfurt–Fulda, Karlsruhe–Basel. Geen JS-fouten, landgebruik geladen, verkeer actief. Screenshots: `docs/tests-9.0/route_*.png`. |
| `tests/e2e/nav90.cjs` (navigatie naar elk doel, echte beweging) | Brugge: **7/7** doelen bereikt (4 perrons, winkel, ticketautomaat, uitgang). |
| `tests/e2e/tp90.cjs` (derdepersoonscamera) | Geslaagd. De camera staat 2,8 m achter de speler en wordt bij een muur ingekort tot 0,35 m; lopen werkt. Screenshot: `thirdperson_brugge.png`. |
| `tests/e2e/packs90.cjs` (wereldpakketten via `python3 -m http.server`) | Geslaagd: pauzeren na 2 bestanden, hervatten, SHA-256-controle, een bewust beschadigd bestand gedetecteerd en hersteld, verwijderen, en **offline laden via de service worker** met het netwerk uit. |
| `tests/e2e/tunnel81.cjs` (regressie, nu met auto-exposure) | Geslaagd: inrit 0,24, in de tunnel 0,22, uitrit 0,42 gemiddelde helderheid. Geen wit scherm (≤ 0,1 % uitgebrande pixels) en niet zwart. |
| `tests/e2e/journey81.cjs` (regressie: plein → onderdoorgang → trap → perron → instappen → lopen in rijdende trein → bovendek → uitstappen → plein) | **10/10** |
| `tests/e2e/assist81.cjs` (regressie: botsingsweergave, speler herstellen) | Geslaagd |
| `tests/e2e/cc90.cjs` (Control Center onder `python3 -m http.server`, spel in tweede tabblad) | Geslaagd: 70 routes in de kwaliteitstabel, dekkingskaarten en live prestaties (draw calls, chunks, geheugen) uit het spel |
| Live weer (Open-Meteo) | **Niet echt getest**: de API is niet bereikbaar vanuit de testomgeving. De WMO-mapping en de offline-terugval zijn getest. |
| Safari / M4 / echte GPU | **Niet getest** |


Alle resultaten hieronder zijn echt uitgevoerd in de ontwikkelomgeving: een Linux-container met Node 22 en Chromium met SwiftShader (software-rendering). Er is **niet** getest op echte GPU's, Windows, macOS of mobiele toestellen.



## 8.1 – uitgevoerd op 9 december 2026
Uitgevoerd in een Linux-container: Node 22 en Chromium met SwiftShader-softwarerendering (ongeveer 1–2 fps).
* **Safari is niet getest.** In deze omgeving zijn geen macOS, Safari of WebKit beschikbaar.
* **Niet getest op een echte GPU, op een M4-Mac of op een iPhone.**

| Test | Resultaat |
|---|---|
| `npm test` (unit/integratie) | **155/155 geslaagd**. Nieuw: `tests/p81.test.mjs` (9 tests): tunnelovergang, bereikbaarheid van Brugge, Brussel-Zuid, Hamburg en Frankfurt, randblokken en trapgaten, navigatie, optrekken/uitlopen/noodknop, en alle 65 rijtuigtypes begaanbaar met de dubbeldekstrap op en af |
| `tools/stationcheck.mjs --all` (bereikbaarheidsrapport) | **782/782 stations volledig bereikbaar**, inclusief een gesimuleerde wandeling (Player.update, 1/30 s) van het plein naar elk perron. Prioriteitsstations: zie `docs/tests-8.1/stationcheck_priority.json` |
| e2e `journey81.cjs` (Brugge → Oostkamp, passagiersmodus, NMBS M6 + HLE 18) | **geslaagd, 10/10 controles**. Plein → hal → trap → voetgangerstunnel (y −3,11) → trap → perron (y 0,76). Gesloten deur (0,89) niet passeerbaar op 0,11 m afstand. Instappen bij open deur zonder springen. Door de rijdende trein (15–20 km/h) naar het volgende rijtuig. Trap naar het bovendek (y 2,83). Uitstappen in Oostkamp, dan naar het plein. Grootste verplaatsing per stap 0,20 m (geen teleport) |
| e2e `tunnel81.cjs` Noord-Zuidverbinding (Brussel, NMBS) | **geslaagd** – gemiddelde schermhelderheid entry 0.29 / inside 0.27 / exit 0.49, 0 % uitgebrande pixels; koplamp aan in de tunnel |
| e2e `tunnel81.cjs` Siegburg (ICE, Köln–Frankfurt) | **geslaagd** – entry 0.28 / inside 0.27 / exit 0.40, ≤ 0,1 % uitgebrand |
| e2e `tunnel81.cjs` Anderlecht (Oostende–Brussel) | **niet afgerond**: binnen de tijdslimiet van 25 min haalde de trein onder SwiftShader de tunnel niet. Dit is geen fout, maar ook geen bewijs |
| e2e `assist81.cjs` (Brugge) | geslaagd – botsingsweergave (164 volumes) aan/uit; Speler herstellen (functie en knop) zet terug op de laatst geldige plek |
| e2e `lift.cjs` (regressie 8.0, Brugge) | geslaagd – lift onderdoorgang ↔ perron, roltrap tot boven |
| e2e `motion.cjs` (regressie 7.0/8.0) | geslaagd – Stable: cameratrilling 0, stapverhouding 1,0 |

Door de tests gevonden en opgelost:
* instappen vanaf het perron mislukte stil, omdat de interieurs niet werden aangemaakt;
* gangpad en doorgang in dubbeldeksrijtuigen te smal;
* het bovendek had geen trapgat in de vloer en het oog stak door het dak;
* zitbanken in het toilet;
* de koplamp stond midden in het rijtuig;
* de navigatie sprong over leuningen van 0,1 m heen;
* men kon onder een trap door lopen (Hamburg).

Screenshots: `docs/tests-8.1/shots/`. Diashow van de echte reis-screenshots (geen video-opname): `docs/tests-8.1/journey_brugge_oostkamp.mp4`. Regressies: `docs/tests-8.1/regress/`.

## 8.0 – uitgevoerd op 8 december 2026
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

## 6.0 – uitgevoerd op 4–6 december 2026
### `npm test` – 94/94 geslaagd
De 81 tests uit 5.0 slagen allemaal nog. Nieuw in `tests/v6.test.mjs`:
* affiene herprojectie heen en terug is de identiteit (< 1 cm);
* minstens 5 doorlopende reizen, elk zonder sprong, knik of kopmaken; de standaardtrein is op elk segment toegelaten;
* een samengestelde reis verwijst naar de DEM- en landgebruikgegevens van de bronroutes en kopieert ze niet;
* Oostende–Keulen: één tracé, stations in volgorde, landen BE → DE, overgangsstation één keer;
* nationale regels per land; VACMA (FR) remt pas na 60 s, SIFA (DE) na 35 s;
* GLB-manifest (bestanden, SHA-256, CC0, drie LOD-niveaus) en GLB-structuur (wielstellen, deuren, cabine-oog).

### End-to-end (Playwright, Chromium + SwiftShader)
| Test | Resultaat |
|---|---|
| `keyboard.cjs`: pijltjesbediening met **echte toetsaanslagen** bij **alle 60 treintypes** (56 elektrisch, 3 diesel, 1 stoom, waarvan 3 RhB-smalspoor op de Albulabahn) | **60/60 geslaagd**, geen JS-fouten |
| `cabs.cjs`: ICE 3-, TGV Duplex- en M7-cabine op de voorruit van het GLB-model, M7-interieur (2 dekken, > 40 zitplaatsen) | 3/3 geslaagd; M7 opnieuw gedraaid op 6 december na de correctie van de dekhoogtes (96 zitplaatsen, dekken op 0,78 en 2,63 m) |
| `megastations.cjs`: Liège-Guillemins, Frankfurt (Main) Hbf, Oostende | 3/3 geslaagd |
| `seamless.cjs`: reis Oostende – Keulen, vertrek Anderlecht, met automatische piloot over de overgang Brussel-Zuid | **zie hieronder** |

**Wat `keyboard.cjs` per trein controleert** (resultaten in `docs/screenshots-6.0/bewijs/keyboard_*.json`):
1. ↑ verhoogt de tractie, → verlaagt ze, ↓ verhoogt de rem en ← verlaagt hem (telkens minstens 10 procentpunt).
2. W verhoogt nog steeds de tractie (WASD als alternatief).
3. ↑ en ↓ lichten op de toetsenbalk op zolang ze ingedrukt zijn.
4. De toets *Tractie +* op de balk, met de muis ingedrukt, licht op en verhoogt de tractie.
5. Spatie zet de rem op 100 % (noodrem).
6. De balk is zichtbaar met de vier pijltjes en *Spatie*; de pagina scrolt niet (scrollY = 0).

De test houdt elke toets ingedrukt tot het effect zichtbaar is (maximaal 10 s), omdat SwiftShader soms minder dan 1 beeld per seconde haalt. Tijdens de test bleek de besturing in het spel de begrensde simulatiestap te gebruiken, waardoor toetsen bij een lage framerate traag reageerden. Dat is opgelost: de bediening volgt nu de echte tijd.

**`seamless.cjs` – gedeeltelijk:** de trein reed zonder herladen over de routegrens (zelfde pagina en spelinstantie, grootste sprong 315 m per 3 s, wereld rond de trein geladen, geen JS-fouten). Binnen de tijdslimiet van 25 minuten kwam hij met SwiftShader echter maar **712 m voorbij de grens**, niet de vereiste 1,2 km. De test geeft daarom `ok: false`. Op echte hardware is deze afstand niet gemeten.

### v5/v6-vergelijking
12 echte paren in `docs/screenshots-6.0/` (zie `LEESMIJ.md` daar). Eén standpunt is mislukt (Frankfurt, kopzijde) en weggelaten. Twee paren tonen weinig verschil.

### Niet getest in 6.0
* Windows en macOS op echte toestellen (de toetsbindingen gebruiken `KeyboardEvent.code`, dat op beide gelijk is).
* Echte GPU's, Safari, Firefox, mobiele toestellen.
* Een volledige rit over een hele doorlopende reis.

## 5.0 – uitgevoerd op 3 december 2026
### `npm test` – 81/81 geslaagd
De 56 tests uit v3/v4 slagen allemaal nog. Daarnaast zijn er **14 nieuwe tests** in `tests/v5.test.mjs`. De belangrijkste:
* **Compatibiliteit:**
  - ICE 3 wordt geweigerd op Brussel–Keulen (spanning), ICE 406 wordt toegelaten;
  - normaalspoor wordt geweigerd op de Albulalijn, de sandbox heft dat op;
  - **elke route heeft een toegelaten standaardtrein** (deze test vond 4 fouten in de data, die zijn hersteld).
* **Alle 60 treinen, meer dan 300 rijtuigen en hun interieurs** bouwen zonder één NaN-coördinaat. Dit is de regressietest voor de ICE-restaurantfout.
* De nieuwe treinen hebben hun eigen cabinetype (`tgv`, `nmbs`).
* **Assets:**
  - elk bestand in het manifest bestaat, de SHA-256 klopt en de GLB-kop is geldig (versie 2, juiste lengte);
  - LOD1 heeft minder driehoeken dan LOD0;
  - elke licentie is CC0, CC-BY 4.0 of MIT, heeft een https-licentiebron en staat in `assets/LICENSES.md`;
  - de reiziger en de vos hebben een skelet en een animatie.
* **Overstapgraaf:** Oostende → Brussel-Zuid → Keulen → Frankfurt is aaneengesloten, en elk overstapstation bestaat in zijn route.
* **Routes:**
  - er zijn minstens 19 routes en meer dan 2.300 km;
  - Paris Nord ligt niet in de RER-tunnel;
  - de eindpunten zijn Paris Nord en Lille-Europe.
* **Profielen:** Batterijbesparing heeft de FPS-limiet 30, Zeer laag heeft geen assets, Fotorealistisch heeft een grotere zichtafstand dan Cinematic.

### End-to-end (Playwright, Chromium + SwiftShader)
* `tests/e2e/transfer.cjs`: start op Oostende–Brussel en zet de trein op Brussel-Zuid. Daar verschijnt de knop *Overstappen*; in het menu is Brussel–Keulen kiesbaar. Na de keuze rijdt de speler op Brussel–Keulen met de ICE 406, zonder JS-fouten. Resultaat: **ok**.
* Rooktests met schermafbeeldingen (`tests/e2e/smoke.cjs`): Paris Nord – Lille-Europe (TGV-cabine) en het station Oostende (plein, hal, geanimeerde reizigers). Geen JS-fouten.
  - Bij Oostende zijn 135 asset-instanties en 6 wandelaars geteld via `AssetManager.summary()`.
* `tests/e2e/compare_versions.cjs`: 20 opnames per versie. De opgeleverde 4.0-zip en deze versie zijn opgenomen met dezelfde route, trein, starttijd (13:00), weer (helder), camera en profiel (Medium), zonder verkeer. Resultaat: **20/20 paren** opgenomen, met **0 JS-fouten** in beide versies. De v5-run liep de eerste keer vast op een screenshot-time-out, omdat v4 en v5 tegelijk draaiden. Het script probeert nu opnieuw, en v5 is daarna alleen gedraaid.
  - Visuele beoordeling per paar: zie `docs/screenshots-5.0/README.md`.
  - In 3 paren (04, 17, 20) verbergen de nieuwe perronoverkappingen de trein; dat is een regressie in die camerastandpunten.
  - In 3 paren (13–15, Antwerpen ondergronds) is geen zinvolle vergelijking mogelijk.

### Niet getest in 5.0
* Echte GPU's, mobiele toestellen, Windows en macOS.
* Prestaties (FPS): software-rendering is niet representatief, daarom zijn geen cijfers opgenomen.
* De volledige rit Oostende → Frankfurt in één sessie. De overstappen zijn wel afzonderlijk getest: de keten in de unittest, één overstap in e2e.

## 4.0 – uitgevoerd op 2 december 2026
### `npm test` – 56/56 geslaagd (24,4 s)
De 42 tests uit v3 slagen allemaal nog. Daarnaast zijn er **14 nieuwe tests** in `tests/v4.test.mjs`:
* **Landgebruik per route (8 tests):** het raster bestaat en dekt meer dan 97 % van de monsterpunten op 150 m en 400 m links en rechts van het tracé.
* **Polder Oostende–Brugge:** meer dan 35 % akker of weide, meer dan 1 % water en meer dan 2 % woongebied.
* **Water in het terrein:** in watercellen ligt het terrein meer dan 1 m lager dan zonder landgebruik, en de kleuren zijn eindig.
* **OSM-objecten Oostende–Brussel:** meer dan 50.000 gebouwen, meer dan 5.000 wegen en meer dan 1.000 waterlopen in de tegels, met geldige polygonen.
* **Boomsoorten:** alle 9 soorten bestaan; populier is zuilvormig, spar kegelvormig en wilg geknot.
* **Beveiliging per land:** BE TBL1+, NL ATB-EG, DE PZB; DK en CH niet PZB.
* **Open-Meteo:** de WMO-weercodes worden juist vertaald naar het weertype van het spel.

### End-to-end (Playwright + Chromium/SwiftShader)
| Scenario | Resultaat |
|---|---|
| Machinist op alle 8 routes met de standaardtrein, profiel Low | alle 8 starten in 4,2–6,3 s, **geen JS-fouten**. Draw calls bij de start: 520–854. |
| ICE 4 op de Albula (meterspoor, andere spoorwijdte) | start in 4,7 s, geen JS-fouten |
| 12 vaste vergelijkingsbeelden (`tests/e2e/compare.sh docs/screenshots/v4`) | alle 12 gemaakt, geen JS-fouten |

### Bugs die tijdens de 4.0-tests zijn gevonden en opgelost
* **Te lichte start van een nachtrit.** De omgevingsbelichting werd alleen om de 8 s vernieuwd en startte met de waarden van overdag. Ze wordt nu meteen vernieuwd als de zonnestand verandert.
* **Ongeldige maten in het ICE-interieur.** Een geometrie met NaN-waarden gaf een consolefout. Zulke geometrie wordt nu overgeslagen (`Batch.build`). De onderliggende ontbrekende parameter is nog niet gevonden.
* **Start zonder treinkeuze faalde.** Via het menu gebeurt dat nooit. Nu wordt de standaardtrein van de route gekozen.
* **Spoorterrein uit OSM was te zien als een grote grijze vlakte.** Het wordt nu getoond als een begroeid talud.
* **Afstandsbomen werden kaal.** Opgelost met alfa-mipcompensatie.
* **De ruitenwisser parkeerde diagonaal.**
* **De bovenleidingdraad stapelde zich op over chunks heen.**

## v3 – Unit- en integratietests (`npm test`) – 42/42 geslaagd
* `tests/core.test.mjs` (20 tests, sinds v2, bijgewerkt naar de OSM-geometrie):
  * Hamburg–Hannover heeft 16 stations plus Maschen en 22 OSM-bruggen; de maximale helling is 1,29 %.
  * Fysica, PZB, LZB en SIFA, interlocking en dienstregeling.
  * 2 uur verkeer met 0 roodseinpassages en 0 overlappingen.
* `tests/world.test.mjs` (18 tests):
  * Route-index: 8 routes in 7 landen.
  * Exacte geometrie en hellingen (Albula < 4,6 %, normaalspoor < 4,2 %).
  * Albula: Thusis ±40 m, Preda 1700–1850 m, Albulatunnel > 5 km, Landwasserviadukt aanwezig, meterspoor.
  * Brussel–Keulen: landsgrens BE→DE.
  * Netwerkgraaf: routering Luxembourg → Ettelbruck over het echte OSM-net (26–40 km).
  * Beveiliging: TBL1+, ATB-EG, ETCS/ATC.
  * **Verkeer: 1 uur simulatie per nieuwe route, telkens 0 roodseinpassages en 0 overlappingen.** Aankomsten per route bij de laatste run: Oostende–Brussel 39, Antwerpen–Rotterdam 82, Luxemburg 37, København–Odense 70, Garmisch–Innsbruck 31, Albula 73. Brussel–Keulen slaagt ook.
* `tests/server.test.mjs` (4 tests):
  * Spel en Control Center worden geserveerd, met gzip.
  * Pad-traversal en de DEM-cache zijn geblokkeerd.
  * Status bevat echte waarden voor CPU, RAM en data.
  * Importtaken alleen vanaf localhost en alleen voor bekende routes.

### Bugs die deze tests vonden en die zijn opgelost
1. **Spoornummers op gegenereerde stations.** Die waren in beide richtingen "1". Een tegentrein maakte daardoor het spoor "bezet" en het inrijsein viel vlak voor de trein op rood. Nu krijgen sporen richting +1 oneven en richting −1 even nummers.
2. **AI-remplanning.** Die negeerde de afdalende helling en de beladen massa, waardoor treinen te laat stopten bij korte stationsafstanden (Chur–Chur West, Aachen).
3. **Zware goederentreinen op de Ronheide-helling bij Aken (~3 %).** Een trein van 1381 t bleef staan en rolde terug. Nu:
   * kort `fitForRoute` goederentreinen in tot wat de loc kan trekken;
   * heeft de AI een terugrolbeveiliging.

## End-to-end tests (Playwright, `tests/e2e/smoke.cjs`)
| Scenario | Resultaat |
|---|---|
| Machinist op alle 8 routes met de standaardtrein (ICE 4, M6, ICE 3, VIRM, CFL KISS, IC3, Talent 2, Allegra) | start in 3,7–4,4 s, geen JS-fouten |
| Machinist I11 Brussel-Zuid | HUD toont TBL1+-lampen, melding "Beveiliging: TBL1+", geen JS-fouten |
| Machinist goederentrein BR 185 Brussel-Zuid, passagier Uelzen, treindienstleider Roosendaal | geen JS-fouten |
| Europakaart → klik op Chur | route Albula geladen, startstation Chur, trein RhB Allegra gekozen, geen JS-fouten |
| `world-preview.html`: Albulatunnel (binnen en portaal), Landwasser | tunnelbuis, verlichting en portaal renderen, geen JS-fouten |

Draw calls bij de start (profiel "low") liggen tussen 266 en 1390 per frame; Brussel–Keulen is de hoogste. Framerates onder SwiftShader zijn **niet representatief** en worden niet vermeld.

## Niet getest
* Docker-image bouwen en starten (de daemon is niet beschikbaar in de bouwomgeving).
* De server op een echte netwerkpoort (alleen de handler is getest).
* Echte GPU's, gamepad, touch en geluid.
* Een volledige rit van begin tot eind door een speler.

## 7.0 (werkelijke resultaten)
- `npm test`: 100/100 geslaagd (incl. `tests/v7.test.mjs`: cant-continuïteit, interpolatie, fixed-step, damp, presets, toetsen).
- `tests/e2e/motion.cjs` (koeln-frankfurt, ICE 3, synchroon gestuurde frames):
  - Stable: camera-afwijking t.o.v. cabine 0 m; 0 stilstaande frames bij 60 en 144 FPS (referentie zonder interpolatie: 29/59).
  - Realistic: afwijking 0,0003 m; 0 stilstaande frames (referentie: 30/59).
- `tests/e2e/keyboard.cjs`: 60/60 treinen geslaagd (pijltjestoetsen tractie/rem ongewijzigd).
- Bewijs: `docs/tests-7.0/` (motion.json, keyboard_*.json, screenshots). Gemeten in headless Chromium/SwiftShader; geen metingen op echte M4-hardware.

## 7.0.1 – P1 (treinen en stations, werkelijke resultaten)
- `npm test`: 104/104 geslaagd (incl. `tests/p1.test.mjs`: 51 GLB-modellen, sha256/glTF/LOD, lengte = spellengte, locomotief met twee koppen; 15 stations bouwen als doorgaand en als kopstation zonder NaN).
- `tests/e2e/glbtrains.cjs` (IC 101, FLIRT, ICE 4, HLE 18 + M6): 4/4 – alle rijtuigen GLB (8/8, 4/4, 12/12, 6/6), 3 LOD's, 0 JS-fouten.
- `tests/e2e/cabs.cjs` (IC 101, FLIRT, ICE 4, KISS): 4/4 – cabine volgt de voorruit van het model, 0 JS-fouten.
- `tests/e2e/megastations.cjs` (12 nieuwe stations): 12/12 – eigen bouwgroep in de scène, 0 JS-fouten.
- Niet in de game getest: de overige 10 nieuwe treinfamilies (wel unit-getest en als preview gerenderd).
- Bewijs: `docs/tests-7.0/p1/`.

## 7.1 – P1/P2 (werkelijke resultaten, 8 december 2026)
- `npm test`: **129/129 geslaagd**. Nieuw: `tests/p2.test.mjs`. Die test controleert:
  - 42 routes en 5.034 km;
  - voor elke nieuwe route: data, dienstregeling, landgebruik, alle via-stations en alleen toegelaten treinen;
  - de weer-terugval zonder NaN;
  - de shader-injectie;
  - 6 voertuigtypes.
- `tests/e2e/smoke.cjs`, 4 nieuwe routes:
  - Gotthard, Re 460;
  - Hamburg – Berlin, ICE 4, zware regen;
  - Bernina, Allegra, sneeuw, winter;
  - Basel – Bern, Re 460.

  Alle vier starten met 0 JS-fouten.
- Gevonden en opgelost: met `weather:"rain"` (geen geldige naam) werd de weertoestand NaN en het beeld volledig zwart. Dit bestond al vóór 7.1. Nu valt een onbekende naam terug op een alias of op `clear`.
- `tests/e2e/shop.cjs` (Celle, reizigersmodus): de speler loopt door de deur de winkel in via de echte botsingslogica. Afstand tot de toonbank 0,12 m, prompt "[E] Winkel Bäckerei", 0 JS-fouten.
- `tests/e2e/glbtrains.cjs` (14 nieuwe families): **13/14**.
  - Alle rijtuigen zijn GLB met 3 LOD's en er zijn 0 JS-fouten bij Re 460, VIRM, ICNG, AM96, AM08, Cityjet, IR4, CFL KISS, I11, IC2, Eurostar, Ouigo en M6.
  - BR 185 faalt de controle "alle wagens GLB": de locomotief is GLB, maar de 18 goederenwagens zijn procedureel. Er zijn geen JS-fouten.
- Niet getest:
  - plassen en sneeuw op echte hardware (alleen SwiftShader);
  - het nieuwe wegverkeer visueel (alleen unit-getest);
  - de andere 16 nieuwe routes zijn niet in de browser gestart. Ze zijn wel unit-getest op data, compatibiliteit en landgebruik.
- Bewijs: `docs/tests-7.0/p2/`.

## 7.2 – P3 (werkelijke resultaten, 8 december 2026)
- `npm test`: **134/134 geslaagd**. Nieuw is `tests/p3.test.mjs`. Die test controleert:
  - de 8 uitdagingen: stations, rijrichting, toegelaten trein en doelen;
  - de evaluatie van doelen;
  - het valideren, exporteren, importeren en opslaan van scenario's, en de beste score;
  - 60 willekeurige diensten: allemaal een toegelaten personentrein;
  - livreien: opslaan, toepassen, terugzetten en de sjabloonsleutel.
- `tests/e2e/p3.cjs`: **geslaagd**, met 0 JS-fouten.
  - Uitdagingenscherm met 8 kaarten.
  - Scenario-editor: opslaan met doel totaalscore ≥ 55 en exporteren als JSON.
  - Livrei-editor: preset "Nacht" voor ICE 4. In de rit is de romp `#1c1f2b` en er zijn 0 GLB-knopen.
  - Fotomodus: zwart-witfilter en vignet; de opgeslagen PNG is 184 KB.
  - Uitdaging "Zuinig door Utrecht": start op amsterdam-arnhem met NS VIRM. Een gesimuleerd eindrapport geeft "Uitdaging gehaald", en de beste score (92) is bewaard.
- Niet getest: een volledig gereden uitdaging van begin tot eind.
- Bewijs: `docs/tests-7.0/p3/`.

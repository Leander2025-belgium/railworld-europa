# RailWorld Europe 10.1 — Connected Realism: status per onderdeel

Uitgebracht als 10.1.0: `main`, tag `v10.1.0`. Niet automatisch op de productieserver gezet (de eigenaar installeert handmatig). Alle tests in de ontwikkelcontainer draaien
in headless Chromium met **SwiftShader (softwarerendering)** of WebKit/Firefox van Playwright; desktopbuilds draaien op
GitHub-runners (virtuele machines, geen echte GPU). **Niets hieronder is op echte GPU-hardware, een echte Mac of een echte
Safari getest**, tenzij het er uitdrukkelijk bij staat.

Statuswaarden: **volledig** (gebouwd en getest), **gedeeltelijk** (een deel gebouwd/getest; wat ontbreekt staat erbij),
**ontbrekend** (niet gebouwd), **niet gevalideerd** (gebouwd, maar de vereiste test kon hier niet: echte hardware, echte
Safari, echte spelers).

## 1. Stability Engine
| Onderdeel | Status | Bewijs / opmerking |
|---|---|---|
| Fixes 10.0.1/10.0.2 behouden (menu, knopteksten/-acties, noodmodus, diagnose, service worker, cachemigratie, Cloud Save-init, nginx `/play/` 1024, account/licentie, HTTP/2) | volledig | in `connected-realism-101` (commit 2783034); `tests/boot101.test.mjs`, `tests/boot1002.test.mjs`, menu101, h2burst1002 |
| WebGPU-tunnelroutes Bologna–Firenze en Praha–České Budějovice, herhaald bij verschillende tijd/weer/kwaliteit | gedeeltelijk: 28/30 geslaagd | eindcode, `docs/tests-10.1/final/tunnel_matrix/`: geen zwart beeld, geen fouten, 362 tunnelmetingen. 2 mislukt: Bologna–Firenze 20:30 regen Ultra, WebGPU/WebGL2-helderheid 0,58 < 0,6 (criterium niet verlaagd). De WebGL2-beelden bevatten de HUD; zonder HUD gemeten 0,91 (Bologna) en 0,94 (Praha), `docs/tests-10.1/final/tunnel_zonder_hud/` | `tests/e2e/tunnel101.cjs`, `docs/tests-10.1/tunnel101/` |
| Volledige Docker-webinstallatie met HTTPS, HTTP/2, authenticatie en bestaande browsercaches | volledig (sandbox, zelfondertekend certificaat) | update 10.0.2 → 10.1, rollback en opnieuw update: rc 0, database identiek, HTTP/2-burst 229 × 200 in drie browsers; bestaande browserprofielen behouden (WebKit, Firefox; Chromium zonder service worker door het testcertificaat). Niet getest: Cloudflare en je echte certificaat. `docs/UPDATE-10.1.md` §5 | `docs/tests-10.1/sandbox/upgrade-1002-101/` |

## 2. Geheugen en prestaties
| Onderdeel | Status | Bewijs / opmerking |
|---|---|---|
| Vieruurstest WebGPU (`?gpuOffscreen`) | volledig (SwiftShader) | 240 min, `?gpuOffscreen`, Paris–Montpellier: heap mediaan 616 → 625 MB (+1,5 %), 0 oude werelden, 0 fouten; `soak4h_webgpu_eind*` | `docs/tests-10.1/soak/` |
| Vieruurstest WebGL2 (met foutregistratie) | volledig (SwiftShader) | 240 min, Paris–Montpellier, met foutregistratie: heap 392 → 379 MB (−3,3 %), 0 fouten; `soak4h_webgl2_eind*` | idem |
| Langetests schrijven voortgang, fouten en metingen meteen weg | volledig | `soak4h_rc2.cjs` (JSONL per minuut + elke fout), `tools/soak/eval.mjs` evalueert ook onderbroken runs |
| ≥ 15 % minder renderbelasting | gedeeltelijk | WebGL2 High −16 %, Ultra −58 %; WebGPU High −11,5 % (doel niet gehaald) — `docs/PERFORMANCE-10.1.md` |
| ≥ 15 % minder piekgeheugen | ontbrekend (doel niet gehaald) | piek −5 tot −11 %, eindgeheugen −13 tot −14 %; reden in PERFORMANCE-10.1 |
| < 5 % heapgroei over 4 uur | volledig (SwiftShader) | WebGL2 −3,3 %, WebGPU +1,5 % (mediaan eerste → laatste uur); `docs/MEMORY-10.1.md` | |
| Geen lekken bij nieuwe ritten | volledig (SwiftShader) | `docs/tests-10.1/eind/restart_*.json` |
| Automatische kwaliteit | gedeeltelijk | logica + unittest; niet gevalideerd op echte hardware |
| Echte GPU-metingen (FPS, VRAM, geïntegreerde GPU's) | niet gevalideerd | geen echte GPU beschikbaar; procedure `docs/HARDWARE-BENCH-10.1.md` |

## 3. Train Experience 7.0
| Onderdeel | Status | Bewijs / opmerking |
|---|---|---|
| Functiematrix prioriteitstreinen (M7, M6, AM08, AM96, HLE18, HLE19, ICE3, ICE3neo, ICE4, ICNG, VIRM, e320, e300, TGV Duplex, Railjet, FLIRT) | volledig | `docs/trains-101-matrix.md` |
| Interieurs: stoelnummers, 1e/2e klas, bagagerekken, toiletten, trappen dubbeldeks, restaurant/bistro, infoschermen, verlichting, vrij lopen, transparante ramen | gedeeltelijk | alle 16 treinen hebben 1e+2e klas, toiletten, stoelnummers zonder dubbels; indeling schematisch, niet volgens fabrikantplattegrond — `docs/TRAINS-10.1.md` |
| Cabines: tractie-/remhendel, ETCS-DMI, GSM-R, deuren, stroomafnemer, hoofdschakelaar, wissers, instrumentverlichting, koude start, remproef, cabinewissel | gedeeltelijk | bestonden al (procedureel per type); ICE 4-zijpanelen toegevoegd; cabinewissel M6/VIRM hersteld (walk92); geen nieuwe treinspecifieke cabinemodellen |
| Animaties (deuren, stroomafnemers, wielen, draaistellen, verlichting, bestemmingsborden) | gedeeltelijk | bestaand; stroomafnemers ICE 3/3neo toegevoegd; ICE 4, ICNG, VIRM, AM08, AM96, e320/e300, FLIRT nog zonder (geen referentie) |
| Geluid (Sound 4.0, opnames) | ontbrekend | synthese per omvormerfamilie, geen nieuwe opnames |
| Nieuwe Blender-modellen | ontbrekend in 10.1 | 25 treinen zonder GLB (lijst in TRAINS-10.1) |
| Schermafbeeldingen en functionele tests | volledig | `docs/screenshots-10.1/te7/` (15), `docs/tests-10.1/te7/` |

## 4. Connected Europe 7.0
| Onderdeel | Status | Bewijs / opmerking |
|---|---|---|
| Kanaaltunnel speelbaar (Franse zijde, tunnel, Britse zijde, HS1, St Pancras, e320/e300, elektrificatie, snelheden, beveiliging) | volledig | route `london-lille`; `docs/CONNECTED-EUROPE-10.1.md` |
| Internationale dienstregeling Kanaaltunnel | gedeeltelijk | gegenereerd patroon naar het echte aanbod, geen officiële dienstregeling |
| Doorgaande internationale treinen zonder fictieve overstap | volledig waar de spoorgraaf het toelaat | 30 doorgaande reizen (10.0.2: 15); geweigerde reizen met reden in NETWORK-10.1 |
| 12 prioriteitsverbindingen | gedeeltelijk | 5 volledig doorgaand, 5 gedeeltelijk, 2 ontbrekend — `docs/NETWORK-10.1.md` |
| ≥ 200 kwaliteitsroutes | ontbrekend (doel niet gehaald) | 185 |
| Lange reizen ICE, Eurostar, TGV, Railjet, EuroCity, Nightjet | gedeeltelijk | doorgaande reizen met Eurostar, TGV, ICE, Railjet en EuroCity; seamdrive getest voor Eurostar, TGV en Railjet; **geen Nightjet-reis** (echte Nightjet-lijnen niet volledig in het netwerk, niets verzonnen) — NETWORK-10.1 §Lange reizen |

## 5. Seamless
| Onderdeel | Status | Bewijs / opmerking |
|---|---|---|
| Overgang tijdens het rijden zonder laadscherm, sprong, dubbele trein | volledig (SwiftShader) | seamdrive: London–Paris, London–Brussel, Paris–Karlsruhe, Perpignan–Barcelona, München–Budapest (Salzburg, Wien) |
| Overgangen op 80/120/160/200/250/300 km/h | niet gevalideerd | alle 43 grenzen liggen in stations met 60 km/h; hogere snelheid daar niet toegelaten door de lijn, dus niet getest |

## 6. Eindvalidatie
Volledig rapport: `docs/TESTREPORT-10.1.md`; ruwe resultaten `docs/tests-10.1/final/`.

| Onderdeel | Status | Bewijs / opmerking |
|---|---|---|
| Alle 185 routes, WebGL2 en WebGPU, dezelfde gamecode | volledig (SwiftShader) | `qa_gl` en `qa_gpu`: 185/185 |
| npm test | volledig | 795/795 |
| Live Data reproduceerbaar (vaste klok + testdienstregeling, dag/nacht/diepe nacht) | volledig | `live101fixed_2` in beide renderers; echte livedata: `live91_gl/gpu` |
| Kanaaltunnel, Eurostar, internationale reizen | volledig voor wat bestaat | `channel101` 11/11 per renderer; ontbrekende verbindingen in `docs/CONNECTED-EUROPE-10.1.md` |
| Seamless tijdens het rijden | volledig (SwiftShader) | `seamdrive_gpu` 8/8, `seamdrive_gl_2` 8/8 (eerste WebGL2-poging 6/8 onder zware belasting, bewaard) |
| Tunnelmatrix | gedeeltelijk | 28/30; zie sectie 1 |
| Geheugenvergelijking 10.0.2 ↔ 10.1 | volledig gemeten, doel niet gehaald | piek −10 % (WebGL2), −4 % (WebGPU); `docs/MEMORY-10.1.md` |
| Multiplayer lokaal | volledig, na fix | fout gevonden en opgelost (d56082e), `mp97_2` geslaagd |

## 7. Release Factory
Conceptrelease **`v10.1.0-full-20261229-2125`** (draft, commit a837a54), gebouwd door de workflow "RailWorld full ZIP" met de
desktopbuilds van Build Factory-run 52610140705 (gamecode d56082e + desktopfix 2e3d9de).

| Bestand | Status |
|---|---|
| `RAILWORLD-EUROPE-10.1.0-FULL.zip` (2 delen + `.sha256`) | volledig: na download SHA-256 en manifest OK; uitgepakt getest (`docs/tests-10.1/release-zip/`) |
| Windows `RailWorld-Europe-10.1.0-Setup-x64.exe` | volledig (GitHub-runner): gebouwd + starttest; niet ondertekend |
| Linux `RailWorld-Europe-10.1.0-x86_64.AppImage`, `RailWorld-Europe-10.1.0-amd64.deb` | volledig (GitHub-runner): gebouwd + starttest |
| macOS `RailWorld-Europe-10.1.0-macOS-arm64.dmg` / `.zip` | gebouwd en gestart op een macOS-runner van GitHub (virtuele machine, arm64): DMG koppelen, app starten, gebruikersgegevens behouden bij update. **Niet ondertekend/genotariseerd, niet op een echte Mac getest** |
| `SHA256SUMS-desktop.txt`, installatiescripts (`railworld-installeren*.sh/.ps1/.bat/.command`), `INSTALL.md`, `CHANGELOG.md` | aanwezig |
| Serverupdate | `docs/UPDATE-10.1.md` (exacte commando's, tag, SHA-256); serverkant ongewijzigd sinds 10.0.2 |

Opmerkingen:
- De releasetitel is de standaardtitel van de workflow ("RAILWORLD EUROPE 10.1.0 — FULL (2026-12-29)").
- De losse documenten in de release zijn de standaardset van de workflow (o.a. `STATUS-10.0.md`, `TESTS-RC2.md`). De
  10.1-documenten (`STATUS-10.1`, `TESTREPORT-10.1`, `UPDATE-10.1`, `MEMORY-10.1`, `CONNECTED-EUROPE-10.1`) staan in het ZIP
  onder `docs/`.
- `docs/UPDATE-10.1.md` in het ZIP noemt de tag nog niet: die bestond pas na de build. Op de branch staat de versie met tag.

## 8. Bekende beperkingen
- Geen echte GPU, Mac, iPhone of Safari: alle grafische tests zijn SwiftShader/WebKit-emulatie.
- Multiplayer: alleen lokaal getest, niet publiek geactiveerd, geen capaciteitsclaim.
- Winkel: echte bestellingen blijven uit; geen echte betalingen.
- macOS-DMG: afhankelijk van een beschikbare macOS-runner, niet ondertekend/genotariseerd.

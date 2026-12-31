# Status RailWorld Europe 10.2.0 – Performance & Experience

Branch `performance-experience-102`. Versie 10.2.0 vanaf commit d7a5b17. **Niet gemerged naar `main` en niet geïnstalleerd op
een productieserver.**

Status per onderdeel van de opdracht:
- **gedaan**: gebouwd en gemeten of getest;
- **deels**: een deel is gebouwd of gemeten, wat ontbreekt staat erbij;
- **niet gehaald**: gemeten, maar het doel is niet bereikt;
- **niet gemeten**: niet te meten zonder echte hardware.

Alle prestatiecijfers komen uit de container: SwiftShader-softwarerendering, geen echte GPU, iPhone of Mac. Zie `docs/PERFORMANCE-10.2.md`.

## 1. Memory Engine 4.0

| Punt | Status | Bewijs / toelichting |
|---|---|---|
| Geheugen per subsysteem analyseren | gedaan | `src/core/memScan.js`, `docs/tests-10.2/memory/README.md` §1, `docs/tests-10.2/final/memscan_*` |
| Dubbele geometrieën, texturen, materialen, treinmodellen en wereldobjecten onderzoeken | gedaan (geometrie + texturen) | memScan zoekt geometrieën met identieke inhoud en texturen met dezelfde bron. Materialen en treinmodellen alleen via de textuur- en geometriedelen; er is geen aparte materiaalvergelijking. |
| Texture streaming, compressie, pooling, cache | deels | fotoscansets op aanvraag; KTX2 (bestond al); OSM-buffers vrij; borden en stations slapen op afstand; CPU-kopieën vrij na upload. Geen nieuwe object-pool. |
| Ongebruikte GPU-resources tijdig vrijgeven | gedaan | afgebroken wereldblokken worden volledig vrijgegeven (lek in `distCull` gedicht); warme start geeft wat de nieuwe rit niet gebruikt vrij |
| iOS: geen geheugenproblemen of afsluiten | deels, **niet bewezen op het toestel** | MemoryGuard grijpt in op de GPU-schatting, ook zonder `performance.memory`. Er is geen iPhone-meting. |
| Adaptief geheugenbudget | gedaan | budget = apparaat + profiel + GPU-schatting (`tests/mem102b.test.mjs`) |
| **−25 % piekgeheugen zonder zichtbaar kwaliteitsverlies** | **niet gehaald** | Gemeten −2 % tot −8 % piek-PSS (3 runs mediaan; `docs/tests-10.2/memory/ab102/RESULTS.md`). Verder omlaag kan alleen met zichtbare kwaliteitsverlaging; daarvoor is jouw akkoord nodig. |

## 2. Instant Loading Engine 2.0

| Punt | Status | Bewijs / toelichting |
|---|---|---|
| Koude start, warme start en gecachte route onderscheiden | gedaan | alle drie gemeten (`docs/tests-10.2/load/RESULTS-2.0.md`) |
| Eerder gespeelde routes aanzienlijk sneller | **deels / niet gehaald** | Gecacht scheelt maar 0–1 s tegenover koud: het bouwen van de wereld domineert. Warme start: sneller onder WebGPU en bij Oostende mobile, maar **trager** in de 2 high-scenario's onder WebGL2. |
| Gegenereerde wereldgegevens cachen | deels | Procedurele texturen worden in een worker voorberekend; wereldpakketten staan in de cache. De opgebouwde wereldgeometrie wordt **niet** tussen sessies bewaard. |
| Niet-essentiële onderdelen pas tijdens het spelen laden | gedaan | verre steden slapen; voorverwarmen na het eerste beeld; fotoscansets op aanvraag |
| Web Workers | deels | procedurele texturen in een worker (byte-identiek). Wereldgeometrie draait nog op de hoofdthread. |
| Achtergrondtaken zonder nieuwe haperingen | deels | voorverwarmen in tijdsblokjes. In de soepelheidsmeting heeft 10.2 bij achtergrondtaken onder WebGL2 meer blokkades van meer dan 200 ms (94 tegen 73), maar ze zijn korter (p99 1080 tegen 1255 ms). |
| Alle laadfasen ≥ 5 herhalingen per scenario | gedaan | 3 scenario's × 2 renderers × 3 startsoorten × 5 herhalingen × 2 versies; 0 fouten |

## 3. Mobile HD en Ultra Mobile

| Punt | Status | Bewijs / toelichting |
|---|---|---|
| Geen nieuwe vastlopers of oververhitting door de hogere resolutie | **niet gemeten** (geen hardware) | Maatregelen: 60→30-terugval, energiebesparing, resolutievloer, adaptieve kwaliteit |
| Stabiele 30 FPS op ondersteunde smartphones | **niet gemeten** | Benchmark op het toestel nodig (`docs/TESTVERSIE-10.2.md`) |
| 60 FPS aanbieden op geschikte toestellen | gedaan (aangeboden), **niet gemeten** | profiel Ultra Mobile met automatische terugval naar 30 (`src/core/fpsCap.js`, `tests/mobile102b.test.mjs`) |
| Bovenleiding, sporen, cabines, schaduwen, texturen optimaliseren | deels | MSAA (bovenleidinglijnen zonder trapjes); dwarsliggers in blokken met afstandsgrens; kleine delen zonder schaduw; schaduwkaart en textuurgrootte per profiel. **Niet gedaan:** aparte LOD voor bovenleiding of cabine. |
| Betere anti-aliasing zonder overmatige GPU-belasting | gedaan (MSAA 4×), GPU-belasting **niet gemeten** | `docs/tests-10.2/mobile/GRAFIEK-10.2.md` |
| Grafische kwaliteit automatisch aanpasbaar | gedaan | dynamische resolutie, adaptief niveau, FPS-terugval, automatische profielkeuze |
| Scherpe cabine-instrumenten bij lagere wereldresolutie | deels | De resolutie zakt in de cabine nooit onder 90 %, plus 8× anisotrope filtering. De instrumenten worden **niet** apart op volle resolutie getekend. |
| Energiebesparingsmodus | gedaan | uit / automatisch op batterij / altijd: maximaal 30 FPS en een resolutie van maximaal 85 %. Nu ook snel te kiezen in de mobiele instellingen. |
| Mobiele interface: knopgroottes, rotatie, multitouch | zie eindvalidatie | `tests/e2e/mobile102.cjs` → `docs/tests-10.2/final/mobile102/` (emulatie, geen echt toestel) |

## 4. Algemene soepelheid

| Punt | Status | Bewijs / toelichting |
|---|---|---|
| Gemeten: RailPhone, instellingen, machinist ↔ lopen, regen, sneeuw, nacht, achtergrondtaken, druk station, instappen | gedaan | `docs/tests-10.2/smooth/RESULTS.md`: FPS, 1%-low, p95/p99, blokkades van de hoofdthread |
| Uitstappen, rondlopen in stations, volledige overstap | **niet gemeten** | De trein stopte niet binnen de meettijd. Het wandelen van de straat naar het perron is overgeslagen; alleen het overstapmenu is gemeten. |
| Internationale wereldwissels | zie eindvalidatie | `seamcross_gl/gpu` in `docs/tests-10.2/final/` |
| Camerawissels | gedaan | WebGPU max 832 → 82 ms (`docs/tests-10.2/camera/README.md`) |
| Open punt | – | De wissel naar nacht geeft in 10.1 én 10.2 af en toe een blokkade van 1,3–2,1 s (WebGPU) |

## 5. Echte hardwaretests

| Punt | Status |
|---|---|
| Instructies voor een beveiligde testversie naast productie op de eigen server | gedaan: `docs/TESTVERSIE-10.2.md` deel C (aparte map, eigen poort, alleen localhost/SSH-tunnel of Tailscale-adres, token, automatische stop, schrijft niets) |
| Benchmark op iPhone en MacBook | **door jou uit te voeren**. Er zijn nog geen hardwareresultaten; ze komen in `docs/tests-10.2/hardware/`. |

## 6. Eindvalidatie

Zie `docs/TESTREPORT-10.2.md` (resultaten per test, met rc) en `docs/tests-10.2/final/`.

# RailWorld Europe 10.0 — prestatieverslag (Performance Engine)

Status: **in ontwikkeling** op branch `next-generation-100`. Dit verslag bevat uitsluitend echte metingen; waar iets niet
gemeten kon worden staat dat er expliciet bij.

## Meetopstelling

- Scène: benchmark-scenario **Station Gent-Sint-Pieters (spits)** — route Oostende–Brussel, 08:06, verkeer en reizigers aan,
  camera op perronhoogte met langzame pan (`runBenchmark({ scene: 'station' })`, knop *🚉 Stationstest* in Grafisch → Benchmark).
- Script: `tests/e2e/stationload100.cjs` (draw calls, driehoeken en CPU-tijd per frame + uitsplitsing per objectgroep).
- Omgeving: headless Chromium met **SwiftShader (software-GPU)** in de ontwikkelcontainer, profiel *Hoog*, 1100×640, WebGL2.
  - Draw calls en driehoeken zijn renderer-tellingen (`renderer.info`, incl. schaduwpasses) en zijn hardware-onafhankelijk.
  - FPS en frametijden onder SwiftShader zijn **niet** representatief voor echte hardware en worden hier niet als
    prestatieclaim gebruikt. Er is **geen** MacBook Air of HP ProBook getest; zie "Meten op eigen hardware".

## Resultaat zware stationsscène (gemiddelde per frame)

| Stap | Draw calls | Driehoeken | Δ draw calls | Δ driehoeken |
|---|---:|---:|---:|---:|
| Nulmeting (commit d8fe37d) | 4 559 | 14 833 535 | — | — |
| + boom-LOD per chunk op camera-afstand (impostors > 700 m) | 3 674 | 7 060 260 | −19 % | −52 % |
| + borden 2 i.p.v. 6 draw calls, masten/behuizingen in stationsbatch, culling wegverkeer | **2 480** | **6 621 875** | **−46 %** | **−55 %** |

Doel uit de opdracht: ≥ 30 % minder renderbelasting in zware stationsscènes bij vergelijkbare beeldkwaliteit → **gehaald
voor draw calls en driehoeken** (gemeten). CPU-tijd per frame onder SwiftShader daalde van p50 1080 ms naar 906 ms, maar die
meting liep deels gelijktijdig met een andere test en de softwarerenderer domineert; dit getal is geen hardwareclaim.

### Beeldkwaliteit (A/B, identieke camerastandpunten, `tests/e2e/compare98.cjs`)

| Opname | Gem. absoluut verschil (0–255) | Pixels met verschil > 16 |
|---|---:|---:|
| Gent-Sint-Pieters perron | 0,01 | 0,02 % |
| Gent-Sint-Pieters luchtbeeld | 0,09 | 0,15 % |
| Volgcamera boven het station | 1,15 (belichtingsruis) | 0,15 % |

## Wat er veranderd is

1. **Boom-LOD op camera-afstand** (`vegetation.js` `treeLodSwitch`, `world.js`): voorheen hing het detailniveau alleen af van
   de laterale afstand tot het spoor, waardoor bomen langs het spoor tot kilometers vooruit volledig (lod0, met schaduw)
   getekend werden. Nu krijgt elke chunk ook een impostor-set; verder dan 700 m (hysterese 80 m) wordt omgeschakeld.
   Impostors werpen geen schaduw en kosten 1 draw call per soort i.p.v. soort × variant × hout/blad.
2. **Borden** (`geo.js` `boxByMat`): spoornummer-, stationsnaam- en perronborden hadden zes materiaalgroepen (zes draw calls);
   de indexbuffer wordt nu per materiaal gegroepeerd → twee draw calls, identiek beeld.
3. **Stationsbatch**: masten en behuizingen van spoornummerborden en perronaanwijzers gaan mee in de samengevoegde stationsgeometrie.
4. **Wegverkeer** (`roadTraffic.js`): `frustumCulled = false` vervangen door een correcte begrenzingsbol over alle wegen van de
   chunk; verkeer verder dan 1,5 km langs het spoor wordt niet getekend (< 3 px per voertuig; simulatie stopte al op 2,5 km).

## Meten op eigen hardware (MacBook Air, HP ProBook)

Grafisch → Benchmark → **🚉 Stationstest (±2 min)**; daarna **Frametijden (CSV)** voor de ruwe frametijden per frame
(`renderer;profiel;scenario;frame;frametijd_ms;cpu_ms`) en *Rapport (JSON)* voor draw calls, driehoeken, geheugen en GPU-naam.
Deze metingen zijn nog niet uitgevoerd; resultaten worden pas in dit verslag opgenomen wanneer ze op die toestellen gemeten zijn.

## Controle na nachthemel + schaduwen (commits 5f9245b, 1c05dd5)

Zelfde scène (Gent-Sint-Pieters, profiel high, WebGL2, SwiftShader), op dezelfde dag gemeten:

| versie | draw calls | driehoeken |
|---|---|---|
| 5a3c0e5 (vóór deze fase) | 2528 | 6,86 M |
| 1c05dd5 (nachthemel + schaduwen) | 2549 | 6,48 M |

- Hoofdpass per objectgroep identiek (1527 → 1528, verschil = 1 auto). Het verschil van ~20 calls zit in de schaduwpass
  (vooruit geschoven schaduwvak bevat andere schaduwwerpers).
- Dezelfde basisversie mat eerder 2480 calls: de meting varieert per run (verkeer, timing) met enkele procenten.
- Ten opzichte van 9.8 (4559 calls / 14,83 M driehoeken): −44 % draw calls, −56 % driehoeken in deze run.
  De eerder gerapporteerde −46 % ligt binnen de meetspreiding; in volgende fasen wordt dezelfde vergelijking herhaald.

## Deterministische benchmark (10.0)
`DET=1 node tests/e2e/stationload100.cjs <uit.json>`: zelfde stationsscène, maar **zonder variabele belasting**: andere treinen,
auto's en reizigers verborgen, speltijd bevroren, 24 vaste camerastanden (elke stand 3 frames vastgehouden, geteld in het
laatste frame). Telt de statische wereld plus de eigen trein. Ook in het spel via `runBenchmark(app, { deterministic: true })`.

| versie | draw calls (2 runs) | driehoeken |
|---|---|---|
| 5a3c0e5 (vóór nachthemel/schaduwen) | 2420 | 6,31 M |
| huidige 10.0 (mist, lichtbalans, schaduwen) | 2428 / 2432 | 5,88 M / 5,90 M |
| 9.8 (main 5c76659, zelfde test en camerastanden) | 4452 / 4390 | 14,20 M / 13,90 M |

Deterministisch, 10.0 tegenover 9.8: **−45 % draw calls, −58 % driehoeken** (gemiddelde van de twee runs). De eerder
gemelde −46 % / −55 % (niet-deterministische meting) blijft dus behouden. Bij 9.8 is de spreiding groter (1,4 %): daar
worden nog niet alle dynamische objecten via dezelfde lijsten beheerd.

Spreiding tussen twee runs: 0,2 % (zonder deze modus: 1,8 % en meer). De kleine rest komt van het streamen van bomen/LOD's.

## Release candidate 10.0.0-rc.1 (2026-12-25)
`DET=1 node tests/e2e/stationload100.cjs`, met dezelfde scène en dezelfde 24 camerastanden. De meting is gedaan na alle
Train Experience 5.0-modellen, de interieur- en cabinekits en Premium Belgium:

| versie | draw calls | driehoeken |
|---|---|---|
| 10.0.0-rc.1 | **2545** | **6,08 M** |
| 9.8 (gemiddelde van 2 runs) | 4421 | 14,05 M |

Resultaat: **−42 % draw calls** en **−57 % driehoeken** tegenover 9.8. De eis was minstens 30 %.

Het zijn tellingen van de renderer (SwiftShader, WebGL2, profiel Hoog). Het zijn geen FPS-metingen op echte hardware.

## Release candidate 10.0.0-rc.2 (2026-12-26)
Zelfde meting (`DET=1 node tests/e2e/stationload100.cjs`, Gent-Sint-Pieters spits, 24 vaste camerastanden, WebGL2, profiel Hoog),
nu mét TAA (standaard aan in Hoog) en de RC2-geheugenwijzigingen. Ruwe uitvoer: `docs/tests-rc2/stationload_rc2_det.json`.

| versie | draw calls | driehoeken |
|---|---|---|
| 10.0.0-rc.2 | **2540** | **6,11 M** |
| 10.0.0-rc.1 | 2545 | 6,08 M |
| 9.8 (gemiddelde van 2 runs) | 4421 | 14,05 M |

Resultaat: **−43 % draw calls** en **−56 % driehoeken** tegenover 9.8 (eis: minstens 30 %); tegenover RC1 gelijk (−5 calls, +0,5 %
driehoeken). Geheugen (JS-heap) in RC2: zie `docs/MEMORY-RC2.md`. Renderer-tellingen onder SwiftShader; geen FPS-claim.

## 10.0.0-rc.2 eind (commit 2518505, 2026-12-27)

SwiftShader in een container met 4 kernen; **geen hardwarebenchmark**, geen FPS-claim.

| Meting | WebGL2 | WebGPU |
|---|---|---|
| Tekenaanroepen, mediaan over 180 routes (profiel Laag, 20 s na laden) | 941 | 231 (WebGPU telt per pass anders; niet onderling vergelijkbaar) |
| Laadtijd tot rijden, mediaan / max | 11 s / 21 s | 12 s / 25 s |
| Framegap grensovergang p50 / p95 (`seamcross100`) | 235 / 651 ms | 19 / 89 ms |
| CSM (alleen WebGPU, Ultra en hoger) | — | +77 tot +163 tekenaanroepen afhankelijk van de scène (`docs/GRAPHICS-RC2.md`) |

De framegaps in SwiftShader zeggen niets over echte GPU's; ze dienen alleen om regressies tussen versies te zien. Het profiel Hoog
blijft 2540 tegenover 4421 tekenaanroepen in 9.8 (−42 %, deterministische stationsscène, ongewijzigd t.o.v. RC2).
Rijdraad: de 1-pixellijnen verdwijnen nu verder dan 600 m van het midden van hun stuk (geen extra tekenaanroepen).
Treinmodellen: 53 726 driehoeken minder over 55 GLB's.

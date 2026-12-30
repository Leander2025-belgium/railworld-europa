# Memory Engine 4.0 – geheugenonderzoek en metingen 10.2

Alle cijfers komen uit een container **zonder GPU**: Chromium met SwiftShader (softwarerendering). Het "GPU-geheugen" staat
daar in het GPU-proces, in gewoon RAM. Het zijn **versievergelijkingen op dezelfde machine, geen hardwaremetingen**. De echte
iPhone- en MacBook-cijfers komen pas uit de benchmark op jouw toestellen (zie `docs/TESTVERSIE-10.2.md`).

## 1. Analyse per subsysteem (Keulen–Frankfurt, ICE, profiel high, WebGL2, na 60 s)

Methode:
- `src/core/memScan.js` (`memScan(scene)`): inventaris van de scène per subsysteem. Per subsysteem tellen we geometrie, texturen
  en materialen. Dubbele geometrie spoort het script op via een inhoudsvingerafdruk, dubbele texturen via de bron.
- Een heap-snapshot van de renderer (CDP), met de eigenaarspaden van elke ArrayBuffer.

Wat de JS-heap vasthield (snapshot van 326 MB, waarvan 239 MB ArrayBuffer-data):

| Bron | MB | Bevinding | Maatregel 10.2 |
|---|---|---|---|
| KTX2-mipmaps van 9 scansets (baksteen, pleister, metaal, hout, gras, bos, zand, kasseien, staal) | 35,4 | Ze werden bij elke rit geladen. 6 sets werden in deze rit nooit gebruikt, dus nooit geüpload en dus ook nooit vrijgegeven. | **Scansets op aanvraag** (`scanned.js`: `ensureSet`). Tot een set echt nodig is, gebruikt het materiaal een gedeelde 1×1-placeholder. Daarna wisselt de textuur zonder dat het materiaal of de shader opnieuw gebouwd wordt (`bindSet`, WebGL-uniform en WebGPU-textuurnode). |
| OSM-bouwbuffers (F32) | ~40 | De closure `groundH` deelde zijn V8-context met de bouwlijst `acc`. Zo bleven alle tussenbuffers van elk OSM-blok vastzitten. | `acc.clear()` na het bouwen (`osmFeatures.js`) |
| Terrein-DataArrayTextures (tdA/tdN) | 18 | Ze zitten in een modulecache en zijn nodig om in een nieuw spel opnieuw te uploaden. | Bewust behouden |
| `world.lcBuf` (bodemgebruik) | 21 | Gedeeld met LandCover. De worker krijgt een kopie. | Behouden: wordt gebruikt |
| Canvastexturen (213 stuks) | 59 CPU / 79 GPU | Vooral de stationsborden: een DSA van 1024×200 en vertrekborden van 1024×512 per station, ook voor stations op kilometers afstand. | **Borden slapen**: stations verder dan 900 m van de camera tekenen hun borden niet meer. Het canvas krimpt dan naar 1×1 en de textuur wordt vervangen door een 1×1-momentopname. Onder 700 m wordt het bord weer opgebouwd. |

Scène-inventaris (memScan) van dezelfde rit:
- geometrie 67,5 MB;
- texturen 91 MB (canvas 79 MB).

Dubbele geometrie, texturen, materialen en treinmodellen: zie §1b. Die cijfers komen uit een nieuwe memScan-meting op de eindcode.

Verdere maatregelen:
- **Stations: wek- en slaapafstand per geheugenprofiel** (`memory.js` `MEM_PROFILES`). Op een toestel met 4 GB worden
  stations gewekt vanaf 1500 m en slapen ze vanaf 2300 m (was 2200/3200 m). Bij geheugendruk worden die afstanden nog
  kleiner, met een ondergrens van 1200/1800 m.
- **Adaptief GPU-budget**: `sceneGpuMB(scene)` schat het GPU-geheugen van de scène. Het geheugenprofiel bepaalt het budget:
  450 MB bij 4 GB, 900 MB bij 8 GB, 1600 MB bij 16 GB. Loopt de schatting boven het budget, dan doet de
  MemoryGuard (`perf98.js`) hetzelfde als bij te veel heap:
  - kleinere wereldradius;
  - stations sneller laten slapen;
  - verre blokken vrijgeven.

  Dit werkt ook op Safari/iOS, dat geen `performance.memory` heeft. Daar was het budget eerder blind.
- **Warme start** (`rendering/warmStart.js`): bij een tweede rit in dezelfde sessie gaan geometrie en texturen van de oude
  wereld meteen vrij, nog vóór de nieuwe rit laadt. Alleen de kleine materialen blijven staan tot het eerste beeld.
- Bugfix bij het onderzoek: `displays.js` (`pageOf`) gaf een TypeError bij borden zonder tekst.

Resultaat van deze fixes op de JS-heap aan het eind van de rit (WebGL2): 391 → 368 MB (OSM-fix) → 347 MB (scansets op
aanvraag). De geheugen-A/B hieronder meet het volledige verschil, met herhalingen.

Beeldkwaliteit: screenshot van Köln Hbf vanuit de drone, vóór tegen na:
- WebGPU: 0 pixels verschil;
- WebGL2: 732 van 518.400 pixels (0,14 %), visueel identiek.

## 2. Geheugen-A/B 10.1 tegen 10.2 (herhaald)

- Script: `tools/bench/memab102.sh` (hervatbaar) → `tests/e2e/mem102.cjs`.
- Scenario's:
  - Keulen–Frankfurt (ICE, high);
  - Oostende–Brussel (M7, mobile).
- Elk scenario in WebGL2 en WebGPU, telkens 3 herhalingen per versie, 120 s.
- Ruwe JSON: `ab102/`.
- Rapport: [`ab102/RESULTS.md`](ab102/RESULTS.md), gemaakt met `node tools/bench/memab102report.mjs`.

Gemeten per run:
- RSS van alle browserprocessen (elke 250 ms);
- **PSS** (`/proc/<pid>/smaps_rollup`), dat gedeeld geheugen tussen het renderer- en het GPU-proces maar één keer telt;
- JS-heap (CDP `Runtime.getHeapUsage`, elke 500 ms) en de JS-heap na gc aan het eind.

Resultaat (mediaan van 3 runs, piek-PSS in MB):

| Scenario | 10.1 | 10.2 | verschil |
|---|---|---|---|
| Keulen–Frankfurt, high, WebGL2 | 2031 | 1898 | −7 % |
| Keulen–Frankfurt, high, WebGPU | 3178 | 3117 | −2 % |
| Oostende–Brussel, mobile, WebGL2 | 1704 | 1564 | −8 % |
| Oostende–Brussel, mobile, WebGPU | 2354 | 2281 | −3 % |

Verder gemeten:
- JS-heap aan het eind: −15 % (KF WebGL2) en −20 % (KF WebGPU). Op Oostende blijft die gelijk.
- JS-heap-piek op Oostende (mobile, WebGL2): −44 %.
- GPU-proces bij de piek, KF WebGL2: −14 %.

**Doel −25 % piekgeheugen: NIET gehaald.** De piek wordt bepaald door twee posten die deze maatregelen nauwelijks raken:
- het GPU-proces: render targets, schaduwkaarten en geüploade buffers;
- het native geheugen van het rendererproces.

Verder omlaag gaan kan alleen nog met minder render targets, kleinere schaduwkaarten of lagere textuurresoluties per profiel.
Dat is een zichtbare kwaliteitsverlaging. Die is niet zonder jouw akkoord doorgevoerd.

## 3. Oudere tussenmetingen (WebGPU, piek-RSS, 120 s)

| run | piek | renderer | gpu-proces |
|---|---|---|---|
| 10.1 (a) | 3564 | 1737 | 1498 |
| 10.1 (b, herhaling) | 3748 | 1901 | 1520 |
| 10.2 zonder voorverwarmen (3 runs) | 3464 / 3745 / 3581 | 1672–1864 | 1463–1548 |
| 10.2 met voorverwarmen (2 runs) | 3775 / 3926 | 1766–1908 | 1680–1688 |

- Gedicht lek: `distCull` hield afgebroken wereldblokken vast. Vóór de fix was er +850 MB JS-heap na 12 km; na de fix
  454 MB (10.1: 434 MB).
- Open punt: in de runs van 120 s blijft de ICE onder SwiftShader in de stationsstop van Köln Hbf staan. De meting
  dekt dus het laden plus een druk station, niet de streaming tijdens het rijden. Die streaming meten de vieruurstests.

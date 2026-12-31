# RailWorld Europe 10.2 – Performance & Experience: metingen en techniek

> **Alle cijfers in dit document zijn gemeten in de ontwikkelcontainer.** Die omgeving bestaat uit:
> - headless Chromium met **SwiftShader**, een softwarematige GPU op 4 CPU-kernen;
> - geen echte grafische kaart, geen iPhone en geen Mac.
>
> Wat de cijfers wel zeggen: de verhouding tussen 10.1 en 10.2, op dezelfde machine, met dezelfde scripts en dezelfde scenario's.
> Wat ze niet zeggen: hoeveel FPS je op je eigen toestel haalt.
>
> Echte hardwaremetingen doe je met de beveiligde testversie (`docs/TESTVERSIE-10.2.md`) en de ingebouwde benchmark
> (`docs/HARDWARE-TEST-10.2.md`).

De broncode van 10.2.0 (commit d7a5b17) is, op het versienummer na, gelijk aan de code van de geheugen- en laadmetingen (commit a853528).
Controle: `git diff a853528 d7a5b17 -- src` bevat alleen `src/core/version.js`.

## 1. Memory Engine 4.0

Details: [`tests-10.2/memory/README.md`](tests-10.2/memory/README.md) en [`tests-10.2/memory/ab102/RESULTS.md`](tests-10.2/memory/ab102/RESULTS.md).

**Wat er veranderd is**
- Fotoscansets (PBR-texturen) worden op aanvraag geladen in plaats van allemaal bij de start.
- OSM-opbouwbuffers van steden worden na de opbouw vrijgegeven.
- Borden en stations op afstand gaan slapen.
- Een geheugenlek is gedicht: `distCull` hield dwarsliggers van afgebroken wereldblokken vast, en daarmee het hele blok.
  - Gemeten: +850 MB JS-heap na 12 km.
  - Na de fix: 454 MB. In 10.1: 434 MB.
- Voorverwarmen maakt geen extra GPU-buffers meer aan.
- CPU-kopieën worden na de upload vrijgegeven waar dat veilig kan (`gpuOnly`).
- Het adaptieve geheugenbudget krijgt een GPU-schatting, ook in Safari/iOS, waar `deviceMemory` ontbreekt.
- Een inventaris per subsysteem en een opsporing van dubbele geometrieën en texturen (`src/core/memScan.js`, `tests/e2e/memscan102.cjs`).
  De resultaten staan in `tests-10.2/final/memscan_*`.

**Gemeten**: piekgeheugen (PSS over alle browserprocessen), mediaan van 3 runs per versie, 120 s rijden.

| Scenario | 10.1 | 10.2 | verschil |
|---|---|---|---|
| Keulen–Frankfurt, high, WebGL2 | 2031 MB | 1898 MB | −7 % |
| Keulen–Frankfurt, high, WebGPU | 3178 MB | 3117 MB | −2 % |
| Oostende–Brussel, mobile, WebGL2 | 1704 MB | 1564 MB | −8 % |
| Oostende–Brussel, mobile, WebGPU | 2354 MB | 2281 MB | −3 % |

- JS-heap aan het eind: −15 % (KF WebGL2) en −20 % (KF WebGPU).
- JS-heap-piek op Oostende mobile (WebGL2): −44 %.

**Doel −25 % piekgeheugen zonder zichtbaar kwaliteitsverlies: NIET gehaald.** De piek zit vooral in twee posten:
- het GPU-proces: render targets, schaduwkaarten en geüploade buffers;
- het native geheugen van de renderer.

Verder omlaag gaan kan alleen met kleinere schaduwkaarten, minder render targets of lagere textuurresoluties per profiel. Dat is een
zichtbare kwaliteitsverlaging en is niet zonder akkoord van de eigenaar gedaan.

**iOS**: echte iPhone-geheugenmetingen ontbreken. iOS kan Safari-tabbladen sluiten bij te veel geheugen. Wat 10.2 daaraan doet:
- De geheugenbewaking (MemoryGuard) grijpt nu ook in op basis van de geschatte GPU-data van de scène. In 10.1 zag die in Safari niets,
  omdat `performance.memory` daar ontbreekt.
- iPhones krijgen het profiel Mobile HD alleen met WebGPU.

Of het onverwacht afsluiten daarmee verdwenen is, is **niet bewezen** zonder test op het toestel.

## 2. Instant Loading Engine 2.0

Details: [`tests-10.2/load/RESULTS-2.0.md`](tests-10.2/load/RESULTS-2.0.md). Ruwe gegevens: `load102b.jsonl`.
- Opzet: 3 scenario's × 2 renderers × 3 startsoorten × 5 herhalingen × 2 versies = 180 starts.
- Ongeldige of mislukte runs: 0.

**Startsoorten**
- *koud*: nieuwe browser met een lege cache;
- *gecacht*: tweede start in een nieuwe pagina, met de HTTP- en pakketcache warm;
- *warm*: een volgende rit in dezelfde sessie. Vanaf 10.2 hergebruikt die de renderer en de shaderprogramma's.

**Wat er veranderd is**
- De laadketen is per fase gemeten (`__loadTimeline`).
- Verre steden slapen bij de start.
- Lagen die alleen de CPU nodig hebben, krijgen geen GPU-texturen.
- Schaduwproxy's zijn sneller.
- Procedurele texturen worden byte-identiek voorberekend in een **Web Worker**.
- Shaders worden voorverwarmd na het eerste beeld en per shader, niet-blokkerend.
- Warme start (`src/rendering/warmStart.js`).

**Gemeten (mediaan van 5, 10.1 → 10.2)**
- *Spel klaar* (menu weg, wereld start): in alle 18 combinaties sneller, −5 % tot −48 %.
- *Speelbaar* (eerste beeld en rit loopt):
  - 15 van de 18 combinaties sneller, −2 % tot −48 %;
  - Oostende mobile onder WebGPU: +1 % (koud), +8 % (gecacht) en +8 % (warm), dus **trager**.

Warme start tegenover koude start, alleen 10.2 (tijd tot speelbaar):

| Scenario | koud | warm |
|---|---|---|
| Keulen–Frankfurt, high, WebGPU | 32,1 s | 29,9 s |
| Oostende cabine, high, WebGPU | 36,6 s | 30,3 s |
| Oostende mobile, WebGL2 | 8,1 s | 5,9 s |
| Keulen–Frankfurt, high, WebGL2 | 15,2 s | **16,9 s (trager)** |
| Oostende cabine, high, WebGL2 | 15,5 s | **17,5 s (trager)** |

**Niet gehaald of open**
- Eerder gespeelde routes laden niet in alle gevallen *aanzienlijk* sneller. Het grootste deel van de laadtijd is het opbouwen van de
  wereld (geometrie en GPU-upload), niet het downloaden. Een gecachte start scheelt daarom maar 0–1 s tegenover een koude start.
- Gegenereerde wereldgeometrie wordt niet tussen sessies bewaard. Alleen de wereldpakketten en procedurele texturen zijn gecacht.
- Bij de warme start onder WebGL2 (high) duurt het eerste beeld langer. De oorzaak is niet gevonden.

## 3. Mobile HD, Ultra Mobile en energiebesparing

Details: [`tests-10.2/mobile/GRAFIEK-10.2.md`](tests-10.2/mobile/GRAFIEK-10.2.md).

- **MSAA 4×** op alle mobiele profielen, onder WebGL2 en onder WebGPU.
- **Mobile HD**: pixelratio 1,5, schaduwen 1024 en een dynamische-resolutievloer van 0,8.
- **Ultra Mobile** (nieuw):
  - pixelratio 2,0 en FPS-limiet 60;
  - `fps30Fallback`: zakt het gemiddelde langer dan 6 s onder 50 FPS, dan schakelt de limiet naar een stabiele 30;
  - om de 120 s volgt een korte nieuwe poging op 60, die binnen 3 s terugvalt als het niet lukt (`src/core/fpsCap.js`).
- **Scherpe cabine**:
  - in de cabine zakt de dynamische resolutie op telefoon en tablet niet onder 0,9 (`resFloorFor`);
  - cabineschermen krijgen 8× anisotrope filtering.

  Dit is één canvas: de instrumenten worden niet apart op volle resolutie getekend. De wereld en de instrumenten zakken dus samen,
  maar nooit onder 90 %.
- **Energiebesparing**: uit, automatisch op batterij onder 50 %, of altijd. Ze beperkt tot 30 FPS en een resolutie van maximaal 85 %.
  Ze is nu ook snel te kiezen in de mobiele instellingen.
- **Automatische kwaliteit**: dynamische resolutie, het adaptieve kwaliteitsniveau en de 60→30-terugval.

**Niet gedaan of niet bewezen**
- Stabiele 30 FPS op ondersteunde smartphones: **niet gemeten**, want er is geen hardware.
- 60 FPS op geschikte toestellen: wordt *aangeboden* (Ultra Mobile), maar is **niet gemeten**.
- Oververhitting: **niet meetbaar** in de container. De terugval naar 30 en de energiebesparing zijn de maatregelen.
- Bovenleiding, sporen en cabines: alleen de MSAA en de dwarsliggers in blokken met afstandsgrens (10.2 M2) zijn nieuw.
  Er is geen aparte LOD voor bovenleiding of cabine.

## 4. Freeze Prevention en camerawissels

Details: [`tests-10.2/freeze/README.md`](tests-10.2/freeze/README.md) en [`tests-10.2/camera/README.md`](tests-10.2/camera/README.md).

| Max. tijd wissel → beeld | 10.1 | 10.2 |
|---|---|---|
| WebGPU machinist | 832 ms | 82 ms |
| WebGPU reiziger | – | 246 ms |
| WebGL2 machinist (één beeld duurt hier ~283 ms) | 1589 ms | 1420 ms |

- Contextverlies of apparaatverlies: 10.1 herstelde niet, 10.2 herbouwt de rit.

## 5. Algemene soepelheid

Details: [`tests-10.2/smooth/RESULTS.md`](tests-10.2/smooth/RESULTS.md), met per fase FPS, 1%-low, p95/p99 en blokkades.

**WebGL2** (onder SwiftShader 3–7 beelden/s)
- 10.2 heeft in alle 10 fasen een hogere FPS en een lagere p95 dan 10.1.
- Blokkades van meer dan 200 ms in rust, RailPhone en instellingen: 78–82 in 10.1, 2–3 in 10.2.
- Bij regen, sneeuw, nacht en achtergrondtaken telt 10.2 juist **meer** blokkades van meer dan 200 ms (83–94 tegen 62–73).
  Ze zijn wel korter: p99 1073–1127 ms tegen 1248–1255 ms. Niet verder onderzocht.

**WebGPU** (`?gpuOffscreen`)
- 10.1 en 10.2 liggen dicht bij elkaar: 59–60 FPS in rust.
- Instellingen en reiziger: 20–34 FPS, gelijk in beide versies.

**Open punt**
- De wissel naar nacht geeft in **beide** versies af en toe één blokkade van 1,3–2,1 s.

**Niet in dit script gemeten**
- uitstappen: de trein stopte niet binnen de meettijd;
- het wandelen van de straat naar het perron;
- een volledige overstap.

Internationale wereldwissels staan in de seamless-tests van de eindvalidatie.

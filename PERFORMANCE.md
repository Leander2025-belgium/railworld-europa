# PERFORMANCE — RailWorld Europe (10.0.0-rc.1; oudere secties onderaan)

## 10.0.0-rc.1
Het volledige verslag staat in `docs/PERFORMANCE-10.0.md`. Gemeten in de deterministische stationsbenchmark (Gent-Sint-Pieters,
profiel high, WebGL2, SwiftShader):
- 9.8: 4421 draw calls, 14,05 M driehoeken;
- 10.0.0-rc.1: 2545 draw calls, 6,08 M driehoeken;
- dat is **−42 % draw calls** en **−57 % driehoeken**.

Dit zijn rendertellingen, geen FPS. Op echte hardware (MacBook Air, HP ProBook) is nog niet gemeten: daarvoor dient de
ingebouwde prestatietest (Instellingen → Prestaties), zie `docs/TESTPROCEDURE-10.0.md`.

## 9.8 – grafische fase (2026-12-22, ontwikkelcontainer, SwiftShader; geen fps-claims)
Gemeten met `tests/e2e/perf98.cjs` op 9.7.1 (c3cdf43) en 9.8 (`realism-immersion-98`), zelfde standpunten, venster 1100×640.
Per **echt gerenderd beeld** (de `render()`-methode van het spel wordt omwikkeld; gemiddelde over ≥24 beelden), inclusief
schaduwkaarten, reflecties en nabewerking. Ruwe data: `docs/tests-9.8/perf98/`.

| Renderer | Profiel | Standpunt | Draw calls | Driehoeken/beeld | Geometrieën | Texturen |
|---|---|---|---|---|---|---|
| webgl2 | m4balanced | M7-cabine, Oostende | 1196 → 1283 | 3.28 → 3.31 M | 896 → 931 | 169 → 173 |
| webgl2 | m4balanced | M7, achtervolgcamera, Oostende | 1401 → 1511 | 4.02 → 4.04 M | 1063 → 1092 | 189 → 196 |
| webgl2 | m4balanced | ICE 3neo, achtervolgcamera, Köln | 2327 → 2329 | 4.90 → 5.17 M | 851 → 869 | 150 → 154 |
| webgl2 | medium | M7-cabine, Oostende | 1337 → 1295 | 3.55 → 3.34 M | 906 → 937 | 169 → 173 |
| webgl2 | medium | M7, achtervolgcamera, Oostende | 1580 → 1555 | 4.36 → 4.13 M | 1069 → 1108 | 189 → 196 |
| webgl2 | medium | ICE 3neo, achtervolgcamera, Köln | 2404 → 2421 | 5.20 → 5.57 M | 851 → 869 | 150 → 154 |
| webgl2 | mobile | M7-cabine, Oostende | 584 → 615 | 1.76 → 1.76 M | 475 → 507 | 97 → 101 |
| webgl2 | mobile | M7, achtervolgcamera, Oostende | 708 → 710 | 2.00 → 1.91 M | 902 → 936 | 166 → 177 |
| webgl2 | mobile | ICE 3neo, achtervolgcamera, Köln | 872 → 885 | 1.66 → 1.80 M | 593 → 624 | 113 → 118 |
| webgpu | m4balanced | M7-cabine, Oostende | 1588 → 724 | 3.84 → 1.87 M | 904 → 492 | 167 → 132 |
| webgpu | m4balanced | M7, achtervolgcamera, Oostende | 1823 → 1831 | 4.43 → 4.40 M | 1074 → 1469 | 187 → 265 |
| webgpu | m4balanced | ICE 3neo, achtervolgcamera, Köln | 2608 → 2573 | 6.33 → 6.51 M | 849 → 859 | 147 → 152 |
| webgpu | medium | M7-cabine, Oostende | 1592 → 1630 | 3.86 → 3.88 M | 906 → 945 | 167 → 173 |
| webgpu | medium | M7, achtervolgcamera, Oostende | 1827 → 1835 | 4.44 → 4.46 M | 1076 → 1109 | 187 → 193 |
| webgpu | medium | ICE 3neo, achtervolgcamera, Köln | 2608 → 2573 | 6.33 → 6.51 M | 849 → 859 | 147 → 152 |
| webgpu | mobile | M7-cabine, Oostende | 597 → 629 | 1.77 → 1.78 M | 477 → 509 | 98 → 101 |
| webgpu | mobile | M7, achtervolgcamera, Oostende | 720 → 719 | 2.01 → 1.92 M | 912 → 888 | 170 → 168 |
| webgpu | mobile | ICE 3neo, achtervolgcamera, Köln | 873 → 886 | 1.68 → 1.82 M | 594 → 625 | 113 → 118 |

- De nieuwe modellen, perroninrichting en cabinedetails kosten in de meeste standpunten 0–8 % meer draw calls; het aantal
  driehoeken per beeld verandert met −6 tot +9 %: in de M7-standpunten gelijk tot 6 % minder (het nieuwe M7-model is lichter), in de
  ICE 3neo-standpunten +5 tot +9 % (die trein had in 9.7.1 geen detailmodel). Het mobiele profiel blijft op hetzelfde niveau (≈600–900 calls, 1,7–1,9 M driehoeken).
- Eén uitschieter: WebGPU, M4 gebalanceerd, M7-cabine 9.8 gaf 724 calls / 1,87 M driehoeken met maar 492 geometrieën: de scène
  was op dat meetmoment nog niet volledig geladen. Niet als verbetering meegeteld.
- De eerste metingen van `perf98` (vóór 22-12 14u) zijn **ongeldig** en niet gebruikt: de WebGPU-run viel stil terug op WebGL2
  (geen beveiligde context), en de telling deelde door animatieframes in plaats van gerenderde beelden.
- Niet gemeten: fps, GPU-tijd en geheugen op echte hardware (MacBook Air M4, HP ProBook, telefoons). SwiftShader is geen GPU;
  er zijn geen prestatieclaims voor die toestellen.

## 9.7.1
**Geen fps-claims.** Alles gemeten in de ontwikkelcontainer met SwiftShader (software-rendering), niet op echte hardware.

**Geheugen over een lange samengestelde rit** (`tests/e2e/mem971.cjs`): Köln → Frankfurt (kopmaken, overgang) →
Nürnberg → München, 12 min per renderer, steekproef elke ~20 s. Criterium: van het derde naar het vierde kwart van
het tweede deel mag geometrie, texturen en JS-heap minder dan 15 % groeien; de overgang moet geheugen vrijgeven.

| Renderer | Gereden km (deel 2) | JS-heap Q3 → Q4 | Geometrieën Q3 → Q4 | Texturen Q3 → Q4 | Resultaat |
|---|---|---|---|---|---|
| WebGPU vóór de fix | 216,8 | 1 807 → 2 321 MB | 1 292 → 1 398 | 283 → 293 | **mislukt** (≈ 12 MB/km) |
| WebGPU na de fix | 205,4 | 429 → 419 MB | 1 378 → 1 367 | 287 → 279 | geslaagd |
| WebGL2 | 61,3 | 380 → 383 MB | 1 478 → 1 572 | 236 → 252 | geslaagd |

- Oorzaak van het WebGPU-lek: three.js' WebGPU-renderer houdt per mesh een render-object (met bindings en attributen)
  vast tot dat mesh zelf een `dispose`-gebeurtenis krijgt; het weggooien van alleen de geometrie volstaat niet.
  Gemeten: `_objects._renderObjects` groeide van 1 832 naar 8 782. Na de fix (`src/rendering/release.js`) schommelt het
  tussen ~650 en ~2 900 en volgt het de zichtbare wereld.
- WebGL2 reed minder km in dezelfde tijd omdat tegelijk andere tests draaiden (gedeelde CPU); de heap bleef vlak.
- Resultaten: `docs/tests-9.7.1/mem971_webgpu.json`, `mem971_webgpu_voor-fix.json`, `mem971_webgl2.json`.

**Verkeerssimulatie op samengestelde reizen** (`tools/longdist971.mjs`, Node, 4 gesimuleerde uren vanaf 8u): zie TESTS.md.
De fix van de samengestelde dienstregeling verlaagt het aantal treinen op elk segment (segmentlijnen rijden niet meer
door tot de rand van de hele reis) en verhoogt zo het aantal aankomsten.

## 9.7 (in ontwikkeling)
**Geen fps-claims.** Niets is op echte hardware gemeten.

**Multiplayer-alpha – lokale belastingstest (P3)** (`multiplayer-server/tools/loadtest.mjs`, 30 s per meting,
`docs/tests-9.7/p3/mp_loadtest_lokaal.jsonl`). Server en bots draaien in **hetzelfde Node-proces in de ontwikkelcontainer**;
CPU is server + bots samen. Geen netwerk tussen machines, geen productieserver. **Dit is geen capaciteitsclaim.**

| sessies × spelers | berichten/s verstuurd → ontvangen | RTT p50 / p95 / p99 (ms) | fouten | CPU % | RSS MB |
|---|---|---|---|---|---|
| 1 × 8 | 89 → 580 | 0,47 / 0,78 / 1,93 | 0 | 1,3 | 63 |
| 10 × 8 | 893 → 5 802 | 2,61 / 3,71 / 5,26 | 0 | 4,2 | 78 |
| 25 × 8 | 2 232 → 14 506 | 7,17 / 8,93 / 10,74 | 0 | 10,2 | 96 |
| 50 × 8 | 4 463 → 29 011 | 15,85 / 19,68 / 22,55 | 0 | 21,5 | 101 |

**Reizigersregister (Node-simulatie, 1 uur AI-verkeer om 8u, gemeten in een gedeelde container)**

| Route | met register | zonder register | reizigers aangemaakt |
|---|---|---|---|
| oostende-brussel | 1266–1786 ms* | 1294 ms | 9 225 |
| brussel-koeln | 4814 ms | 4677 ms | 9 616 |
| berlin-hannover | 4724–4847 ms | 4581 ms | 20 342 |

\* De eerste meting bevat JIT-opwarming. De extra last van het register is ongeveer 0–6 %, binnen de meetruis
(er liep tegelijk een browsertest).

- In de browser worden de reizigers in de wagen elke 0,5 s gesynchroniseerd, alleen voor wagens met een gebouwd interieur.
- P1: akkers zijn instanced (één draw call per gewassoort per tegel); sectorborden en bewegwijzering zijn kleine boxen per perron;
  ruimteakoestiek gebruikt twee convolvers met korte synthetische impulsresponsen. Geen van deze is op echte hardware gemeten.
- Koplampbundel: één 64×64 half-float-textuur per lichtstand; geen extra lichtbronnen of schaduwen.
- P2: stadstrams instanced (max. 160 voertuigen × 5 bakken per stad, één draw call per onderdeel); de planner rekent op het rijprofiel (geen netwerkverkeer). Studio en maatschappij zijn pure rekenlogica. Niet op echte hardware gemeten.


## 9.6.2
**Geen fps-claims.** In 9.6.2 is niets op echte hardware gemeten. Alle metingen hieronder zijn uit Chromium met SwiftShader (software-rendering) of uit de Node-simulatie.

**Wat 9.6.2 aan last toevoegt, en hoe die begrensd is**
- **Treindisplays** (kop, zijkant, binnen): canvas hertekend op afstand: < 120 m 4×/s, < 400 m 2×/s, verder 1× per 2,5 s.
- **Stationsborden:** 1× per seconde hertekend (knipperende "vertrekt"-regel); de vertrekgegevens zelf worden maar 1× per 4 s opgevraagd.
- **Geluid, culling:** alleen de 6 dichtstbijzijnde AI-treinen binnen 900 m hebben een geluidsbron. Verdere bronnen worden vrijgegeven. Vroeger waren het de eerste 6 in lijstvolgorde en bleven bronnen op hun laatste volume hangen.
- **Geluid, omgeving:** kust- en vogelfactor 1× per 2 s herberekend, niet per beeld. Meeuwen, vogels en voetstappen zijn korte synthetische stemmen zonder geheugenbuffers.
- **AI-remcurve** (`aheadDown`): kijkt vooruit in stappen van 100 m tot max. 3 km. Het resultaat wordt hergebruikt tot de trein > 60 m verder is.
- **Meervoudige tractie** (`freightTraction`): 1× per rit berekend en bewaard op de rit.
- **Deuren:** de deurknoppen en donkere deuropeningen zijn gedeelde materialen per trein, geen extra texturen.
- **Bloom-grens** 's nachts: één vermenigvuldiging per pixel in de bestaande high-pass. Er komt geen pass bij.
- **LOD:** treinen gebruiken de bestaande LOD's (9.6); de nieuwe displays en lampen zitten op LOD0/1 en vallen weg op afstand.

**Gemeten**
- Verkeerssimulatie, 175 routes × 1 speeluur (Node): geen fouten. Doorlooptijd is vergelijkbaar met 9.6.1; die is niet nauwkeurig gemeten, dus er is geen claim.
- Textuur- en geheugentest: zie `TESTS.md` 9.6.2.

## 9.6
**Geen fps-claims.** In 9.6 is niets op echte hardware gemeten.

- **Mobiele emulatie** (`mobile95.cjs`, SwiftShader, 816–844 frames per toestel): mediane frametijd 16,7 ms in WebGL2 en WebGPU. Dat is de vsync-grens van de headless browser, geen telefoonprestatie.
- **Nieuwe last in 9.6:**
  - GSM-R-scherm: canvas van 450×315, hertekend op hetzelfde tempo als de andere cabineschermen (10×/s);
  - doorkijkglas M7: interieur alleen zichtbaar binnen L/2 + 40 m van de speler, en alleen bij een externe camera;
  - 10 geluidsloops (samen 3,7 MB AAC; gedecodeerd ≈ 33 MB: 174 s × 48 kHz × 4 bytes, mono).
  - De invloed hiervan op de framerate is **niet gemeten** op echte hardware.
- **Speed 5.1:** het negeren van OSM-zones kost één extra filter bij het opbouwen van het snelheidsprofiel. Er is geen meetbare runtimekost.

## 9.5
**Geen fps-claims.** Alle metingen hieronder komen uit de sandbox met SwiftShader (software-rendering, geen GPU). Ze zeggen iets over het **verloop** van het geheugen, niet over de snelheid op echte hardware.

### §24 Textuurlek: onderzocht, gevonden en opgelost
**Meetmethode:**
- `tests/e2e/mem95.cjs`: een rit Oostende → Brussel (×16), 25 min, 42,7 km.
- Resultaat vóór de fix: het aantal texturen in de renderer steeg van 168 naar 371, terwijl de scène er aan het eind maar 210 gebruikte.
- `tests/e2e/texleak95.cjs` volgt elke geüploade textuur tot ze wordt vrijgegeven en classificeert de texturen die niet meer in de scène zitten maar nooit vrijgegeven zijn.

**Gevonden oorzaken:**
1. **Bone-texturen van geanimeerde figuren** (`DataTexture` 12×12, één per skelet: reizigers op perrons en vossen op weides).
   - `AssetManager.release()` stopte alleen de animatie; het gekloonde skelet werd nooit vrijgegeven.
   - Fix: `skeleton.dispose()` en `mixer.uncacheRoot()` bij het vrijgeven.
2. **Nummerbordtexturen van seinen** (`CanvasTexture` 128×80, één per sein).
   - Ze bleven voor altijd in een cache, dus de cache groeide met elk sein langs de route.
   - Fix: de texturen worden nu per chunk geteld en vrijgegeven als de laatste chunk die ze gebruikt verdwijnt.

**Gemeten** (`docs/tests-9.5/texleak95-voor.json` en `texleak95-na.json`, dezelfde rit, 12 min):

| punt van de rit | texturen in de renderer, vóór → na | verweesde texturen, vóór → na |
|---|---|---|
| 13,7–14,0 km | 201 → 179 | 30 → 15 |
| 20,6–20,9 km | 209 → 177 | 34 → 8 |
| 23,9 km (Brussel) | 311 → 277 | 47 → 19 |
| einde rit, 26,6–26,8 km | 315 → 270 | 60 → 21 |

- Op de lijn (0–20 km) blijft het aantal texturen nu vlak (166 → 177). Vóór de fix steeg het van 170 naar 209.
- De stijging bij Brussel komt van de stad en het station zelf: die texturen worden gebruikt.
- Wat in Brussel nog als "verweesd" telt (± 20), groeit niet verder tijdens het stilstaan. Het zijn vooral texturen van station en stad die buiten beeld klaar blijven staan.
- **Grootte van het lek:** een bone-textuur is ± 2,3 kB en een nummerbord ± 40–55 kB op de GPU. Het lek was dus klein per stuk, maar groeide zonder grens met de rijafstand.
- **Niet gemeten:** GPU-geheugen in bytes (SwiftShader rapporteert dat niet), lange ritten van meer dan 45 km, en WebGPU.

### §16 Mobiel
- `tests/e2e/mobile95.cjs` meet frametijden, maar alleen in **emulatie met SwiftShader** (iPhone 13: mediaan 183 ms; Pixel 7: 183 ms; iPad Pro 11: 1183 ms, door de hoge resolutie in software).
- Dat zijn **geen telefoonprestaties** en ze worden niet als zodanig gebruikt. Echte metingen vragen een echt toestel; gebruik daarvoor de ingebouwde prestatietest.

### §25 Capaciteit
Er zijn geen nieuwe belastingstests op de echte server gedaan. Er wordt geen spelerscapaciteit geclaimd (zie 9.4 voor de lokale meting).

## 9.4
- **Platform-belastingstest** (alleen lokaal in de sandbox, niet op de echte server): zie `docs/tests-9.4/loadtest.md`.
  - 1→100 virtuele gebruikers zonder pauze: ≈ 630 verzoeken/s.
  - Bij 100 VU's: 0 % fouten, p95 276 ms, p99 466 ms.
  - Hierbij een deadlock in cloud save gevonden en opgelost.
  - **Dit is geen spelercapaciteit.** Die wordt pas vermeld na een meting op de echte server, met jouw toestemming.
- **Game (client):** opnieuw **geen FPS-claims**. Er is geen echte GPU, alleen SwiftShader-software-rendering. De mobiele kwaliteitsprofielen zijn niet op echte toestellen gemeten.
- **9.4-wijzigingen met invloed op de client:**
  - bovenleiding als 1-px-lijnen: minder geometrie en geen aliasing-streepjes;
  - spoorvenster bij kopstations: minder spoorchunks;
  - pakketdownloads met stall-detectie, waardoor er geen hangende downloads meer zijn;
  - een opslaglimiet per toestel (`DEVICE_STORAGE_QUOTA_MB`).


## 9.3
- **Geen FPS-claims.** Er is in deze omgeving geen echte GPU (alleen SwiftShader). De doelen uit de opdracht zijn daarom **niet gemeten** en worden niet geclaimd.
- **Wat 9.3 toevoegt aan de last:**
  - stadslaag per cel (160 m) met LOD0 (detail) en LOD1 (blokken), gestreamd rond de camera met een tijdbudget per frame;
  - stadsleven: auto's en bussen als InstancedMesh per type en kleur, standaard 40–150 auto's en 60–240 voetgangers (schaalt met het grafische profiel `buildings`);
  - Station Oostende 4.0: ≈ 22 650 driehoeken (gemeten in de scène);
  - stadsdata per stad 10–27 MB JSON. De wegengrafen voor verkeer en voetgangers worden pas opgebouwd wanneer de speler in die stad is.
- **Instelbaar:** `cfg.cityLife = false` schakelt het stadsleven uit; het grafische profiel bepaalt de dichtheid en de LOD-afstanden.
- **Meten op eigen hardware:** gebruik de ingebouwde prestatietest (zie hieronder) en stuur het JSON-rapport. Pas daarna worden cijfers vermeld.

## 9.2
- **Doelen** (geen claims): 60 FPS op een MacBook Air M4 en 30 FPS op oudere laptops. Ze zijn **niet gemeten**, want er is hier geen echte hardware; alleen SwiftShader. Meet zelf met de ingebouwde prestatietest (zie hieronder) en stuur het JSON-rapport.
- **GLB-compressie:**
  - De lader (`src/rendering/gltf.js`) ondersteunt **meshopt** (`EXT_meshopt_compression`) en **Draco** (`KHR_draco_mesh_compression`, lui geladen) naast KTX2. Beide renderers (WebGPU en WebGL2) blijven ondersteund.
  - Test `tests/perf92.test.mjs`: een met meshopt gecomprimeerde br187 laadt met dezelfde structuur.
  - Tool: `node tools/assets/compress_glb.mjs <bestand.glb>` doet standaard een droge run; met `--write` of `--out` schrijft hij. Voorbeeld br187: 1,43 → 0,30 MB.
  - **Niet** toegepast op de game-assets: kwantisatie (16-bit posities) verandert de geometrie licht, en kwaliteit gaat voor bestandsgrootte. Bestandsgrootte is geen beperking.
- **Nieuwe simulatielast:**
  - per frame het multi-massa-koppelmodel van de eigen trein (één massa per voertuig);
  - zijspoorlogica (O(aantal wissels) per trein);
  - modellen van opgestelde wagens binnen 2,5 km.
  - Niet apart gemeten op echte hardware.


**Belangrijk:** alle cijfers hieronder zijn echt gemeten, maar uitsluitend in de ontwikkelcontainer:
Linux, Node 22, Chromium met **SwiftShader (software-rendering, geen GPU)**. Ze zeggen iets over geheugen, streaming en
correctheid, **niets** over beeldsnelheid op echte hardware. Er is niet gemeten op een MacBook Air M4, in Safari, op iPad of op
een Windows-GPU. Daarom wordt voor die apparaten **geen** FPS-claim gemaakt (opdracht: "claim ze uitsluitend wanneer ze daadwerkelijk gemeten zijn").

## Gemeten (automatisch, herhaalbaar)
| Meting | Resultaat | Bron / commando |
|---|---|---|
| Streaming bij ~320 km/h (LGV Sud-Est, 36 km, tijdschaal 8×) | wereld rond de trein (±1,5 km) klaar in **97 %** van 67 metingen; max. 12 actieve chunks | `tests/e2e/speed90.cjs` → `docs/tests-9.0/speed90.json` |
| JS-heap tijdens die rit | start 235 MB → eind 214 MB, piek 295 MB (geen groei = geen lek in deze rit) | idem |
| Framerate-onafhankelijke fysica | zelfde eindsnelheid/positie bij 30/60/144 Hz en variabele stap (unit-test) | `tests/p90.test.mjs` |
| Camera zonder schokken bij 60/30/variabele fps | max. schok 0,0011 m | `tests/e2e/chase.cjs` (8.0) |
| Geen rendering in een verborgen tabblad | getest | `tests/p90.test.mjs` |
| Routegrootte | ±12–20 kB per km routebestand; landgebruik apart per route (`data/world/lc`) | `data/routes/index.json` (`sizeKB`) |

## Kwaliteitsprofielen
De profielen bestaan in `src/core/settings.js`: `battery`, `verylow`, `low`, `medium`, `high`, `ultra`, `cinematic`, `mobile`, `photo`,
`extreme` (Extreme Reality). Hogere niveaus verhogen schaduwresolutie, zichtafstand, vegetatiedichtheid en drukte monotoon
(unit-test `8.0 adaptief`). **Geen enkel profiel is op echte hardware gemeten**; er staan dus geen FPS-doelen per apparaat in dit document.

## Niet gemeten (eerlijk)
- FPS op echte GPU's (M4, Windows, iPad, telefoon) en in Safari/WebKit.
- VRAM-gebruik (niet uitleesbaar onder SwiftShader).
- Langeduurstabiliteit > 1 uur op echte hardware.

## Ingebouwde prestatietest (voor je eigen MacBook)
Instellingen → **Prestaties** → **⏱ Prestatietest starten**. De test:
- rijdt met een vaste camera (55 m/s, 14 m boven het spoor) 40 s over **Köln – Frankfurt** (stad, stations, tunnels, snelle lijn), na 6 s opwarmen;
- doet dat achtereenvolgens met `m4battery`, `m4balanced` en `m4quality`; dynamische resolutie, adaptieve kwaliteit en FPS-limiet staan tijdens de test uit
  (daarna worden je eigen instellingen hersteld);
- toont per profiel gemiddelde FPS, 1%-low, frametijd p50/p95/p99, CPU-tijd per frame, draw calls en JS-heap, plus een **advies** (zwaarste profiel dat
  stabiel 60 FPS haalt, anders 30 FPS);
- kan het rapport als JSON downloaden. Stuur dat bestand mee, dan komen de echte M4-cijfers in deze tabel.

Beperkingen: de browser begrenst frames op de verversingsfrequentie van het scherm (60 of 120 Hz), dus meer dan dat wordt niet gemeten; GPU-tijd,
temperatuur en stroomverbruik zijn in de browser niet betrouwbaar uitleesbaar en worden niet gerapporteerd.

## Energiebesparing
Instellingen → Prestaties → **Energiebesparing**: *Uit*, *Altijd aan* of *Automatisch op batterij* (< 50 % en niet aan de lader).
Actief = max. 30 FPS en renderresolutie ≤ 85 %. *Automatisch* gebruikt de Battery Status API, die Safari niet aanbiedt: kies in Safari *Altijd aan*.
Bestond al: geen rendering in een verborgen tabblad, max. 10 FPS in pauze, dynamische resolutie en adaptieve kwaliteitstrappen (automatische lastverlaging).

## Hoe zelf meten
1. `python3 -m http.server 8080` en open `http://localhost:8080`.
2. Control Center: `http://localhost:8080/tools/control/` toont live FPS, frametijd, heap en actieve chunks van een spel dat in een ander tabblad van dezelfde server draait.
3. Rij een route met het gewenste profiel; noteer gemiddelde en 1%-low FPS. Voeg resultaat + apparaat toe aan deze tabel.

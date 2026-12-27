# Graphics Engine 6.0 (10.0.0-rc.2)

## Nieuw: temporele anti-aliasing (TAA)

| Renderer | Implementatie |
|---|---|
| WebGL2 | eigen pass `src/rendering/taa.js` (`TAAPass`) in de EffectComposer, direct na de scènepass: Halton(2,3)-jitter (16 posities) via `camera.setViewOffset`, terugprojectie per pixel met de diepte + inverse en vorige view-projectie, 3×3 variance clipping (γ = 1,25), snelheidsafhankelijke mengfactor (0,1 stilstaand → 0,35 bij beweging), half-float geschiedenis (ping-pong), reset bij een camerasprong > 25 m (routeovergang, teleport) |
| WebGPU | officiële three.js-node `TRAANode` (three.js r187, MIT, ongewijzigd meegeleverd in `vendor/three/addons/tsl/display/`) met snelheidsvectoren per object uit één gedeelde MRT (samen met de GTAO-normalen) |

- Aan in de profielen **Hoog, Ultra, Cinematic, M4-kwaliteit, Foto, Extreem**; uit in Batterij, Zeer laag, Laag, Gemiddeld en de mobiele profielen.
  **Automatisch** kiest een profiel en volgt dus dezelfde regel.
- Instelling **Temporele anti-aliasing (TAA)**: *Volgens profiel* / *Uit* (NL/FR/DE/EN). In WebGL2 blijft de bestaande 4× MSAA van de
  HDR-rendertarget actief (geometrieranden); TAA werkt daarbovenop op de randen binnen texturen, bovenleiding en verre details.

### Metingen (SwiftShader, softwarerendering — geen hardwarebenchmark)

`tests/e2e/taa_rc2.cjs`, profiel Hoog, Oostende, achtervolgcamera, TAA aan tegenover uit:

| Renderer | TAA actief | tekenaanroepen/frame aan | uit | verschil | JS-fouten |
|---|---|---|---|---|---|
| WebGL2 | ja | 1044 | 1042 | **+2** | geen → **geslaagd** |
| WebGPU (canvaspresentatie) | ja (TRAANode) | 984 | 985 | −1 | `createBuffer`-fouten, zie hieronder |
| WebGPU (`?gpuOffscreen`) | ja (TRAANode) | 194 | 193 | **+1** | geen → **geslaagd** |

TAA kost dus 1–2 extra tekenaanroepen (de resolve-pass); het budget "≥ 30 % minder tekenaanroepen dan 9.8" blijft ongewijzigd gehaald
(zie `docs/PERFORMANCE-10.0.md`: −42 % tot −45 %).

**WebGPU onder SwiftShader — oorzaak van de fouten gevonden.** De fouten
`createBuffer … too large for the implementation when mappedAtCreation == true` verschijnen **alleen** wanneer de WebGPU-renderer
headless naar het canvas presenteert (`tests/e2e/taa_rc2.cjs` deed dat in de eerste versie), met én zonder TAA, en ook op de
commit vóór TAA. Met `?gpuOffscreen` — waarmee alle andere WebGPU-tests van het project al draaien, omdat SwiftShader headless
bij canvaspresentatie breekt (`src/rendering/rendererGPU.js`) — zijn er **0 fouten** (probe: profiel Hoog, on-screen 3 fouten,
offscreen 0). De test is daarop aangepast en slaagt nu ook voor WebGPU.

### Beperking van WebGPU-schermafbeeldingen en hoe die wordt omzeild

**Een gewone pagina-screenshot bewijst bij WebGPU niets over de 3D-wereld.** In deze container draait WebGPU op SwiftShader
(software, geen GPU). Presenteren naar het canvas breekt daar, dus alle WebGPU-tests draaien met `?gpuOffscreen`: de renderer
tekent in een render target in plaats van op het zichtbare canvas. Een Playwright-pagina-screenshot toont dan **alleen de HTML-HUD**
op een leeg canvas. Een beeld waarop enkel de HUD staat, is dus **geen** bewijs dat de wereld correct getekend wordt.

**Aanvullende visuele validatie.** `RendererGPU.capture()` (`src/rendering/rendererGPU.js`) leest het render target terug
(`readRenderTargetPixelsAsync`), dus de pixels die WebGPU echt heeft getekend. `tests/e2e/serve.cjs → shot()` gebruikt die readback
voor WebGPU, en `shotChecked()` controleert elk beeld op gemiddelde helderheid, spreiding en het aandeel bijna-zwarte pixels: een
zwart of egaal beeld telt als fout. Alle WebGPU-beelden van RC2 in `docs/screenshots-rc2/` met `_webgpu` in de naam zijn zo gemaakt.
Op die beelden zijn sporen, bovenleiding, gebouwen, terrein en lucht zichtbaar, dus de 3D-wereld wordt echt getekend.

**Wat dit niet bewijst:**
- De readback toont het render target, niet wat een echte GPU op een echt scherm presenteert (swapchain, kleurformaat, vsync).
  Of de canvaspresentatie op echte hardware klopt, is **niet getest** en hoort bij de hardwaretest.
- SwiftShader is een software-implementatie. Kleuren en precisie zijn representatief, snelheid niet: geen FPS-cijfers uit WebGPU-runs.
- In de offscreen-stand telt het aantal tekenaanroepen anders dan on-screen; alleen verschillen binnen dezelfde stand zijn vergelijkbaar.

## Grafische vergelijking RC1 ↔ RC2

### Methode

`tests/e2e/compare98.cjs` met dezelfde scènelijst (`SCJSON`) voor beide versies: 27 stations uit de opdracht, per station een
luchtbeeld (`aerial`) en een beeld op spoorhoogte (`head`), profiel Hoog, WebGL2, SwiftShader. RC1 = `10.0.0-rc.1` (0b759ff, eigen
worktree), RC2 = deze branch. Per paar: zij-aan-zij-beeld en het gemiddelde absolute pixelverschil (0–255) plus het aandeel pixels met
een verschil > 24. De kolom "Waarneming" is een eigen visuele beoordeling. **Correctie:** in een eerste versie van deze tabel stonden enkele rijen
alleen op basis van de cijfers als "vrijwel gelijk"; bij een tweede, volledige visuele controle bleken rij 01 (Brussel-Centraal),
11 (Liège) en 29/30 (Amsterdam) wel te verschillen. Die rijen zijn aangepast.

### Uitkomst (eerlijk)

- **Op deze camerastandpunten ziet RC2 er vrijwel hetzelfde uit als RC1.** De gemiddelde verschillen (meestal 3–8 op 255) komen
  vooral van de anti-aliasing (TAA in profiel Hoog), de stand van wolken/zon, bewegende treinen en de HUD, niet van nieuwe geometrie.
- Wat RC2 grafisch toevoegt, zit **binnen** de stationsgebouwen (Hal 6.0, zie `docs/STATIONS-RC2.md` en de binnenbeelden daar) en in
  TAA. Vanuit de lucht of vanaf het spoor zie je de hallen niet.
- Zichtbaar verschil buiten: rond de nieuwe hallen is het voorplein vrijgemaakt van OSM-gebouwen. In Utrecht verdwijnt daardoor een
  hoge toren naast het station: dat is een **achteruitgang in realisme** voor dat station (de hal is geschat, de toren was echte OSM).
- **Brussel-Centraal (luchtbeeld): in RC2 ontbreken station en sporen op het beeld.** Vermoedelijk een opname vóór het laden
  (de test wachtte niet op het streamen rond het station); wordt met een gecorrigeerde test opnieuw opgenomen voordat dit als
  testfout of als regressie wordt geboekt.
- 12 van de 54 beelden zijn **in beide versies onbruikbaar** (fout in de test, niet in de game): 10 met het rijrapport over het beeld
  (start in een kopstation, de rit eindigt meteen) en 2 met een zwarte scène (Rotterdam Centraal). De test verbergt het rijrapport nu
  vóór de opname; die 5 stations worden opnieuw opgenomen (zie hieronder).
- Niet nieuw in RC2 en dus ook niet te zien: CSM-schaduwen, volumetrische wolken (zie de secties hierboven).

| # | Camera | gem. verschil | pixels > 24 | Beeld | Waarneming |
|---|---|---|---|---|---|
| 01 | brussel-centraal-aerial | 3.9 | 4.4 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/01_brussel-koeln_st-brussel-centraal-aerial.jpg) | **RC2: station, sporen en treinen ontbreken op het beeld** (lege grond). Eerste opname na het laden; de test wachtte bij stationscamera's niet op het streamen van de wereld. Ook in WebGPU gezien. Wordt opnieuw opgenomen met een test die wacht (zie hieronder) |
| 02 | brussel-centraal-head | 0.5 | 0.2 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/02_brussel-koeln_st-brussel-centraal-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 03 | brussel-noord-aerial | 4.6 | 4.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/03_brussel-koeln_st-brussel-noord-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 04 | brussel-noord-head | 7.2 | 4.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/04_brussel-koeln_st-brussel-noord-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 05 | leuven-aerial | 4.6 | 3.9 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/05_brussel-koeln_st-leuven-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 06 | leuven-head | 4.0 | 3.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/06_brussel-koeln_st-leuven-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 07 | mechelen-aerial | 5.1 | 5.1 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/07_brussel-antwerpen_st-mechelen-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 08 | mechelen-head | 4.4 | 3.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/08_brussel-antwerpen_st-mechelen-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 09 | antwerpen-centraal-aerial | 1.1 | 0.2 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/09_antwerpen-rotterdam_st-antwerpen-centraal-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 10 | antwerpen-centraal-head | 1.6 | 0.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/10_antwerpen-rotterdam_st-antwerpen-centraal-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 11 | liege-guillemins-aerial | 10.3 | 7.4 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/11_brussel-koeln_st-liege-guillemins-aerial.jpg) | RC2 toont meer OSM-gebouwen (kantoorblok links, huizen vooraan rechts); mogelijk ook een verschil in laadmoment, wordt opnieuw opgenomen |
| 12 | liege-guillemins-head | 4.2 | 4.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/12_brussel-koeln_st-liege-guillemins-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 13 | frankfurt-main-hbf-aerial | 0.3 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/13_koeln-frankfurt_st-frankfurt-main-hbf-aerial.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 14 | frankfurt-main-hbf-head | 0.1 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/14_koeln-frankfurt_st-frankfurt-main-hbf-head.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 15 | koln-hauptbahnhof-aerial | 5.3 | 3.4 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/15_brussel-koeln_st-koln-hauptbahnhof-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 16 | koln-hauptbahnhof-head | 3.1 | 2.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/16_brussel-koeln_st-koln-hauptbahnhof-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 17 | berlin-hauptbahnhof-aerial | 1.4 | 0.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/17_hamburg-berlin_st-berlin-hauptbahnhof-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 18 | berlin-hauptbahnhof-head | 1.5 | 0.9 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/18_hamburg-berlin_st-berlin-hauptbahnhof-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 19 | munchen-hauptbahnhof-aerial | 0.7 | 0.7 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/19_nuernberg-muenchen_st-munchen-hauptbahnhof-aerial.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 20 | munchen-hauptbahnhof-head | 0.1 | 0.1 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/20_nuernberg-muenchen_st-munchen-hauptbahnhof-head.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 21 | hamburg-hauptbahnhof-aerial | 3.7 | 3.2 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/21_hamburg-berlin_st-hamburg-hauptbahnhof-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 22 | hamburg-hauptbahnhof-head | 3.8 | 3.6 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/22_hamburg-berlin_st-hamburg-hauptbahnhof-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 23 | dusseldorf-hauptbahnhof-aerial | 6.3 | 6.1 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/23_koeln-dortmund_st-dusseldorf-hauptbahnhof-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 24 | dusseldorf-hauptbahnhof-head | 5.8 | 5.6 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/24_koeln-dortmund_st-dusseldorf-hauptbahnhof-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 25 | stuttgart-hauptbahnhof-aerial | 9.6 | 11.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/25_stuttgart-ulm_st-stuttgart-hauptbahnhof-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 26 | stuttgart-hauptbahnhof-head | 5.3 | 6.7 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/26_stuttgart-ulm_st-stuttgart-hauptbahnhof-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 27 | hannover-hauptbahnhof-aerial | 4.8 | 4.9 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/27_fulda-hannover_st-hannover-hauptbahnhof-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 28 | hannover-hauptbahnhof-head | 4.8 | 5.1 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/28_fulda-hannover_st-hannover-hauptbahnhof-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 29 | amsterdam-centraal-aerial | 8.4 | 8.5 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/29_rotterdam-amsterdam_st-amsterdam-centraal-aerial.jpg) | **RC2: nieuw voorplein** (vlak, grijs, zonder textuur) aan de stadszijde van het gebouw, waar RC1 water/oever toonde: voorplein van de nieuwe hal (Hal 6.0), geschatte maat |
| 30 | amsterdam-centraal-head | 5.4 | 5.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/30_rotterdam-amsterdam_st-amsterdam-centraal-head.jpg) | voorplein van de nieuwe hal links zichtbaar; verder gelijk |
| 31 | rotterdam-centraal-aerial | 0.0 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/31_antwerpen-rotterdam_st-rotterdam-centraal-aerial.jpg) | **onbruikbaar**: 3D-scène zwart in RC1 én RC2 (camera vermoedelijk in het dak) |
| 32 | rotterdam-centraal-head | 0.0 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/32_antwerpen-rotterdam_st-rotterdam-centraal-head.jpg) | **onbruikbaar**: 3D-scène zwart in RC1 én RC2 (camera vermoedelijk in het dak) |
| 33 | utrecht-centraal-aerial | 12.0 | 15.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/33_amsterdam-arnhem_st-utrecht-centraal-aerial.jpg) | RC2: hoge OSM-toren naast het station is weg (stadsuitsparing rond het voorplein van de nieuwe hal) |
| 34 | utrecht-centraal-head | 5.1 | 5.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/34_amsterdam-arnhem_st-utrecht-centraal-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 35 | eindhoven-centraal-aerial | 3.6 | 3.2 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/35_utrecht-eindhoven_st-eindhoven-centraal-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 36 | eindhoven-centraal-head | 3.0 | 2.4 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/36_utrecht-eindhoven_st-eindhoven-centraal-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 37 | paris-nord-aerial | 5.3 | 5.8 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/37_paris-lille_st-paris-nord-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 38 | paris-nord-head | 6.1 | 7.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/38_paris-lille_st-paris-nord-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 39 | gare-de-lyon-aerial | 7.1 | 7.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/39_paris-lyon_st-gare-de-lyon-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 40 | gare-de-lyon-head | 8.1 | 10.5 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/40_paris-lyon_st-gare-de-lyon-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 41 | paris-gare-de-l-est-aerial | 7.8 | 7.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/41_paris-lorraine_st-paris-gare-de-l-est-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 42 | paris-gare-de-l-est-head | 7.4 | 9.6 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/42_paris-lorraine_st-paris-gare-de-l-est-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 43 | lille-europe-aerial | 0.3 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/43_paris-lille_st-lille-europe-aerial.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 44 | lille-europe-head | 0.1 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/44_paris-lille_st-lille-europe-head.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 45 | zurich-hauptbahnhof-aerial | 0.7 | 0.1 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/45_basel-zuerich_st-zurich-hauptbahnhof-aerial.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 46 | zurich-hauptbahnhof-head | 1.4 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/46_basel-zuerich_st-zurich-hauptbahnhof-head.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 47 | basel-sbb-aerial | 6.1 | 6.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/47_basel-bern_st-basel-sbb-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 48 | basel-sbb-head | 4.8 | 5.4 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/48_basel-bern_st-basel-sbb-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 49 | wien-hauptbahnhof-aerial | 0.3 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/49_salzburg-wien_st-wien-hauptbahnhof-aerial.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 50 | wien-hauptbahnhof-head | 0.3 | 0.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/50_salzburg-wien_st-wien-hauptbahnhof-head.jpg) | **onbruikbaar**: rijrapport bedekt het beeld in RC1 én RC2 (start in kopstation); herhaald, zie onder |
| 51 | milano-centrale-aerial | 26.2 | 21.3 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/51_milano-bologna_st-milano-centrale-aerial.jpg) | verschil zit vooral in de HUD (RC1 met open panelen); 3D vrijwel gelijk |
| 52 | milano-centrale-head | 7.8 | 10.0 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/52_milano-bologna_st-milano-centrale-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 53 | luxembourg-gare-centrale-aerial | 4.8 | 3.6 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/53_luxembourg-troisvierges_st-luxembourg-gare-centrale-aerial.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |
| 54 | luxembourg-gare-centrale-head | 3.7 | 3.9 % | [RC1 ↔ RC2](screenshots-rc2/vergelijking-rc1-rc2/54_luxembourg-troisvierges_st-luxembourg-gare-centrale-head.jpg) | 3D vrijwel gelijk; verschil = randen (TAA), dag-/wolkenstand, HUD |

Ruwe cijfers: `docs/screenshots-rc2/vergelijking-rc1-rc2/diff.json`.

<!-- RC2-GPU-VERGELIJKING -->

## Schaduwen: cascaded shadow maps (RC2+, alleen WebGPU)

**Wat er is:** in de WebGPU-renderer gebruiken de profielen **Ultra, Cinematic, Foto en Extreem** nu een cascaded shadow map met
3 cascades (three.js-addon `CSMShadowNode` uit three r187, MIT, meegeleverd in `vendor/three/addons/csm/`), verdeling *practical*,
maximale schaduwafstand 900 m, lichtmarge 150 m. De lagere profielen houden de ene meeschuivende, texelgesnapte schaduwkaart.
In het menu Grafisch staat een schakelaar *Cascaded shadow maps (WebGPU, Ultra en hoger)*: Automatisch / Uit.
Code: `src/rendering/rendererGPU.js` (`applyProfile`, `resize`), `src/rendering/taa.js` (`csmOn`), `src/core/settings.js` (`csm: true`).

**Visuele controle:** `tests/e2e/csm_rc2.cjs` (Brugge, 19:00, laag en hoog standpunt). De beelden komen uit het **WebGPU-render target**
(`RendererGPU.capture()`), niet uit een pagina-screenshot — die toont bij `?gpuOffscreen` alleen de HUD. Handmatig bekeken: met CSM zijn
de schaduwen van de bovenleidingmasten op het perrondak en van gebouwen verder weg scherper en vallen ze ook op grotere afstand;
zonder CSM zijn ze zachter of ontbreken ze daar. Er zijn geen artefacten (strepen, *shadow acne*) gezien in deze twee standpunten.
Beelden: `docs/screenshots-rc2/graphics/csm_{on,off}_{laag,hoog}_webgpu.jpg`.

| (SwiftShader, softwarematig — geen hardwaremeting) | CSM aan | CSM uit |
|---|---|---|
| tekenaanroepen per frame (Ultra, Brugge) | 675 | 598 |
| JS-fouten | 0 | 0 |
| beeld niet zwart (helderheid/spreiding) | ja | ja |

CSM kost dus **+77 tekenaanroepen (+13 %)** in Ultra. Het budget "≥ 30 % minder tekenaanroepen dan 9.8" wordt gemeten in profiel Hoog
(zonder CSM) en verandert daardoor niet.

**Wat er niet is:** **WebGL2 heeft geen CSM.** De WebGL2-versie van three.js heeft geen CSM in de kern; de oude addon werkt via
`onBeforeCompile` op elk materiaal en botst met de eigen shaderaanpassingen van het spel (terrein, gras, gevels, natte materialen).
Dat is in RC2 niet gedaan om geen regressies in de standaardrenderer te riskeren. Echte GPU-prestaties van CSM zijn niet gemeten
(geen hardware beschikbaar).

## Volumetrie en weer

- Godrays (volumetrisch zonlicht, schermruimte) in beide renderers, hoogtemist, wolkenschaduwen, regen/sneeuw met natte materialen
  en voorruitregen bestonden al in 9.8/10.0 en zijn ongewijzigd behouden.
- **Onderzocht, niet gebouwd in RC2:** echte volumetrische wolken (raymarching door een 3D-ruisvolume) en volumetrische mist. Beide
  vragen per pixel tientallen tot honderden texture-lookups; in SwiftShader (de enige beschikbare testomgeving) is dat niet te valideren,
  en zonder hardwaremeting is niet aan te tonen dat het de beeldsnelheid op gewone pc's haalt. De bestaande wolkenlaag (hemelshader +
  wolkenschaduw op het terrein) en hoogtemist blijven. **Open.**
- **Reflecties:** schermruimtereflecties (SSR, post100) op natte perrons en water bestaan al sinds 10.0 in beide renderers; in RC2+
  niet gewijzigd. Geen geraytracete reflecties.

## Profielen

Batterij, Zeer laag (*Ultra Low*), Laag, Gemiddeld, Hoog, Ultra, Cinematic, Foto, Extreem, M4-profielen, mobiele profielen en
**Automatisch** (benchmark bij de eerste start + adaptieve regeling). Ongewijzigd behalve de TAA-vlag.

## Pariteit WebGL2 ↔ WebGPU

Beide renderers hebben TAA, GTAO, godrays, bloom, post100 (SSR/bewegingsonscherpte), fysische hemel en hoogtemist. Verschil: WebGPU
gebruikt per-object snelheidsvectoren (ook bewegende treinen correct), WebGL2 reconstrueert de beweging uit de camera (bewegende
objecten worden door de variance clipping opgevangen, met iets minder scherpte op snel bewegende treinen).


## Eindcontrole schaduwen (RC2 eind)

- Herhaald op de eindcode (`tests/e2e/csm_rc2.cjs`, 19 u, WebGPU, beelden via het render target): CSM aan/uit werkt, 0 fouten, beelden niet zwart.
  Tekenaanroepen **742 met CSM / 579 zonder** in deze opname (+163; eerder 675/598 = +77: hangt af van welke stukken geladen zijn). Dat is de
  prijs van drie schaduwcascades en geldt alleen in Ultra en hoger; profiel Hoog (zonder CSM) blijft 2540 tegenover 4421 in 9.8.
- **Gevonden en opgelost:** een donkere streepjeslijn op de horizon. Eerst leek het een CSM-fout; met raycasting op de donkere pixels bleek het
  de **rijdraad als 1-pixellijn** (`catenaryLines`) op 1,0–1,2 km: pixellijnen worden niet dunner met de afstand. Bleef ook staan met CSM uit
  in dezelfde sessie, dus geen CSM-fout. Oplossing: per stuk een LOD, verder dan 600 m van het stuk geen lijnen (`WIRE_LINE_FAR` in
  `trackMesh.js`); geen extra tekenaanroepen. Beide renderers.
- Handmatig bekeken (`docs/screenshots-rc2/graphics/csm_*`): geen zichtbare cascadenaden, geen schaduwacne, geen loszwevende schaduwen.
- Niet gedaan: casters per cascade beperken (kleine objecten niet in de verre cascade) om de extra tekenaanroepen te verlagen → lijst 10.1.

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

## Schaduwen: geen CSM

Er is **geen cascaded shadow map (CSM)**. Het spel gebruikt bewust één stabiele schaduwkaart die met de camera meeschuift
(texelgesnapt, geen zwemmen). Een CSM met 3–4 cascades zou de schaduwpass 3–4× uitvoeren en het tekenaanroepbudget (≥ 30 % onder 9.8)
breken. CSM is daarom **niet geïmplementeerd** in RC2; dit onderdeel van de opdracht is open.

## Volumetrie en weer

- Godrays (volumetrisch zonlicht, schermruimte) in beide renderers, hoogtemist, wolkenschaduwen, regen/sneeuw met natte materialen
  en voorruitregen bestonden al in 9.8/10.0 en zijn ongewijzigd behouden. Er zijn in RC2 geen nieuwe volumetrische effecten toegevoegd.

## Profielen

Batterij, Zeer laag (*Ultra Low*), Laag, Gemiddeld, Hoog, Ultra, Cinematic, Foto, Extreem, M4-profielen, mobiele profielen en
**Automatisch** (benchmark bij de eerste start + adaptieve regeling). Ongewijzigd behalve de TAA-vlag.

## Pariteit WebGL2 ↔ WebGPU

Beide renderers hebben TAA, GTAO, godrays, bloom, post100 (SSR/bewegingsonscherpte), fysische hemel en hoogtemist. Verschil: WebGPU
gebruikt per-object snelheidsvectoren (ook bewegende treinen correct), WebGL2 reconstrueert de beweging uit de camera (bewegende
objecten worden door de variance clipping opgevangen, met iets minder scherpte op snel bewegende treinen).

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
| WebGPU | ja (TRAANode) | 984 | 985 | −1 | zie hieronder |

TAA kost dus 1–2 extra tekenaanroepen (de resolve-pass); het budget "≥ 30 % minder tekenaanroepen dan 9.8" blijft ongewijzigd gehaald
(zie `docs/PERFORMANCE-10.0.md`: −42 % tot −45 %).

**WebGPU onder SwiftShader**: in beide standen (TAA aan én uit) en ook op de vorige commit zonder TAA verschijnen
`createBuffer … too large for the implementation when mappedAtCreation == true`-fouten. Dat is een beperking van de SwiftShader-
WebGPU-adapter in deze container (bestaand, niet door TAA veroorzaakt; op b82f4d2 zonder TAA gemeten). De WebGPU-test telt daarom als
**niet geslaagd** op het criterium "geen JS-fouten", en WebGPU-TAA is **alleen functioneel gecontroleerd** (de node wordt gebouwd en
rendert), niet op echte hardware. Dat moet bij de hardwaretest bevestigd worden.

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

# WebGL2 vs WebGPU – zelfde camerastandpunten

Links WebGL2, rechts WebGPU. Profiel `high`, 10:30, zomer, helder weer. Beide renderers draaiden in headless Chromium met
SwiftShader (softwarerendering). Deze beelden tonen alleen de beeldkwaliteit, niet de prestaties. FPS op echte hardware meet je
met *Instellingen → Prestaties → WebGPU vs WebGL2 vergelijken*.

Zichtbare verschillen:
- **Lucht:** de volumetrische wolkenlaag bestaat alleen in WebGL2. WebGPU toont dunnere wolken uit de hemelshader en een lichtere horizon.
- **Belichting:** de automatische belichting bestaat alleen in WebGL2. Daardoor is het WebGPU-beeld iets lichter en minder contrastrijk.
- **Niet beoordeelbaar:** reizigers en verkeer staan niet op hetzelfde moment op dezelfde plek. Die verschillen komen dus niet door de renderer.

Gemaakt met `tests/e2e/compare90.cjs <map> <label> high webgl2|webgpu`.

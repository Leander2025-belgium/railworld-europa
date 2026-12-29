# Tunnelstart zonder HUD – aanvullende meting op de definitieve gamecode (5f5b647)

Waarom: in de tunnelmatrix (`../tunnel_matrix/`) faalden 2 van 30 runs (Bologna, 20:30, regen, Ultra) op het vooraf vastgelegde
criterium "WebGPU-startbeeld ≥ 0,6 × WebGL2" met 0,58. De WebGL2-beelden van de matrix zijn paginaschermafbeeldingen **met HUD**;
de WebGPU-beelden zijn canvasuitlezingen **zonder HUD**. Deze meting vergelijkt beide renderers op dezelfde manier: alleen het
canvas, HUD uit, vanaf het eerste zichtbare beeld (t = 0 s na het laadscherm). SwiftShader-softwarerendering, geen hardware.

| Configuratie | WebGL2 (t 0 → 9 s) | WebGPU (t 0 → 5–9 s) | Verhouding eerste beeld |
|---|---|---|---|
| Bologna–Firenze, 20:30, regen, Ultra | 19,9 constant | 18,1 → 18,4 | 0,91 |
| Praha–České Budějovice, 20:30, regen, Ultra | 19,8 → 20,3 | 18,6 → 19,0 | 0,94 |

Belichting in beide renderers vanaf het eerste beeld gelijk (`eyeK` 1,7, eerste meting gedaan). Het criterium van de matrix is
**niet** aangepast: die 2 runs blijven als gefaald gerapporteerd. Ruwe uitvoer: `bol.log`, `pra.log` (script: tijdelijke diagnose `_tp4.cjs`).

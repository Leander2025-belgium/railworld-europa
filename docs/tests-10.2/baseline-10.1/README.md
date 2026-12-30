# 10.2 — meetbasis 10.1.0 (zelfde machine, zelfde script)

Gemeten met `tests/e2e/bench102.cjs` op de 10.1.0-code (commit 658492d = tag v10.1.0 + alleen docs/referentiefoto's),
in een cloudcontainer: 4 vCPU Intel Xeon, **geen GPU** – Chromium rendert met **SwiftShader (software)**.

**Dit zijn géén hardwareprestaties.** FPS en frametijden zeggen niets over een echte MacBook of iPhone. Bruikbaar zijn:
GPU-onafhankelijke tellers (driehoeken, draw calls, geometrieën, texturen, shaderprogramma's, JS-heap, laadtijden) en
verhoudingen 10.1 ↔ 10.2 op exact hetzelfde script en dezelfde machine. Voor echte hardware: het benchmarkpakket (10.2, M3).

Scenario's: zie `tests/e2e/bench102.cjs` (6 vaste scenario's, viewport 1100×640, 8 s opwarmen, ≥ 20 s meten, profiel High/Mobile).
`menuC`/`startC` = koude start (lege browsercache), `menuR`/`startR` = herladen in hetzelfde profiel (service worker + cache actief).

Samenvatting: `summary.txt`. Ruwe gegevens: `bench_webgl2.json`, `bench_webgpu.json`.

Bevindingen:
- **Menu bij herladen ná een rit** (bench: WebGL2 3,1–7,0 s, WebGPU tot 23 s) – onderzocht met `tests/e2e/menuprobe102.cjs` (map `menu/`):
  koud 1,5 s; herladen zonder rit 1,5–1,7 s; herladen direct na een rit 13,4 s (WebGPU), waarvan ~12 s waarin zelfs het eerste
  init-script van de nieuwe pagina nog niet draait. Na 20 s zonder renderen vóór het herladen: 1,46 s (WebGPU) / 1,38 s (WebGL2).
  De wachttijd zit dus in het afbouwen van de GPU-werklast van de vorige pagina in Chromiums GPU-proces (softwarematige GPU,
  vermoedelijk achterstallige pipelinecompilatie), niet in de menucode, de service worker, localStorage of een beforeunload-dialoog
  (alle drie apart uitgesloten). Op echte hardware niet aantoonbaar met deze container; daarom geen 'oplossing' gebouwd.
  Gevolg voor metingen: `menuR`/`startR` in `summary.txt` bevatten deze afbouwtijd en zijn geen betrouwbare maat voor de menutijd.
- **WebGPU-FPS in deze container**: offscreen (`?gpuOffscreen`) met maximaal 1 beeld in uitvoering; de FPS zijn wel voltooide beelden,
  maar van SwiftShader-WebGPU en niet vergelijkbaar met WebGL2 (ANGLE/SwiftShader) – alleen 10.1 ↔ 10.2 per renderer vergelijken.
- WebGL2 telt 3,6–6,0 M driehoeken en 1150–1590 draw calls per beeld bij High (inclusief schaduwpassen).
- 40–76 lange JS-taken (> 50 ms) in de meetperiode.

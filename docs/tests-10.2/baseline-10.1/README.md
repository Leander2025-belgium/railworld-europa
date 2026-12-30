# 10.2 — meetbasis 10.1.0 (zelfde machine, zelfde script)

Gemeten met `tests/e2e/bench102.cjs` op de 10.1.0-code (commit 658492d = tag v10.1.0 + alleen docs/referentiefoto's),
in een cloudcontainer: 4 vCPU Intel Xeon, **geen GPU** – Chromium rendert met **SwiftShader (software)**.

**Dit zijn géén hardwareprestaties.** FPS en frametijden zeggen niets over een echte MacBook of iPhone. Bruikbaar zijn:
GPU-onafhankelijke tellers (driehoeken, draw calls, geometrieën, texturen, shaderprogramma's, JS-heap, laadtijden) en
verhoudingen 10.1 ↔ 10.2 op exact hetzelfde script en dezelfde machine. Voor echte hardware: het benchmarkpakket (10.2, M3).

Scenario's: zie `tests/e2e/bench102.cjs` (6 vaste scenario's, viewport 1100×640, 8 s opwarmen, ≥ 20 s meten, profiel High/Mobile).
`menuC`/`startC` = koude start (lege browsercache), `menuR`/`startR` = herladen in hetzelfde profiel (service worker + cache actief).

Samenvatting: `summary.txt`. Ruwe gegevens: `bench_webgl2.json`, `bench_webgpu.json`.

Eerste bevindingen (oorzaken nog te onderzoeken, M2):
- Menu bij herladen is 2–14× trager dan koud (WebGL2 3,1–7,0 s; WebGPU tot 23 s) – de cache maakt het nu trager i.p.v. sneller.
- WebGL2 telt 3,6–6,0 M driehoeken en 1150–1590 draw calls per beeld bij High (inclusief schaduwpassen).
- 40–76 lange JS-taken (> 50 ms) in de meetperiode.

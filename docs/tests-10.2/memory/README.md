# Geheugenmetingen 10.2 (tussenstand)

Methode: `tests/e2e/mem102.cjs` – RSS van alle browserprocessen uit /proc elke 250 ms, per procestype (`peakBy`), plus JS-heap na gc().
Chromium met **SwiftShader (software-GPU)**: het GPU-geheugen staat hier in het GPU-proces (gewoon RAM). Dit zijn
versievergelijkingen op dezelfde machine, **geen hardwaremetingen**.

## Keulen–Frankfurt, ICE, profiel high, WebGPU, 120 s rijden (piek-RSS, MB)

| run | piek | renderer | gpu-proces |
|---|---|---|---|
| 10.1 (a) | 3564 | 1737 | 1498 |
| 10.1 (b, herhaling) | 3748 | 1901 | 1520 |
| 10.2 zonder voorverwarmen (3 runs) | 3464 / 3745 / 3581 | 1672–1864 | 1463–1548 |
| 10.2 met voorverwarmen (2 runs) | 3775 / 3926 | 1766–1908 | 1680–1688 |

- Spreiding tussen identieke runs: ±150 MB. 10.2 ligt binnen de ruis van 10.1; het voorverwarmen kost
  vermoedelijk 100–250 MB (pijplijnen/bindings), maar voorkomt haperingen bij camerawissels (camprobe: max 103 ms).
- Doel **−25 % piekgeheugen t.o.v. 10.1: NIET gehaald.**
- Gedicht lek (distCull hield afgebroken wereldblokken vast): +850 MB JS-heap na 12 km in 10.2 vóór de fix, na de fix 454 MB (10.1: 434 MB).
- Wat de JS-heap (~400 MB) vasthoudt: ~82 MB CPU-kopieën van geometrie, ~59 MB canvas-texturen (borden), ~8 MB ImageBitmaps.
  Het grootste deel van de piek zit in het GPU-proces en buiten de JS-heap van de renderer.

## WebGL2 (120 s)
Keulen–Frankfurt: 10.1 2418, 10.2 2444 MB (beide bleven in de stationsstop staan onder SwiftShader – open punt).
Oostende (mobiel profiel): 10.1 2172, 10.2 1972 MB (−9 %).

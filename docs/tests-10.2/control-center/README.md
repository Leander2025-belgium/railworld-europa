# Performance Control Center (F8) en standaardbenchmark – browsercontrole 10.2

Test: `tests/e2e/perfcenter102.cjs` (Chromium + SwiftShader, Oostende–Brussel, M7, profiel Gebalanceerd).
Softwarematige rendering: de getoonde FPS-waarden zijn **geen** hardwaremeting.

| | WebGL2 | WebGPU |
|---|---|---|
| F8 opent tijdens de rit, grafiek getekend, 7 secties, ≥18 tabelrijen | ja | ja |
| Export (JSON) met een echte klik → download met frames, renderer, acties, geheugen, laadtijden, watchdog | ja | ja |
| Knop 'Standaardbenchmark' start de standaardbenchmark (laadscherm 'Prestatietest – WEBGPU · Profiel m4battery') | ja | ja |
| Verkorte standaardbenchmark (zelfde code en route Keulen–Frankfurt, 1 profiel, 8 s, 6 camerawissels) tot resultaatvenster + rapport `rw-standard-10.2` | ja (304 s) | ja (28 s) |
| Paginafouten | 0 | 0 |

- Gevonden en opgelost: de knoppen Exporteren/Standaardbenchmark/Sluiten stonden onder alle meetwaarden en vielen bij
  800 px hoogte buiten beeld (venster moest eerst gescrold worden). Ze staan nu meteen onder de grafiek.
- De volledige standaardbenchmark (3 profielen × beide renderers × 40 s + 30 camerawissels, ±12 min op echte hardware) is hier
  niet volledig doorlopen: onder SwiftShader haalt WebGL2 ±0,4 beelden/s. Hij is bedoeld voor de echte MacBook/iPhone
  (zie `docs/HARDWARE-TEST-10.2.md`).

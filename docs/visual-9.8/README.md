# Visuele vergelijking 9.7.1 ↔ 9.8 (identieke camerastandpunten)

Gemaakt met `tests/e2e/compare98.cjs` (set `tests/e2e/sets/g98.json`, `CLEAN=1`: bedieningsbalk en overstapknop in beide
versies verborgen) en `tools/report98.py`. Links 9.7.1 (commit c3cdf43), rechts 9.8 (branch `realism-immersion-98`).
Zelfde route, trein, tijdstip, weer, profiel *hoog*, venster 1100×640. Alles in SwiftShader (software-rendering) in de
ontwikkelcontainer: dit zegt niets over fps of het beeld op echte hardware.

**Beeldmaten** (objectief, geen schoonheidsoordeel): *detail* = gemiddelde gradiëntsterkte, *fijn* = aandeel pixels met een
sterke lokale rand, *kleur* = entropie van het kleurhistogram (bits), *verschil* = gemiddeld absoluut pixelverschil 9.7.1↔9.8.
Meer detail/fijn/kleur betekent meer zichtbare vorm, textuur en kleurnuance; het is een maat voor hoeveel er veranderd is,
niet voor hoe realistisch het is.

## Wat er concreet veranderd is (zie ook CHANGELOG 9.8, "Graphics 9.8")

| Model (Blender, 9.8) | Driehoeken LOD0 / LOD1 / LOD2 | 9.7.1 |
|---|---|---|
| NMBS M7 stuurstand | 70 470 / 7 494 / 1 006 | 125 432 / 26 692 / 5 768 (zwaardere tessellatie, geen raamopeningen) |
| NMBS M7 rijtuig | 58 068 / 6 068 / 832 | 87 164 / 20 128 / 3 544 |
| NMBS AM08 eindrijtuig | 69 266 / 7 538 / 954 | 34 672 / 8 284 / 5 500 |
| NMBS AM08 middenrijtuig | 54 536 / 5 852 / 672 | 24 840 / 4 920 / 3 312 |
| DB ICE 3neo eind-/midden-/bistrorijtuig | 58 842 / 52 368 / 50 980 (LOD0) | geen model (procedureel) |

- Stations: perroninrichting om de 16 m (banken, vuilnisbakken met vitrine, infomonitors, wachthuisjes, geleidelijnen,
  lichtlijnen onder de overkapping) op alle stations; zichtbaar in de standpunten `st-*`.
- Cabines (M7, AM08, ICE 3neo): schermranden met softkeys, zonnekappen, knoppenbanken, sierlijsten, ontwasemingsrooster,
  nachtgloed; zichtbaar in `cab` en `desk`. De ICE 3neo-cabine volgt nu de schuine voorruit van het model (smaller
  zicht dan de procedurele 9.7.1-cabine, zoals bij de ICE 3 sinds 9.6).
- Landschap/spoor: terreinmacrovariatie, dichtere grasmat, hagen op perceelgrenzen, gevelvariatie, bewegend water,
  grijze ballast; zichtbaar in `chase`, `drone`, `pos-*`, `look-*`.
- Niet veranderd: bovenleiding, bruggen, tunnels, wisselgeometrie (zie LIMITATIONS).
- Bekend, ook in 9.7.1: in WebGPU (SwiftShader) worden enkele verre gebouwen 's nachts te licht weergegeven (standpunten 36 en 38).

## WebGL2 – 44 standpunten

| Maat | 9.7.1 | 9.8 | Wijziging |
|---|---|---|---|
| detail | 0.0498 | 0.0538 | +8.0 % |
| fijn | 0.1661 | 0.1756 | +5.7 % |
| kleur | 5.2735 | 5.5287 | +4.8 % |
| verschil (gem.) | | | 0.0497 |

| Gebied | Standpunten | detail 9.7.1 → 9.8 | fijn 9.7.1 → 9.8 | verschil |
|---|---|---|---|---|
| Treinen | 14 | 0.0533 → 0.0562 (+5 %) | 0.172 → 0.182 | 0.052 |
| Landschap en spoor | 9 | 0.0491 → 0.0519 (+6 %) | 0.167 → 0.174 | 0.040 |
| Cabines | 9 | 0.0395 → 0.0447 (+13 %) | 0.132 → 0.141 | 0.050 |
| Stations | 12 | 0.0541 → 0.0592 (+10 %) | 0.184 → 0.195 | 0.054 |

| # | Standpunt | detail | fijn | kleur | verschil | Beeld |
|---|---|---|---|---|---|---|
| 01 | `oostende-brussel_chase` | 0.0662 → 0.0733 | 0.2195 → 0.2457 | 6.022 → 6.189 | 0.0413 | [naast elkaar](webgl2/01_oostende-brussel_chase.jpg) |
| 02 | `oostende-brussel_drone` | 0.0415 → 0.0466 | 0.1411 → 0.1491 | 5.453 → 5.745 | 0.0227 | [naast elkaar](webgl2/02_oostende-brussel_drone.jpg) |
| 03 | `oostende-brussel_tr-front` | 0.0613 → 0.0659 | 0.2027 → 0.2133 | 5.263 → 5.483 | 0.0347 | [naast elkaar](webgl2/03_oostende-brussel_tr-front.jpg) |
| 04 | `oostende-brussel_tr-side` | 0.0486 → 0.0409 | 0.133 → 0.1265 | 5.425 → 5.726 | 0.0931 | [naast elkaar](webgl2/04_oostende-brussel_tr-side.jpg) |
| 05 | `oostende-brussel_cab` | 0.0482 → 0.0543 | 0.154 → 0.1684 | 5.385 → 5.443 | 0.0303 | [naast elkaar](webgl2/05_oostende-brussel_cab.jpg) |
| 06 | `oostende-brussel_desk` | 0.046 → 0.0528 | 0.1526 → 0.172 | 5.448 → 5.666 | 0.0382 | [naast elkaar](webgl2/06_oostende-brussel_desk.jpg) |
| 07 | `oostende-brussel_int-1-1` | 0.0159 → 0.0172 | 0.0459 → 0.0493 | 4.899 → 5.206 | 0.0884 | [naast elkaar](webgl2/07_oostende-brussel_int-1-1.jpg) |
| 08 | `oostende-brussel_st-oostende-platform` | 0.0599 → 0.066 | 0.1871 → 0.202 | 5.497 → 5.723 | 0.0549 | [naast elkaar](webgl2/08_oostende-brussel_st-oostende-platform.jpg) |
| 09 | `oostende-brussel_st-oostende-aerial` | 0.042 → 0.0477 | 0.1554 → 0.1681 | 6.15 → 6.317 | 0.0188 | [naast elkaar](webgl2/09_oostende-brussel_st-oostende-aerial.jpg) |
| 10 | `oostende-brussel_st-oostende-head` | 0.0456 → 0.0493 | 0.1499 → 0.1605 | 5.47 → 5.871 | 0.0204 | [naast elkaar](webgl2/10_oostende-brussel_st-oostende-head.jpg) |
| 11 | `oostende-brussel_tr-front` | 0.0469 → 0.0496 | 0.1431 → 0.1507 | 5.739 → 5.904 | 0.0282 | [naast elkaar](webgl2/11_oostende-brussel_tr-front.jpg) |
| 12 | `oostende-brussel_tr-side` | 0.0322 → 0.0256 | 0.076 → 0.0705 | 5.091 → 5.866 | 0.094 | [naast elkaar](webgl2/12_oostende-brussel_tr-side.jpg) |
| 13 | `oostende-brussel_cab` | 0.048 → 0.0553 | 0.1491 → 0.1694 | 5.297 → 5.581 | 0.044 | [naast elkaar](webgl2/13_oostende-brussel_cab.jpg) |
| 14 | `oostende-brussel_desk` | 0.0475 → 0.0541 | 0.1526 → 0.1726 | 5.748 → 5.778 | 0.0421 | [naast elkaar](webgl2/14_oostende-brussel_desk.jpg) |
| 15 | `oostende-brussel_st-brugge-platform` | 0.0533 → 0.0552 | 0.189 → 0.1928 | 5.823 → 6.016 | 0.0181 | [naast elkaar](webgl2/15_oostende-brussel_st-brugge-platform.jpg) |
| 16 | `oostende-brussel_st-brugge-aerial` | 0.0527 → 0.0556 | 0.1921 → 0.2005 | 6.109 → 6.328 | 0.0207 | [naast elkaar](webgl2/16_oostende-brussel_st-brugge-aerial.jpg) |
| 17 | `oostende-brussel_pos-16000--14-1.7` | 0.0529 → 0.0584 | 0.1614 → 0.1824 | 5.682 → 5.973 | 0.0879 | [naast elkaar](webgl2/17_oostende-brussel_pos-16000--14-1.7.jpg) |
| 18 | `oostende-brussel_st-brussel-zuid-platform` | 0.0469 → 0.0456 | 0.153 → 0.1582 | 5.675 → 5.798 | 0.0829 | [naast elkaar](webgl2/18_oostende-brussel_st-brussel-zuid-platform.jpg) |
| 19 | `oostende-brussel_st-brussel-zuid-head` | 0.0665 → 0.068 | 0.2546 → 0.2577 | 5.437 → 5.606 | 0.0186 | [naast elkaar](webgl2/19_oostende-brussel_st-brussel-zuid-head.jpg) |
| 20 | `koeln-frankfurt_tr-front` | 0.0685 → 0.0753 | 0.214 → 0.2298 | 5.808 → 6.101 | 0.0781 | [naast elkaar](webgl2/20_koeln-frankfurt_tr-front.jpg) |
| 21 | `koeln-frankfurt_tr-side` | 0.0395 → 0.0427 | 0.1181 → 0.1288 | 5.378 → 6.052 | 0.1227 | [naast elkaar](webgl2/21_koeln-frankfurt_tr-side.jpg) |
| 22 | `koeln-frankfurt_cab` | 0.0411 → 0.047 | 0.1464 → 0.1376 | 5.115 → 5.267 | 0.1169 | [naast elkaar](webgl2/22_koeln-frankfurt_cab.jpg) |
| 23 | `koeln-frankfurt_desk` | 0.0385 → 0.0459 | 0.1401 → 0.1406 | 5.095 → 5.209 | 0.1053 | [naast elkaar](webgl2/23_koeln-frankfurt_desk.jpg) |
| 24 | `koeln-frankfurt_st-koln-hbf-platform` | 0.0943 → 0.1032 | 0.299 → 0.3194 | 6.149 → 6.473 | 0.1276 | [naast elkaar](webgl2/24_koeln-frankfurt_st-koln-hbf-platform.jpg) |
| 25 | `koeln-frankfurt_st-koln-hbf-aerial` | 0.0749 → 0.0796 | 0.2746 → 0.2847 | 5.948 → 6.206 | 0.0286 | [naast elkaar](webgl2/25_koeln-frankfurt_st-koln-hbf-aerial.jpg) |
| 26 | `koeln-frankfurt_look-9700-28-7-9700-0-2` | 0.0447 → 0.0476 | 0.1411 → 0.1464 | 5.386 → 5.635 | 0.0314 | [naast elkaar](webgl2/26_koeln-frankfurt_look-9700-28-7-9700-0-2.jpg) |
| 27 | `koeln-frankfurt_st-frankfurt-main-hbf-platform` | 0.0587 → 0.0694 | 0.1854 → 0.2141 | 5.87 → 6.12 | 0.1342 | [naast elkaar](webgl2/27_koeln-frankfurt_st-frankfurt-main-hbf-platform.jpg) |
| 28 | `koeln-frankfurt_st-frankfurt-main-hbf-head` | 0.0215 → 0.0255 | 0.0541 → 0.0571 | 4.534 → 4.938 | 0.0185 | [naast elkaar](webgl2/28_koeln-frankfurt_st-frankfurt-main-hbf-head.jpg) |
| 29 | `koeln-frankfurt_look-90000-9-3-89700-0-3` | 0.0456 → 0.0475 | 0.1601 → 0.1655 | 5.705 → 5.581 | 0.0235 | [naast elkaar](webgl2/29_koeln-frankfurt_look-90000-9-3-89700-0-3.jpg) |
| 30 | `koeln-frankfurt_look-71300-6-2.2-71000-0-5` | 0.0301 → 0.0337 | 0.0898 → 0.1078 | 5.978 → 6.083 | 0.0247 | [naast elkaar](webgl2/30_koeln-frankfurt_look-71300-6-2.2-71000-0-5.jpg) |
| 31 | `koeln-frankfurt_look-31080-0-4-30900-0-3` | 0.0749 → 0.0739 | 0.2769 → 0.2715 | 5.888 → 5.591 | 0.107 | [naast elkaar](webgl2/31_koeln-frankfurt_look-31080-0-4-30900-0-3.jpg) |
| 32 | `hamburg-hannover_chase` | 0.0546 → 0.0562 | 0.1476 → 0.1522 | 5.045 → 5.343 | 0.0256 | [naast elkaar](webgl2/32_hamburg-hannover_chase.jpg) |
| 33 | `hamburg-hannover_drone` | 0.0486 → 0.0507 | 0.1578 → 0.1613 | 6.009 → 6.234 | 0.0266 | [naast elkaar](webgl2/33_hamburg-hannover_drone.jpg) |
| 34 | `albula_chase` | 0.0705 → 0.0743 | 0.2263 → 0.2368 | 6.119 → 6.367 | 0.0263 | [naast elkaar](webgl2/34_albula_chase.jpg) |
| 35 | `albula_drone` | 0.054 → 0.0566 | 0.177 → 0.1785 | 5.438 → 5.75 | 0.0193 | [naast elkaar](webgl2/35_albula_drone.jpg) |
| 36 | `oostende-brussel_cab` | 0.0234 → 0.0245 | 0.0742 → 0.0761 | 3.813 → 3.975 | 0.018 | [naast elkaar](webgl2/36_oostende-brussel_cab.jpg) |
| 37 | `oostende-brussel_desk` | 0.0232 → 0.0249 | 0.0757 → 0.0802 | 2.908 → 3.589 | 0.0227 | [naast elkaar](webgl2/37_oostende-brussel_desk.jpg) |
| 38 | `oostende-brussel_chase` | 0.0351 → 0.0413 | 0.1294 → 0.1514 | 4.359 → 4.534 | 0.0184 | [naast elkaar](webgl2/38_oostende-brussel_chase.jpg) |
| 39 | `oostende-brussel_tr-front` | 0.096 → 0.1028 | 0.3647 → 0.3748 | 4.428 → 4.359 | 0.0118 | [naast elkaar](webgl2/39_oostende-brussel_tr-front.jpg) |
| 40 | `oostende-brussel_st-oostende-platform` | 0.0325 → 0.0454 | 0.1183 → 0.1295 | 3.962 → 5.161 | 0.1049 | [naast elkaar](webgl2/40_oostende-brussel_st-oostende-platform.jpg) |
| 41 | `oostende-brussel_cab` | 0.0397 → 0.0435 | 0.1403 → 0.1487 | 4.252 → 4.479 | 0.0309 | [naast elkaar](webgl2/41_oostende-brussel_cab.jpg) |
| 42 | `oostende-brussel_chase` | 0.0479 → 0.0518 | 0.1836 → 0.1982 | 4.77 → 5.071 | 0.0363 | [naast elkaar](webgl2/42_oostende-brussel_chase.jpg) |
| 43 | `oostende-brussel_chase` | 0.0628 → 0.0697 | 0.2051 → 0.2262 | 4.718 → 4.917 | 0.0312 | [naast elkaar](webgl2/43_oostende-brussel_chase.jpg) |
| 44 | `oostende-brussel_drone` | 0.05 → 0.0523 | 0.1948 → 0.2005 | 3.746 → 4.009 | 0.0162 | [naast elkaar](webgl2/44_oostende-brussel_drone.jpg) |

## WebGPU – 44 standpunten

| Maat | 9.7.1 | 9.8 | Wijziging |
|---|---|---|---|
| detail | 0.0593 | 0.0652 | +9.9 % |
| fijn | 0.168 | 0.1801 | +7.2 % |
| kleur | 5.1647 | 5.2678 | +2.0 % |
| verschil (gem.) | | | 0.0577 |

| Gebied | Standpunten | detail 9.7.1 → 9.8 | fijn 9.7.1 → 9.8 | verschil |
|---|---|---|---|---|
| Treinen | 14 | 0.0622 → 0.0671 (+8 %) | 0.171 → 0.183 | 0.059 |
| Landschap en spoor | 9 | 0.0593 → 0.0651 (+10 %) | 0.171 → 0.188 | 0.052 |
| Cabines | 9 | 0.0446 → 0.0513 (+15 %) | 0.130 → 0.138 | 0.066 |
| Stations | 12 | 0.0669 → 0.0736 (+10 %) | 0.190 → 0.202 | 0.055 |

| # | Standpunt | detail | fijn | kleur | verschil | Beeld |
|---|---|---|---|---|---|---|
| 01 | `oostende-brussel_chase` | 0.0798 → 0.0897 | 0.2147 → 0.2368 | 5.701 → 5.823 | 0.0273 | [naast elkaar](webgpu/01_oostende-brussel_chase.jpg) |
| 02 | `oostende-brussel_drone` | 0.051 → 0.0588 | 0.1379 → 0.1523 | 5.51 → 5.805 | 0.0321 | [naast elkaar](webgpu/02_oostende-brussel_drone.jpg) |
| 03 | `oostende-brussel_tr-front` | 0.0775 → 0.0832 | 0.2062 → 0.2273 | 5.257 → 5.466 | 0.0227 | [naast elkaar](webgpu/03_oostende-brussel_tr-front.jpg) |
| 04 | `oostende-brussel_tr-side` | 0.0521 → 0.0462 | 0.1235 → 0.1215 | 5.033 → 5.425 | 0.0915 | [naast elkaar](webgpu/04_oostende-brussel_tr-side.jpg) |
| 05 | `oostende-brussel_cab` | 0.0542 → 0.0628 | 0.1465 → 0.1644 | 5.274 → 5.267 | 0.039 | [naast elkaar](webgpu/05_oostende-brussel_cab.jpg) |
| 06 | `oostende-brussel_desk` | 0.0488 → 0.0573 | 0.1426 → 0.1614 | 5.072 → 5.103 | 0.0332 | [naast elkaar](webgpu/06_oostende-brussel_desk.jpg) |
| 07 | `oostende-brussel_int-1-1` | 0.0165 → 0.0185 | 0.0528 → 0.0556 | 4.312 → 4.842 | 0.0799 | [naast elkaar](webgpu/07_oostende-brussel_int-1-1.jpg) |
| 08 | `oostende-brussel_st-oostende-platform` | 0.0777 → 0.0866 | 0.2361 → 0.2563 | 5.691 → 5.737 | 0.0511 | [naast elkaar](webgpu/08_oostende-brussel_st-oostende-platform.jpg) |
| 09 | `oostende-brussel_st-oostende-aerial` | 0.0577 → 0.0637 | 0.1781 → 0.1848 | 6.023 → 6.258 | 0.0204 | [naast elkaar](webgpu/09_oostende-brussel_st-oostende-aerial.jpg) |
| 10 | `oostende-brussel_st-oostende-head` | 0.0564 → 0.0617 | 0.1435 → 0.1493 | 5.424 → 5.774 | 0.0289 | [naast elkaar](webgpu/10_oostende-brussel_st-oostende-head.jpg) |
| 11 | `oostende-brussel_tr-front` | 0.0545 → 0.0592 | 0.1493 → 0.1598 | 5.619 → 5.672 | 0.0302 | [naast elkaar](webgpu/11_oostende-brussel_tr-front.jpg) |
| 12 | `oostende-brussel_tr-side` | 0.0296 → 0.0269 | 0.0646 → 0.0703 | 4.761 → 5.187 | 0.1063 | [naast elkaar](webgpu/12_oostende-brussel_tr-side.jpg) |
| 13 | `oostende-brussel_cab` | 0.0531 → 0.0614 | 0.1333 → 0.1509 | 5.352 → 5.342 | 0.0518 | [naast elkaar](webgpu/13_oostende-brussel_cab.jpg) |
| 14 | `oostende-brussel_desk` | 0.0516 → 0.0601 | 0.138 → 0.1585 | 5.462 → 5.438 | 0.0668 | [naast elkaar](webgpu/14_oostende-brussel_desk.jpg) |
| 15 | `oostende-brussel_st-brugge-platform` | 0.0614 → 0.0669 | 0.1917 → 0.204 | 5.366 → 5.524 | 0.0536 | [naast elkaar](webgpu/15_oostende-brussel_st-brugge-platform.jpg) |
| 16 | `oostende-brussel_st-brugge-aerial` | 0.0606 → 0.0662 | 0.198 → 0.2049 | 5.882 → 6.087 | 0.0256 | [naast elkaar](webgpu/16_oostende-brussel_st-brugge-aerial.jpg) |
| 17 | `oostende-brussel_pos-16000--14-1.7` | 0.0553 → 0.0677 | 0.1565 → 0.1984 | 5.563 → 6.0 | 0.0695 | [naast elkaar](webgpu/17_oostende-brussel_pos-16000--14-1.7.jpg) |
| 18 | `oostende-brussel_st-brussel-zuid-platform` | 0.0541 → 0.0539 | 0.149 → 0.1587 | 5.519 → 5.737 | 0.0793 | [naast elkaar](webgpu/18_oostende-brussel_st-brussel-zuid-platform.jpg) |
| 19 | `oostende-brussel_st-brussel-zuid-head` | 0.0993 → 0.106 | 0.2712 → 0.2779 | 5.187 → 5.399 | 0.0158 | [naast elkaar](webgpu/19_oostende-brussel_st-brussel-zuid-head.jpg) |
| 20 | `koeln-frankfurt_tr-front` | 0.0886 → 0.0974 | 0.2121 → 0.227 | 5.619 → 5.833 | 0.0764 | [naast elkaar](webgpu/20_koeln-frankfurt_tr-front.jpg) |
| 21 | `koeln-frankfurt_tr-side` | 0.041 → 0.0447 | 0.1031 → 0.1128 | 4.762 → 5.275 | 0.1443 | [naast elkaar](webgpu/21_koeln-frankfurt_tr-side.jpg) |
| 22 | `koeln-frankfurt_cab` | 0.0487 → 0.0531 | 0.1387 → 0.1258 | 5.155 → 5.196 | 0.142 | [naast elkaar](webgpu/22_koeln-frankfurt_cab.jpg) |
| 23 | `koeln-frankfurt_desk` | 0.0454 → 0.0526 | 0.1361 → 0.133 | 5.063 → 4.859 | 0.1265 | [naast elkaar](webgpu/23_koeln-frankfurt_desk.jpg) |
| 24 | `koeln-frankfurt_st-koln-hbf-platform` | 0.1096 → 0.1197 | 0.2903 → 0.3084 | 6.048 → 6.216 | 0.1289 | [naast elkaar](webgpu/24_koeln-frankfurt_st-koln-hbf-platform.jpg) |
| 25 | `koeln-frankfurt_st-koln-hbf-aerial` | 0.0809 → 0.0872 | 0.2507 → 0.2601 | 5.512 → 5.934 | 0.0428 | [naast elkaar](webgpu/25_koeln-frankfurt_st-koln-hbf-aerial.jpg) |
| 26 | `koeln-frankfurt_look-9700-28-7-9700-0-2` | 0.0511 → 0.0562 | 0.1419 → 0.1518 | 5.357 → 5.647 | 0.0461 | [naast elkaar](webgpu/26_koeln-frankfurt_look-9700-28-7-9700-0-2.jpg) |
| 27 | `koeln-frankfurt_st-frankfurt-main-hbf-platform` | 0.0761 → 0.0859 | 0.1918 → 0.2144 | 5.685 → 5.979 | 0.1197 | [naast elkaar](webgpu/27_koeln-frankfurt_st-frankfurt-main-hbf-platform.jpg) |
| 28 | `koeln-frankfurt_st-frankfurt-main-hbf-head` | 0.024 → 0.0288 | 0.05 → 0.0548 | 4.367 → 4.554 | 0.0158 | [naast elkaar](webgpu/28_koeln-frankfurt_st-frankfurt-main-hbf-head.jpg) |
| 29 | `koeln-frankfurt_look-90000-9-3-89700-0-3` | 0.0584 → 0.0634 | 0.1886 → 0.2023 | 5.608 → 5.634 | 0.0646 | [naast elkaar](webgpu/29_koeln-frankfurt_look-90000-9-3-89700-0-3.jpg) |
| 30 | `koeln-frankfurt_look-71300-6-2.2-71000-0-5` | 0.039 → 0.0443 | 0.1081 → 0.1334 | 6.017 → 6.238 | 0.0311 | [naast elkaar](webgpu/30_koeln-frankfurt_look-71300-6-2.2-71000-0-5.jpg) |
| 31 | `koeln-frankfurt_look-31080-0-4-30900-0-3` | 0.0938 → 0.0967 | 0.2989 → 0.3206 | 6.165 → 6.05 | 0.1416 | [naast elkaar](webgpu/31_koeln-frankfurt_look-31080-0-4-30900-0-3.jpg) |
| 32 | `hamburg-hannover_chase` | 0.0623 → 0.0677 | 0.1435 → 0.1566 | 5.009 → 5.404 | 0.0376 | [naast elkaar](webgpu/32_hamburg-hannover_chase.jpg) |
| 33 | `hamburg-hannover_drone` | 0.0596 → 0.065 | 0.1522 → 0.1661 | 5.798 → 6.056 | 0.0333 | [naast elkaar](webgpu/33_hamburg-hannover_drone.jpg) |
| 34 | `albula_chase` | 0.0817 → 0.0897 | 0.2088 → 0.224 | 6.073 → 6.214 | 0.0198 | [naast elkaar](webgpu/34_albula_chase.jpg) |
| 35 | `albula_drone` | 0.0643 → 0.0702 | 0.1743 → 0.1842 | 5.303 → 5.732 | 0.0241 | [naast elkaar](webgpu/35_albula_drone.jpg) |
| 36 | `oostende-brussel_cab` | 0.0272 → 0.0313 | 0.0977 → 0.1019 | 3.837 → 3.217 | 0.0467 | [naast elkaar](webgpu/36_oostende-brussel_cab.jpg) |
| 37 | `oostende-brussel_desk` | 0.0266 → 0.0308 | 0.0952 → 0.0983 | 3.372 → 2.866 | 0.042 | [naast elkaar](webgpu/37_oostende-brussel_desk.jpg) |
| 38 | `oostende-brussel_chase` | 0.0484 → 0.0511 | 0.1585 → 0.1631 | 4.314 → 3.954 | 0.0772 | [naast elkaar](webgpu/38_oostende-brussel_chase.jpg) |
| 39 | `oostende-brussel_tr-front` | 0.0985 → 0.1078 | 0.3628 → 0.3726 | 4.524 → 3.461 | 0.0518 | [naast elkaar](webgpu/39_oostende-brussel_tr-front.jpg) |
| 40 | `oostende-brussel_st-oostende-platform` | 0.0454 → 0.0571 | 0.1339 → 0.1489 | 4.401 → 3.895 | 0.0742 | [naast elkaar](webgpu/40_oostende-brussel_st-oostende-platform.jpg) |
| 41 | `oostende-brussel_cab` | 0.0459 → 0.0522 | 0.1423 → 0.152 | 4.222 → 3.953 | 0.0419 | [naast elkaar](webgpu/41_oostende-brussel_cab.jpg) |
| 42 | `oostende-brussel_chase` | 0.0571 → 0.0647 | 0.1962 → 0.2164 | 4.802 → 5.115 | 0.0249 | [naast elkaar](webgpu/42_oostende-brussel_chase.jpg) |
| 43 | `oostende-brussel_chase` | 0.0829 → 0.0921 | 0.2025 → 0.2205 | 4.304 → 4.52 | 0.0327 | [naast elkaar](webgpu/43_oostende-brussel_chase.jpg) |
| 44 | `oostende-brussel_drone` | 0.061 → 0.0636 | 0.1794 → 0.1806 | 3.921 → 4.096 | 0.0263 | [naast elkaar](webgpu/44_oostende-brussel_drone.jpg) |


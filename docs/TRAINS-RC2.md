# Train Experience 6.0 (10.0.0-rc.2)

## Wat er in RC2 gebeurd is

- **Geen modellen opnieuw gebouwd in RC2.** De opdracht was "bouw goede modellen niet opnieuw". Alle GLB-bestanden zijn byte voor byte gelijk
  aan RC1 (vergeleken via SHA-256 in `assets/trains/manifest.json`). De lijst van wat in 10.0 nieuw of verbeterd is, staat hieronder.
- **Structurele GLB-validatie** van alle modellen: `tools/trainmodels/validate_rc2.mjs` (in CI via `tests/glb_rc2.test.mjs`).
  Controleert per bestand de glTF-header, JSON- en BIN-chunk, elke bufferView en accessor binnen de grenzen, indexwaarden < aantal
  vertices, primitieven met POSITION, geldige materiaalverwijzingen, en voor elk rijtuigmodel drie LOD-knopen met dalend aantal driehoeken.

## Resultaat (gemeten)

| | Aantal |
|---|---|
| GLB-bestanden | 363 (169 treintypes) |
| met fouten | **0** |
| rijtuigmodellen met 3 LOD's (LOD0/1/2) | **363 / 363** |

Dit is een structurele controle, geen visuele beoordeling. Visueel bekeken zijn de modellen in de RC1-screenshots en in de seamdrive-
beelden van RC2 (`docs/screenshots-rc2/`).


## Overzicht: nieuwe en verbeterde Blender-treinmodellen in 10.0 (t.o.v. 9.8)

Bepaald uit de modelmanifesten van 9.8 (`main` 5c76659), RC1 (0b759ff) en RC2 (SHA-256 per GLB), niet uit documentatie.
Alle modellen worden gebouwd met `tools/blender/train98.py` (Blender 4, eigen geometrie, geen externe 3D-bronnen).

| | 9.8 | 10.0.0-rc.2 |
|---|---|---|
| treintypes (sleutels) met eigen GLB | 168 | **169** |
| GLB-modellen in het manifest | 364 | **365** (363 unieke bestanden) |
| **nieuw** treintype | — | 1 (BR 193 Vectron, 1 model) |
| **opnieuw gebouwd** (TE5) | — | 13 treintypes, 27 modellen |
| ongewijzigd t.o.v. 9.8 | — | 155 treintypes, 337 modellen |
| gewijzigd tussen RC1 en RC2 | — | **0** |

| Treintype | Modellen (LOD0-driehoeken 9.8 → 10.0) | Wat er veranderd is (TE5, commits fba109e/8e166c9) |
|---|---|---|
| BR 193 Vectron (goederen) | br193 (nieuw, 98 188) | nieuw: Vectron-kop |
| Eurostar e320 | e320e 28 620 → 60 734; e320m/e320b 18 368 → 46 148 | nieuwe kop en rijtuigen |
| ICE 4 | ice4e 35 612 → 68 862; ice4m 27 904 → 59 252; ice4r 26 880 → 59 328 | witte neus, gebogen voorruit, doorlopende rode band |
| ICE T (BR 411/415) | icete 34 148 → 65 926; icetm/icetb 25 600 → 54 468 | ronde, matig lange neus |
| NMBS AM80 "Break" | sbe 29 968 → 67 334 | zilvergrijze kop, gele V, blauw/rode band |
| NMBS AM96 | core 29 408 → 70 386; corm 20 168 → 40 000 | zwarte kopomkapping, gele doorloopdeur (zie beperking hieronder) |
| NMBS HLE 18 / Taurus-familie | hle18 33 428 → 94 680; taurus (I11, M6, Railjet, EU44) 33 620/32 264 → 95 076/92 772 | locomotief met dubbele cabine |
| NMBS M6 | dosto 28 232 → 59 372; dosto_ctrl 37 160 → 85 418 | dubbeldeksrijtuig en stuurstand |
| NS ICNG | core 26 096 → 63 290; corm 17 160 → 36 624 | lange, ronde kop (Coradia Stream H) |
| NS VIRM | virme 35 004 → 83 970; virmm 28 616 → 58 996 | VIRM-kop |
| TGV Duplex | tgvpc 104 940 → 70 442; tgvdd 77 980 → 63 804 (+tgvddb, tgvdd1) | nieuwe motorwagen en dubbeldeksrijtuigen (minder driehoeken) |

NMBS M7, AM08 en ICE 3neo zijn Blender-modellen uit **9.8** en zijn in 10.0 niet opnieuw gebouwd. In 10.0 zijn daarnaast
drie gedeelde kits nieuw: `assets/models/interior/interior100.glb` (reizigersinterieurs), `assets/models/cab/cab100.glb` (stuurcabines) en
`assets/models/people/people100.glb` (reizigers).

**Beelden 9.8 ↔ RC2** (zelfde standpunten, `tests/e2e/trainmodels.cjs`, 3/4-vooraanzicht en zijaanzicht): `docs/screenshots-rc2/treinen/`
(22 modellen × 2 standpunten; BR 193 alleen RC2). Of de nieuwe vormen "beter" of "herkenbaarder" zijn, is een visueel oordeel van de eigenaar.

### Bekende beperking: livreigrenzen per vlak
De kleuren van de livrei worden per polygoon toegekend (vertexkleur per vlak, geen UV-texturen). Een kleurgrens volgt daardoor de randen van
de mesh en wordt op sterk gebogen vlakken zichtbaar trapsgewijs. Het duidelijkst bij de **gele doorloopdeur van de AM96**
(`treinen/nmbs_am96_core_front3q_98_vs_rc2.jpg`): de deurrand is gekarteld. Dit geldt voor de hele Blender-pijplijn sinds 9.8. Een echte
oplossing (UV-texturen of fijnere mesh langs de livreigrenzen) betekent alle modellen opnieuw bouwen en is **niet** in RC2 gedaan.

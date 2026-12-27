# Train Experience 6.0 (10.0.0-rc.2)

## RC2+: wat er na de vervolgopdracht echt gebouwd is (vergeleken met RC1, SHA-256 per GLB)

Bepaald uit `assets/trains/manifest.json` van RC1 (0b759ff) en RC2+, niet uit documentatie: **60 van de 371 manifestregels gewijzigd of
nieuw** (6 nieuwe modellen, 54 opnieuw gebouwd), 311 byte voor byte gelijk. Alles met `tools/blender/train98.py` (Blender 4, eigen
geometrie, geen externe 3D-data, geen echte operatorlogo's). Vormen zijn benaderd uit openbare foto's; maten uit `data/trains.json`.

### Nieuw of echt herbouwd (de gevraagde prioriteiten)

| Model | LOD0-driehoeken RC1 → RC2+ | Wat |
|---|---|---|
| **NMBS/Lineas HLE 13** (`lineas_hle13:hle13`) | – (kreeg het BR 185-model) → 100 888 | eigen loc: vlakke kopwand, schuine voorruit met zwarte omlopende band, afgeronde hoeken, dubbele cabine |
| **NMBS HLE 19** (`nmbs_m7:hle18`) | – → 102 368 | HLE 19 is een ES60U3 zoals de HLE 18: zelfde bak, eigen model voor de M7-treinstellen (geen apart HLE 19-bakmodel; benadering) |
| **Klassieke ICE 3** (`ice3:ice3e/ice3m/ice3b`) | 121 148 / 89 448 / 85 272 → 65 112 / 53 572 / 52 184 | opnieuw gebouwd in de Velaro-pijplijn (lange spitse neus, donkere cockpitkap, rode band); minder driehoeken dan het oude 9.x-model, scherpere vormen |
| **Stadler FLIRT** (`flirt:flre/flrm`) | 29 992 / 18 760 → 74 010 / 38 624 | nieuwe kop: grote doorgetrokken voorruit, zwart omrand, kop onderaan in frontkleur |
| **Europese goederenwagens** (nieuw) | – → 21 860 … 23 404 | containerwagen (Sgns, 2 × 40 ft), schuifwandwagen (Habbiins), ketelwagen, open bakwagen (Eanos); Y25-draaistellen met binnenveren, buffers, remleiding, remstangen, opschriftplaatjes zonder logo's; gekoppeld aan HLE 13 en BR 193 |
| NMBS I11 / ÖBB Railjet / PKP EU44 rijtuigen en stuurstanden | 24 320 → 57 940 (ec_a/ec_b), 34 356 → 79 302 (ic_ctrl) | in de Blender-pijplijn gebracht (vensters, deuren, draaistellen, onderbouw); stuurstand met donkere voorruit (RC2+-correctie, zie hieronder) |
| NMBS HLE 18-dubbeldeksrijtuigen (`nmbs_hle18:dosto/dosto_ctrl`) | 28 232 / 37 160 → 60 240 / 87 696 | zelfde M6-dubbeldekbouw als `nmbs_m6` |

### Gekartelde kleurgrenzen: opgelost voor alle Blender-modellen
Oorzaak: de livrei werd **per polygoon** gekleurd; een schuine grens (gele deur AM96, zwarte voorruitband ICNG …) werd daardoor een
trapje. **Oplossing (RC2+): `crisp_split` in `train98.py`** snijdt elk vlak waarvan de hoeken verschillende kleuren hebben langs de exacte
grens (bisectie op de livreifunctie, gedeelde snijpunten: waterdicht) en verdeelt het in afzonderlijke kleurzones. Dit geldt voor **alle 58
Blender-modellen**. UV-texturen zijn onderzocht maar niet gekozen: de pijplijn heeft geen UV-uitvouwing en per-model texturen zouden de
download en het geheugen vergroten; de geometrische grens geeft hetzelfde scherpe resultaat zonder textuur.
Tweede correctie: de **kopkap** (het afsluitende vlak van de neus) was één waaier van driehoeken vanaf de rand; bij stompe koppen
(M7, dubbeldeksstuurstanden) ligt de voorruit op die kap en verdween ze daardoor met `crisp_split` (alle hoekpunten op de rand). De kap is
nu opgebouwd uit 14 concentrische ringen (LOD0), zodat de grens ook daar gesneden wordt. Bij de M7-stuurstand en de I11/Railjet-
stuurstand is de voorruit hersteld (de laatste had in een tussenversie geen voorruitregel en dus geen voorruit — regressie, opgelost).

### Beelden RC1 ↔ RC2+
- **Blender-renders** van hetzelfde GLB-bestand uit RC1 en RC2+ (Cycles, zelfde camera, `glbshot.py`): `docs/screenshots-rc2/treinen-rc1-rc2/blender_*`
  (AM96, ICNG, ICE 3, FLIRT, HLE 13, HLE 18, M7-stuurstand, I11-stuurstand; voor- en zijaanzicht) en `wagons_rc2.jpg` (4 nieuwe goederenwagens).
- **In het spel** (WebGL2, zelfde standpunten en instellingen voor RC1 en RC2+, `tests/e2e/compare_versions.cjs`): `docs/screenshots-rc2/treinen-rc1-rc2/spel_*`.

### Wat in RC2+ **niet** verbeterd is (eerlijk)
- **Reizigersinterieurs, stuurcabines** (gedeelde kits `interior100.glb`, `cab100.glb` uit 10.0): ongewijzigd t.o.v. RC1.
- **Deuren, verlichting en animaties**: geen nieuwe animaties; de bestaande deur- en lichtsystemen (9.6.2/9.7) zijn ongewijzigd. De nieuwe
  modellen gebruiken dezelfde DOOR/WHEELSET-knopen als de rest van de pijplijn, dus deuren openen en wielen draaien zoals bij de andere treinen.
- **Draaistellen**: Y25 met binnenveren alleen bij de goederenwagens; reizigersdraaistellen ongewijzigd.
- Overige prioritaire types uit de oorspronkelijke opdracht zonder eigen Blender-model blijven de 9.x-modellen (311 ongewijzigde regels).
- Of de vormen herkenbaar genoeg zijn, is een visueel oordeel van de eigenaar; er is niets op echte hardware bekeken.

---

### Eindcontrole van de 58 herbouwde Blender-modellen (RC2 eind)

Automatisch (`glTF-Transform`, alle 58 GLB's) en visueel:
- geen NaN-posities, alle normalen geldig, elk primitief heeft een materiaal, LOD0/1/2 aanwezig, draaistel-/wielnodes aanwezig in alle 58;
  geen glasmateriaal alleen bij de 4 goederenwagens (correct: geen ramen);
- **gevonden:** 8 kopmodellen hadden 2–6,6 % driehoeken met oppervlakte nul (bij het snijden langs de kleurgrenzen en in de ringkappen).
  Onzichtbaar maar onnodig rekenwerk. Verwijderd met `tools/blender/degen98.mjs` (ook ingebouwd in `build98.mjs`): **53 726 driehoeken
  minder** over 55 modellen, beeld identiek (vergeleken in Blender: AM96, BR 193); manifest (bytes, sha256, driehoeken) bijgewerkt;
- maten (lengte, breedte 3,0–3,3 m, hoogte met stroomafnemer) plausibel; geen ontbrekende onderdelen gevonden in de voorbeeldbeelden.

## Historische stand RC2 (vóór de vervolgopdracht)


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

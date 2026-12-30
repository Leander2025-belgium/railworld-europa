# 10.2 – waar zit de renderbelasting (WebGL2, High, Oostende–Brussel, NMBS M7, start Oostende)

Methode (`tests/e2e/breakdown102.cjs`): één volledig beeld met alle passes. Elke tekenaanroep (`renderBufferDirect`)
wordt toegewezen aan zijn object, groep in de scène, pass (schaduwkaart of hoofdbeeld) en materiaal. Driehoeken worden
geteld als index- of positietelling / 3 × instanties. Dezelfde machine, dezelfde scène en dezelfde instellingen voor
10.1 (`fixwt`, = release 10.1.0) en 10.2. SwiftShader (software-GPU): de tellingen zijn GPU-onafhankelijk; dit is
**geen** hardwaremeting van FPS.

| camera | 10.1 driehoeken | 10.2 driehoeken | verschil | 10.1 calls | 10.2 calls |
|---|---:|---:|---:|---:|---:|
| achtervolging (chase) | 4 641 995 | 3 207 823 | **−30,9 %** | 895 | 901 |
| cabine | 2 616 230 | 2 024 514 | **−22,6 %** | 774 | 794 |

Per pass (chase): hoofdbeeld 3,14 M → 2,21 M, schaduwkaart 1,50 M → 0,99 M.

## Wat veranderde (alleen wat de meting aanwees)
1. **Dwarsliggers**: één InstancedMesh per baanvak van ~1,6 km tekende 120 000 driehoeken, ook op 1 600 m afstand (een
   ligger is daar kleiner dan een pixel). Nu: blokken van 250 liggers, frustum culling per blok en een afstandsgrens van
   450 m × profielfactor (`src/rendering/distCull.js`, hysterese 10 %). De ballasttextuur toont het liggerpatroon al;
   zie `verre_sporen_101_boven_102_onder.png` (2× vergroot): geen zichtbaar verschil.
2. **Reizigers**: elke persoon tekende op elke afstand alle Blender-delen (~2 600 driehoeken, ook in de schaduwkaart).
   - Staande personen tekenden twee lege (nul geschaalde) onderbenen: verwijderd (eigen teller voor zittenden).
   - Vanaf 45 m (hysterese ±8 %) een eenvoudige LOD zonder handen, schoenen, onderbenen en bagage.
   - Zonder CSM werpen kleine delen (handen, schoenen, haar, bagage) geen schaduw meer; met CSM wel.
   - Zie `reizigers_101_boven_102_onder.png`: een rij reizigers op 8–120 m (zelfde zaadjes, zelfde plaatsen), 2× vergroot.
3. Het hoofdbeeld wordt in een rendertarget getekend (nabewerking); de laatste tekenaanroep is het samenstellen.

Bronbestanden: `bd101_*.json` en `bd102_*.json` (top-40 objecten per pass, niveau-1/2-groepen, materialen).

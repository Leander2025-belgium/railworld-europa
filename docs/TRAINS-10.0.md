# Train Experience 5.0 – stand van zaken (10.0, branch next-generation-100)

Pijplijn: `tools/blender/train98.py` (Blender 4.0, headless) + `tools/blender/build98.mjs` (bouwt GLB's met LOD0/1/2,
WHEELSET, DOOR, kwantisatie, manifest met SHA-256 en driehoeken). Maten komen uit het spel zelf (`tools/blender/spec98.mjs`
→ `carDef`/`carLen`), zodat deuren, draaistellen, pantografen en lampen aansluiten op wat het spel animeert.

Nieuw: `node tools/blender/build98.mjs <trein-id ...> [--cars code1,code2] [--nobake] [--preview <map>]`.

## Nieuw in 10.0 (gebouwd, in het spel gecontroleerd en behouden)

| trein | rijtuigen | wat er nieuw is | driehoeken LOD0 / 1 / 2 |
|---|---|---|---|
| Eurostar e320 (Velaro, Class 374) | e320e, e320m, e320b | eigen Velaro-neus, losse zijramen i.p.v. raamband, verborgen Scharfenberg, doorlopende schorten | 60 734 / 6 026 / 830 (kop) |
| NMBS HLE 18 | hle18 | **eerste locomotief in de Blender-pijplijn**: twee cabines (gespiegelde kop), UIC-buffers en schroefkoppeling aan beide kanten, machinekamerroosters, dakkanaal met isolatoren, gespiegelde lampen | 94 680 / 9 632 / 940 |
| Taurus-familie (ÖBB Railjet 1116, PKP EU44, NMBS I11-loc) | taurus | zelfde loc-pijplijn, eigen livrei per trein | ± 93 000 / 9 500 / 900 |

### Gebouwd maar NIET overgenomen (oude model was beter)
Na vergelijking (Cycles-renders van oud en nieuw naast elkaar) zijn deze teruggezet naar het bestaande model:
- **TGV Duplex-motorwagen**: oude model (6.0) heeft een rondere, herkenbaardere neus, zijroosters en dakkap; de nieuwe wig was
  een achteruitgang. Ook de nieuwe TGV-dubbeldekrijtuigen haalden de bestaande kwaliteitsgrens (> 50 000 driehoeken) niet.
- **ICE 4** en **AM96**: oude modellen hebben een betere neus resp. livrei (blauwe zwaai, doorloopdeur met ramen).
- **M6 (dubbeldek + stuurstand)**: nieuwe versie verloor de livreizwaai.
De neusvormen (`ice4`, `am96`, `tgv`, `dosto`) blijven in `train98.py` beschikbaar voor verdere verbetering.

Eerder (9.8): NMBS M7, AM08, ICE 3 (ice408). Beelden: `docs/screenshots-10.0/treinen-ingame.png` (in het spel, WebGPU/SwiftShader; Eurostar Brussel-Zuid en HLE 18
Oostende met pantograaf zijn de behouden modellen; AM96, ICE 4 en TGV op die beelden zijn de niet-overgenomen versies).

Pijplijnverbeteringen: lampen van het vorige model worden op het oppervlak van de nieuwe neus gelegd; als de
boolean voor raamopeningen mislukt (romp verdwijnt) wordt opnieuw geprobeerd met de FAST-solver en anders blijft de romp
heel met glasvlakken (nooit meer een model zonder romp); vlakke koppen worden uit ringen opgebouwd (geen waaier), zodat
voorruit- en kopkleuren schonere (nog niet gladde) randen hebben.

## Eerlijk: wat (nog) niet klaar is
- **Geen echte referentiefoto's gebruikt**: Wikimedia Commons weigerde vanuit deze omgeving (HTTP 429). De vormen zijn
  eigen benaderingen op basis van bekende maten (lengte, breedte, hoogte, draaistelafstanden uit het spel). Kleuren volgen
  de livreien in `data/trains.json`; die zijn niet tegen foto's gecontroleerd (bv. HLE 18).
- Randen van de voorruit bij HLE 18 en de Taurus-locs zijn nog licht gekarteld (kleur per vlak, geen aparte glasgeometrie).
- **Nog niet vernieuwd**: TGV Duplex, ICE 4, AM96, M6 (zie boven), AM80, HLE 13, ICE T, VIRM, ICNG, Vectron, Railjet-rijtuigen.
  ICE 3neo (ice408), M7 en AM08 zijn in 9.8 al met deze pijplijn gebouwd.
- Interieurs, cabines, deuren, pantografen, koppelingsanimaties en treingeluiden komen nog uit het bestaande systeem
  (procedureel in het spel); er zijn in deze stap **geen** nieuwe interieurs, geluiden, slijtage- of vuileffecten gemaakt.
- LOD0 is zwaarder dan het oude model (bv. e320e 28 620 → 60 734, hle18 33 428 → 94 680). LOD1/LOD2 blijven klein; de deterministische
  benchmark wordt bij de QA-fase opnieuw gedraaid.

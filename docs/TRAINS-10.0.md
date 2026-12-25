# Train Experience 5.0 – stand van zaken (10.0, branch next-generation-100)

Pijplijn: `tools/blender/train98.py` (Blender 4.0, headless) + `tools/blender/build98.mjs` (bouwt GLB's met LOD0/1/2,
WHEELSET, DOOR, kwantisatie, manifest met SHA-256 en driehoeken). Maten komen uit het spel zelf (`tools/blender/spec98.mjs`
→ `carDef`/`carLen`), zodat deuren, draaistellen, pantografen en lampen aansluiten op wat het spel animeert.

Nieuw: `node tools/blender/build98.mjs <trein-id ...> [--cars code1,code2] [--nobake] [--preview <map>]`.

## Nieuw in 10.0 (gebouwd en in het spel gecontroleerd)

| trein | rijtuigen | wat er nieuw is | driehoeken LOD0 / 1 / 2 |
|---|---|---|---|
| Eurostar e320 (Velaro, Class 374) | e320e, e320m, e320b | eigen Velaro-neus (voller dan ICE 3), losse zijramen i.p.v. raamband, verborgen Scharfenberg, doorlopende schorten | 60 734 / 6 026 / 830 (kop) |
| ICE 4 (BR 412) | ice4e, ice4m, ice4r | eigen korte, stompe kop met hoge punt, gebogen voorruit, losse ramen, rode band tot in de neus | 68 862 / 7 234 / 974 (kop) |
| NMBS AM96 | core, corm | eigen vlakke kop met grijze doorloopdeur en twee voorruiten (was Desiro-vorm) | 70 386 / 7 142 / 798 (kop) |
| NMBS HLE 18 | hle18 | **eerste locomotief in de Blender-pijplijn**: twee cabines (gespiegelde kop), UIC-buffers en schroefkoppeling aan beide kanten, machinekamerroosters, dakkanaal met isolatoren, gespiegelde lampen | 94 680 / 9 632 / 940 |
| TGV Duplex | tgvpc (motorwagen) | eigen wigvormige TGV-neus, cabinezijraam, dakuitrusting motorwagen | 51 238 / 5 174 / 582 |

Eerder (9.8): NMBS M7, AM08, ICE 3 (ice408). Beelden: `docs/screenshots-10.0/treinen-blender.png` (Blender, Cycles) en
`docs/screenshots-10.0/treinen-ingame.png` (in het spel, WebGPU/SwiftShader: AM96 Brugge, Eurostar Brussel-Zuid,
ICE 4 Augsburg, TGV Montparnasse, HLE 18 Oostende met pantograaf).

Pijplijnverbeteringen: lampen van het vorige model worden op het oppervlak van de nieuwe neus gelegd; als de
boolean voor raamopeningen mislukt (romp verdwijnt) wordt opnieuw geprobeerd met de FAST-solver en anders blijft de romp
heel met glasvlakken (nooit meer een model zonder romp); vlakke koppen worden uit ringen opgebouwd (geen waaier), zodat
voorruit- en kopkleuren schone randen hebben.

## Eerlijk: wat (nog) niet klaar is
- **Geen echte referentiefoto's gebruikt**: Wikimedia Commons weigerde vanuit deze omgeving (HTTP 429). De vormen zijn
  eigen benaderingen op basis van bekende maten (lengte, breedte, hoogte, draaistelafstanden uit het spel). Kleuren volgen
  de livreien in `data/trains.json`; die zijn niet tegen foto's gecontroleerd (bv. HLE 18).
- Randen van de voorruit bij HLE 18 en AM96 zijn nog licht gekarteld (kleur per vlak, geen aparte glasgeometrie).
- **Nog niet vernieuwd**: ICE 3neo (gebruikt ICE 3-model), TGV Duplex-rijtuigen (tgvdd*), dubbeldekrijtuigen achter de
  HLE 18, M6, AM80, HLE 13, ICE T, VIRM, ICNG, Vectron, Railjet.
- Interieurs, cabines, deuren, pantografen, koppelingsanimaties en treingeluiden komen nog uit het bestaande systeem
  (procedureel in het spel); er zijn in deze stap **geen** nieuwe interieurs, geluiden, slijtage- of vuileffecten gemaakt.
- LOD0 is zwaarder dan het oude model (bv. e320e 28 620 → 60 734). LOD1/LOD2 blijven klein; de deterministische
  benchmark wordt bij de QA-fase opnieuw gedraaid.

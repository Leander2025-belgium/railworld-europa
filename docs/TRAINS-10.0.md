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

### Eerste poging NIET overgenomen (oude model was beter)
> **Bijgewerkt (8e166c9):** TGV Duplex, ICE 4, AM96 en M6 zijn daarna opnieuw gebouwd met referentiefoto's, en die versies
> zijn nu wel in het spel overgenomen. Zie *Vervolg Train Experience 5.0* hieronder.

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

## Vervolg Train Experience 5.0 (commits 068fc1a, b78a18c, 8e166c9, f2cf8fe)

**Referentiefoto's.** De workflow "Referenties: Commons-foto's" (GitHub Actions) haalde 100 foto's op voor e320, HLE 18,
ICE 4, ICE 3neo, ICE T, ICNG, AM08, AM80, AM96, M6 en andere. Bij elke foto is de licentie gecontroleerd. Ze dienen **alleen
als modelleerreferentie**: ze staan in `assets-src/references/` en `tools/package_full.py` laat ze uit de ZIP.

**Exterieurs, nieuw in Blender gebouwd en in het spel gecontroleerd:**
- AM96: zwarte kop met gele doorloopdeur;
- AM80 "Break";
- ICNG, VIRM, ICE T (411) en ICE 4;
- TGV Duplex: fijnere LOD0 voor de ronde neus;
- M6: dubbeldeks- en stuurrijtuig, Taurus;
- Vectron (BR 193, nieuw).

Afmetingen en kleuren komen uit `data/trains.json`; de vormen zijn naar de referentiefoto's gemodelleerd. Het blijven eigen,
benaderende modellen: geen fabrieksgegevens, geen logo's of handelsmerken.

**Reizigersinterieurs** (`tools/blender/interior100.py`, `src/trains/interiorKit.js`):
- stoelen per klasse (regionaal, IC/HST, eerste klasse) met kuip, naden, hoofdsteunhoes, klaptafel en armleuningen;
- bagagerek, plafondmodule met lichtlijnen en raamomlijsting;
- per rijtuig geïnstantieerd: 80 stoelen kosten 2 draw calls.

**Reizigers** (`tools/blender/people100.py`): gezicht, handen en bagage.

**Stuurcabines** (`tools/blender/cab100.py`, `src/trains/cab100.js`):
- machinistenstoel op schuifrails;
- plafondpaneel met spots, roosters en luidspreker;
- gestoffeerde lessenaarrand;
- daglicht dat door de voorruit binnenvalt.

Alle bediening is ongewijzigd.

**Sound Engine 3.0** (`src/audio/soundEngine3.js`):
- eigen omvormerklank per treintype (omvormerfamilie en draaggolftrappen);
- deurwaarschuwing per vervoerder;
- hoorn per land en type.

Dit zijn **modelparameters, geen opnames** van het echte treintype. Echte opnames met vrije licentie spelen mee zoals in 9.8.

Tests: `tests/te5kit100.test.mjs`, `tests/sound3_100.test.mjs`, `tests/trainmodels*.test.mjs` (onderdeel van `npm test`).

## Eerlijk: wat (nog) niet klaar is
- **Alle modellen zijn benaderingen.** Er zijn geen bouwtekeningen gebruikt. De livreikleuren zijn alleen visueel met de
  referentiefoto's vergeleken.
- **Nog procedureel:** deuren, pantografen en koppelingsanimaties. Er zijn geen slijtage- of vuiltexturen per model gemaakt.
- **Zwaardere LOD0** dan vroeger (bv. HLE 18: 33 428 → 94 680 driehoeken). LOD1/LOD2 blijven klein. De draw calls van de
  stationsscène staan in `docs/PERFORMANCE-10.0.md`.
- **Geen echte geluidsopnames** per treintype (zie Sound Engine 3.0).

# RAILWORLD EUROPE 9.3 — OPEN WORLD LIFE: technisch werkplan

Uitgangspunt: alles uit 9.2 blijft werken (routes, treinen, beveiliging, fysica, Live, WebGPU/WebGL2, platformen).
Eerlijkheidsregel: wat niet af of niet gemeten is, staat in `LIMITATIONS.md`. Doelen uit de opdracht (aantallen assets, FPS) zijn
ontwikkeldoelen; ze worden pas geclaimd als ze geteld of gemeten zijn.

## Architectuur

```
data/world/city/<stad>.json      Overture Maps (OSM e.a.), per stad een bbox: gebouwen, straten, spoor/tram, infrastructuur
                                 (banken, zebrapaden, haltes, lantaarns, verkeerslichten, fietsenstallingen…), water/zee,
                                 land/strand, landgebruik, POI's (categorie). tools/import/overture_city.py
src/city/
  cityData.js      laden, projecteren met route.project(lat, lon), ruimtelijk raster (cellen van 160 m), straatgraaf
  architecture.js  nieuwe gebouwgenerator: echte geometrie per gevel — verdiepingsbanden, kroonlijsten, dakgoten,
                   ramen met diepte (neggen, kozijnen, dorpels, glas, interieurkaart erachter), winkelpuien op de
                   begane grond, balkons, deuren, dakkapellen/schoorstenen; stijlen per land/regio en per gebouwklasse
  streets.js       rijbanen met belijning, voetpaden met stoeprand (15 cm), rode fietspaden (BE), zebrapaden op echte
                   OSM-oversteekplaatsen, tramsporen in de straat
  furniture.js     straatmeubilair op echte OSM-posities (instanced): lantaarns, banken, vuilnisbakken, fietsrekken,
                   bushokjes, verkeerslichten, borden, paaltjes, kunstwerken, fonteinen, bomen
  coast.js         zee (golven, schuim), strand, Zeedijk
  interiors.js     toegankelijke interieurs (winkels, horeca, hotel, appartement) met deuren en producten
  cityLayer.js     streaming: cellen laden/ontladen rond de camera, LOD0 (detail ≤ 350 m) / LOD1 (blokken ≤ 1500 m),
                   tijdbudget per frame, frustum culling per cel, instancing
src/player/        personage (zichtbaar, animaties, springen/bukken), kleding, inventaris
src/phone/         RailPhone (apps), economie (bank, transacties), tickets, hotels, woningen
src/transit/       Kusttram (echte sporen + haltes uit OSM), bussen
```

De bestaande corridorwereld (chunks van 500 m langs de route) blijft; binnen de bbox van een showcasestad worden de
eenvoudige OSM-blokken van de corridor onderdrukt en neemt de stadslaag het over (geen dubbele gebouwen).

Rendering: alleen standaardmaterialen (MeshStandard/Physical, InstancedMesh) en canvas-/KTX2-texturen zodat WebGPU en
WebGL2 hetzelfde tonen. Diepte in ramen is echte geometrie (nis + glas + interieurkaart erachter = parallax zonder shader).

## Fasen (elk afzonderlijk getest, WebGL2 én WebGPU)

| Fase | Inhoud | Test |
|---|---|---|
| F1 | Oostende: stadsdata, nieuwe architectuur, straten, meubilair, zee/strand/Zeedijk | screenshots 9.2 ↔ 9.3 op vaste plekken; aantallen uit de data |
| F2 | personage (1e/3e persoon), interactieve gebouwen (winkel: producten bekijken/kopen, openingstijden) | e2e: wandelen naar winkel, aankoop |
| F3 | station Oostende 4.0 (nieuwe hal, loketten, automaten, borden, winkels), wandeling straat → perron → M7 boven → zitten | e2e met echte Player-beweging, geen teleport |
| F4 | stads-NPC's met LOD, verkeerslichten, Kusttram op echte sporen | e2e tramrit |
| F5 | RailPhone, economie, hotel, appartement, opslaan/herstellen (compatibel met oude saves) | e2e hotel boeken/inchecken/slapen, save/restore |
| F6 | zelfde techniek naar Brugge (bestemming praktijktest) en daarna de andere steden voor zover haalbaar | screenshots |
| F7 | grafische profielen, prestaties, licentieregister, docs, merge, release | volledige regressie |

## Bekende risico's (vooraf)
- Geen echte GPU in de testomgeving: FPS wordt niet geclaimd.
- Downloads van Wikimedia waren in 9.2 geblokkeerd (429); geluiden die ontbreken worden gerapporteerd.
- Exacte reconstructie van gebouwen (Belfort, Mercator, Kursaal, station) vraagt referentiemodellen; wat procedureel benaderd
  is, wordt per gebouw zo gedocumenteerd.

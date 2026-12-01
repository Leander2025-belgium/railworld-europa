# Licenties en bronnen

## Externe software
* **three.js r160** (`vendor/three/`): MIT-licentie, © 2010–2023 three.js authors. De licentietekst staat in `vendor/three/LICENSE`. Er worden alleen de kernbibliotheek en enkele addons (postprocessing, shaders, utils, math, environments) gebruikt.

## Assets
* **3D-modellen**: allemaal procedureel gegenereerd door de broncode van dit project (treinen, gebouwen, stations, bomen, mensen). Er zijn geen externe GLTF/GLB-modellen gebruikt.
* **Texturen**: allemaal procedureel op canvas gegenereerd (`src/rendering/textures.js`, `src/world/buildings.js`). Er zijn geen fotobestanden gebruikt.
* **Geluid**: volledig gesynthetiseerd met de Web Audio API (`src/audio/audio.js`). De omroepen gebruiken de spraaksynthese van de browser (`speechSynthesis`). Er zijn geen geluidsbestanden van derden gebruikt.

## Geografische gegevens
* Het tracé is benaderd uit openbaar bekende coördinaten van stations en plaatsen, die met de hand zijn ingevoerd in `data/routes/hamburg-hannover.json`.
* De hoogtes zijn handmatige benaderingen.
* Er is **geen** OpenStreetMap-, OpenRailwayMap- of hoogtedata geïmporteerd. Daardoor is er ook geen ODbL-attributie nodig. Een import uit die bronnen was vanuit de ontwikkelomgeving niet bereikbaar.
* Als je later OSM-data importeert, geldt de ODbL. Vermeld dan „© OpenStreetMap-bijdragers".

## Merken
* Treintypen (ICE, Intercity, S-Bahn …) en stationsnamen worden gebruikt om het echte spoorwegnet te beschrijven.
* De liveries zijn vereenvoudigde kleurschema's. Er worden geen officiële logo's gebruikt.
* Dit project is niet verbonden aan of goedgekeurd door de Deutsche Bahn AG of andere vervoerders.

## Projectcode
Eigen code van de repository-eigenaar. De licentie staat nog niet vast; voeg een licentie toe als je het project publiek deelt.

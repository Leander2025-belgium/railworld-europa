# Licenties en bronnen

## Externe software
* **three.js r160** (`vendor/three/`): MIT-licentie, © 2010–2023 three.js authors. De licentietekst staat in `vendor/three/LICENSE`. Er worden alleen de kernbibliotheek en enkele addons (postprocessing, shaders, utils, math, environments) gebruikt.

## Assets
* **3D-modellen**: allemaal procedureel gegenereerd door de broncode van dit project (treinen, gebouwen, stations, bomen, mensen). Er zijn geen externe GLTF/GLB-modellen gebruikt.
* **Texturen**: allemaal procedureel op canvas gegenereerd (`src/rendering/textures.js`, `src/world/buildings.js`, `src/world/trees.js`, `src/world/osmFeatures.js`). Er zijn geen fotobestanden gebruikt.
* **Geluid**: volledig gesynthetiseerd met de Web Audio API (`src/audio/audio.js`). De omroepen gebruiken de spraaksynthese van de browser (`speechSynthesis`). Er zijn geen geluidsbestanden van derden gebruikt.

## Geografische gegevens
* **Spoornet, stations en landsgrenzen** (`data/world/*`, de tracés in `data/routes/*`): afgeleid uit **© OpenStreetMap-bijdragers**, beschikbaar onder de **Open Database License (ODbL) 1.0**. De data zijn verkregen via **Overture Maps Foundation**, release 2026-11-18.0, thema's `transportation`, `base` en `divisions`. Overture geeft deze OSM-afgeleide lagen ook onder de ODbL uit.
  * `data/world/` en `data/routes/` zijn afgeleide databases in de zin van de ODbL. Wie ze verder verspreidt, moet de attributie behouden en de afgeleide data onder de ODbL beschikbaar stellen.
  * Attributie in het spel: de Europakaart en het Control Center tonen „© OpenStreetMap-bijdragers (ODbL), via Overture Maps".
* **Landgebruik, gebouwen, wegen en water (4.0)** (`data/world/lc/*`): afgeleid uit **© OpenStreetMap-bijdragers (ODbL 1.0)** via **Overture Maps Foundation** release 2026-11-18.0, thema's `base` (land, land_use, land_cover, water), `buildings` en `transportation`. Het zijn afgeleide databases onder de ODbL. Lagen van Overture die niet uit OSM komen (bijv. ESA WorldCover in `land_cover`, CC BY 4.0) zijn gebruikt met de bronvermelding „© ESA WorldCover project / bevat gewijzigde Copernicus Sentinel-gegevens".
* **Live weer (optioneel)**: Open-Meteo (https://open-meteo.com), gegevens onder CC BY 4.0. Wordt alleen opgevraagd als de speler "Live weer" kiest.
* **Hoogtedata** (de DEM-rasters in `data/routes/*.json` en `tools/cache/dem/`): **AWS Terrain Tiles** (Terrarium-formaat), oorspronkelijk door Mapzen. De bronnen zijn onder meer SRTM (NASA), EU-DEM (© Copernicus/EEA), GMTED2010 en ETOPO1. Attributie volgens https://github.com/tilezen/joerd/blob/master/docs/attribution.md. Vereiste vermelding: „Bevat gewijzigde Copernicus-gegevens (EU-DEM)".
* **Dienstregelingen** zijn gegenereerd naar het patroon van het werkelijke aanbod. Het zijn geen officiële dienstregelingen.
* **Treinprestaties** zijn afgeronde openbaar bekende kengetallen.

## Merken
* Treintypen (ICE, Intercity, S-Bahn …) en stationsnamen worden gebruikt om het echte spoorwegnet te beschrijven.
* De liveries zijn vereenvoudigde kleurschema's. Er worden geen officiële logo's gebruikt.
* Dit project is niet verbonden aan of goedgekeurd door DB, NMBS/SNCB, NS, CFL, DSB, ÖBB, RhB of andere vervoerders.

## Projectcode
Eigen code van de repository-eigenaar. De licentie staat nog niet vast; voeg een licentie toe als je het project publiek deelt.

# Licenties en bronnen

## 9.8
- **Treinmodellen M7, AM08, ICE 3neo (grafische fase):** eigen werk, gemaakt met Blender 4.0 (GPL-software; de uitvoer
  van Blender valt niet onder de GPL) door `tools/blender/train98.py` uit de eigen treingegevens. Licentie van de modellen:
  **CC0-1.0**, zoals de bestaande eigen treinmodellen (`assets/trains/manifest.json`). Geen externe 3D-bronnen, geen
  foto's of tekeningen van derden. De vormen zijn vrije benaderingen, geen kopieën van fabrikantentekeningen.
- **Overige grafische onderdelen van 9.8:** perroninrichting, cabinedetail, golf-normal map, gevels, gras en korrel- en
  traanplaattexturen zijn in code gegenereerd (canvas/geometrie), eigen werk. Bestaande CC0-scans (Poly Haven/ambientCG)
  worden alleen anders gekleurd (ballast). Blender wordt niet meegeleverd.
- **Geluid:** 8 nieuwe opnames van Wikimedia Commons, 18 in totaal.
  - Alle licenties: CC0, publiek domein of CC BY (met naamsvermelding in `assets/audio/manifest.json` en in het spel). Geen share-alike.
  - `tools/audio/verify_licenses.py` controleert per opname licentie, auteur, bron-URL en SHA-256; de workflow `audio-license-verify.yml` controleert ook online bij Commons.
  - Laatste run: 18 opnames, 0 problemen.
- **Kilometerpalen en wissels:**
  - Afgeleid uit OpenStreetMap (`railway=milestone`, `railway=switch`) via de Overpass API (`tools/osm/trackside98.mjs`).
  - Licentie: **© OpenStreetMap-bijdragers, ODbL 1.0**. De bron staat in elk routebestand (`tracksideSource`).
- **Weer:** Wheaterflow-velden komen van de eigen server van de eigenaar, via de Live Hub. Er is geen nieuwe externe databron.
- **Geen nieuwe bibliotheken.**
- **Commerciële licenties:** de commerciële bruikbaarheid van alle assets moet vóór echte betalingen door de eigenaar gecontroleerd worden; dat is ongewijzigd. ODbL vereist naamsvermelding en share-alike voor afgeleide databanken.

## 9.7
P0/P1: geen nieuwe externe assets, bibliotheken of databronnen. Het koplampprofiel wordt in de code berekend
(`src/rendering/headlightBeam.js`); de reizigersvraag is een eigen model, geen externe dataset.

**P2 – openbaar vervoer:** `data/world/transit/{gent,antwerpen,brussel,luik}.json` (lijnen, haltes en geometrie) zijn afgeleid uit
OpenStreetMap-routerelaties via de Overpass API (`tools/transit/osm-lines.mjs`).
Licentie: **© OpenStreetMap-bijdragers, ODbL 1.0**, dezelfde voorwaarden als het spoornet hierboven; de bron staat ook in elk bestand.
Dienstregelingen en frequenties in het spel zijn **gesimuleerd** en worden niet als echte of realtime gegevens getoond.

**P3 – multiplayer-alpha:** `multiplayer-server/` gebruikt **ws 8.18.3** (MIT-licentie, © Einar Otto Stangvik, Arnout Kazemier, Luigi Pinca en bijdragers).
De licentietekst wordt met het npm-pakket meegeleverd. De PDF-bestelbevestiging gebruikt geen externe bibliotheek of lettertypebestand (standaard PDF-lettertype Helvetica).

## Externe software
* **three.js r187** (`vendor/three/`, sinds 9.0; daarvoor r160): MIT-licentie, © 2010–2025 three.js authors. De licentietekst staat in `vendor/three/LICENSE`. Er worden alleen de kernbibliotheek en enkele addons (postprocessing, shaders, utils, math, environments en sinds 5.0 `loaders/GLTFLoader.js`, uit het npm-pakket three@0.160.0) gebruikt.

## Assets
* **Eigen treinmodellen (6.0)** in `assets/trains/` (ICE 3, TGV Duplex, NMBS M7; 9 GLB-bestanden): gemaakt door de eigen pipeline `tools/trainmodels/`, **zonder externe 3D-bronnen, foto's of texturen**. Uitgegeven onder **CC0 1.0**. SHA-256 per bestand in `assets/trains/manifest.json`. Er staan **geen merknamen of logo's** op de modellen. Echte typenamen (ICE, TGV, M7) worden alleen beschrijvend gebruikt.
* **Megastations (6.0)** (`src/stations/landmarks.js`): eigen procedurele code, geen externe modellen of bouwtekeningen.
* **3D-modellen (5.0)**:
  - Treinen, gebouwen, stations, bomen en spoorinfrastructuur blijven procedureel gegenereerd door de eigen broncode.
  - Daarnaast zijn er **38 externe GLB-assets** in `assets/models/`: Khronos glTF Sample Assets, Kenney Starter Kits en kayquer-kits.
  - Elke licentie is aan de bron gecontroleerd door `tools/assets/fetch_assets.mjs`: 26 × CC0 1.0, 5 × CC BY 4.0, 5 × MIT en 2 gemengd (CC BY 4.0 + CC0).
  - Maker, bron-URL, licentiebron en SHA-256 per bestand staan in **`assets/LICENSES.md`** en `assets/manifest.json`. Daar staat ook de volledige MIT-licentietekst van Kenney.
  - De bestanden zijn geoptimaliseerd en geschaald ("changes were made").
* **Texturen**: allemaal procedureel op canvas gegenereerd (`src/rendering/textures.js`, `src/world/buildings.js`, `src/world/trees.js`, `src/world/osmFeatures.js`). Er zijn geen fotobestanden gebruikt. De texturen in de GLB-assets vallen onder de licentie van het betreffende asset.
* **Geluid**: volledig gesynthetiseerd met de Web Audio API (`src/audio/audio.js`). De omroepen gebruiken de spraaksynthese van de browser (`speechSynthesis`). Er zijn geen geluidsbestanden van derden gebruikt.

## Geografische gegevens
* **Spoornet, stations en landsgrenzen** (`data/world/*`, de tracés in `data/routes/*`): afgeleid uit **© OpenStreetMap-bijdragers**, beschikbaar onder de **Open Database License (ODbL) 1.0**. De data zijn verkregen via **Overture Maps Foundation**, release 2026-11-18.0, thema's `transportation`, `base` en `divisions`. Overture geeft deze OSM-afgeleide lagen ook onder de ODbL uit.
  * `data/world/` en `data/routes/` zijn afgeleide databases in de zin van de ODbL. Wie ze verder verspreidt, moet de attributie behouden en de afgeleide data onder de ODbL beschikbaar stellen.
  * Attributie in het spel: de Europakaart en het Control Center tonen „© OpenStreetMap-bijdragers (ODbL), via Overture Maps".
* **Landgebruik, gebouwen, wegen en water (4.0)** (`data/world/lc/*`): afgeleid uit **© OpenStreetMap-bijdragers (ODbL 1.0)** via **Overture Maps Foundation** release 2026-11-18.0, thema's `base` (land, land_use, land_cover, water), `buildings` en `transportation`. Het zijn afgeleide databases onder de ODbL. Lagen van Overture die niet uit OSM komen (bijv. ESA WorldCover in `land_cover`, CC BY 4.0) zijn gebruikt met de bronvermelding „© ESA WorldCover project / bevat gewijzigde Copernicus Sentinel-gegevens".
* **Stadsdata 9.3** (`data/world/city/{oostende,brugge,gent,brussel,antwerpen,luik}.json`): **Overture Maps Foundation**, release 2026-11-18.0. Elk bestand vermeldt de licentie per laag in het veld `licenses`:
  * wegen, infrastructuur, water, land en landgebruik: **© OpenStreetMap-bijdragers, ODbL 1.0** (afgeleide database; attributie en share-alike voor de data blijven gelden);
  * gebouwen: ODbL (OSM-gebouwen) en **CDLA-Permissive-2.0** (andere Overture-bronnen, bijv. Microsoft/Esri ML-gebouwen);
  * POI's (`places`): **CDLA-Permissive-2.0** (Meta, Microsoft) en ODbL. Het spel gebruikt van POI's alleen de **categorie** en de positie. Winkelnamen in het spel zijn **fictief**; echte merken en logo's worden niet getoond.
  * Attributie in het spel: „© OpenStreetMap-bijdragers (ODbL), Overture Maps Foundation (CDLA-Permissive-2.0)".
* **Station Oostende 4.0** (`src/stations/oostende40.js`): eigen procedurele code en canvas-texturen; geen externe modellen, foto's of bouwtekeningen. CC0 1.0, zoals de andere eigen modellen.
* **Licentieregister per asset:** `assets/LICENSES.md` en `assets/manifest.json` (maker, bron, licentie, SHA-256). 9.3 voegt geen externe assets toe; de nieuwe stads- en stationsgeometrie is procedureel.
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

## 9.4 Online Platform – serversoftware

**Productie-afhankelijkheden van `platform-server/`** (gecontroleerd met `license-checker --production`): 46 pakketten.
- 36 × MIT
- 9 × ISC (permissief, gelijkwaardig aan MIT)
- 1 × MIT-0 (nodemailer)

Directe afhankelijkheden:
- `@node-rs/argon2` 2.2.2 (MIT)
- `pg` 8.23.1 (MIT)
- `nodemailer` 6.10.1 (MIT-0)
- `qrcode` 1.5.4 (MIT)

Geen GPL/AGPL of andere copyleft.

**Docker-images** (alleen gebruikt, niet meegeleverd):
- `postgres:16-alpine` (PostgreSQL License)
- `nginx:1.27-alpine` (BSD-2-Clause)
- Node.js 22 (MIT)

**Betaalproviders** (Mollie, Stripe): alleen testmodus. Bij een live betaalaccount gelden hun eigen voorwaarden. Live betalingen blijven geblokkeerd tot jij toestemming geeft en de commerciële licenties hebt gecontroleerd (`docs/LICENSING-94.md`).

**Commercieel gebruik van de game-assets en databronnen**: niet automatisch toegestaan. Zie het overzicht per bron in `docs/LICENSING-94.md`. Controleer dit vóór je betaalde licenties verkoopt.

## 9.5 Ultimate Realism & Platform – asset- en licentieregister (nieuw in 9.5)
| Onderdeel | Bron | Licentie | Commercieel gebruik |
|---|---|---|---|
| Treinmodellen `assets/trains/eurostar/e320{e,m,b}.glb` en `assets/trains/ns_virm/virm{e,m}.glb` | eigen pipeline `tools/trainmodels/` (procedureel, geen externe modellen, foto's of bouwtekeningen); afmetingen uit openbare technische gegevens (lengtes per rijtuig) | CC0 1.0 (eigen werk) | ja. Geen logo's of merkbeelden; "Eurostar", "Velaro" en "VIRM" worden alleen beschrijvend gebruikt. |
| Lijnsnelheden (`maxspeed`) uit de OSM-importworkflow `.github/workflows/speed-osm-import.yml` | © OpenStreetMap-bijdragers via de Overpass API | ODbL 1.0 (afgeleide database: attributie + share-alike voor de data) | ja, met naamsvermelding en ODbL voor de afgeleide data |
| Desktopapp: Electron 44.11.6 | electron/electron | MIT. Het pakket bevat Chromium en zijn afhankelijkheden; hun licenties staan in `LICENSES.chromium.html` naast de app (automatisch meegeleverd door Electron). | ja |
| Bouwtool: electron-builder 26.18.0 (alleen bij het bouwen, wordt niet meegeleverd behalve het NSIS-installatieprogramma) | electron-userland/electron-builder | MIT; NSIS: zlib/libpng-licentie | ja |
| HTML-e-mails (Store 3.0) | eigen code | projectlicentie | ja |

**Niet toegevoegd in 9.5:**
- **Geen opnames of geluiden.** §9 vraagt echte, gelicentieerde opnames. Die zijn niet gevonden met een licentie die commercieel gebruik toestaat, en er is niets verzonnen. Het geluid blijft gesynthetiseerd (Web Audio).
- **Geen nieuwe externe 3D-modellen, texturen of databronnen.** De beoordeling van Open-Meteo, iRail en OVapi in `docs/LICENSING-94.md` blijft gelden. Die moet je controleren voordat de verkoop opent.

## 9.0
* **Nieuwe routedata, landgebruik en gebouwen** (28 routes): © OpenStreetMap-bijdragers, via Overture Maps (release 2026-11-18.0), **ODbL 1.0**. Hoogtes: AWS Terrain Tiles (Terrarium). Bronnen: o.a. SRTM, GMTED, ETOPO1, EU-DEM (Copernicus) en nationale DEM's. Naamsvermelding staat in het spel en in het Control Center.
* **Live weer (optioneel):** Open-Meteo (https://open-meteo.com), data onder **CC BY 4.0**, gratis voor niet-commercieel gebruik. Er wordt geen sleutel gebruikt en het weer wordt alleen opgehaald als de speler "live" kiest.
* **Nieuwe code in 9.0** (auto-exposure, wereldpakketten, service worker, navigatie, derdepersoonscamera): eigen werk, dezelfde licentie als de rest van het project.
* Er zijn **geen** nieuwe audio-opnames, texturen of 3D-modellen van derden toegevoegd.

## 9.0 deel 2
* **Spoorweggrafen, stations, routetracés, landgebruik en gebouwen voor GB, IT, ES, SE, PL, CZ en HU** (`data/world/network/*.json`, `data/world/stations.json`, `data/routes/*`, `data/world/lc/*`):
  * afgeleid uit **© OpenStreetMap-bijdragers**, via **Overture Maps Foundation** (release 2026-11-18.0, thema's `transportation`, `base` en `buildings`), onder de **ODbL 1.0**;
  * de afgeleide databases vallen onder dezelfde ODbL-voorwaarden als hierboven beschreven;
  * Het Overture-thema `buildings` staat als geheel onder de ODbL. Naast OSM bevat het ook andere open bronnen, onder meer Esri Community Maps en gebouwcontouren van Microsoft en Google; Overture verspreidt die onder dezelfde licentie. De import filtert niet op bron. De attributie in het spel en in het Control Center blijft "© OpenStreetMap-bijdragers (ODbL), via Overture Maps".
* **Hoogtes** voor de nieuwe landen: AWS Terrain Tiles (Terrarium), zoals hierboven beschreven.
* **Treinmodellen voor de nieuwe landen** (`assets/trains/<id>/`): gebouwd door de eigen pipeline `tools/trainmodels/` uit bestaande eigen vormfamilies, zonder externe 3D-bronnen, foto's of texturen. De liveries zijn vereenvoudigde kleurschema's zonder logo's.
* **Merken:** de namen van treintypes (Azuma, Pendolino, Frecciarossa, AVE, X2000, Pendolino ED250, Railjet, …) en van vervoerders (LNER, Avanti, GWR, Trenitalia, Renfe, SJ, PKP, ČD, MÁV) beschrijven het echte net. Het project is niet verbonden aan of goedgekeurd door deze vervoerders.
* Er zijn **geen** audio-opnames, fototexturen of 3D-modellen van derden toegevoegd.

## 9.0 fase 3 en verder (grafiek, audio)
* **Gescande PBR-texturen** (`assets/pbr/1k`, `assets/pbr/2k`, optioneel `assets/pbr/4k`): van **Poly Haven** (https://polyhaven.com), alle onder **CC0 1.0** (publiek domein, geen naamsvermelding vereist). We vermelden ze toch. Per set staan de naam, auteurs, bron-URL, afmetingen en sha256 in `assets/pbr/manifest.json`. Ze zijn gedownload met `tools/assets/fetch_pbr.mjs` via de officiële API.
* **Geluidsopnames** (`assets/audio/*.m4a`): van **Wikimedia Commons**, onder **CC0**, publiek domein, **CC BY** (3.0/4.0) of **CC BY-SA** (3.0/4.0). Per fragment staan bron, auteur, licentie en bewerking in `assets/audio/CREDITS.md` en `assets/audio/manifest.json`. De bewerkingen (knippen, mono, luidheidsnormalisatie, loop-crossfade) gebeuren met `tools/assets/audio_build.py`. CC BY-SA-fragmenten blijven onder CC BY-SA.
* De gebouwvormen van de herbouwde stations (`src/stations/landmarks90.js`) zijn eigen parametrische reconstructies van publiek bekende hoofdkenmerken. Er worden geen plannen, foto's of logo's van derden gebruikt.
  Sinds 9.0 (Real World Quality) worden deze texturen ook als **KTX2** (Basis Universal UASTC + Zstandard) meegeleverd, gemaakt met `tools/assets/build_ktx2.mjs`; dat is een toegestane bewerking onder CC0. De JPG's blijven als terugval aanwezig. Nieuwe sets in 9.0: `tactile` (anti_skid_tiles), `steel` (metal_plate_02), `galv` (metal_plate), `steelGreen` (green_metal_rust) – eveneens Poly Haven, CC0 1.0.
  9.6 (treininterieurs, alleen geladen in een treininterieur; gecontroleerd op commercieel gebruik: CC0 staat dat toe):
  - `seatFabric` ← `poly_wool_herringbone` (Poly Wool Herringbone; auteurs: colormass, Rico Cilliers; https://polyhaven.com/a/poly_wool_herringbone; CC0 1.0)
  - `floorLino` ← `linoleum_brown` (Linoleum Brown; auteurs: Rob Tuytel; https://polyhaven.com/a/linoleum_brown; CC0 1.0)
  - `leather` ← `leather_white` (Leather White; auteurs: Rob Tuytel; https://polyhaven.com/a/leather_white; CC0 1.0)
* **KTX2-decodering in de browser** (`vendor/three/addons/libs/`): `basis/basis_transcoder.{js,wasm}` (Basis Universal, © Binomial LLC, **Apache-2.0**), `zstddec.module.js` (Don McCurdy, **MIT**), `ktx-parse.module.js` (Don McCurdy, **MIT**), meegeleverd in het npm-pakket three@0.187.0.
* **KTX-Software** (Khronos Group, **Apache-2.0**) wordt alleen tijdens het bouwen gebruikt (`tools/assets/build_ktx2.mjs` haalt een vastgepinde versie met SHA-256-controle op) en wordt niet met de game meegeleverd.
* **Desktop-schil** (`platform/desktop/`, voorbereiding, nog niet gebouwd of meegeleverd): Electron (**MIT**). Bij een toekomstige EXE/AppImage horen de licenties van Electron en Chromium (`LICENSES.chromium.html`) in het pakket.
* **Commercieel gebruik**: vanaf 10.0 wordt RailWorld Europe commercieel. Alle meegeleverde assets zijn daarvoor geschikt (CC0, publiek domein, CC BY 4.0 met naamsvermelding, MIT, Apache-2.0). Er worden geen -NC- of -ND-licenties gebruikt; CC BY-SA wordt voor nieuwe assets vermeden.


## 9.1 Live Europe – live databronnen
Er worden **geen** live gegevens in het pakket meegeleverd. De API Hub haalt ze op het moment van gebruik op bij de bron en bewaart ze alleen tijdelijk in een cache. Volledige matrix met de status per bron: `docs/LIVE.md`, `/api/v1/sources`.
* **Open-Meteo** (weer): gegevens CC BY 4.0. De gratis API is **alleen voor niet-commercieel gebruik**; voor 10.0 is een betaald abonnement nodig (`RW_OPENMETEO_KEY`). Naamsvermelding: "Weergegevens: Open-Meteo.com".
* **iRail** (België, bron NMBS/SNCB): gratis open API, fair use (≤ 3 verzoeken/s). Er staat geen uitdrukkelijke licentie voor commercieel hergebruik in de API; **commercieel gebruik is onzeker** en moet vóór 10.0 bevestigd worden.
  * **10.0:** de Belgische dienstregelingen in `data/timetables/` (16 routes) en het reisplannernetwerk `data/network/europlan100.json` zijn **afgeleid** van iRail-gegevens (opgehaald met `tools/import/irail_gtfs.py`, in de cache, rustig tempo). Deze gegevens zitten dus offline in de game. Zolang de commerciële toestemming niet bevestigd is, mag de betaalde verkoop niet openen. Bronvermelding: in-game in de RailPhone-reisplanner en in `docs/TIMETABLES-RAILPHONE-10.0.md`.
* **OVapi GTFS-Realtime** (Nederland, bron NDOV Loket): geen licentie in de realtime-feed zelf vermeld; de NDOV-brongegevens zijn open data. Vóór 10.0 bevestigen.
* **gtfs.de (DELFI e.V.)** – Duitse statische dienstregeling (feeds `fv_free`, `rv_free`, versie latest-free-20261219, dienstdag 13-01-2027) voor 45 Duitse routes (`tools/import/gtfs_import.py`, veld `source` per bestand in `data/timetables/`). Licentie volgens gtfs.de: **CC BY 4.0** (naamsvermelding DELFI e.V. / gtfs.de). In de feed zelf staat alleen `attributions.txt` (DELFI e.V., GTFS.de, OSM voor shapes — shapes niet gebruikt), **geen licentiebestand**: vóór commerciële verkoop bevestigen.
* **OVapi GTFS statisch**: CC0-1.0 volgens `licenses.txt` in de feed (gelezen op 13-12-2026); `shapes.txt` ODbL (niet gebruikt); `ticketing_*` CC BY-NC-ND 4.0 (**bewust niet gebruikt**).
* **gtfs.de Fernverkehr** (Duitsland, gegevens DELFI e.V.): CC BY 4.0 volgens gtfs.de; de feed noemt DELFI e.V., GTFS.de en OpenStreetMap in `attributions.txt`. De licentietekst op de website kon vanuit de ontwikkelomgeving niet gelezen worden.
* **OVFlow** en **Wheaterflow** (eigen projecten van de eigenaar, 9.2): voorwaarden en licentie bepaalt de eigenaar; vóór 10.0 vastleggen, inclusief de licenties van de bronnen die deze projecten zelf gebruiken.
* **WeatherFlow Tempest** (optioneel, los van Wheaterflow): persoonlijk token, voorwaarden van WeatherFlow; niet geschikt voor commercieel gebruik zonder overeenkomst.
* **GTFS-realtime.proto**: Apache-2.0 (Google), alleen als specificatie gebruikt. De decoder is eigen code zonder externe pakketten.
* **Nieuwe code in 9.1** (API Hub, protobuf-/ZIP-lezer, Live World, live-kaart): eigen werk.

## 9.2 Railway Simulation Pro
- `vendor/three/addons/libs/meshopt_decoder.module.js`: meshoptimizer-decoder, © Arseny Kapoulkine, **MIT**. Overgenomen uit three.js r187 (npm-pakket `three`).
- `vendor/three/addons/libs/draco/gltf/*` (Draco-decoder): © Google, **Apache-2.0**. Ook uit three.js r187.
- `vendor/three/addons/loaders/DRACOLoader.js`: three.js, **MIT**.
- `tools/assets/compress_glb.mjs` gebruikt `@gltf-transform` en `meshoptimizer` (**MIT**). Dat zijn alleen ontwikkelhulpmiddelen en ze worden niet met het spel meegeleverd.
- **Geluiden:** `tools/assets/import_sounds.py` accepteert alleen CC0, publiek domein, CC BY 3.0/4.0 en eigen opnames. NC en ND worden geweigerd; SA alleen met `--allow-sa`. Per bestand worden een SHA-256-checksum, de bron, de auteur en de bewerkingen vastgelegd in `assets/audio/manifest.json` en `assets/audio/CREDITS.md`. In 9.2 zijn er nog geen externe geluiden toegevoegd.
- **OVFlow en Wheaterflow** zijn eigen projecten van de eigenaar. Hun gebruiksvoorwaarden gelden zoals de eigenaar ze bepaalt. Het spel bevat alleen adaptercode en geen gegevens van die projecten.

## 9.6 – echte geluidsopnames (Wikimedia Commons)

Opgehaald via GitHub Actions (`.github/workflows/audio-commons-fetch.yml`, `tools/audio/commons_fetch.py`). De licentie is per bestand gecontroleerd via de MediaWiki-API.

- Alleen licenties zonder share-alike zijn gebruikt: CC0, publiek domein en CC BY 4.0. Die zijn commercieel bruikbaar; CC BY vraagt naamsvermelding (zie `assets/audio/CREDITS.md`).
- De bewerkingen zijn knippen, mono 48 kHz, EBU R128-luidheid en fades.
- Opgehaalde CC BY-SA-bestanden zijn **niet** in de game opgenomen.

| id | licentie | maker | bron |
|---|---|---|---|
| crossing_be | CC0-1.0 | Bert76 | https://commons.wikimedia.org/wiki/File%3ALevel_crossing_Belgium_2022.ogg |
| crossing_de | CC0-1.0 | Renardo la vulpo | https://commons.wikimedia.org/wiki/File%3AB%C3%9C_DE%2C_Schrankensignal%2C_5.ogg |
| diesel_idle | CC0-1.0 | Bert76 | https://commons.wikimedia.org/wiki/File%3ASound_of_SNCB_NMBS_Class_41_departing.ogg |
| doors_close | PD | ezwa | https://commons.wikimedia.org/wiki/File%3ATrain_doors_closing.ogg |
| doors_open | PD | ezwa | https://commons.wikimedia.org/wiki/File%3ATrain_automatic_inner_door_opening_closing_02.ogg |
| rain_roof | PD | ezwa | https://commons.wikimedia.org/wiki/File%3ARain_%281%29.ogg |
| ride_emu | CC0-1.0 | TheFrog001 | https://commons.wikimedia.org/wiki/File%3ANorthern_Trains_323239_DMSO_A%2C_on_the_Crewe_to_Manchester_line%2C_Jan_2022.ogg |
| roll_interior | CC0-1.0 | Ural-66 | https://commons.wikimedia.org/wiki/File%3A%D0%A1%D1%82%D1%83%D0%BA_%D0%BA%D0%BE%D0%BB%D1%91%D1%81_%D0%BF%D0%BE%D0%B5%D0%B7%D0%B4%D0%B0.ogg |
| station_hall | CC-BY-4.0 | Work With Sounds / Werstas | https://commons.wikimedia.org/wiki/File%3AWWS_TheStationHallOfTheTampereStation.ogg |
| traction_motor | PD | stephan | https://commons.wikimedia.org/wiki/File%3ADroning_train_motor_on_halt.ogg |

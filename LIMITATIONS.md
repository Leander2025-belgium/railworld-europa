# Bekende beperkingen – RailWorld Europe 5.0 (eerlijk overzicht)

De 5.0-opdracht ("Next Generation Reality", 48 secties) vraagt veel meer dan in één ontwikkelsessie te bouwen valt. Het werk volgde de opgegeven terugvalprioriteit:

1. een afgewerkte assetpipeline;
2. enkele uitzonderlijk gedetailleerde treinen;
3. unieke cabines;
4. realistische stations;
5. minstens één nieuwe internationale verbinding.

Dit document zegt per onderdeel wat **niet** of **slechts gedeeltelijk** gerealiseerd is. Wat wel werkt (en getest is) staat in `FEATURES.md`, `CHANGELOG.md` en `TESTS.md`. Alle aantallen hieronder zijn geteld in de opgeleverde bestanden.

## Doelen uit de opdracht die niet gehaald zijn

| Gevraagd | Gerealiseerd | Toelichting |
|---|---|---|
| ≥ 100 hoogwaardige assets | **38 assets** | Licenties gecontroleerd. 9 PBR-modellen (Khronos), 29 low-poly modellen (Kenney, kayquer). Poly Haven, ambientCG, Sketchfab, kenney.nl, OpenGameArt en Freesound zijn vanuit de bouwomgeving geblokkeerd. Alleen GitHub-bronnen waren bereikbaar. |
| ≥ 70 treintypes | **60 treintypes** | 53 uit v4 en 7 nieuwe: TGV Duplex, TGV POS, Ouigo, Eurostar e320, HLE18 + M7, Re 460 + IC2000, BB 26000. |
| ≥ 15 unieke premium cabines | **6 cabine-indelingen** | Locomotief, motorwagen, ICE, stoom en twee nieuwe: TGV (TVM 430, KVB, manipulator, GSM-R-console) en NMBS M7 (TBL1+-kastje, DIS, spreeksleutel). Ze krijgen een kleurthema per land. Er zijn géén 15 afzonderlijk gemodelleerde cabines. |
| 15 gedetailleerde echte stations (Frankfurt, Antwerpen-Centraal, Liège-Guillemins, …) | **0 architectonisch nagebouwd** | Stations hebben nu wel een gebouw, een hal met wachtzaal, winkel en lounge, een stationsplein, een parking en branding per land. Het gebouw is echter een generiek blok; de echte architectuur is niet gemodelleerd. |
| ≥ 20 routes, ≥ 3000 km | **19 routes, 2 407,9 km** | v4 had 8 routes en 1 007,8 km. |
| Frankrijk speelbaar met HSL | **ja: Paris Nord – Lille-Europe (222,7 km)** | Zie *Routes* voor de beperkingen. |
| WebGPU | **nee** | Het blijft WebGL2 (three.js r160). |
| Opgenomen geluiden | **nee** | Het geluid blijft gesynthetiseerd (Web Audio); Freesound is geblokkeerd. |
| 3D-showroom, 3D-kaart, smartphone-apps, Control Center 5.0, downloadcentrum | **niet nieuw** | Wat uit v3/v4 bestaat, bleef behouden en is niet uitgebreid. |
| Deursysteem 5.0, levend verkeer 5.0, natuur/weer 5.0, Physics 5.0, nationale seinlogica 5.0 | **niet uitgebreid** | Het bestaande v4-gedrag bleef. Alleen KVB/TVM-weergave is nieuw in de TGV-cabine. |
| 20 voor/na-screenshotparen | **20 paren** | Zie `docs/screenshots-5.0/`. Zie *Tests* voor wat wel en niet vergelijkbaar is. |

## Assets
* **Kwaliteit is gemengd.**
  - Hoog-detail PBR: Lantern, CesiumMan, CesiumMilkTruck, Fox, CarConcept, SheenChair, GlamVelvetSofa, CommercialRefrigerator, DiffuseTransmissionPlant.
  - Bewust low-poly (≤ 1 500 driehoeken): banken, vuilnisbakken, lantaarns, kiosk, koeien, struiken enz. Ze passen bij de bestaande grafiek, maar zijn geen fotorealistische scans.
* **Zware modellen zijn vereenvoudigd.** CarConcept en de koelkast hadden > 200 000 driehoeken. LOD0 is met meshoptimizer teruggebracht tot ~47 000 en ~21 000 driehoeken. Van dichtbij is dat zichtbaar aan afgeronde details.
* **Geen eigen 3D-treinmodellen als GLB.** Treinen blijven procedureel. Er bestaan geen vrij gelicentieerde, herkenbare modellen van ICE, TGV of M7.
* **Branding**: Cesium- en Khronos-logo's staan als "legal mark" in de modellen. Volgens hun metadata zijn ze niet auteursrechtelijk beschermd (zie `assets/LICENSES.md`).
* **Kenney Starter Kits** hebben een **MIT**-licentie (niet CC0). Ze zijn opgenomen met de volledige licentietekst.
* Geen KTX2/Basis: texturen zijn WebP. De GLTFLoader ondersteunt WebP en kwantisatie zonder extra decoders.

## Treinen en cabines
* De nieuwe TGV- en M7-vormen zijn **procedureel benaderd** (neusvorm, kleuren, dubbeldeks). Het zijn geen exacte replica's. Bewegende delen beperken zich tot wat v4 al had: stroomafnemers, deuren, wielen en ruitenwissers.
* De **TVM 430-weergave** volgt de toegestane snelheid van het bestaande beveiligingsmodel. Het is geen volledige TVM-blokcodesimulatie.
* De M7-stuurstand rijdt nu vooraan aan de Oostende-zijde. De HLE18 duwt (push-pull). De rijrichting van echte omlopen is niet gemodelleerd.
* Interieurs per type (dubbeldek, restaurant, nacht, panorama) zijn niet uitgebreid ten opzichte van v4. Alleen de NaN-fout in restaurant- en coupérijtuigen is opgelost.

## Stations
* **Generiek gebouw.** 244 stations op gegenereerde routes (stijl `city` en `town`) hadden in v4 **geen** gebouw. Nu krijgen ze een gebouw, hal, plein en assets. De vorm is generiek (baksteen, rechthoekig).
* **OSM-stationsgebouwen** (`building=train_station`) krijgen voorrang op het generieke gebouw en worden niet meer dubbel getekend.
  - Veel echte stations zijn in OSM niet zo getagd, onder meer Oostende. Daar komt dan het generieke gebouw.
  - Een OSM-voetafdruk die het spoor zelf omsluit (bv. de hal van Paris Nord) wordt niet meer als massief blok over de trein gezet. Die hal ontbreekt dan wel.
* Objecten worden niet boven water of op een talud gezet. Bij Oostende vervalt daardoor de parking: die zou in de haven liggen.

## Routes
* **Paris Nord**: de bovengrondse kopsporen van Gare du Nord ontbreken in de geïmporteerde OSM-graaf (alleen de RER-tunnelsporen zijn aanwezig).
  - De eerste ~1,15 km tot het perron is daarom **procedureel recht doorgetrokken** naar het echte stationspunt. Dat is gemarkeerd in `provenance.runoutProceduralM`.
  - De rest (LGV Nord, TGV Haute-Picardie, Lille-Europe) is echte OSM-geometrie.
* **Geen Parijs–Brussel over HSL 1.** De Belgische HSL 1 is in de geïmporteerde graaf niet verbonden. Brussel is vanuit Lille alleen bereikbaar via **Lille-Flandres** (route Gent–Kortrijk–Lille). Lille-Europe en Lille-Flandres zijn verschillende stations en daarom **geen** overstap in de game.
* **Doorreizen**: de keten Oostende → Brussel-Zuid → Keulen → Frankfurt is aaneengesloten.
  - **Frankfurt → Alpen ontbreekt.** Er is geen route ten zuiden van Frankfurt. München–Garmisch–Innsbruck en de Albulalijn zijn losse routes.
  - Overstappen herlaadt de wereld (laadscherm). Het is geen naadloos streamen over routegrenzen.
* Spoorindeling, seinen, perrons en snelheden blijven procedureel of benaderd (zie `provenance` per route).

## Grafiek en prestaties
* De nieuwe profielen **Batterijbesparing** (FPS-limiet 30), **Zeer laag** (zonder assets) en **Fotorealistisch** (grotere zichtafstand) wijzigen alleen bestaande instellingen. Fotorealisme is **niet** bereikt.
* **Geen gemeten prestatiecijfers.** In de bouwomgeving draait de browser met software-rendering (SwiftShader). FPS-waarden daar zeggen niets over echte hardware en zijn daarom niet vermeld.

## Tests
* De e2e-tests draaien headless met SwiftShader. Op echte GPU's zijn ze niet uitgevoerd.
* Voor/na-paren:
  - De v4-opnames zijn gemaakt met de opgeleverde 4.0-zip, de v5-opnames met deze versie: dezelfde route, trein, startstation, tijd, weer en camera.
  - Sommige verschillen komen door gecorrigeerde gegevens en zijn dus geen grafische verbetering. Voorbeeld: de M7 rijdt nu met de stuurstand vooraan.
  - **Regressie (paar 04, Oostende, zijcamera):** de zijcamera (30 m opzij, ±4,6 m boven de trein) hangt in v5 net boven het nieuwe overkappingsdak van het naburige perron. Het dak verbergt daardoor de trein. In v4 was er geen overkapping. Bij Brussel-Zuid (paar 12) treedt dit niet op.
  - In de achtervolgcamera (paren 17 en 20, Garmisch en København) verbergen de overkappingen van de perrons links en rechts de trein. De daken liggen alleen boven de perrons, maar vanuit 12,6° hoogte vallen ze voor het spoor.
  - Een poging om de camera onder de dakrand te laten zakken, is niet opgenomen: ze werkte in de test niet aantoonbaar. Workaround in het spel: met het muiswiel inzoomen of de camera draaien.

# Bekende beperkingen – RailWorld Europe 3.0 (eerlijk overzicht)

De wensenlijst voor 3.0 was groter dan wat in één ontwikkelsessie te bouwen is. Hieronder staat precies wat ontbreekt, vereenvoudigd is of niet getest kon worden.

## Wereld en data
* **Speelbaar vs. geïmporteerd.** Speelbaar zijn 8 routes (1.007,8 km). Het volledige spoornet van 8 landen is geïmporteerd (graaf, stations, grenzen) en zichtbaar op de Europakaart, maar is **niet** vrij berijdbaar. Een open wereld waarin je overal kunt rijden bestaat nog niet; elke speelbare route wordt vooraf door `routegen` gegenereerd.
* **Frankrijk**: het net is geïmporteerd (62.159 km sporen), maar er is geen speelbare route. TGV-, TVM- en KVB-treinen ontbreken; KVB bestaat alleen als vereenvoudigd systeem in de code.
* **Ontbrekende lijsten uit de wensenlijst**: veel genoemde lijnen en stations hebben geen speelbare route, bijvoorbeeld:
  - Berlijn, Frankfurt, Liège-Guillemins als eindpunt en Zürich;
  - de Bernina, de Zugspitzbahn en tandradbanen.
* **Tandrad**: niet gesimuleerd. De Albula rijdt op adhesie (max. 3,5 %), net als in werkelijkheid.
* **Snelheden**: Overture/OSM levert geen `maxspeed`, elektrificatie of spoorwijdte-tags mee. Lijnsnelheden zijn daarom per sectie in `tools/routegen/routes.json` opgegeven, op basis van de publiek bekende vmax van de lijn.
* **Kilometertotalen per land** tellen afzonderlijke sporen (incl. emplacementen), geen lijnkilometers.
* **Hoogtes**: DEM op zoomniveau 12 (~30 m per pixel bij 47° N).
  - In de bergen wijken stations tot ~70 m af (Bergün 1304 m tegen 1373 m in werkelijkheid; Preda, Thusis, Seefeld en Mittenwald liggen binnen ±40 m).
  - Smalle kloven worden niet opgelost. Het Landwasserviadukt ligt daardoor te laag boven het terrein en heeft geen hoge pijlers.
  - Het profiel is gladgestreken tot de opgegeven maximale helling.
* **Tunnel- en brugposities** komen uit OSM; hun vorm is procedureel. Bijvoorbeeld de Albulatunnel: 5665 m in het spel tegen 5865 m in werkelijkheid. Bij Hamburg voegt het samenvoegen van aaneengesloten OSM-bruggen de Elbbrücken en aanbruggen samen tot één lang kunstwerk.
* **Rivieren/water**: de v2-rivieren (handgetekend) passen niet bij het echte tracé en zijn uitgeschakeld. Waterpartijen uit OSM zijn nog niet geïmporteerd.
* **Enkelspoor**: alle routes worden dubbelsporig gemodelleerd, ook de Albula en delen van Luxemburg–Troisvierges, die in werkelijkheid enkelsporig zijn.
* **Stations, gebouwen en dorpen** zijn procedureel. De posities en namen komen uit OSM, maar de gebouwen en perronindelingen zijn generiek. Dorpen in de Alpen gebruiken dezelfde huisstijlen als in Duitsland. Er zijn geen herkenbare replica's van Antwerpen-Centraal, Liège-Guillemins enz.
* **Open-Meteo-weer en Overpass**: niet geïntegreerd. Ze waren niet bereikbaar vanuit de bouwomgeving, dus het weer blijft gesimuleerd.

## Treinen
* De 23 nieuwe treinen hergebruiken de 17 bestaande procedurele vormfamilies met een eigen livery, eigen maten en eigen prestaties. Het zijn **geen** exacte 3D-replica's. Voorbeelden: de M6 gebruikt de dubbeldeksvorm uit v2, de ICM de ICE-T-vorm en de IC3 de Coradia-vorm.
* Prestaties zijn afgeronde openbare kengetallen, geen fabrieksdata.
* Cabines blijven één generiek bureau per familie. Ook in België tonen de cabineknoppen PZB-labels; de nationale lampen staan in de HUD.

## Beveiliging
* TBL1+, ATB-EG/Vv, ETCS, ATC en ZSI 127 zijn **vereenvoudigde** functionele modellen (bevestigen, snelheidscode, remcurve). Er zijn geen echte balisetelegrammen, geen ETCS-DMI en geen modi (SR/OS/FS).
* Alle routes gebruiken Ks-seinbeelden; landspecifieke seinen zijn niet gemodelleerd.

## Niet gerealiseerd
* WebGPU, KTX2-texturen, occlusion culling, LOD per trein.
* Fotorealistische modellen, opgenomen geluiden en GLTF-assets.
* Een 3D-Europakaart (alleen 2D), multiplayer (alleen het protocol is voorbereid) en editors.
* Treinreizen over meerdere routes heen (bijv. Oostende → Chur). Elke rit blijft binnen één route.

## Niet getest
* **Docker**: het `Dockerfile` en `docker-compose.yml` zijn aanwezig, maar de Docker-daemon draaide niet in de bouwomgeving. Het image is dus niet gebouwd of gestart.
* **Server**: de lokale server is getest door de request-handler direct aan te roepen (zie `TESTS.md`). Er is geen live poort geopend in de testomgeving.
* **Prestaties**: alleen gemeten met SwiftShader (CPU-rendering). Uitspraken over FPS op echte GPU's zijn niet mogelijk.
* **Mobiel en gamepad**: niet getest op een echt toestel.
* **Geluid**: kon in de testomgeving niet beluisterd worden.
* **Lange ritten**: er is geen volledige rit van begin tot eind door een speler gereden. Getest zijn:
  * het starten op alle 8 routes in de browser;
  * 1 uur AI-verkeer per route in Node, zonder roodseinpassages of botsingen;
  * unittests van alle beveiligingssystemen.
* **Goederentreinen** worden op steile routes automatisch ingekort (bv. Brussel–Keulen tot 7 wagens). Schuif- en voorspanlocs zijn niet gemodelleerd.
* **Hellingen**: de maximale helling ligt door DEM-ruis soms iets boven de werkelijke waarde (Ronheide 3,0 % tegen 2,7 % echt, Mittenwaldbahn 4,1 % tegen 3,7 % echt).

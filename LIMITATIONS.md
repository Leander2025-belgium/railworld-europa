# Bekende beperkingen – RailWorld Europe 4.0 (eerlijk overzicht)

De 4.0-wensenlijst ("Photorealistic Revolution", 43 secties) is veel groter dan wat in één ontwikkelsessie te bouwen is. Volgens de opgegeven prioriteit ging het werk eerst naar **cabine, vegetatie, landschap, spoorinfrastructuur en grafische kwaliteit**. Hieronder staat precies wat ontbreekt, vereenvoudigd is of niet getest kon worden. Wat wél gerealiseerd is, staat in `CHANGELOG.md` en `FEATURES.md`.

## Grafische engine
* **Geen WebGPU.** De engine blijft op WebGL2 (three.js r160). Een migratie naar WebGPU (TSL/node-materialen) zou alle eigen shaders herschrijven en is niet gedaan. Het diagnosescherm toont de echte backend ("WebGL2") en de GPU.
* **Niet gerealiseerd**: TAA, volumetrische mist, cascaded shadow maps (er is één schaduwkaart), screen-space reflections, KTX2/Basis-texturen, occlusion culling.
* **Profielen**: de bestaande profielen (Low, Medium, High, Ultra, Cinematic, Custom) zijn gebleven. Er zijn geen aparte profielen "Very Low" of "Photorealistic" toegevoegd.
* **Fotorealisme** is niet bereikt. Het beeld is duidelijk realistischer dan in v3 (zie de voor/na-opnames), maar het blijft procedurele, stileerde grafiek.

## Assets (texturen, modellen, geluid)
* **Geen externe CC0-assets.** Poly Haven en ambientCG waren vanuit de bouwomgeving niet bereikbaar, en een netwerkuitbreiding is niet toegestaan. Alle texturen (schors, bladkaarten, gevels, daken, asfalt, wegmarkering) zijn daarom **zelf procedureel op canvas gegenereerd**. Er zijn geen gescande PBR-texturen in 1K/2K/4K.
* **Geen opgenomen geluiden.** Het geluid blijft gesynthetiseerd met de Web Audio API.
* **Geen GLTF-modellen.**

## Wereld en landschap
* **OSM-landgebruik** (akkers, weiden, bos, bebouwing, water, wegen) komt echt uit OpenStreetMap via Overture Maps. Het raster heeft een resolutie van **8 m**: kleine tuinen en smalle stroken zijn daardoor grofkorrelig. De ligging is echt, het **gewas per akker is willekeurig** (OSM kent het gewas niet).
* **Gebouwen**: de voetafdrukken zijn echt (OSM).
  - Hoogte, dakvorm en gevelmateriaal komen alleen uit OSM als ze daar zijn ingevuld. Meestal zijn ze **afgeleid** uit klasse en oppervlak, met regionale stijlen (Vlaamse baksteen, Noord-Duitse klinker, Deense gele baksteen, Ardense steen, Alpenchalet).
  - Een gebouw is dus **geen exacte replica**: zadeldaken liggen op de best passende rechthoek, onregelmatige vormen krijgen een plat dak.
  - Gebouwen worden alleen tot ±650 m van het spoor geplaatst.
* **Stations**:
  - De echte OSM-voetafdruk van het stationsgebouw wordt getekend, onder meer Oostende en Brugge, met een eigen "station"-gevelstijl.
  - Het **betreedbare stationsgebouw uit v3** (hal, winkels, automaten) is nog **procedureel en generiek** en staat er naast. Echte architectuur van Antwerpen-Centraal, Liège-Guillemins, Brussel-Zuid, Frankfurt Hbf enz. is **niet** gemodelleerd.
  - Volledig ingerichte winkels zijn niet uitgebreid ten opzichte van v3.
* **Wegen** zijn platte linten op het terrein. Er zijn geen bruggen of viaducten voor OSM-wegen; wegbruggen en -tunnels worden overgeslagen. Overwegen blijven de procedurele uit v3.
* **Water**:
  - Sloten, kanalen en vijvers zijn echte OSM-data. Het maaiveld wordt er verlaagd en er ligt een wateroppervlak in.
  - Er zijn geen golven, geen boten, geen reflecties van de omgeving buiten de omgevingskaart, en geen sluizen.
* **Niet aanwezig**: windturbines, hoogspanningsmasten en zonneparken uit OSM (alleen procedurele windturbines zonder DEM, zoals in v3).
* **Bomen**:
  - Er zijn 9 soorten met een vertakte stam, een schorstextuur en bladkaarten: eik, beuk, berk, populier, (knot)wilg, den, spar, kastanje en fruitboom.
  - Er zijn 3 varianten per soort, met detailniveau op afstand en impostors die bij het opstarten uit het echte model worden gerenderd.
  - Het zijn **geen** SpeedTree-achtige fotorealistische modellen.
  - Soorten en dichtheden worden gekozen per regio en per landgebruikklasse. Het zijn geen echte boomkaarten.
  - Varens, bloemenvelden en gewasmodellen ontbreken (gewassen zijn alleen een textuur met rijen).
* **Hagen**: niet als aparte objecten (in de Vlaamse polder zijn het vooral rijen populieren en knotwilgen langs sloten, en die zijn er wel).

## Spoorinfrastructuur
* **Seinen**:
  - Nationale seinkoppen voor BE/LU (zwart scherm met witte rand, dubbel geel, cijferbak, identificatiebord), NL (verticaal rood-geel-groen) en CH/DK (zwart scherm met witte omranding).
  - De **seinlogica rekent intern verder met de Ks-begrippen**. Belgische seinbeelden zoals "groen-geel horizontaal" of knipperende cijfers zijn niet apart gemodelleerd.
  - Oostenrijk gebruikt de Ks-vorm in plaats van ÖBB-hoofdseinen.
* **Bovenleiding**:
  - Er zijn mastvormen per land (H-profiel of buis), isolatoren, Belgische portieken op ongeveer elke tweede mast, Nederlandse jukken, en een dubbele rijdraad bij 1,5/3 kV DC.
  - Er zijn geen afspaninrichtingen met gewichten, geen sectiescheidingen en geen nauwkeurige pantografencontactsimulatie.
* **Spoor**:
  - Er zijn 3D-betondwarsliggers met onderlegplaten en klemmen, maar alleen op de hoofdsporen. Stationssporen en wissels gebruiken nog de getextureerde strook.
  - Er zijn geen houten liggers, geen slab track en geen wisselmotoren.
  - Belgische "krokodillen" vervangen de PZB-magneten. NL heeft geen magneten.

## Treinen en cabine
* **Cabine**:
  - Er is een nieuw cabine-interieur met een natuurlijke zittende ooghoogte, smalle A-stijlen, een schuin instrumentenvlak, kleurthema's per land, en een ETCS-DMI-achtige weergave bij TBL1+/ETCS/ATC/ZSI.
  - Er is **één gedeeld cabinemodel** (in varianten voor locomotief, treinstel en ICE). Er zijn **geen** aparte, typetrouwe cabines per treintype (M7, ICNG, Railjet …).
* **Exterieurmodellen**: niet vernieuwd. Ze hergebruiken de procedurele vormfamilies uit v3 en zijn dus **geen** exacte replica's van ICE 3/4, M7, ICNG, TGV Duplex enz. TGV Duplex en Giruno ontbreken nog.
* **Alle 53 treinen** zijn nu op elke route kiesbaar. Een trein met een andere spoorwijdte dan de lijn (bijv. ICE op de Albula) krijgt een waarschuwing; dat is speelbaar, maar niet realistisch.
* **Ontbreekt**: regendruppels als 3D-effect op glas (er is een 2D-regenlaag met wissers), interieurs met twee verdiepingen die je kunt betreden (onveranderd ten opzichte van v3), en mensen met nieuwe animaties.

## Weer en lucht
* **Lucht**:
  - Nieuwe wolkenlaag met domeinvervorming, zelfschaduw richting de zon, een zilverrand en cirrus.
  - Er is geen fysisch correcte atmosferische verstrooiing (de kleurverloop-hemel uit v3 is gebleven), geen volumetrische 3D-wolken en geen positie van de zon per echte datum/locatie buiten de bestaande dag-van-het-jaar-berekening.
* **Live weer (Open-Meteo)**:
  - Optioneel, met een cache van 1 uur en een offline terugval.
  - Open-Meteo was in de bouwomgeving niet bereikbaar. De echte netwerkoproep is daar dus **niet** getest; alleen de omzetting van WMO-codes is getest.

## UI
* De HUD is compact, heeft 3 modi (beginner/realistisch/expert) en is versleepbaar.
* **Geen nieuw hoofdmenu** met een 3D-achtergrond of showroom.

## Niet getest
* **Echte GPU's, Apple Silicon/Safari, Windows en mobiel.** Alle beelden en metingen komen uit Chromium met SwiftShader (softwarerendering) in een Linux-container. Daar duurt één frame **seconden**; dat zegt niets over de FPS op een echte GPU. Er zijn **geen** benchmarkresultaten van echte hardware.
* **Docker**: het image is niet gebouwd. Er was geen Docker-daemon in de bouwomgeving.
* **Streaming**: geen meting van "popping" of geheugengebruik over lange ritten op echte hardware.

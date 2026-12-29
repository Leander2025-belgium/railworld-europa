# RailWorld Europe 10.1 — Connected Europe

Uitgangspunt: **geen verzonnen spoorlijnen en geen verzonnen dienstregelingen.** Elke nieuwe route volgt de echte
spoorgraaf (OpenStreetMap via Overture Maps, ODbL). Haltes komen uit openbare dienstregelingsdata waar die beschikbaar is.
Dienstregelingen in het spel blijven gegenereerde patronen (frequentie, eerste en laatste trein naar het echte aanbod), geen
officiële dienstregeling. Volledige dekkingstabel: `docs/NETWORK-101-COVERAGE.md` (gegenereerd met `tools/routegen/coverage101.mjs`).

## Nieuwe routes in 10.1 (185 speelbaar, was 180 in RC2)
| Route | Lijn | Bron haltes / bediening | Bijzonderheden |
|---|---|---|---|
| `london-lille` | High Speed 1 – Kanaaltunnel – LGV Nord | OSM-stations met eigen perrons | Onderzeese tunnelbuis uit echte Overture-segmenten; 160 km/h in de tunnel (Eurotunnel); TVM 430 / KVB |
| `lorraine-strasbourg` | LGV Est (Saverne-tunnel ≈ 4 km) | gtfs.de (DELFI, CC BY 4.0) | Strasbourg op de echte plaats |
| `strasbourg-karlsruhe` | Strasbourg – Kehl – Appenweierer Kurve – Rastatt – Karlsruhe | gtfs.de | Systeemwissel FR/DE; tgv_pos en ice406 |
| `figueres-barcelona` | LAV Figueres – Barcelona | OSM-stations op de LAV | Alleen LAV-stations |
| `denhaag-gouda` | Den Haag Centraal – Zoetermeer – Gouda | NS-dienstregeling, OVapi GTFS NL (kerntabellen CC0) | IC zonder tussenstop elke 15 min (IC5/IC6/IC15), Sprinter S78 elke 30 min |

Nieuwe doorgaande reizen (één trein over routegrenzen heen): London ↔ Paris, London ↔ Brussel, Amsterdam ↔ London,
Paris ↔ Strasbourg, Paris ↔ Karlsruhe, Paris → Marseille, Perpignan → Barcelona, Brussel → Paris (via Fretin).

## Verplichte stations
Alle 15 stations uit de opdracht liggen op een speelbare route:

| Station | Route(s) |
|---|---|
| London St Pancras International | london-lille |
| Lille-Europe | paris-lille, brussel-lille, london-lille |
| Calais-Fréthun | london-lille |
| Brussel-Centraal | brussel-koeln, brussel-antwerpen |
| Brussel-Zuid | oostende-brussel, brussel-koeln, brussel-antwerpen, brussel-charleroi, … |
| Paris Nord | paris-lille |
| Den Haag Centraal | denhaag-gouda (nieuw) |
| Strasbourg | lorraine-strasbourg, strasbourg-karlsruhe |
| Frankfurt (Main) Hbf | koeln-frankfurt, frankfurt-fulda, frankfurt-nuernberg, kassel-frankfurt |
| Basel SBB | basel-bern, basel-zuerich, basel-verbindungsbahn, saint-louis-basel |
| Zürich HB | zuerich-chur |
| Milano Centrale | milano-bologna, milano-torino, milano-verona, milano-genova, … |
| Barcelona Sants | figueres-barcelona (nieuw) |
| Berlin Hauptbahnhof | hamburg-berlin, berlin-leipzig, berlin-hannover, magdeburg-berlin, … |
| Wien Hauptbahnhof | salzburg-wien, brno-wien, wien-budapest |

### Den Haag Centraal: waarom via Gouda en niet via Leiden
Eerst is Leiden Centraal – Den Haag Centraal geprobeerd (IC20/IC30, Sprinters S42/S43). In het graafuittreksel zijn de
perronsporen van Den Haag Centraal alleen vanaf de zuidoostkant bereikbaar. De routegenerator moest daardoor via Ypenburg of
zelfs Rotterdam keren (80 km in plaats van 15 km). Er wordt geen spoor verzonnen, dus die route is niet opgenomen. Den Haag C –
Gouda is in de graaf wel zonder keren berijdbaar. Station Den Haag Laan van NOI (OVapi GTFS) is aan de wereldstationslijst
toegevoegd voor een latere Leiden-route.

## Kanaaltunnel, Eurostar en internationale reizen: wat is speelbaar (eindcontrole)
Getest in het echte spel met `tests/e2e/channel101.cjs` (rit starten als bestuurder, stations, trein, Kanaaltunnel, lijnsnelheid,
plus een rit met autopiloot vanaf Calais-Fréthun tot 2 km diep in de tunnel). SwiftShader-softwarerendering, geen hardware.
Eindresultaat op de definitieve gamecode in beide renderers: `docs/tests-10.1/final/channel101/`: **geslaagd in WebGL2 en WebGPU**, 11/11 gevallen per renderer;
rit door de tunnel: WebGL2 2049 m en WebGPU 2238 m diep, beide 154 km/h onder limiet 160, beeld niet zwart, geen fouten.

| Onderdeel | Speelbaar | Opmerking |
|---|---|---|
| Route `london-lille` (St Pancras – Stratford – Ebbsfleet – Ashford – Calais-Fréthun – Lille-Europe) | ja | Kanaaltunnel 48,9 km in het spel (echt 50,5 km, waarvan ≈ 38 km onder zee); 160 km/h in de tunnel; Eurostar e320 en e300 |
| Rit door de Kanaaltunnel | ja | Calais → London: trein 2 km diep in de tunnel, 154 km/h onder limiet 160, beeld niet zwart, geen fouten (WebGL2 en WebGPU) |
| Reizen London ↔ Brussel-Zuid, London ↔ Paris-Nord, London ↔ Amsterdam (via Rotterdam, Antwerpen, Brussel) | ja, na fix | Vóór de eindfase gold in deze 6 reizen **300 km/h in de Kanaaltunnel** (vaste limiet van london-lille werd niet overgenomen). Opgelost in `src/world/continental.js` |
| Paris ↔ Brussel (Eurostar via Fretin) | ja | `reis:paris-brussel`, `reis:brussel-paris` |
| Amsterdam ↔ Brussel (IC) | ja | NS ICNG |
| Brussel – Lille, Paris – Lille | ja | losse routes |
| Dienstregeling Eurostar op london-lille | ja, patroon | elke 2 uur 07:04–19:04 per richting; **gegenereerd patroon, geen officiële dienstregeling** |

**Ontbrekende Eurostar-verbindingen (niet verzonnen, alleen gemeld):**
- **Paris – Brussel – Amsterdam** (Eurostar, ex-Thalys) als doorgaande reis: bestaat niet. De losse routes zijn er
  (paris-lille, haute-picardie-brussel, brussel-antwerpen, antwerpen-rotterdam, rotterdam-amsterdam), maar er is geen reis gedefinieerd.
- **Paris – Brussel – Köln** (Eurostar) als doorgaande reis: bestaat niet. De losse routes paris-lille, haute-picardie-brussel
  en brussel-koeln zijn er wel.
- **London – Marne-la-Vallée (Disneyland Paris)** en de seizoensdiensten naar de Alpen: niet in het netwerk.
- Stroomafnemerposities van de e320/e300 ontbreken (zie `docs/TRAINS-10.1.md`).
Deze reizen toevoegen vraagt een controle van de knooppunten (`journeys.mjs`: geen kopmaken, geen knik van 180°). Dat is in deze
eindfase niet gebeurd, omdat er geen nieuwe functies meer bij mochten.

## Niet opgenomen, met de echte reden
| Verbinding | Reden |
|---|---|
| Berlin – Warszawa (doorgaand) | Frankfurt (Oder) – Rzepin: de graaf rond de Oderbrug is ook met de echte brugsegmenten niet routeerbaar. Berlin – Erkner is in het uittreksel evenmin doorlopend routeerbaar. Een nieuw OSM-extract is nodig. |
| Paris – Barcelona (doorgaand) | Montpellier – Sète is in het graafuittreksel niet doorlopend routeerbaar. Perpignan – Figueres – Barcelona is wel speelbaar en doorgaand. |
| Strasbourg – Offenburg (regionaal, RS4) | Geen passend regionaal treinmodel in het spel. TGV en ICE rijden er niet; een andere trein toekennen zou de dienst verzinnen. |
| Rastatt-tunnel | De route rijdt via station Rastatt. Of de tunnel in dienst is, is niet geverifieerd, dus hij wordt niet gebruikt. |
| Frankfurt – Basel, Zürich – Milano, Hamburg – München als één trein | Speelbaar met echte overstappen (reisplanner). Doorgaande reizen vragen kopmaken of een knik van 180° op de grens; die worden door `journeys.mjs` geweigerd en niet weggewerkt. |

## Journey Engine en Seamless
- De reisplanner van de RailPhone (`src/gameplay/europlanner.js` + `src/ui/europlanUI.js`, test `tests/connected101.test.mjs`) onderscheidt een interne
  routegrens van een doorgaande reis (geen overstap) van een echte overstap.
- Seamless-overgangen gebruiken de bestaande Seamless 3.0-engine (RC2). E2E-rit over de nieuwe routegrenzen met een echte
  rijdende trein: `tests/e2e/seamdrive_rc2.cjs` met London–Paris, London–Brussel, Paris–Karlsruhe en Perpignan–Barcelona, in
  WebGL2 en WebGPU. De resultaten staan in `docs/tests-10.1/`.

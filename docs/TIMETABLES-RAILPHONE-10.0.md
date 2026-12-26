# 10.0: Europese dienstregelingen offline, RailPhone 3.0-reisplanner en verkeersleiding

## Dienstregelingen (offline, in het spel meegeleverd)

| Land | Bron | Licentie | Routes | Dienstdag |
|---|---|---|---|---|
| NL | OVapi GTFS (NDOV) | CC0 (statisch) | sinds 9.8/10.0 | 1 dienstdag |
| DE | gtfs.de (DELFI e.V.), feeds `fv_free` + `rv_free` | CC BY 4.0 volgens gtfs.de (**naamsvermelding verplicht**; geen licentiebestand in de feed: vóór verkoop bevestigen) | 45 | wo 13-01-2027 |
| BE | iRail-API (open data NMBS/SNCB), omgezet naar GTFS met `tools/import/irail_gtfs.py` | open data via iRail (licentievoorwaarden vóór verkoop bevestigen) | zie `source`/`sources` per bestand | wo 13-01-2027 |
| overige | gegenereerde dienstregeling naar het patroon van het werkelijke aanbod | eigen werk | rest | — |

- Elk bestand in `data/timetables/` met een echte bron heeft het veld `source` (en bij grensroutes `sources`); lijnen uit een feed hebben `source: <tag>`.
- Importeur: `tools/import/gtfs_import.py`. De importeur:
  - koppelt stations aan feedhaltes op afstand (350 m, alle ouderhaltes binnen 300 m) of op gelijke naam (≤ 3 km). Het stationspunt van de route ligt soms naast het echte station; dat gebeurt bij Kiel, München, Magdeburg, Bremen en Halle;
  - laat ritten met hoogstens 2 haltes naast de route toe, bijvoorbeeld de ICE via de lus Köln/Bonn Flughafen;
  - slaat routes over waar de feed minder dan 90 % van de stations dekt;
  - werkt met `--merge` grensroutes bij met de haltes van een tweede land. Zo vult iRail het Belgische deel van Antwerpen–Rotterdam aan naast OVapi.
- **Beperking: de gratis gtfs.de-fernverkehrfeed is onvolledig.** Bijvoorbeeld:
  - op 13-01-2027 halen slechts 7 ritten Köln Hbf;
  - heeft de feed minder dan de helft van de langeafstandsritten van de gegenereerde regeling, dan blijven de gegenereerde ICE/IC-lijnen staan. Dat geldt voor 9 routes: München–Garmisch, Köln–Mainz, Hamburg–Lübeck, Erfurt–Leipzig, München–Regensburg, München–Lindau, Würzburg–Stuttgart, Dresden–Děčín en Ulm–Friedrichshafen;
  - deze lijnen zijn gegenereerd en worden zo getoond.
- Echte feeds dekken één dienstdag (werkdag). Het spel gebruikt die dag voor alle dagtypes.

## RailPhone 3.0: Europese reisplanner (offline)

- Netwerk `data/network/europlan100.json`, gebouwd met `node --import ./tests/three-loader.mjs tools/routegen/netplan100.mjs`:
  - dezelfde ritten als het spel rijdt (generateTimetable, werkdag, seed 7), over alle 175 routes;
  - ritten met `gen=1` volgen de gegenereerde dienstregeling en worden in de planner als ◐ "deels geschat" getoond.
- Overstapknopen: stations met dezelfde UIC-code of hetzelfde Wikidata-item (`data/routes/connections.json`) zijn één knoop, **maar alleen als ze minder dan 3 km uit elkaar liggen**. Zes routebestanden hadden een foute UIC-code; Dettingen (Main) en Flensburg hadden bijvoorbeeld dezelfde code. Daardoor ontstonden onmogelijke overstappen, zoals Hamburg → "Flensburg" → Kahl (Main), ook in Continuous Journey. `tools/routegen/connections.mjs` meldt zulke conflicten nu en voegt de stations niet meer samen. De minimale overstaptijd is 4 min.
- Dezelfde trein (zelfde nummer) die over een routegrens doorrijdt, telt niet als overstap. Er zijn maximaal 10 overstappen toegestaan.
- Multimodaal:
  - looppaden tussen verschillende stations binnen 1,2 km (bv. Lille-Flandres ↔ Lille-Europe, London Euston ↔ King's Cross). Loopsnelheid 1,2 m/s, omwegfactor 1,35, plus 2 min;
  - in de stad blijft de 9.7-planner trein → te voet → tram/metro beschikbaar (Transport-app).
- Algoritme: Connection Scan (vroegste aankomst). Daarnaast toont de planner verbindingen met minder overstappen die hoogstens 90 min later aankomen.
- De planner toont bij elke zoekopdracht de bronnen: gtfs.de, OVapi en iRail.
- In het spel: RailPhone → Reisplanner → "🌍 Heel Europa (offline)". Het netwerk wordt pas geladen wanneer je dat deel openklapt.
- Er komen geen fictieve verbindingen. Amsterdam–München loopt daarom over de bestaande speelbare lijnen: Rotterdam, Antwerpen, Brussel, Aachen, Köln, Frankfurt en verder. Dat zijn 9 overstappen en ongeveer 13,5 uur. Het spel heeft geen route Arnhem–Oberhausen, dus de directe ICE ontbreekt.
- Tests: `tests/europlan100.test.mjs`.

## Verkeersleiding (10.0)

`src/traffic/control100.js` is actief in elke sessie. Uitschakelen kan met de instelling `trafficControl: false`.

- **Aansluitingen bewaken:** een vertrekkende reizigerstrein wacht op een vertraagde aanvoertrein die volgens de dienstregeling op hem aansluit (2–20 min geplande overstap). Maximale wachttijd:
  - 3 min normaal;
  - 5 min wanneer de aanvoer een langeafstandstrein is;
  - 10 min voor de laatste rit van de lijn.
  
  Rijdt de speler de aanvoertrein, dan krijgt hij een melding ("IC … wacht in … op uw trein").
- **Vertragingsbeheer:** een trein met meer dan 25 min vertraging en minstens 4 resterende haltes wordt ingekort. Dat gebeurt in het eerste station met minstens 2 perronsporen dat 3 km of verder ligt, met hoogstens één inkorting per 20 min. De bestemmingsborden tonen "nu naar X (gepland Y)" via het bestaande 9.7-mechanisme.
- De beslissingen verschijnen in de treindienstleider-weergave ("🚦 Verkeersleiding").
- Tests: `tests/control100.test.mjs`.
- De bestaande verstoringen (15 soorten, `src/traffic/events.js`) blijven ongewijzigd.

## Impasses in de verkeerssimulatie (gevonden bij de QA voor 10.0.0-rc.1)

De echte dienstregelingen hebben veel meer ritten, en sommige ritten beginnen midden op de route. Daardoor kwamen drie fouten
in de treindienstleiding (`src/traffic/traffic.js`) aan het licht.

1. **Frankfurt-Niederrad – impasse.**
   - Wat er gebeurde: een doorrijdende trein kreeg de uitrijweg terwijl hij nog vóór het inrijsein stond. De stoptrein in het station wachtte op diezelfde uitrijweg.
   - Oplossing: staat de houder van de rijweg meer dan 60 s stil vóór het inrijsein, dan worden zijn rijwegen vrijgegeven. Dat is veilig, omdat hij al stilstaat.
2. **Dachau – inhaalwacht.**
   - Wat er gebeurde: een ICE werd vastgehouden om een RE te laten inhalen, terwijl die RE zelf niet verder kon, want de wisselzone was bezet. De ICE wachtte tot 15 minuten.
   - Oplossing: de inhaalwacht eindigt zodra de snelle trein langer dan 60 s stilstaat.
3. **Treinen die in de wisselzone verschijnen.**
   - Wat er gebeurde: een trein die midden op de route begint, verscheen in de wisselzone vlak voor een naderende trein met een ingestelde inrijweg. Het inrijsein viel daardoor op stop en de AI reed door rood.
   - Oplossing: zo'n trein verschijnt pas wanneer de wisselzone vrij blijft.

Resultaat: lange doorgaande reizen (4 uur simulatie, 9 deelreizen) met **0 roodseinpassages en 0 lange blokkades**. Voor de
fixes waren dat 7 roodseinpassages en 24 treinen die meer dan 10 minuten wachtten. Details staan in `docs/tests-10.0/TESTREPORT-10.0.md`.

Bij de controle van alle 175 routes op de RC-code kwamen nog vier oorzaken van lange wachttijden (> 10 min) boven.
Ze zijn per route nagelopen met een simulatie van 1 uur, op een werkdag en een zondag.

4. **Brussel-Zuid – volgorde van vertrek.**
   - Wat er gebeurde: elf perronsporen hebben hun uitrijsein op dezelfde plek. De keuze van het uitrijsein nam bij gelijke positie steeds een andere trein, waardoor S 6757 meer dan 12 minuten wachtte.
   - Oplossing: bij gelijke positie gaat de langst wachtende trein eerst.
5. **Fulda–Hannover – inhaalwacht op een ver verwijderde trein.**
   - Wat er gebeurde: een goederentrein werd vastgehouden voor een ICE die eerst nog 12 minuten in Göttingen stopte (echte dienstregeling).
   - Oplossing: er wordt alleen ingehaald als de snelle trein binnen 8 minuten aankomt, rekening houdend met zijn geplande vertrektijden aan de tussenliggende haltes.
6. **Magdeburg-Buckau ↔ Magdeburg Hbf – overlappende stations.**
   - Wat er gebeurde: het inrijsein van Hbf lag vóór het uitrijsein van Buckau. De bloksectie daartussen had een negatieve lengte en twee treinen blokkeerden elkaar.
   - Oplossing: `src/railway/infra.js` legt het inrijsein minstens 25 m na het vorige uitrijsein (maar vóór het perron).
7. **Bernina Express – verkeerd materieel.**
   - Wat er gebeurde: de trein reed met `rhb_glacier` (Ge 4/4 III). Die locomotief rijdt in werkelijkheid niet op de Berninalijn en haalde de helling van 7 % niet.
   - Oplossing: de trein rijdt nu met `rhb_allegra` (ABe 8/12), het materieel dat er echt rijdt.
8. **Ronco Scrivia – roodseinpassage door een zware goederentrein op een afdaling.**
   - Wat er gebeurde (689 t op 3,5 %): de AI plande met de vaste ondergrens van 0,12 m/s². Bij lage snelheid viel de elektrische rem weg en bouwde de G-luchtrem maar traag op. In de laatste 40 m haalde de trein netto nog maar ~0,055 m/s².
   - Oplossing in `src/traffic/driverAI.js`:
     - het remvermogen wordt geschat zoals de fysica het levert: `min(serviceDecel, pnDecel + edMax/m) − helling`;
     - de ondergrenzen gelden alleen als dat werkelijk haalbaar is;
     - de noodrem gaat aan wanneer de volle bedrijfsrem gemeten niet volstaat om vóór het stoppunt te stoppen.
   - Achtergrond: deze fout kwam pas aan het licht nadat de adhesiecorrectie de trein niet meer eerder liet stilvallen.
   - Controle: een eerste, te ruime versie (ondergrens 0,04 op elke afdaling) vertraagde goederentreinen op de Aachener Rampe, en daarmee ook de ICE's erachter. De controletest van de verkeersleiding ving dat op. De definitieve versie geeft op Brussel–Keulen een identieke simulatie.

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
- Overstapknopen: stations met dezelfde UIC-code of hetzelfde Wikidata-item (`data/routes/connections.json`) zijn één knoop. De minimale overstaptijd is 4 min.
- Multimodaal:
  - looppaden tussen verschillende stations binnen 1,2 km (bv. Lille-Flandres ↔ Lille-Europe, London Euston ↔ King's Cross). Loopsnelheid 1,2 m/s, omwegfactor 1,35, plus 2 min;
  - in de stad blijft de 9.7-planner trein → te voet → tram/metro beschikbaar (Transport-app).
- Algoritme: Connection Scan (vroegste aankomst). Daarnaast toont de planner verbindingen met minder overstappen die hoogstens 90 min later aankomen.
- In het spel: RailPhone → Reisplanner → "🌍 Heel Europa (offline)". Het netwerk wordt pas geladen wanneer je dat deel openklapt.
- Er komen geen fictieve verbindingen: wat niet in het speelbare netwerk ligt, wordt niet gevonden. Een voorbeeld is Amsterdam–München, want het spel heeft geen route Arnhem–Oberhausen.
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

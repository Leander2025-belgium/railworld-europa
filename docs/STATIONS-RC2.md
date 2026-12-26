# Station Experience 6.0 (10.0.0-rc.2)

## Wat er gebouwd is

- **Gedeelde hal-module** (`src/stations/hall100.js`, `HALL6`, `hall6Layout`, `hall6Text`), aangeroepen vanuit de gedeelde
  stationsgebouwmodule `landmarks7.building()`. Elk van de 24 stations hieronder krijgt een **betreedbare stationshal** in het
  stationsgebouw: gevels met deuropeningen (geen buitendeuren bij kopstations aan de sporenzijde), loketten, winkels en een café,
  zuilen, banken, automatische deuren, roltrap + lift naar de perrons, personeel, klokken en bewegwijzering.
- **Lokale bewegwijzering**: Nederlands (BE/NL), tweetalig NL/FR (Brussel), Duits, Frans, Italiaans, Luxemburgs/Frans, telkens met
  Engels waar dat in het echte station ook gebruikelijk is (NL: `nlen`). Fictieve winkelnamen, geen echte merken of logo's.
- **Terreinvlak + stadsuitsparing** rond elke hal (`HALL100` → `world.terrainStations` → `terrainCore.corridorHalf`), zodat geen
  OSM-huizen in de hal of op het voorplein staan (Zürich HB toonde dat probleem in de eerste testronde; opgelost en opnieuw getest).
- **Instancing/gedeelde modules**: zuilen, banken, verlichting, loketten en winkels zijn gedeelde geometrie per materiaal
  (stationsbatch). De tekenaanroepen per frame blijven daardoor binnen het budget (zie `docs/PERFORMANCE-10.0.md`).

## Nauwkeurigheid: wat is echt en wat is geschat

| Onderdeel | Bron | Nauwkeurigheid |
|---|---|---|
| Sporenplan, perronposities, perronlengtes | OpenStreetMap-geometrie van de route | **echt** (zoals in OSM) |
| Ligging van het stationsgebouw (welke kant van de sporen, kop/doorgang) | OSM + `terminusSide` | **echt** |
| Afmetingen stationsgebouw (lengte × diepte) | `landmarks90.js` / `BLD90` | **geschat** (publieke foto's/kaarten, niet maatvast) |
| Gevelstijl, torens, risaliet, overkapping | `landmarks7/90.js` | **geloofwaardige reconstructie**, niet uit bouwtekeningen |
| Halindeling (loketten, winkels, deuren, roltrap) | `hall100.js` | **generiek/geschat**: niet de echte plattegrond |
| Taal van de bewegwijzering | land/regio | **echt** (officiële taal of talen) |

Geen enkel station is maatvast uit bouwtekeningen. Alle hallen zijn als **geschat** te beschouwen; dat staat ook in de broncode.

## De 30 stations uit de opdracht

| Station | Status RC2 | Hal 6.0 | Afmeting gebouw (geschat) |
|---|---|---|---|
| Antwerpen-Centraal | eigen landmark (9.x), niet omgezet | — (eigen hal) | eigen model |
| Brussel-Centraal | Hal 6.0 | ja, NL/FR | 130 × 30 m |
| Brussel-Noord | Hal 6.0 | ja, NL/FR | 120 × 28 m |
| Leuven | Hal 6.0 | ja, NL | 90 × 18 m |
| Liège-Guillemins | eigen landmark (9.x), niet omgezet | — (open overkapping, geen gebouw) | eigen model |
| Mechelen | Hal 6.0 | ja, NL | 100 × 24 m |
| Frankfurt (Main) Hbf | eigen landmark (9.x), niet omgezet | — (eigen hal) | eigen model |
| Köln Hbf | Hal 6.0 | ja, DE | 120 × 28 m |
| Berlin Hbf | Hal 6.0 | ja, DE | 90 × 40 m |
| München Hbf | Hal 6.0, kopstation | ja, DE | 200 × 30 m |
| Hamburg Hbf | Hal 6.0 | ja, DE | 140 × 22 m |
| Düsseldorf Hbf | Hal 6.0 | ja, DE | 170 × 30 m |
| Stuttgart Hbf | Hal 6.0, kopstation | ja, DE | 160 × 26 m |
| Hannover Hbf | Hal 6.0 | ja, DE | 160 × 24 m |
| Amsterdam Centraal | Hal 6.0 | ja, NL/EN | 300 × 26 m |
| Rotterdam Centraal | Hal 6.0 | ja, NL/EN | 90 × 24 m |
| Utrecht Centraal | Hal 6.0 | ja, NL/EN | 160 × 34 m |
| Den Haag Centraal | **niet mogelijk**: kopstation naast de doorgaande lijn; op de routes liggen alleen Den Haag HS, Mariahoeve en Moerwijk | — | — |
| Eindhoven Centraal | Hal 6.0 | ja, NL/EN | 140 × 18 m |
| Paris Nord | Hal 6.0, kopstation | ja, FR | 180 × 18 m |
| Paris Gare de Lyon | Hal 6.0, kopstation | ja, FR | 150 × 22 m |
| Paris Est | Hal 6.0, kopstation | ja, FR | 140 × 20 m |
| Lille Europe | Hal 6.0 | ja, FR | 200 × 20 m |
| Strasbourg | **niet mogelijk**: geen route door Strasbourg (de Elzasroute begint in Sélestat); Paris–Strasbourg (LGV Est) bestaat nog niet als route | — | — |
| London St Pancras | **niet mogelijk**: geen route over de Kanaaltunnel/HS1 (zie NETWORK-RC2.md); London King's Cross, Euston en Paddington bestaan wel | — | — |
| Zürich HB | Hal 6.0, kopstation | ja, DE | 170 × 30 m |
| Basel SBB | Hal 6.0 | ja, DE | 200 × 22 m |
| Wien Hbf | Hal 6.0 | ja, DE | 140 × 30 m |
| Milano Centrale | Hal 6.0, kopstation | ja, IT | 200 × 40 m |
| Luxembourg | Hal 6.0 | ja, LU/FR | 120 × 20 m |

Samengevat: **24** stations met de nieuwe hal, **3** met hun bestaande eigen landmark (niet omgezet, om de goed werkende 9.x-modellen
niet te breken) en **3** die niet gebouwd kunnen worden omdat ze op geen enkele route liggen. Er zijn geen fictieve routes toegevoegd
om ze toch te kunnen tonen.

## Tests

- `tests/station6_rc2.test.mjs` (unit, in `npm test`): afmetingen gelijk aan `BLD90`, kopstationvlag, terreinvlak voor alle 24,
  deurregels (minimaal 8 m uit elkaar, niet in de risaliet of torens), teksten per taal.
- `tests/e2e/station6_rc2.cjs` (browser, WebGL2 via SwiftShader): hal gebouwd (loketten/deuren/winkels > 0), speler staat in de hal,
  geen JS-fouten, buiten- en binnenbeeld. Resultaat: **7/7 geslaagd** (Köln, Amsterdam, Stuttgart, Paris-Nord, Zürich, Leuven, Wien)
  + Köln/Milano 2/2 + Zürich opnieuw na de terreinfix 1/1.
- `tools/stationcheck.mjs` (lopen straat → hal → perron, zwevende/overlappende objecten): alle 28 doel-id's OK, behalve
  **München Hbf**, dat **ook vóór RC2 al faalde** (bestaand probleem in het sporenplan/toegang, niet veroorzaakt door de hal);
  dit blijft een open punt.
- Regressie: de eerste versie blokkeerde de haldeuren van Leuven, Paris-Nord en Eindhoven met bestaande `boundary`-blokken van de
  halttoegang; die blokken worden nu binnen het gebouwvlak ± 2,5 m verwijderd, waarna alle drie weer slagen.

Alle browsertests draaien met SwiftShader (softwarerendering). Het zijn functionele tests, geen hardwarebenchmarks.

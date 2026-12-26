# European Network 3.0 (10.0.0-rc.2)

Regels: alleen echte spoorlijnen (OSM-geometrie, echte stations met hun UIC-codes uit de bron), geen verzonnen verbindingen,
geen verzonnen dienstregelingen en geen willekeurig verhoogde snelheden. Snelheden komen uit OSM `maxspeed` via de Speed Engine.

## Nieuw in RC2 (4 echte routes)

Gegenereerd met `tools/routegen/routes_rc2.py` (zelfde pijplijn als de bestaande 175 routes). RC2+ voegt een vijfde route toe (zie hieronder); totaal nu **180 speelbare routes**:

| Route | Lengte | Standaardtrein | Opmerking |
|---|---|---|---|
| `arnhem-duisburg` | 103,4 km | ICE (BR 406) | Arnhem C – Emmerich – Oberhausen – Duisburg Hbf (schakel Amsterdam–Ruhrgebied) |
| `berlin-dresden` | 185,3 km | EC | Berlin – Elsterwerda – Dresden (schakel Berlin–Praha) |
| `gotthard-basis` | 211,7 km | SBB Giruno | Arth-Goldau – Gotthard-basistunnel – Ceneri – Lugano – Chiasso – Milano Centrale |
| `lyon-montpellier` | 311,8 km | TGV Duplex | Lyon Part-Dieu – LGV Méditerranée/CNM – Montpellier Sud de France |

De SBB Giruno kreeg de echte spanningen 15 kV / 25 kV / 3 kV (meerspanningstrein), nodig voor het Italiaanse deel.

## RC2+ (na de RC2-tests): Paris – Brussel als één trein

Nieuwe route **`haute-picardie-brussel`** (190,5 km, Eurostar): TGV Haute-Picardie – LGV Nord – verbindingsboog van **Fretin** – HSL 1
(LGV 1) – Halle – Brussel-Zuid. Gegenereerd uit de lokale OSM-spoorgraaf (Overture/OSM, ODbL) en het Terrarium-hoogtemodel met dezelfde
pijplijn als de andere routes; daarna echte OSM-`maxspeed` (707 wegen, 11 zones, dekking 97,3 %), 130 echte zij-/opstelsporen, 5 echte
overloopwissels en omgevingsdata (gebouwen, landgebruik, wegen, water) voor de hele corridor. Geen goederentrein (er rijdt geen
goederenverkeer op HSL 1/LGV Nord). Spanning 25 kV 50 Hz / 3 kV DC, beveiliging TVM 430 / TBL2 / TBL1+.

Daarmee is de doorgaande reis **`paris-brussel`** gebouwd: `paris-lille` (Paris Nord → TGV Haute-Picardie) → `haute-picardie-brussel`.
De reiscontrole slaagt (314,6 km, 9 stations, overgang in TGV Haute-Picardie 1,5°, knik 0,4°, geen sprong), dus zonder kopmaken in
Lille-Europe en zonder verzonnen spoor. Waarom niet één route Paris Nord – Brussel: in het huidige graafextract ontbreken de
bovengrondse perronsporen van Paris Nord (alleen de RER-tunnelsporen staan erin); een eigen route tot in Paris Nord eindigde daardoor
in de RER-tunnel. De bestaande route `paris-lille` heeft wel een correcte aanloop in Paris Nord en wordt daarom hergebruikt.
Beperking: Lille-Europe ligt niet op deze reis. Dat klopt met de echte rechtstreekse Eurostar/TGV Paris–Brussel, die Lille niet bedient.

## Doorgaande treinen (één trein, één reis)

Samengestelde reizen in `data/routes/journeys.json`: de speler rijdt met dezelfde trein door, zonder laadscherm of nieuwe trein
op de routegrens (Seamless World). RC2 voegt toe: **amsterdam-koeln**, **berlin-praha** en **paris-montpellier** (14 reizen totaal).
Een reis wordt alleen aanvaard als de routes op de grens echt op elkaar aansluiten: geen sprong > enkele meters en geen knik of
kopmaken (`tools/routegen/journeys.mjs`). Drie kandidaten werden door die controle **geweigerd** en dus niet toegevoegd:

| Kandidaat | Reden van weigering |
|---|---|
| Zürich – Milano | knik van 21° op de grens in Arth-Goldau (de twee OSM-routes gebruiken een andere spoorgroep) |
| Frankfurt – Basel | 160° op de grens in Mannheim: de routes eindigen/beginnen in verschillende richting (kopmaken nodig) |
| Brussel – Paris (via Lille-Europe) | 180° in Lille-Europe: beide routes eindigen in Lille-Europe. **Opgelost in RC2+** met de echte boog van Fretin (reis `paris-brussel`, zie boven) |

## Status per gevraagde verbinding

| Verbinding | Status | Toelichting |
|---|---|---|
| Amsterdam – Arnhem – Oberhausen | **berijdbaar als één reis** | `amsterdam-arnhem` → `arnhem-duisburg` (via Oberhausen) → `koeln-dortmund` |
| Amsterdam – Rotterdam – Antwerpen – Brussel | **berijdbaar als één reis** | reis `amsterdam-brussel` (bestond al) |
| Brussel – Paris | **berijdbaar als één reis (RC2+)** | reis `paris-brussel`: `paris-lille` → `haute-picardie-brussel` (boog van Fretin, geen kopmaken) |
| Brussel – Köln | **berijdbaar als één reis** | reis `oostende-koeln` (bestond al) |
| Frankfurt – Basel | routes bestaan, **geen doorgaande reis** | `frankfurt-mannheim` + `mannheim-karlsruhe` + `karlsruhe-basel`; richtingswissel in Mannheim |
| München – Salzburg – Wien | **berijdbaar als één reis** | reis `muenchen-wien` (bestond al) |
| Paris – London | **geblokkeerd** | geen route over HS1/Kanaaltunnel in de data; de OSM-extractie van de tunnel en HS1 is nog niet gebouwd |
| Paris – Barcelona | **gedeeltelijk** | Paris – Lyon – Montpellier is één reis (nieuw). Ontbreekt: Montpellier – Sète (gat in de routedata; `sete-perpignan` bestaat), en Figueres-Vilafant – Barcelona (LAV, standaardspoor) |
| Milano – Zürich | routes bestaan, **geen doorgaande reis** | `zuerich-arth-goldau` + `gotthard-basis` (nieuw); knik van 21° in Arth-Goldau |
| Berlin – Praha | **berijdbaar als één reis** | `berlin-dresden` (nieuw) → `dresden-decin` → `praha-decin` |
| Berlin – Warszawa | **gedeeltelijk** | `erkner-frankfurt-oder`, `rzepin-poznan`, `warszawa-poznan` bestaan. Ontbreekt: Berlin Ostkreuz – Erkner en de Oderbrug Frankfurt (Oder) – Rzepin |

Samengevat (RC2+): **6 van de 11** gevraagde verbindingen zijn volledig als één doorgaande trein berijdbaar (Amsterdam–Arnhem–Oberhausen,
Amsterdam–Rotterdam–Antwerpen–Brussel, Brussel–Köln, München–Salzburg–Wien, Berlin–Praha, Paris–Brussel). **2 gedeeltelijk** (Paris–Barcelona: alleen
Paris–Lyon–Montpellier; Berlin–Warszawa: routes zonder aansluiting), **2** hebben routes maar geen doorgaande reis (Frankfurt–Basel,
Milano–Zürich: de reiscontrole weigert ze op de grens) en **1 is geblokkeerd** (Paris–London: geen HS1/Kanaaltunnel in de data).
Er is niets verzonnen om die gaten te dichten.

## Alle doorgaande reizen in RC2 (`data/routes/journeys.json`)

| Reis | Routes | Landen | Standaardtrein | km | Internationaal |
|---|---|---|---|---|---|
| Oostende – Brussel – Luik – Keulen – Frankfurt | `oostende-brussel` → `brussel-koeln` → `koeln-frankfurt` | BE/DE | ice406 | 523 | ja |
| Oostende – Brussel – Luik – Aken – Keulen | `oostende-brussel` → `brussel-koeln` | BE/DE | ice406 | 344 | ja |
| Oostende – Brussel – Antwerpen – Rotterdam – Amsterdam | `oostende-brussel` → `brussel-antwerpen` → `antwerpen-rotterdam` → `rotterdam-amsterdam` | BE/NL | ns_icng | 342 | ja |
| Amsterdam – Rotterdam – Antwerpen – Brussel | `rotterdam-amsterdam` → `antwerpen-rotterdam` → `brussel-antwerpen` | NL/BE | ns_icng | 230 | ja |
| Oostende – Brugge – Knokke | `oostende-brussel` → `brugge-knokke` | BE | nmbs_m6 | 133 | nee |
| München – Garmisch-Partenkirchen – Innsbruck | `munchen-garmisch` → `garmisch-innsbruck` | DE/AT | talent2 | 166 | ja |
| Hamburg – Flensburg – Odense – København | `hamburg-odense` → `kobenhavn-odense` | DE/DK | dsb_ic3 | 526 | ja |
| Frankfurt – Würzburg – Nürnberg – München | `frankfurt-nuernberg` → `nuernberg-muenchen` | DE | ice3 | 402 | nee |
| München – Salzburg – Linz – Wien | `muenchen-salzburg` → `salzburg-wien` | DE/AT | obb_railjet | 459 | ja |
| Frankfurt – Fulda – Kassel – Hannover | `frankfurt-fulda` → `fulda-hannover` | DE | ice3 | 344 | nee |
| Berlin – Hannover – Osnabrück – Amersfoort | `berlin-hannover` → `hannover-osnabrueck` → `osnabrueck-amersfoort` | DE/NL | ice406 | 603 | ja |
| Amsterdam – Utrecht – Arnhem – Oberhausen – Duisburg – Düsseldorf – Köln | `amsterdam-arnhem` → `arnhem-duisburg` → `koeln-dortmund` | NL/DE | ice406 | 314 | ja |
| Berlin – Elsterwerda – Dresden – Bad Schandau – Děčín – Praha | `berlin-dresden` → `dresden-decin` → `praha-decin` | DE/CZ | ec | 377 | ja |
| Paris – Lyon – Valence TGV – Nîmes – Montpellier | `paris-lyon` → `lyon-montpellier` | FR | tgv_duplex | 733 | nee |
| Paris – TGV Haute-Picardie – Fretin – Brussel (RC2+) | `paris-lille` → `haute-picardie-brussel` | FR/BE | eurostar | 315 | ja |

RC2+: 11 van de 15 reizen zijn internationaal (14 in RC2 + Paris–Brussel). Nieuw in RC2: Amsterdam–Köln, Berlin–Praha, Paris–Montpellier. Alle 7 reizen uit de
naadloostest (`docs/SEAMLESS-RC2.md`) zijn in deze lijst.

## Snelheid op de routegrenzen (belangrijk voor Seamless 3.0)

Alle routegrenzen liggen in grote stations. De Speed Engine (`src/world/speedEngine.js`) begrenst de snelheid in zulke stations
(60 km/h binnen 520 m, 100 km/h binnen 1 km, routeuiteinden 40 km/h). Een echte trein die zich aan de lijnsnelheid houdt, rijdt
dus **niet** met 160–300 km/h over een routegrens, maar met de toegestane stationssnelheid. Die grenzen verhogen om de test te laten
slagen zou een willekeurige snelheidsverhoging zijn en is daarom niet gedaan. De overgang zelf (zonder laadscherm, zelfde trein, geen
sprong) wordt getest met een echte trein op die stationssnelheid (`tests/e2e/seamdrive_rc2.cjs`), en het streamen van de wereld bij
160–300 km/h met `tests/e2e/seamcross100.cjs` (vrije camera) en met hogesnelheidsritten midden op de route. Zie `docs/SEAMLESS-RC2.md`.

## Tests

- `tests/europlan100.test.mjs` (14/14), `tests/compat*.test.mjs` (spanning/treinbeveiliging per route), pakketmanifest-test.
- `npm test`: 718/718 geslaagd op commit e050990.

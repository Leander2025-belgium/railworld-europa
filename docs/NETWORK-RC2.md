# European Network 3.0 (10.0.0-rc.2)

Regels: alleen echte spoorlijnen (OSM-geometrie, echte stations met hun UIC-codes uit de bron), geen verzonnen verbindingen,
geen verzonnen dienstregelingen en geen willekeurig verhoogde snelheden. Snelheden komen uit OSM `maxspeed` via de Speed Engine.

## Nieuw in RC2 (4 echte routes)

Gegenereerd met `tools/routegen/routes_rc2.py` (OSM via Overpass, zelfde pijplijn als de bestaande 175 routes):

| Route | Lengte | Standaardtrein | Opmerking |
|---|---|---|---|
| `arnhem-duisburg` | 103,4 km | ICE (BR 406) | Arnhem C – Emmerich – Oberhausen – Duisburg Hbf (schakel Amsterdam–Ruhrgebied) |
| `berlin-dresden` | 185,3 km | EC | Berlin – Elsterwerda – Dresden (schakel Berlin–Praha) |
| `gotthard-basis` | 211,7 km | SBB Giruno | Arth-Goldau – Gotthard-basistunnel – Ceneri – Lugano – Chiasso – Milano Centrale |
| `lyon-montpellier` | 311,8 km | TGV Duplex | Lyon Part-Dieu – LGV Méditerranée/CNM – Montpellier Sud de France |

De SBB Giruno kreeg de echte spanningen 15 kV / 25 kV / 3 kV (meerspanningstrein), nodig voor het Italiaanse deel.

## Doorgaande treinen (één trein, één reis)

Samengestelde reizen in `data/routes/journeys.json`: de speler rijdt met dezelfde trein door, zonder laadscherm of nieuwe trein
op de routegrens (Seamless World). RC2 voegt toe: **amsterdam-koeln**, **berlin-praha** en **paris-montpellier** (14 reizen totaal).
Een reis wordt alleen aanvaard als de routes op de grens echt op elkaar aansluiten: geen sprong > enkele meters en geen knik of
kopmaken (`tools/routegen/journeys.mjs`). Drie kandidaten werden door die controle **geweigerd** en dus niet toegevoegd:

| Kandidaat | Reden van weigering |
|---|---|
| Zürich – Milano | knik van 21° op de grens in Arth-Goldau (de twee OSM-routes gebruiken een andere spoorgroep) |
| Frankfurt – Basel | 160° op de grens in Mannheim: de routes eindigen/beginnen in verschillende richting (kopmaken nodig) |
| Brussel – Paris | 180° in Lille-Europe: beide routes eindigen in Lille-Europe; de echte Thalys/Eurostar rijdt via de driehoek van Fretin buiten Lille-Europe, die als route nog ontbreekt |

## Status per gevraagde verbinding

| Verbinding | Status | Toelichting |
|---|---|---|
| Amsterdam – Arnhem – Oberhausen | **berijdbaar als één reis** | `amsterdam-arnhem` → `arnhem-duisburg` (via Oberhausen) → `koeln-dortmund` |
| Amsterdam – Rotterdam – Antwerpen – Brussel | **berijdbaar als één reis** | reis `amsterdam-brussel` (bestond al) |
| Brussel – Paris | routes bestaan, **geen doorgaande reis** | `brussel-lille` + `paris-lille`; kopmaken in Lille-Europe (zie boven) |
| Brussel – Köln | **berijdbaar als één reis** | reis `oostende-koeln` (bestond al) |
| Frankfurt – Basel | routes bestaan, **geen doorgaande reis** | `frankfurt-mannheim` + `mannheim-karlsruhe` + `karlsruhe-basel`; richtingswissel in Mannheim |
| München – Salzburg – Wien | **berijdbaar als één reis** | reis `muenchen-wien` (bestond al) |
| Paris – London | **geblokkeerd** | geen route over HS1/Kanaaltunnel in de data; de OSM-extractie van de tunnel en HS1 is nog niet gebouwd |
| Paris – Barcelona | **gedeeltelijk** | Paris – Lyon – Montpellier is één reis (nieuw). Ontbreekt: Montpellier – Sète (gat in de routedata; `sete-perpignan` bestaat), en Figueres-Vilafant – Barcelona (LAV, standaardspoor) |
| Milano – Zürich | routes bestaan, **geen doorgaande reis** | `zuerich-arth-goldau` + `gotthard-basis` (nieuw); knik van 21° in Arth-Goldau |
| Berlin – Praha | **berijdbaar als één reis** | `berlin-dresden` (nieuw) → `dresden-decin` → `praha-decin` |
| Berlin – Warszawa | **gedeeltelijk** | `erkner-frankfurt-oder`, `rzepin-poznan`, `warszawa-poznan` bestaan. Ontbreekt: Berlin Ostkreuz – Erkner en de Oderbrug Frankfurt (Oder) – Rzepin |

Samengevat: 6 van de 11 verbindingen zijn als één doorgaande trein berijdbaar (waarvan 3 nieuw in RC2: Amsterdam–Oberhausen, Berlin–Praha
en Paris–Montpellier als deel van Paris–Barcelona). De rest is geblokkeerd door ontbrekende echte trajectdata of door een geometrische
aansluiting die kopmaken zou vereisen. Er is niets verzonnen om die gaten te dichten.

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

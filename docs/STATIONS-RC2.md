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

## Schermafbeeldingen per station (RC2, WebGL2)

Opgenomen met `tests/e2e/station6_rc2.cjs` (reizigersmodus, 13:00, zomer, helder; SwiftShader). Per station één beeld van buiten (voorplein,
kijkend naar het gebouw) en één van binnen (hal, langs de gevel). De beelden zijn **niet nabewerkt** en tonen ook wat niet goed is; de
kolom "Beoordeling" is mijn eigen visuele controle van elk beeld. Een geslaagde e2e-test betekent alleen: hal gebouwd, speler in de hal,
geen JS-fouten. Hij zegt niets over hoe mooi het station eruitziet.

Resultaat e2e (27 stations met route): **26 / 27** in de eerste ronde; Luxembourg faalde (0 winkels: de vaste winkelplekken waren bezet
door trap en lift). Opgelost in `hall100.js` (winkels zoeken een andere vrije plek aan de pleingevel, na het café); daarna 8 / 8 opnieuw
getest (Leuven, Mechelen, Berlin, Stuttgart, Hannover, Rotterdam, Eindhoven, Luxembourg), allemaal met 3 winkels.

| Station | Buiten | Binnen | Beoordeling buiten | Beoordeling binnen |
|---|---|---|---|---|
| Antwerpen-Centraal | [beeld](screenshots-rc2/stations/station6_antwerpen-centraal_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_antwerpen-centraal_binnen_webgl2.jpg) | eigen 9.x-landmark: gevel met glazen boog en lantaarns | binnenbeeld toont de perronhal (geen Hal 6.0) |
| Brussel-Centraal | [beeld](screenshots-rc2/stations/station6_brussel-centraal_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_brussel-centraal_binnen_webgl2.jpg) | vlakke, donkere gevel zonder detail | hal met zuilen, loketten, borden |
| Brussel-Noord | [beeld](screenshots-rc2/stations/station6_brussel-noord_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_brussel-noord_binnen_webgl2.jpg) | glazen gevel; voorplein als onverharde grond | hal in orde |
| Leuven | [beeld](screenshots-rc2/stations/station6_leuven_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_leuven_binnen_webgl2.jpg) | gevel met klok en boogingang | hal met café en winkels |
| Liège-Guillemins | [beeld](screenshots-rc2/stations/station6_liege-guillemins_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_liege-guillemins_binnen_webgl2.jpg) | **niet representatief**: eigen landmark zonder gebouw; camera staat laag in het gras | **niet representatief**: geen betreedbare hal, camera staat buiten |
| Mechelen | [beeld](screenshots-rc2/stations/station6_mechelen_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_mechelen_binnen_webgl2.jpg) | glazen gevel, lantaarnpaal | hal in orde |
| Frankfurt (Main) Hbf | [beeld](screenshots-rc2/stations/station6_frankfurt-main-hbf_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_frankfurt-main-hbf_binnen_webgl2.jpg) | eigen 9.x-landmark: gevel met donker vlak | **niet representatief**: geen betreedbare hal, camera staat buiten tussen reizigers |
| Köln Hbf | [beeld](screenshots-rc2/stations/station6_koln-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_koln-hauptbahnhof_binnen_webgl2.jpg) | glazen gevel (generiek) | hal in orde |
| Berlin Hbf | [beeld](screenshots-rc2/stations/station6_berlin-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_berlin-hauptbahnhof_binnen_webgl2.jpg) | donker laag gebouw met twee torens | hal in orde (donkere vloer) |
| München Hbf | [beeld](screenshots-rc2/stations/station6_munchen-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_munchen-hauptbahnhof_binnen_webgl2.jpg) | glazen gevel (generiek) | hal in orde |
| Hamburg Hbf | [beeld](screenshots-rc2/stations/station6_hamburg-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_hamburg-hauptbahnhof_binnen_webgl2.jpg) | gevel met raamrijen | hal in orde; **gras zichtbaar** aan de voet van de wanden en in de trapopening naar de onderdoorgang |
| Düsseldorf Hbf | [beeld](screenshots-rc2/stations/station6_dusseldorf-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_dusseldorf-hauptbahnhof_binnen_webgl2.jpg) | glazen gevel (generiek) | hal in orde, omroeptekst zichtbaar |
| Stuttgart Hbf | [beeld](screenshots-rc2/stations/station6_stuttgart-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_stuttgart-hauptbahnhof_binnen_webgl2.jpg) | gevel met grote boogingang (zwart vlak) | hal in orde |
| Hannover Hbf | [beeld](screenshots-rc2/stations/station6_hannover-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_hannover-hauptbahnhof_binnen_webgl2.jpg) | bakstenen gevel met boogingang | hal in orde |
| Amsterdam Centraal | [beeld](screenshots-rc2/stations/station6_amsterdam-centraal_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_amsterdam-centraal_binnen_webgl2.jpg) | bakstenen gevel met boogingang | hal met borden en omroeptekst |
| Rotterdam Centraal | [beeld](screenshots-rc2/stations/station6_rotterdam-centraal_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_rotterdam-centraal_binnen_webgl2.jpg) | glazen gevel; **puntdak toont een zwarte driehoek** | hal in orde |
| Utrecht Centraal | [beeld](screenshots-rc2/stations/station6_utrecht-centraal_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_utrecht-centraal_binnen_webgl2.jpg) | glazen gevel (generiek) | hal in orde |
| Eindhoven Centraal | [beeld](screenshots-rc2/stations/station6_eindhoven-centraal_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_eindhoven-centraal_binnen_webgl2.jpg) | glazen gevel (generiek) | hal met café en winkels (na de winkelfix opnieuw opgenomen) |
| Paris Nord | [beeld](screenshots-rc2/stations/station6_paris-nord_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_paris-nord_binnen_webgl2.jpg) | gevel met grote boogingang (zwart vlak) | hal in orde |
| Paris Gare de Lyon | [beeld](screenshots-rc2/stations/station6_gare-de-lyon_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_gare-de-lyon_binnen_webgl2.jpg) | **alleen gras en lucht**: het beeld werd genomen voor het gebouw geladen was; een aparte opname vanaf dezelfde plek toont de gevel met boogingang (zie onder) | hal in orde |
| Paris Est | [beeld](screenshots-rc2/stations/station6_paris-gare-de-l-est_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_paris-gare-de-l-est_binnen_webgl2.jpg) | gevel met grote boogingang (zwart vlak) | hal in orde |
| Lille Europe | [beeld](screenshots-rc2/stations/station6_lille-europe_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_lille-europe_binnen_webgl2.jpg) | donkere gevel, donkere grond | **vloer toont donkergroen terrein** (zelfde oorzaak als Hamburg vermoed, niet opgelost) |
| Zürich HB | [beeld](screenshots-rc2/stations/station6_zurich-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_zurich-hauptbahnhof_binnen_webgl2.jpg) | gevel met grote boogingang (zwart vlak) | hal in orde |
| Basel SBB | [beeld](screenshots-rc2/stations/station6_basel-sbb_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_basel-sbb_binnen_webgl2.jpg) | gevel met grote boogingang (zwart vlak) | hal in orde |
| Wien Hbf | [beeld](screenshots-rc2/stations/station6_wien-hauptbahnhof_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_wien-hauptbahnhof_binnen_webgl2.jpg) | glazen gevel (generiek) | hal in orde |
| Milano Centrale | [beeld](screenshots-rc2/stations/station6_milano-centrale_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_milano-centrale_binnen_webgl2.jpg) | zeer grote zwarte boogingang | hal in orde |
| Luxembourg | [beeld](screenshots-rc2/stations/station6_luxembourg-gare-centrale_buiten_webgl2.jpg) | [beeld](screenshots-rc2/stations/station6_luxembourg-gare-centrale_binnen_webgl2.jpg) | gevel met raamrijen; zwart overstek bovenaan | winkels nu gebouwd (3, voorheen 0); **camera kijkt tegen een grote wand** |
| Den Haag Centraal | — | — | niet mogelijk (geen route, zie boven) | — |
| Strasbourg | — | — | niet mogelijk (geen route, zie boven) | — |
| London St Pancras | — | — | niet mogelijk (geen route, zie boven) | — |

Aparte controle Paris Gare de Lyon (vier kijkrichtingen vanaf het voorplein, zelfde code):
[beeld](screenshots-rc2/stations/gare-de-lyon_voorplein_4richtingen.jpg).

### Zichtbare tekortkomingen (eerlijk overzicht)

- **Grote boogingangen worden als vrijwel zwart vlak getekend** (materiaal `glassDark`): Amsterdam, Hannover, Stuttgart, Paris Nord/Est,
  Zürich, Basel, Milano. Van dichtbij leest dat als een zwart gat in plaats van glas.
- **Generieke glazen gevels** voor Köln, Düsseldorf, Eindhoven, München, Utrecht, Wien, Mechelen: functioneel, maar niet herkenbaar als
  het echte station. De gevels zijn geschat, niet gemodelleerd naar foto's of plannen.
- **Gras zichtbaar in de hal** (Hamburg: wandvoet en trapopening; Lille: vloer). Vermoedelijk ligt het natuurlijke terrein hoger dan de
  halvloer (beide stations liggen in werkelijkheid verdiept). Niet opgelost in RC2.
- **Rotterdam**: onderkant van het puntdak verschijnt als zwarte driehoek. **Luxembourg**: zwart overstek; het binnenbeeld kijkt tegen een wand.
- **Landmarkstations zonder betreedbare hal** (Liège-Guillemins, Frankfurt, Antwerpen): het binnenbeeld van de test is daar niet zinvol.
- Testbeelden worden 4 s na het verplaatsen genomen; bij Gare de Lyon was het gebouw dan nog niet zichtbaar.

Station Experience 6.0 is daarom **gedeeltelijk** (🟡): de hallen bestaan en zijn betreedbaar in 24 stations, maar de buitenkant is bij
een groot deel van de stations generiek en er zijn de bovenstaande zichtbare fouten.

## RC2+: correcties na de visuele controle

Alle onderstaande punten zijn na de wijziging opnieuw gerenderd (WebGL2, SwiftShader, 13:00) en de beelden zijn door mij bekeken.
Beelden: `docs/screenshots-rc2/stations-rc2plus/`. Een geslaagde technische test geldt hier niet als bewijs. Alleen het beeld telt.

| Station | Probleem in RC2 | Oorzaak | Correctie in RC2+ | Resultaat (eigen beeldcontrole) |
|---|---|---|---|---|
| Brussel-Centraal | luchtbeeld zonder sporen en perrons; zwart beeld aan de kop | de route ligt over de hele stationslengte in de tunnel van de Noord-Zuidverbinding: perrons onzichtbaar en tunnelverduistering op de camera | tunnel over perronlengte + 2 × 40 m opengesneden (`OPEN_STATIONS` in `routeCore.js`); tunnelverduistering alleen als de camera echt in de tunnelbuis zit (≤ 14 m van de as en ≤ 12 m boven het spoor) | perrons, sporen en trein zichtbaar; perronbeeld helder. **Vereenvoudiging**: in werkelijkheid ligt het station ondergronds onder het Horta-gebouw |
| Liège-Guillemins | geen betreedbare hal; camera buiten in het gras | landmark zonder interieur | Hal 6.0 onder het gewelf (110 × 20 m, glasgevel, café, winkels, tweetalig FR/NL); vloer en plein onder de overkapping; terrein in het hele overkappingsvlak vlak | gewelf + glazen hal + café zichtbaar. Indeling **GESCHAT** (geen bouwtekeningen) |
| Frankfurt (Main) Hbf | geen binnenruimte; donker vlak in de gevel | massief kopgebouw | kopgebouw is een schil met betreedbare hal op perronhoogte (deuren naar het kopperron en naar het voorplein, treden van pleinhoogte), lichter glas met roeden in het grote venster | hal en venster zichtbaar; `stationcheck` plein → hal → 12/12 perrons geslaagd. Indeling **GESCHAT** |
| Hamburg Hbf | gras door vloer en wanden | (1) terreindekking dekte de halbreedte niet; (2) het vlakke terrein volgde de hellende spoorhoogte i.p.v. de stationshoogte | `coverage()` verbreedt tot `hallNeed`; in de halzone ligt het terrein ≥ 0,75 m onder de stationsvloer (`hallElev`) | geen gras meer in de hal. Voor de gevel ligt nog gras op het voorplein (buiten) |
| Lille Europe | donkergroen terrein in de vloer; zwart kopbeeld | zelfde terreinoorzaak; station ligt in de tunnel/overkapping van de LGV | zelfde terreincorrectie; tunnel over het station opengesneden; tunnelverduistering alleen in de buis | vloer schoon; gebouw + glazen overkapping zichtbaar. **Vereenvoudiging**: in werkelijkheid ligt het station onder een betonnen overkapping |
| Luxembourg | toren door de hal; camera tegen een wand | torens van het gebouwmodule begonnen op de grond binnen de hal | torens binnen een Hal 6.0-gebouw beginnen boven het dak | geen toren meer in de hal, loket zichtbaar |
| Paris Gare de Lyon | gebouw niet zichtbaar; zwarte boog | beeld voor het laden; `glassDark` vrijwel zwart | boog met eigen glasmateriaal en roeden; `glassDark` lichter (0x33424f, minder metaalachtig) | gevel + boog met roeden zichtbaar |
| Rotterdam Centraal | zwart puntdak | gedeelde indices gaven nulnormalen | puntdak als losse driehoeken met eigen normalen; houten onderzijde beide kanten | dak niet meer zwart; luchtbeeld: glazen overkapping over de perrons |
| Utrecht Centraal | gebouwen verdwenen | OSM-gebouwen werden aan beide zijden over ≥ 95 m weggehaald | aan de overzijde alleen nog `halfW + 30` | gebouw + golvend dak en de stad eromheen zichtbaar |

**Camerastandpunten**: de kopcamera van de vergelijkingstool (`compare_versions.cjs`, `head`) stond bij binnenstadsstations in een
OSM-gebouw (Brussel-Centraal). Nieuw kijkpunt `headhigh` (60 m hoog, boven de bebouwing) voor zulke stations.

**Drie premiumstations zonder speelbare route** (onderzocht in RC2+; niets verzonnen):

| Station | Onderzoek | Resultaat |
|---|---|---|
| Den Haag Centraal | route Den Haag Centraal – Leiden gegenereerd uit de graaf | **geweigerd**: zonder tussenpunt liep het pad via Ypenburg/Voorburg, met tussenpunt bij Laan van NOI via Delft en Rotterdam. De aansluiting van het kopstation op de lijn naar Leiden ontbreekt in het graafextract |
| London St Pancras | route St Pancras – Stratford Int. – Ebbsfleet – Ashford (HS1) gegenereerd | **geweigerd**: het pad liep over de Northern City Line, de North London Line en de c2c-lijn; de Londense HS1-tunnels zijn in het extract niet bruikbaar. Een route over klassieke lijnen zou fictief zijn |
| Strasbourg | stationslijst doorzocht | **geblokkeerd**: het hoofdstation Strasbourg ontbreekt in `data/world/stations.json` (alleen Strasbourg-Roethig); zonder het echte station geen route |

Oplossing voor alle drie: een vollediger OSM-extract voor die knooppunten (graaf + stationslijst). Dat kon in deze sessie niet worden
opgehaald en gecontroleerd.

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

### Resterende visuele punten na de eindcontrole RC2+ (handmatig bekeken, `docs/screenshots-rc2/stations-rc2plus/`)

| Station | Wat nog zichtbaar is | Status |
|---|---|---|
| Brussel-Centraal | open bak in plaats van het echte ondergrondse station; de `headhigh`-camera valt op een dak, daarom luchtbeeld gebruikt | vereenvoudiging, gedocumenteerd; **niet verder aangepast**: geen betrouwbare 3D-gegevens van het Horta-gebouw en de perronoverkapping; terug overkappen zou de sporen en perrons in de luchtbeelden opnieuw verbergen (de oorspronkelijke klacht). Voor 10.1 |
| Lille Europe | open in plaats van onder de betonnen overkapping; gras op het voorplein (buiten de hal, geen fout in de vloer) | vereenvoudiging; **niet verder aangepast** om dezelfde reden (geen betrouwbare maatgegevens van de overkapping met torens). Voor 10.1 |
| Luxembourg | donkere, omgekeerde piramidevorm boven het voorplein | **opgelost (RC2 eind)**: het was geen luifel maar het zadeldak van het stationsgebouw, 90° gedraaid in de code (`building()` in `landmarks7.js`): een dakplaat van 120 m lag over plein en sporen. Dezelfde fout zat in **27 andere stations** met een zadeldak (landmarks90, 31 daken) en in het middenrisaliet van Aachen: 29 stations in totaal; alle gecorrigeerd. Beelden: `station6_luxembourg-*`, `eind_dakfix_*` |
| Frankfurt Hbf | grijs blok in de hal | **opgelost (RC2 eind)**: geen liftschacht maar een zijwand (14 × 6 m) van de oude 8.0-ontvangsthal (`concourse.js`) die in de betreedbare kopgebouwhal stond; de twee zijwanden vallen weg, vloer/trap/plein blijven (looproutetest `p81` groen) |
| Rotterdam Centraal | puntdak in bruin in plaats van RVS | **opgelost (RC2 eind)**: onderzijde van het puntdak in geborsteld roestvrij staal (was donker hout; vanaf het plein zag je vooral dat vlak) + stalen randprofiel langs beide schuine zijden |
| Den Haag C., London St Pancras, Strasbourg | niet op een speelbare route (zie NETWORK-RC2): geen betrouwbare verbinding in de spoorgraaf of station ontbreekt in de data | geblokkeerd door data, geen fictieve sporen |

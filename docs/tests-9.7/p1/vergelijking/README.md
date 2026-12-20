# Vergelijkingsbeelden 9.6.2 ↔ 9.7 (na P0 + P1)

Elk beeld: links **9.6.2** (`main`, merge `371f992`), rechts **9.7** (branch `living-railway-97`).
Dezelfde route, trein, camerapositie, tijd, weer en seizoen. Gemaakt met `tests/e2e/compare_versions.cjs`
in Chromium met SwiftShader (software-rendering, 1280×720, WebGL2). Geen echte GPU, dus geen uitspraak over fps.

De beschrijving per beeld vermeldt eerlijk waar er **weinig of geen verschil** is.
Verschillen komen uit P0 (koplamp, reizigersregister) en P1 (zie `CHANGELOG.md`).

## Standaardset (dag, 14u, half bewolkt, zomer)

| Beeld | Wat verschilt |
|---|---|
| 01 cabine Oostende | Vrijwel geen verschil. |
| 02 chase Oostende | Vrijwel geen verschil. |
| 03 drone Oostende | Geen zichtbaar verschil. |
| 04 frontaanzicht trein | Geen zichtbaar verschil. |
| 05 zijaanzicht M7 | **Groot:** door de ramen zie je zetels, trappen en reizigers (P1 doorkijk). De donkere verticale lijn is een paal van een sectorbord vóór de trein. |
| 06–07 interieur M7 | **Groot:** de wagen is bezet met reizigers uit het register (P0), zittend in een echte zithouding (P1). In 9.6.2 was de wagen leeg. |
| 08 perron Oostende | Klein: sectorborden onder de overkapping. |
| 09 luchtbeeld Oostende | Geen zichtbaar verschil. |
| 10 perron Brugge | Klein: sectorborden aan beide kanten. |
| 11 luchtbeeld Brugge | Geen zichtbaar verschil. |
| 12 veld km 16 | Vrijwel geen verschil (weide, geen akker op deze plek). |
| 13–14 Antwerpen-Centraal | Geen zichtbaar verschil. Het referentiestation is in 9.7 niet opnieuw gemodelleerd. |
| 15 Luik-Guillemins lucht | Klein: een ander gebouw in de bebouwing, geen bewuste wijziging aan het station. |
| 16 Luik-Guillemins perron | Klein: sectorborden. |
| 17 Frankfurt kopgebouw | Geen zichtbaar verschil. |
| 18 Frankfurt perron | Klein: sectorbord rechts. |

## Nacht (23u)

| Beeld | Wat verschilt |
|---|---|
| 19 cabine | **Groot:** geen overbelichte witte vlek meer vóór de trein (P0 koplamp); de baan en de omgeving zijn leesbaar. |
| 20 chase | **Groot:** idem, de trein zelf is niet meer overstraald. |
| 21 frontaanzicht | **Groot:** koplampverblinding sterk verminderd; ballast, sporen en stad op de achtergrond zichtbaar. |
| 22 perron Oostende | Klein: sectorborden; verder gelijk. |

## Regen en sneeuw

| Beeld | Wat verschilt |
|---|---|
| 23 regen cabine | Middel: neutrale grijze bewolkte lucht in plaats van blauw; minder grote strepen op het beeld. |
| 24 regen chase | Middel: grijze regenlucht, natte (donkerdere) perrons en ballast. |
| 25 sneeuw cabine | **Groot:** in 9.6.2 een witte waas met zon door het wolkendek; in 9.7 een grijze sneeuwlucht en een leesbaar besneeuwd emplacement. |
| 26 sneeuw chase | **Groot:** idem. |
| 27 sneeuw drone | **Groot:** in 9.6.2 bijna volledig wit; in 9.7 zie je sporen, sneeuwvlakken en bebouwing. |

## Extra P1-scenario's

| Beeld | Wat verschilt |
|---|---|
| x_01 zijaanzicht NMBS-dubbeldekker Oostende | **Groot:** doorkijk met interieur en reizigers; sectorbord "G". |
| x_02 drone half bewolkt | Geen zichtbaar verschil (wolkenschaduwen zijn bij deze hoogte en dit moment niet te zien). |
| x_03 veld km 16 | Klein: iets andere belichting door een wolkenschaduw. |
| x_04 veld km 9 | **Groot:** akker met maïs in rijen (P1 Landschap), waar 9.6.2 gras toont. |
| x_05 herfstregen chase Brugge | Niet bruikbaar als vergelijking: de camera staat onder de rode overkapping van Brugge. Enkel de lucht is grijzer. |
| x_06 herfstregen zijaanzicht | Klein: grijzere regenlucht. |
| x_07 herfstregen akker | Klein: grijzere lucht; het veld zelf verschilt nauwelijks. |
| x_08 perron Celle | Klein: sectorborden. |
| x_09 drone Hamburg–Hannover | Geen zichtbaar verschil. |
| x_10 veld km 30 Hamburg–Hannover | Geen zichtbaar verschil. |
| x_11 perron Mechelen | Klein: sectorbord. De ramen van de trein blijven donker: doorkijk werkt alleen voor de eigen trein binnen ongeveer 40 m, zodra het interieur gebouwd is. |
| x_12 chase Mechelen | Geen zichtbaar verschil. |

## Samenvatting

- **Duidelijk zichtbaar beter:** nacht met koplamp (19–21), sneeuw (25–27), doorkijk en reizigers in de M7 (05–07, x_01),
  akkers (x_04).
- **Klein:** sectorborden en bewegwijzering op perrons, grijzere regenlucht.
- **Geen verschil:** luchtbeelden en drone, referentiestations (niet opnieuw gemodelleerd), velden zonder akker.

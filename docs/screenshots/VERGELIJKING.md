# Voor/na: RailWorld Europe 3.0 → 4.0

Alle beelden zijn **echte renders** van het spel. Ze zijn gemaakt met `sh tests/e2e/compare.sh <map>`, vanuit identieke camerastandpunten en instellingen:
- `v3/`: de code van commit `7e7217b`;
- `v4/`: deze versie.

Ze zijn gerenderd in Chromium met SwiftShader (software-rendering, 960×540 of 1100×640). Op een echte GPU zien schaduwen en anti-aliasing er beter uit; de inhoud is dezelfde. Er zijn geen AI-beelden of nabewerkingen gebruikt.

| # | Onderwerp | 3.0 | 4.0 | Wat is er veranderd |
|---|---|---|---|---|
| 01 | Stuurcabine | ![](v3/01-cabine.png) | ![](v4/01-cabine.png) | De brede zwarte stijlen zijn vervangen door smalle A-stijlen. Er is nu een zittende ooghoogte, een schuin instrumentenvlak, TBL1+-lampen in plaats van PZB, een rijwegscherm en een compacte HUD. |
| 02 | Oostende–Brugge | ![](v3/02-oostende-brugge.png) | ![](v4/02-oostende-brugge.png) | Echte OSM-percelen, gebouwen en wegen in plaats van willekeurige huizen. |
| 03 | Vegetatie | ![](v3/03-vegetatie.png) | ![](v4/03-vegetatie.png) | Rijen populieren, loofbomen met vertakking en bladkaarten, akkers met gewasrijen, Belgische bovenleiding. |
| 04 | Spoor | ![](v3/04-spoor.png) | ![](v4/04-spoor.png) | 3D-betonliggers met klemmen, ballast tussen de liggers. |
| 05 | Bovenleiding | ![](v3/05-bovenleiding.png) | ![](v4/05-bovenleiding.png) | Duitse buismasten met isolatoren. Het spoorterrein uit OSM is nu een begroeid talud. |
| 06 | Station | ![](v3/06-station.png) | ![](v4/06-station.png) | Het OSM-stationsgebouw en de omgeving van Brugge. Het betreedbare station is ongewijzigd ten opzichte van v3. |
| 07 | Trein buiten | ![](v3/07-trein-exterieur.png) | ![](v4/07-trein-exterieur.png) | De echte flats en woningen rond Oostende. Het treinmodel is ongewijzigd. |
| 08 | Interieur | ![](v3/08-interieur.png) | ![](v4/08-interieur.png) | Het interieur is ongewijzigd; alleen de buitenwereld is anders. |
| 09 | Nacht | ![](v3/09-nacht.png) | ![](v4/09-nacht.png) | Echte gebouwen in plaats van verlichte flats. Nachtvensters zijn er alleen in gebouwen in beeld. |
| 10 | Regen | ![](v3/10-regen.png) | ![](v4/10-regen.png) | De nieuwe cabine en de wolkenlaag. Het regeneffect op het glas is hetzelfde. |
| 11 | Bergen (Albula) | ![](v3/11-bergen.png) | ![](v4/11-bergen.png) | Echt bos (OSM) met sparren in plaats van zwevende huizen op de helling. |
| 12 | Tunnelaanloop (Albula) | ![](v3/12-tunnelportaal.png) | ![](v4/12-tunnelportaal.png) | Naaldbos op de hellingen in plaats van verspreide huizen. Het portaal zelf ligt buiten beeld. |

**Eerlijke opmerkingen**
* Gras dicht bij de camera, de ballasttextuur en de terreintextuur zijn nog duidelijk procedureel.
* Sparren van dichtbij (11) tonen nog zichtbare takstructuren.
* Fotorealisme is niet bereikt (zie `LIMITATIONS.md`).

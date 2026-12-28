# Connected Europe 7.0 – netwerkdekking (2026-12-28)

Automatisch berekend met `node tools/routegen/coverage101.mjs` uit de bestanden in de repository; niets is geschat of met de hand ingevuld.

## Spoorgraaf (OSM via Overture, ODbL)

| Kenmerk | Waarde |
|---|---|
| Landbestanden | 16 (incl. XM: onderzeese tunnels) |
| Randen / knopen | 506803 / 339838 |
| Spoorlengte | 380748 km |
| Samenhangende componenten | 3303 (grootste 94.2 % van de lengte; 74 componenten > 50 km) |
| Na samenvoegen van losse eindpunten ≤ 15 m (zelfde regel als routegen RW_SNAP) | 2013 samengevoegd → 3109 componenten (grootste 94.3 %) |
| Doodlopende eindpunten | 11500 (veelal echte stootjukken, zijsporen en de rand van het uittreksel) |
| Dubbele randen (zelfde knopen en lengte) | 21474 |

Grensoverschrijdende knopen (gedeelde OSM-knopen tussen twee landbestanden):

- AT–CH: 3
- AT–CZ: 10
- AT–DE: 16
- AT–HU: 2
- AT–IT: 5
- BE–DE: 3
- BE–FR: 11
- BE–FR–LU: 2
- BE–LU: 13
- BE–NL: 13
- CH–DE: 85
- CH–FR: 38
- CH–IT: 14
- CZ–DE: 15
- CZ–PL: 56
- DE–DK: 3
- DE–FR: 65
- DE–LU: 27
- DE–NL: 17
- DE–PL: 221
- DK–SE: 763
- ES–FR: 10
- FR–IT: 4
- FR–LU: 16
- FR–XM: 2
- GB–XM: 2

## Prioritaire verbindingen (26)

Speelbaar: 185 routes en 28 doorgaande reizen. "Doorgaand" = één trein in het spel (route of gecontroleerde reis). "Met echte overstap" = alleen via de reisplanner, met overstap op een echt station.

| Van | Naar | Status | Doorgaande reis / route | Reisplanner (snelste, 06:00) |
|---|---|---|---|---|
| Oostende | Brussel-Zuid | doorgaand | reis:oostende-frankfurt | 0× overstap, 1 u 10 – oostende-brussel |
| Brussel-Zuid | Amsterdam Centraal | doorgaand | reis:oostende-amsterdam | 3× overstap, 4 u 00 – brussel-antwerpen → antwerpen-rotterdam → rotterdam-amsterdam |
| Den Haag HS | Rotterdam Centraal | doorgaand | reis:oostende-amsterdam | 0× overstap, 0 u 17 – rotterdam-amsterdam |
| Amsterdam Centraal | Oberhausen Hbf | doorgaand | reis:amsterdam-koeln | 1× overstap, 2 u 06 – amsterdam-arnhem → arnhem-duisburg |
| Brussel-Zuid | Köln Hbf | doorgaand | brussel-koeln | 0× overstap, 2 u 08 – brussel-koeln |
| Köln Hbf | Frankfurt (Main) Hbf | doorgaand | koeln-frankfurt | 1× overstap, 1 u 45 – koeln-au → koeln-frankfurt |
| Frankfurt (Main) Hbf | Basel SBB | met echte overstap | – | 5× overstap, 7 u 43 – frankfurt-nuernberg → wuerzburg-stuttgart → karlsruhe-stuttgart → karlsruhe-basel → basel-verbindungsbahn |
| Hamburg Hauptbahnhof | München Hauptbahnhof | met echte overstap | – | 2× overstap, 7 u 08 – hamburg-berlin → nuernberg-erfurt → nuernberg-muenchen |
| Frankfurt (Main) Hbf | München Hauptbahnhof | met echte overstap | – | 1× overstap, 4 u 03 – frankfurt-nuernberg → nuernberg-muenchen |
| Berlin Hauptbahnhof | Praha hlavní nádraží | doorgaand | reis:berlin-praha | 3× overstap, 5 u 37 – berlin-dresden → dresden-decin → praha-decin |
| Berlin Hauptbahnhof | Warszawa Centralna | geen verbinding | – | – |
| Paris Nord | Brussel-Zuid | doorgaand | reis:paris-brussel | 1× overstap, 2 u 01 – paris-lille → brussel-lille |
| Gare de Lyon | Marseille Saint-Charles | doorgaand | reis:paris-marseille | 1× overstap, 4 u 46 – paris-lyon → lyon-marseille |
| Paris Gare de l'Est | Offenburg | met echte overstap | – | 3× overstap, 4 u 15 – paris-lorraine → lorraine-strasbourg → strasbourg-karlsruhe → karlsruhe-basel |
| Gare de Lyon | Barcelona Sants | geen verbinding | – | – |
| Figueres Vilafant | Barcelona Sants | doorgaand | reis:perpignan-barcelona | 0× overstap, 0 u 48 – figueres-barcelona |
| Gare de Perpignan | Barcelona Sants | doorgaand | reis:perpignan-barcelona | 1× overstap, 1 u 48 – perpignan-figueres → figueres-barcelona |
| Zürich HB | Basel SBB | doorgaand | basel-zuerich | 0× overstap, 1 u 25 – basel-zuerich |
| Zürich HB | Milano Centrale | met echte overstap | – | 1× overstap, 3 u 55 – zuerich-arth-goldau → gotthard-basis |
| München Hauptbahnhof | Wien Hauptbahnhof | doorgaand | reis:muenchen-wien | 1× overstap, 4 u 53 – muenchen-salzburg → salzburg-wien |
| Wien Hauptbahnhof | Budapest-Kelenföld | doorgaand | wien-budapest | 0× overstap, 2 u 54 – wien-budapest |
| Innsbruck Hauptbahnhof | Verona Porta Nuova | met echte overstap | – | 1× overstap, 4 u 13 – innsbruck-brenner → verona-brennero |
| Milano Centrale | Roma Termini | met echte overstap | – | 2× overstap, 5 u 51 – milano-bologna → bologna-firenze → firenze-roma |
| London St Pancras International | Brussel-Zuid | doorgaand | reis:london-brussel | 1× overstap, 3 u 10 – london-lille → brussel-lille |
| London St Pancras International | Paris Nord | doorgaand | reis:london-paris | 1× overstap, 2 u 41 – london-lille → paris-lille |
| Amsterdam Centraal | London St Pancras International | doorgaand | reis:amsterdam-london | 6× overstap, 8 u 19 – rotterdam-amsterdam → antwerpen-rotterdam → brussel-antwerpen → brussel-lille → london-lille |

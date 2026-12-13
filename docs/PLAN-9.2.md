# Technisch werkplan 9.2 — Railway Simulation Pro

Branch `railway-pro-92` (vanaf `main` met Live Europe 9.1). Elke fase is apart testbaar en wordt apart gepusht.
De stand van elke fase staat eerlijk in `LIMITATIONS.md` en `TESTS.md`. Dit plan is geen claim.

## Uitgangspunt (bestaand in 9.1)
- `src/physics/trainPhysics.js`:
  - eendimensionale dynamica met tractie (vermogen, trekkracht, adhesie), Davis-weerstand, helling en boog;
  - pneumatische rem (P/G/ep), ED-rem met recuperatie, magneetrem, ASR/WSP;
  - energie en stoomketel.
- `src/signalling/`:
  - PZB 90, LZB, SIFA;
  - "NationalATP" (TBL1+, ATB-EG, ZUB, KVB/ETCS als remcurve);
  - per land eigen seinvormen (DE/AT/CH/BE/NL/FR/DK).
- `src/railway/`:
  - lineair routemodel (s, laterale positie) met stationssporen, rijwegen, blokken en omlopende stationswissels;
  - 22.795 OSM-zijsporen als decor in (s, lat)-vorm.
- Expertmodus start al met pantograaf en hoofdschakelaar uit.

## Fasen (prioriteit)
| Fase | Inhoud | Test |
|---|---|---|
| F1 Physics 3.0 | Nieuw `src/physics/consist.js`: multi-massamodel per voertuig, koppelingen als veer-demper met speling (schroefkoppeling) of stijf (Scharfenberg), tractie op aangedreven assen, remmen per voertuig. Adhesietoestanden (droog, nat, sneeuw, blad, ijs) met zandvoorraad en verbruik. Reizigers- en vrachtgewicht uit de bezetting. Remweg met remopbouwtijd per remsysteem. Energiemeter (bovenleiding, terugvoeding, hulpbedrijven). Schokken bij wissels naar de cabinebeweging. | `tests/physics92.test.mjs` |
| F2 Signalling 3.0 | Landregister met systeem en implementatieniveau. Nieuw: AWS/TPWS (GB), TVM 430 (FR, cabinesignalisatie), ETCS-supervisie (permitted/warning/intervention-curves, release speed) met DMI-gegevens; SCMT, ATC-2, SHP, LS, EVM, ASFA als vereenvoudigd of ETCS-terugval, expliciet gelabeld. GB-seinbeelden (4 standen). | `tests/signalling92.test.mjs`, e2e rood sein + ingreep |
| F3 Network 3.0 | Echte OSM-zijsporen met wissel naar het hoofdspoor worden berijdbaar: wisselbediening, laterale baan van de trein volgt het zijspoor, bezetting, flankbescherming, eind-van-spoor. Achteruitrijden en kopmaken. Opgestelde wagens op zijsporen koppelen en ontkoppelen. Geen verzonnen verbindingen: alleen zijsporen met een echte aansluiting (`sw`) in OSM. | `tests/network92.test.mjs`, e2e wissel + rangeren |
| F4 Cabine | Volledige koude start (batterij, stuurstroom, pantograaf, hoofdschakelaar, compressor tot 10 bar, remproef, rijrichting). Moeilijkheidsgraden Beginner/Normaal/Realistisch/Expert. ETCS-DMI-scherm. Uitgebreide HUD (remweg, volgende beperking, sein, perron, gepland/verwacht, energie, gewicht/lengte, routeprofiel), responsief. | unit + e2e koude start |
| F5 | Dynamische gebeurtenissen (frequentie en moeilijkheid). Geluidsengine-lagen + importprocedure (WAV/FLAC/MP3/M4A, manifest met licentie en checksum). Live 2.0: posities op spoorgeometrie, live vertragingen in AI-verkeer. Adapters voor OVFlow en Wheaterflow (eigen projecten van de eigenaar; endpoints nodig). | unit + e2e |
| F6 | Haalbare model- en stationsverbeteringen, meshopt/Draco in de loader, benchmarks, verplichte tests (zie opdracht), documentatie, versie 9.2, merge. | volledige set |

## Grenzen die vooraf vaststaan
- Fotorealistische, uniek gemodelleerde treinen voor 30+ types vragen echte 3D-modellering of gelicentieerde modellen. Procedurele verbeteringen zijn mogelijk; elk nieuw uniek model wordt apart vermeld, kleurvarianten tellen niet mee.
- Officiële seinvoorschriften zijn niet allemaal openbaar. Tijden en curves zijn plausibele benaderingen en worden zo gemarkeerd.
- Echte FPS-metingen op een MacBook Air M4 kunnen alleen op die hardware; de benchmark is reproduceerbaar meegeleverd.

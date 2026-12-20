# PROGRESS — RailWorld Europe 9.7 "The Living Railway Revolution" (branch `living-railway-97`)

Hervatbaar voortgangsrapport per onderdeel. Alles wat hier als **af** staat, is gemeten of in de echte game getest.
Wat alleen voorbereid is, staat expliciet als **niet af**. Er wordt niet automatisch naar `main` gemerged.

Er is geen publieke volledige ZIP gepubliceerd. Releases, de zichtbaarheid van de repository en de productieserver
zijn niet aangeraakt.

## P0 — Living Passengers 7.0

### Af en getest

**Persistent reizigersregister** (`src/passengers/ledger.js`, `tests/living97.test.mjs`)
- Elke reiziger heeft een identiteit die de hele rit behouden blijft:
  - herkomst, bestemming en eventueel een overstapstation;
  - klasse, leeftijdscategorie (kind/volwassene/senior), bagage (tas, rugzak, koffer, fiets, kinderwagen, rolstoel);
  - uiterlijk (vaste seed: dezelfde persoon op het perron en in de trein), wandelsnelheid, ticket.
- Reizigers verdwijnen niet meer bij het instappen. Ze krijgen een zitplaats in een wagen (eigen klasse eerst)
  of, als de 2e klasse vol is, een staanplaats.
- Uitstappen gebeurt alleen aan de eigen bestemming of het overstapstation.
- Overstappers wachten op het overstapstation en nemen een aansluitende trein die hun bestemming bedient.
  Na 2 uur zonder aansluiting geven ze op (geteld in de statistiek).
- Werkt headless voor alle AI-treinen op alle routes, ook buiten het zicht van de camera.
- Eigen RNG per trein: de verkeerssimulatie blijft deterministisch en ongewijzigd.

**Bezetting beïnvloedt de simulatie**
- Treinmassa = leeggewicht + werkelijke reizigers (schaal `payloadT` per zitplaats uit `data/trains.json`).
  Goederentreinen blijven ongewijzigd.
- Halteertijd = 8 s + (uitstappers + instappers) / aantal deuren aan de perronzijde, met de dienstregeling als minimum.
- Comfort (0..1) daalt met volle zitplaatsen en staande reizigers, sterk bij overvolle treinen.

**Zichtbaar in de game** (`src/passengers/crowd.js`, `src/passengers/trainPax.js`)
- Vertrekkende perronreizigers krijgen een echte bestemming op de resterende haltes van hun trein.
- Wie zichtbaar instapt, komt in het register en verschijnt in de wagen.
- De mensen die bij de deuren uitstappen, zijn de echte uitstappers uit het register.
- Zichtbare overstappers lopen naar het perron van hun aansluitende trein.
- In de wagens zitten de registerreizigers op hun eigen zitplaats, met hun eigen ticket.
  Dit geldt in alle spelmodi; in machinistmodus waren de wagens tot nu toe leeg.
- Vlak voor hun halte staan uitstappers op en wachten ze bij de deur.
- Conducteurscontrole: het ticket toont de echte herkomst en bestemming van de reiziger.

**Metingen**
- Unit tests: `tests/living97.test.mjs` (8 tests, incl. koplampbundel en cloud-save).
- 175 routes, 1 uur AI-verkeer om 8u:
  - SPAD's 0 → 0;
  - aankomsten 10 341 → 10 318 (−0,2 %, door realistisch langere halteertijden bij drukte);
  - geen fouten.
- Oostende–Brussel, 2 uur spits (headless): M7 IC 505 met 659 reizigers (598 zittend, 61 staand), comfort 0,80,
  halteertijd 45 s bij 178 uit- en 194 instappers.

**Browserpraktijktest** `tests/e2e/living97.cjs` (M7 Oostende → Gent-Sint-Pieters, 8u, WebGL2, headless Chromium):
geslaagd, resultaten in `docs/tests-9.7/living/living97.json`.
- Vertrek: 544 reizigers in het register, 347 NPC's in de wagens, 0 in de verkeerde wagen of op de verkeerde zitplaats.
- Perron: 9 agenten met een registerreiziger, 0 met een ongeldige bestemming.
- Vóór Brugge: 96 uitstappers, alle 96 staan bij een deur.
- Brugge: 96 uitstappers, 0 fout; 30 zichtbaar plus 5 zichtbare overstappers naar hun aansluiting.
- Na Brugge: 672 reizigers, 283 behielden hun identiteit; treinmassa 454,5 t = leeggewicht + reizigers.
- Geen JavaScript-fouten.
- Beperking: bij de test op tijdschaal 1 stapte 1 van de 4 gevolgde perronreizigers zichtbaar in voor vertrek;
  de anderen worden abstract ingestapt bij vertrek (zelfde register, geen verlies).

### Nog niet af
- Animatie van opstaan en door het gangpad lopen: reizigers wisselen nu van pose (zitten → staan bij de deur),
  ze lopen nog niet zichtbaar door de wagen.
- Rolstoel, fiets en kinderwagen hebben nog geen eigen 3D-model (vervangen door een koffer of niets).

## P0 — Koplampen (verblinding)

### Af en getest
- De verlichting zelf is aangepakt, niet alleen de bloom (`src/rendering/headlightBeam.js`):
  - de spotlamp krijgt een fysisch berekend bundelprofiel (`SpotLight.map`, half-float-textuur):
    het licht is afgeschermd naar boven en het nabije spoor/perron krijgt per m² niet meer licht dan het richtpunt;
  - werkt zonder schaduwen in WebGL2 én WebGPU;
  - de absolute lichtsterkte was ~3× te hoog en is verlaagd (dim 40000 → 12000, groot licht 70000 → 21000).
- Unit test: nabij oppervlak < 10× het richtpunt voor lamphoogte 1,6 m en 0,85 m (een vlakke spot gaf > 40×).
- Vergelijking 9.6.2 ↔ 9.7 bij nacht (voorkant, perron, cabine, WebGL2): `docs/tests-9.7/licht/koplamp-962-vs-97.jpg`.
  De witte verzadigde vlek op perron en sporen is weg; de bundel reikt verder dan het nabije spoor.

- Ook getest: nachtcabine (`field962`, 22u), tunnel (`tunnel81`), M7 in WebGPU (`m7_96`); vergelijkingsbeelden in
  `docs/tests-9.7/vergelijking/` (20–23 nacht, 29 tunnel).

### Nog niet af
- Geen aparte vergelijking van de bundel in mist.

## P0 — Mail 2.0 (platformserver)

### Af en getest
- Migratie `006_mail_outbox.sql` (additief, idempotent; getest als upgrade 9.6.2 → 9.7).
- Wachtrij met herpogingen (1 min → 6 u, max. 6 pogingen), vervaltijd per soort mail
  (reset 1 u, verificatie 24 u); na verzending of verval worden inhoud gewist en adres gemaskeerd.
- Foutdiagnose (auth, DNS, time-out, verbinding, TLS, geweigerd) met Nederlandse uitleg in het Control Center.
- Control Center-tab "E-mail": status, laatste fout, recente berichten (gemaskeerd), "Nu opnieuw",
  testbericht **alleen naar het eigen adres van de ingelogde beheerder** (met auditregel).
- Er zijn geen SMTP-gegevens verzonnen of ingesteld en er zijn geen mails naar spelers verstuurd;
  tests gebruiken het testtransport.
- Tests: `platform-server/test/mail97.test.mjs` (4) en `migrate.test.mjs` (upgrade 9.6.2 → 9.7).

## P0 — Cloud Save
- Recente en favoriete ritten worden nu mee gesynchroniseerd (snapshot v2).
  Een oudere client (v1-snapshot) wist ze niet. Getest in `tests/living97.test.mjs`.

## P0 — Regressies, stabiliteit, mobiel, sandbox
Af en getest; alle details in `TESTS.md` (sectie 9.7):
- 483/483 unit tests, 46/46 platformtests, 175 routes, 26 OSM-profielen, PZB/HUD, M7 WebGL2/WebGPU, texleak, mobiel
  (emulatie) WebGL2/WebGPU, field dag/nacht, tunnel: allemaal geslaagd.
- Sandbox-update 9.6.2 → 9.7 → rollback → 9.7: geslaagd, gegevens identiek (`docs/UPDATE-97.md`).
- Multiplayer: niet getest, want het bestaat niet (P3 niet gebouwd).

## P1 — Graphics & Weather 4.0/5.0
### Af en getest
- Sneeuw/bewolkt: CIE-bewolkte hemel (renderer, atmosfeer, WebGPU-hemel). Beeld: `docs/tests-9.7/p1/sneeuw_cabine_962_vs_97.jpg`.
- Natte materialen (`surfaceFx.js`): diffuus −45 %, ruwheid −62 % bij volle natheid; op ballast, dwarsliggers, perrons, wegen, daken, muren.
- Wolkenschaduwen: drijven met de wind, alleen bij half bewolkt weer en overdag.
- Treinvervuiling (`grime.js`): lak, dak en onderbouw; instelbaar.
- Weather 5.0 (`weather5.js`): lokale buien langs de route, naderend onweer (5 min vooraf melding, lucht betrekt), smeltende sneeuw → nat,
  mistbanken op koude ochtenden, bladfilm plaatselijk met adhesiegevolg. Unit tests in `p1_97`.
### Gedeeltelijk / niet af
- Waterranden: gedeeltelijk (zie LIMITATIONS). Wolkenschaduw niet op bomen/treinen. Wheaterflow niet gekoppeld (geen API-documentatie).

## P1 — Trains 7.0 / Cab 7.0
### Af en getest
- M7-doorkijk (WebGL2 + WebGPU), zittende reizigers in zithouding, vertrekblokkades uitgelegd (10 oorzaken, in 5 talen).
### Niet af
- Geen nieuwe of herbouwde treinmodellen (M6, AM08, AM96, AM80, HLE 18/21, klassieke motorstellen).

## P1 — Landscape 5.0
### Af en getest
- Akkers met maïs, tarwe (jong/rijp), suikerbieten in rijen per perceel, per seizoen, met wind. Beelden `akker_*_962_vs_97.jpg`.
### Niet af
- Hagen, houtwallen, bermen, dieren.

## P1 — Stations 5.0
### Af en getest
- Sectorborden en uitgangsbewegwijzering op alle perrons, kleuren en taal per land. Beelden `perron_*_962_vs_97.jpg`.
### Niet af
- Geen nieuwe modellering van de 13 referentiestations (die bestonden al als reconstructie uit 6.0–9.0).

## P1 — Sound 6.0
### Af en getest
- Ruimteakoestiek per plek (synthetisch model, crossfade tussen ruimtes), lijst van alle geluidsbronnen in de instellingen (opname of synthetisch).
### Niet af
- Geen nieuwe opnames toegevoegd.

## P1 — Dynamic Railway Traffic 5.0
### Af en getest
- Dagtype werkdag/zaterdag/zondag (gesimuleerd patroon; GTFS ongewijzigd), ingekorte ritten met bestemmingswijziging op de borden.
- 175 routes werkdag + zondag met ingekorte rit: 0 SPAD's (zie `TESTS.md`).
- Bestonden al en blijven werken: storingen vertraging, perronwijziging, afschaffing, werkzaamheden en goederentreinen.
### Niet af
- Lege materieelritten uit depots, materieelwissels, verlengen/inkorten van treinstellen, extra treinen bij evenementen.

## P1 — Regressies en vergelijkingsbeelden
- Volledige regressierun na P1: alles geslaagd (`TESTS.md`, sectie 9.7 P1).
- Vergelijkingsbeelden 9.6.2 ↔ 9.7: `docs/tests-9.7/p1/`.

## P2, P3
**Nog niet gebouwd.** Niets daarvan is als af gemarkeerd.

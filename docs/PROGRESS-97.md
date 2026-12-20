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
- Multiplayer: in P0 nog niet aanwezig; zie P3 (lokaal getest).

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

## P2 — Career 4.0
### Af en getest
- Rollen machinist / conducteur / treindienstleider, 15 fictieve werkgevers (spelwerkgevers, geen echte bedrijven), theorie-examen (10 vragen per rol, nl/en), bevoegdheden per materieel, route en land.
- Zonder bevoegdheid: begeleide rit (nooit geblokkeerd). Ritten met STS-passage tellen niet.
- Weekrooster (5 diensten, vroeg/laat/nacht wisselend per week, pauze halverwege), loon in spelgeld (+25 % nacht, +15 % weekend, tot +10 % prestatie), beoordeling per 5 diensten, promotie, dossier.
- Treindienstleidersdienst gescoord op echte metingen van `DispatcherUI` (vertraging begin/einde, ingestelde rijwegen, conflicten, STS).
- Tests: `p2_97` (6), e2e `career97`: theorie via UI, aangenomen, treindienstleidersdienst 11 speelminuten, score 65, loon € 129,60, 0 JS-fouten.
### Gedeeltelijk
- Een dienst wordt als volle 8 u betaald, ongeacht de gespeelde tijd. Conducteur heeft geen eigen 3D-handelingen buiten de bestaande kaartjescontrole.

## P2 — Railway Company Manager
### Af en getest
- Fictieve maatschappij met spelgeld: materieel kopen/verkopen/leasen, depots (6 plaatsen), personeel, diensten met vraagmodel (haltes, uur, tevredenheid, prijs, weekend), onderhoud, personeelstekort en slijtage leiden tot uitval, goederenopdrachten met boete bij vertraging, dagresultaat en financiën.
- Tests: `p2_97`, e2e `p2ui97`: 7 dagen, 84 ritten, 30 576 reizigers, 0 JS-fouten.
### Gedeeltelijk
- Het economisch model is een spelmodel, geen marktdata. Geen 3D-weergave van eigen depots/treinen in de wereld.

## P2 — Life Simulation + RailPhone 5.0
### Af en getest
- Energie, honger, eten/drinken (winkels), kleding, slapen (hotel/woning), agenda met diensten/pauzes/hotel en herinneringen, reisgeschiedenis, statistieken.
- RailPhone-apps tonen alleen echte gegevens uit werkende systemen (geen lege apps). e2e `p2ui97` geslaagd.
### Gedeeltelijk / niet gebouwd
- Kledingkleur alleen op de eenvoudige avatar (het geanimeerde model heeft één textuur).
- Geen Wheaterflow-/OVFlow-app (geen API-documentatie). Vrienden/multiplayer-app hoort bij P3.

## P2 — Public Transport 3.0
### Af en getest
- `tools/transit/osm-lines.mjs`: tram-, metro- en lightrail-relaties uit OpenStreetMap (Overpass, ODbL) per stad, met haltes, lijnkleur, eindpunten en tunneldelen.
- Gent T1–T4, Antwerpen 11 lijnen, Brussel metro 1/2/5/6 + 14 tramlijnen, Luik T1. Brugge heeft geen tram (correct: geen data).
- Trams rijden met lijnkleur, haltes met echte namen, vertrekken met lijnnummer; instappen met spelgeldticket, meerijden, uitstappen, zelf besturen (Kusttram-code hergebruikt). Metro is onzichtbaar in tunnels.
- RailPhone "Tram & metro": vertrekken in de buurt + multimodale planner (trein → te voet → tram/metro, max. 1 overstap, 90 s overstaptijd).
- Tests: `p2_97` (2), e2e `tram97` Gent: T4 instappen (€ 2,50), uitstappen aan de volgende echte halte, tram met lijnkleur in beeld, planner via UI (T4 + T2 met overstap), 0 JS-fouten. Kusttram-regressie `tram93` geslaagd.
### Gedeeltelijk / niet gebouwd
- Frequenties zijn een benadering (tram 10 min, metro 6 min); geen GTFS van De Lijn, MIVB of TEC beschikbaar. Niet gelabeld als realtime.
- Geen bussen (geen busvoertuigen of busdata ingebouwd). Geen ondergrondse metrostations om in te lopen.
- Geen 3D-bestemmingstekst op de tram (lijnkleur op de bak; lijn en bestemming in HUD/toast/RailPhone). Geen omroep in de tram.

## P2 — Route & Scenario Studio
### Af en getest
- Scenario v2, achterwaarts compatibel (v1-scenario's laden en spelen ongewijzigd).
- Weerscenario (wissels op minuut), geplande verstoringen (snelheidsbeperking, gladde sporen, spanningsloze sectie, seinstoring, vermogensdefect, deurstoring, vertraging, afschaffing) via het bestaande storingssysteem, eigen treinservices via de bestaande dienstregelinggenerator, eigen haltes/halteertijd voor de eigen trein.
- Validatie (opslaan geblokkeerd bij fouten), voorvertoning (traject, stations, verstoringen, eigen diensten, weerlijn), ongedaan maken/opnieuw (knoppen + Ctrl+Z/Ctrl+Y), import/export JSON v2.
- Tests: `studio97.test.mjs` (5), e2e `studio97`: alles via de UI ingesteld, fout geblokkeerd, undo/redo, in het spel sneeuw + snelheidsbeperking op km 12 + 2 eigen ritten + eigen haltes met 90 s, 0 JS-fouten.
### Niet gebouwd
- Route-editor, station-editor, wissel-/spooreditor en treinconfigurator (samenstelling) bestaan niet als editor. De bestaande snelheids- en livrei-editor zijn ongewijzigd.

## P3 — Multiplayer-alpha (§22)
### Af en getest (lokaal)
- Server: lobby, rollen, klaar/start, serverklok, trein/deuren/vertrek/rijwegen, chat, hervatten, validatie, limieten.
  8/8 servertests; e2e `tests/e2e/mp97.cjs` met twee echte browsers via de lobby-UI.
- Client: sessietrein bij alle spelers (machinist stuurt, anderen volgen met extrapolatie), deuren, vertreksein, rijwegen
  van de treindienstleider, avatars, chat in lobby en spel, opnieuw verbinden.
- Lokale belastingstest (zelfde proces, container): 1/10/25/50 sessies × 8 bots, 0 fouten; zie `PERFORMANCE.md`.
  **Geen capaciteitsclaim.**
### Gedeeltelijk / niet gebouwd
- Elke client simuleert het AI-verkeer zelf (zelfde seed). De automatische treindienstleiding lokaal kan afwijken van de
  rijwegen die een menselijke treindienstleider zet; alleen die rijwegen worden gerepliceerd.
- Geen publieke server, geen matchmaking, geen vriendenlijst, geen spraak, geen gedeelde stadswereld. Geen test met echte
  netwerkvertraging tussen verschillende machines.

## P3 — Website & Download Center 4.0 (§30)
### Af en getest
- Nieuwe pagina's Routes (175), Treinen (196), Handleiding, uit de echte gamedata en de bediening van de game; NL/EN/FR/DE.
  Mobiel zonder horizontale paginascroll (e2e `platform-server/test/e2e-cc97.mjs`).
- Download Center uit 9.5 blijft: alleen echt aanwezige bestanden, grootte, SHA-256, tijdelijke ondertekende links,
  hervatbaar (Range via nginx), updatecontrole.
### Niet gebouwd
- Geen native macOS-build (macOS: online spelen of de instructies in `INSTALL-macOS.md`). Handleidingtoetsnamen zijn
  Nederlands in alle talen (zoals in de game).

## P3 — Store & Payments 4.0 (§31)
### Af en getest
- PDF-bestelbevestiging (eigen bestelling; beheerder), boekhoudjournaal CSV; `platform-server/test/store97.test.mjs` 3/3.
- Bestaand: bestelstatus, betaalinstructies, gestructureerde mededeling, termijn, herinneringen, handmatige bevestiging,
  automatische activering, terugbetalingen, CSV-export, dubbele-betalingsbeveiliging.
### Niet gedaan
- Geen btw-berekening of factuur: de btw-behandeling en juridische/administratieve vereisten moet de eigenaar laten beoordelen.
  Echte verkoop blijft uit.

## P3 — Control Center 4.0 (§32)
### Af en getest
- Storingsmeldingen + e-mail (één keer per open periode), multiplayerstatus, softwareversies; `cc97.test.mjs` 3/3 en
  e2e met screenshots. Verplichte 2FA en auditlog ongewijzigd; geen Docker-socket.
### Gedeeltelijk
- Bandbreedte = netwerktellers van de API-container (`/proc/net/dev`), niet per download.

## P3 — Wheaterflow & OVFlow (§33)
**Wacht op externe gegevens.** De adapters uit 9.2 (`server/hub/providers/ownProjects.mjs`) blijven: configureerbare paden,
caching, time-outs, offline fallback en positietype gps/estimated/scheduled. Er zijn geen endpoints of authenticatie
verzonnen: de officiële API-documentatie van Wheaterflow en OVFlow is nodig om ze echt te koppelen
(weersverwachting en waarschuwingen, dienstregelingen, afschaffingen, overstappen).

## Afronding — §36 regressie, §37 vergelijkingsbeelden, §38 update/rollback

**§36 regressie (na P3, 2026-12-20):**
- `npm test` 514/514; platformserver 52/52; multiplayerserver 8/8.
- e2e: `mp97`, `e2e-cc97`, `journey93`, `pzb961`, `doors962`, `shunt92`, `xo92`, `career97`, `tram93`, `p2ui97`. Alle geslaagd. De reconnectstap van `mp97` faalde eerst soms door een timingfout in de test; na de correctie 4/4 geslaagd. Zie `TESTS.md` (sectie "regressie op de mergecommit").
- Mobiel is alleen getest met emulatie (SwiftShader), niet op echte toestellen.

**§37 vergelijkingsbeelden:**
- `docs/tests-9.7/vergelijking/` en `p1/vergelijking/`;
- `ui/` (menu, RailPhone, mobiele HUD), `tunnel/` en `licht/` (koplampen);
- `p2/` en `p3/` (nieuwe functies zonder 9.6.2-tegenhanger).

**Niet gelukt:** een zinvol beeld van "reizigers op de trap". `compare_versions.cjs` kreeg een `stair:<rijtuig>`-camera,
maar een stilstaand beeld toont de trap van de M7 slecht en geen reiziger óp de trap.
Daarom is er geen beeldpaar toegevoegd. Getest is alleen dat de **speler** de M7-trap op en af kan (`tests/p93.test.mjs`).
Dat NPC-reizigers zichtbaar de trap gebruiken, is **niet** aangetoond met een beeld of een test.

**§38 update/rollback:** sandbox 9.6.2 → 9.7 → rollback → 9.7, met migratie 007.
- Geslaagd, gegevens identiek.
- Fout in `update.sh` gevonden en hersteld: rc=1 na een geslaagde update.
- Details in `docs/UPDATE-97.md`. Niet uitgevoerd op Wheaterflow.

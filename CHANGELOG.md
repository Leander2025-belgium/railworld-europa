# Changelog

## 3.0.0 – RailWorld Europe
**Echte wereld**
* Importpijplijn voor OSM-data via Overture Maps (spoorsegmenten, stations, landsgrenzen).
* Netwerkgraaf voor 8 landen: 276.180 randen en 14.271 stations.
* Elevatie uit AWS Terrain Tiles (Terrarium z12, PNG-decoder zonder afhankelijkheden).
* Routegenerator: randgebaseerde Dijkstra met afbuighoek-beperking. Werkt met stations, DEM-profiel, hellingbegrenzing, OSM-tunnels en -bruggen met namen, landsgrenzen, DEM-raster per route en snelheidssecties.
* 8 speelbare routes, samen 1.007,8 km. Hamburg–Hannover volgt nu het OSM-tracé; de oude benadering staat in `legacy/`.

**Rendering**
* Terrein volgt de DEM.
* Tunnels: buis, portalen, verlichting, nooduitgangborden, lichtdemping in de tunnel; geen masten of bomen in tunnels.
* Bruggen: stenen boog, stalen vakwerk of betonligger, met pijlers tot het maaiveld.
* Spoorwijdte per route (meterspoor), smalle wielstellen.

**Gameplay**
* Routekeuze bij een nieuwe rit.
* Europakaart: pannen en zoomen, echt net en echte grenzen, status per land, klik op een station om te starten.
* Grensovergangen met wissel van beveiligingssysteem.
* Nationale beveiliging (vereenvoudigd): TBL1+, ATB-EG/Vv, ETCS, ATC, ZSI 127, ZUB/Signum.
* 23 nieuwe treinen (53 in totaal).
* Deens als 5e taal.

**Stabiliteit**
* Worker-watchdog (time-outs, retry met backoff, herstart, terugval naar de hoofdthread). Een chunk met een workerfout bleef eerder voor altijd hangen.
* Fetch met time-out en retry bij het laden van routes.

**Verkeer**
* Unieke spoornummers op gegenereerde stations.
* Remplanning houdt rekening met helling en massa.
* Terugrolbeveiliging.
* Goederentreinen worden ingekort op steile routes.

**Server en tools**
* `server.mjs`: Control Center (`/control`), API voor status, regio's en importtaken, gzip, afscherming van paden.
* Dockerfile en docker-compose.
* Startscripts kiezen zelf een poort.
* `npm run build:*`-scripts.

**Tests**
* 42 Node-tests, waarvan 22 nieuw.
* Playwright-tests op alle routes en de Europakaart.


## 2.0.0 – Treinsimulator Deutschland 2.0
Complete herbouw van de game. Versie 1 is bewaard als `legacy/v1.html`.

### Architectuur
* Het ene HTML-bestand is opgesplitst in modules: `src/core`, `rendering`, `world`, `railway`, `trains`, `physics`, `signalling`, `stations`, `passengers`, `traffic`, `audio`, `weather`, `gameplay`, `ui`, `save` en `net`.
* Alle content staat in databestanden: route, 30 treinen, dienstregelingspatronen, carrière en vertalingen in vier talen.
* Three.js staat lokaal in `vendor/`, zodat de game offline speelbaar is. Er zijn startscripts voor Windows, macOS en Linux.

### Wereld
* Hamburg–Hannover op ware schaal (≈175 km). Het tracé loopt langs echte stations- en plaatscoördinaten, met een hoogteprofiel en zes rivierkruisingen (o.a. Elbe-boogbruggen en Aller).
* De wereld wordt in stukken (chunks) gestreamd. Terreinberekening gebeurt in een Web Worker. Een floating origin houdt de precisie goed, en er is een apart terrein voor verre afstanden.
* Spoor met ballast, dwarsliggers, railprofiel, wissels, zijsporen, kabelgoten en bovenleiding (zigzag, hangers, portalen).
* Ks-seinen met voorseinen en Ne 2, PZB-magneten, Lf 6/Lf 7-borden, hectometerpaaltjes, geluidsschermen, viaducten en twee overwegen.
* Rangeerterrein Maschen, een containerterminal en twee depots.
* Vegetatie per seizoen met windbeweging. Gebouwen in negen archetypen met gevels die per gebouw correct meeschalen. Verder windturbines en akkers.

### Stations
* 16 stations en haltes met unieke gebouwen:
  * Hamburg: grote boogvormige hal en een Wandelhalle met winkels.
  * Hannover: gevel met „HAUPTBAHNHOF" en het Ernst-August-monument.
  * Uelzen: Hundertwasser-architectuur.
  * Lüneburg, Celle en Harburg: historische stationsgebouwen.
* Volledig beloopbaar: plein, hal, automaten, Reisezentrum, winkels, wc's, onderdoorgang, trappen en liften.
* Live vertrekborden en dynamische perronaanwijzers (DSA).

### Treinen
* 30 treintypes met eigen afmetingen, samenstelling, fysica en livery, opgebouwd uit 17 neus- en carrosseriefamilies.
* Details: draaistellen met wielstellen, eenarmige pantografen die tegen de rijdraad komen, deuren, koplampen en bestemmingsdisplays.
* Doorloopbare interieurs: 1e en 2e klas, Bordrestaurant, Bistro, dubbeldeks met trappen, S-Bahn, slaap- en ligrijtuigen, toiletten, fiets- en rolstoelplaatsen.
* Interactieve 3D-cabine (ICE/EMU/loc/stoom) met werkende instrumenten.

### Simulatie
* Fysica: tractie met vermogen- en trekkrachtgrens, adhesie volgens Curtius-Kniffler, wielslip en glijbeveiliging, P/G/ep-remmen met HL- en C-druk, ED-rem met recuperatie, magneetrem, helling, boog en energie.
* Stoomketel met druk, water, kolen, injector en automatische stoker.
* Beveiliging: PZB 90 (1000/500/2000 Hz, Wachsam/Frei/Befehl, restrictief), LZB (remcurven, Ü/G/Ende), SIFA en AFB.
* Interlocking met rijwegen, bezetting, Zs 3, Zs 1 en Haltfall.
* Autonoom verkeer: 470 ritten per dag, 25–45 treinen tegelijk, automatische treindienstleiding met inhalingen en perronwijzigingen.
* Verstoringen: defecte treinen, seinstoringen, werkzaamheden, snelheidsbeperkingen, uitval en weerbeperkingen.
* Weer en seizoenen (9 weertypes, dynamisch) met invloed op zicht en adhesie, en zonnestand naar datum.

### Modi en UI
* Modi: machinist (3 niveaus), passagier en vrije wereld, conducteur, treindienstleider, carrière en tutorial.
* Nieuw menu met live 3D-trein, treinencollectie, wereldkaart, instellingen met grafische profielen, en een smartphone (planner, tickets, live, vertrek, kaart).
* Diagnosescherm, opslag (autosave + 3 slots, migratie van v1-records), NL/DE/EN/FR, gamepad- en touchbediening.

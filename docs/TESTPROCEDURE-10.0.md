# Praktijktest RailWorld Europe 10.0.0-rc.1 op echte hardware

Deze procedure is bedoeld voor de eigenaar: grafische prestaties, treinbesturing, stations, reizigersmodus, RailPhone,
geluid, internationale ritten en mobiel. Alles wat hieronder staat, is in de ontwikkelcontainer **alleen** getest met
softwarerendering (SwiftShader) en mobiele emulatie. Jouw test is dus de eerste op echte hardware.

- Duur: ongeveer 2–3 uur voor alles. Deel A en B (ongeveer 45 min) geven al een goed beeld.
- Noteer per punt **OK / probleem / niet getest**. Bij een probleem: wat je deed, wat je verwachtte en wat je zag.
  Voeg een screenshot toe en, waar het om prestaties gaat, het diagnoserapport (F4).
- Invulformulier: onderaan dit document.
- Wat er volgens de ontwikkeling af is en wat niet: `docs/STATUS-10.0.md`. Zo weet je vooraf welke beperkingen bekend zijn.

## Voorbereiding (eenmalig)
1. Installeer volgens `INSTALL.md` en start het spel (`start-macos.command`, `start-windows.bat` of `start-linux.sh`).
2. Controleer de versie:
   - het tabblad van de browser toont **RAILWORLD EUROPE 10.0.0-rc.1**;
   - het hoofdmenu heeft het label **10.0.0-rc.1**;
   - het laadscherm toont **RAILWORLD EUROPE 10.0.0-rc.1**;
   - het terminalvenster toont `RailWorld Europe 10.0.0-rc.1 → http://localhost:8080/`.
3. Gebruik Chrome of Edge voor de hoofdtest. Safari en Firefox komen apart aan bod in deel I.
4. Sluit andere zware programma's en laat een laptop aan de lader, tenzij je de batterijprofielen test.
5. Noteer je toestel: model, processor/GPU, RAM, besturingssysteem, browser en versie.

### Handige toetsen
| toets | functie |
|---|---|
| ↑ / ↓ | tractie meer / remmen meer (ook W / D) |
| → / ← | tractie minder / remmen minder (ook S / A) |
| Spatie | noodrem |
| T | deuren |
| H | hoorn |
| Q / R / F | PZB wachsam / PZB frei / SIFA |
| P / O / 1 | pantograaf / hoofdschakelaar / batterij |
| L / N / I | verlichting / instrumentdimmer / ruitenwissers (uit, interval, continu) |
| 0 | zand |
| X, ] / [ | klimaatregeling aan/uit, warmer/kouder |
| 6 | stuurpostwissel |
| 4 | remproef |
| C | camera wisselen |
| Z | tijdsversnelling (×2 … ×16) |
| N | RailPhone |
| E | interactie (te voet) |
| F1 | hulp |
| F3 | prestatiepaneel aan/uit |
| F4 | diagnoserapport downloaden (JSON) |
| F5 | snel opslaan |
| F6 | uitgebreide diagnose |
| F7 | HUD-niveau (Shift+F7 = panelen herstellen) |
| M | geluid aan/uit |
| Esc | pauzemenu / RailPhone sluiten |

---

## A. Grafische prestaties (± 30 min)
**Doel:** echte FPS, frametijden en geheugen meten op je MacBook Air en HP ProBook.

1. **Ingebouwde prestatietest:**
   1. Ga naar **Instellingen → Prestaties** en klik **⏱ Prestatietest starten (±3 min)**. Raak niets aan tijdens de test.
   2. Klik daarna **Rapport downloaden (JSON)** en **Frametijden (CSV)**. Bewaar beide bestanden.
   3. Noteer het aanbevolen profiel.
2. **Stationstest:** klik **🚉 Stationstest (±2 min)**. Dat is de zware scène in Gent-Sint-Pieters tijdens de ochtendspits.
   Download de rapporten.
3. **Renderervergelijking:** klik **⚖ WebGPU vs WebGL2 vergelijken (±6 min)** en download het rapport.
4. **Handmatig rijden met het prestatiepaneel:**
   1. Start een rit (deel B) en druk **F3**. Het paneel toont frametijd p50/p95/max, CPU, resolutie en chunks.
   2. Noteer de waarden op een vrije lijn, in een station en in de nacht met regen.
   3. Druk daarna **F4** voor het diagnoserapport.
5. **Profielen proberen:**
   1. Wissel bij **Instellingen → Grafisch profiel** en start telkens dezelfde rit opnieuw.
   2. MacBook Air: *Apple Silicon – Batterijbesparing*, *Gebalanceerd* en *Kwaliteit*.
   3. HP ProBook: *Low*, *Medium* en *High*.
   4. Noteer met welk profiel de rit vloeiend is.

| controle | streefwaarde | resultaat |
|---|---|---|
| Lichter toestel, aanbevolen profiel | stabiel ≥ 30 FPS (frametijd p95 ≤ 40 ms) | |
| Krachtiger toestel, high | ≥ 60 FPS waar haalbaar | |
| Geen haperingen > 0,5 s tijdens het rijden (behalve vlak na het laden) | geen | |
| Geheugen: JS-heap in F3/F6 na 30 min rijden | noteer (in de container tot 2,2 GB op een lange reis) | |
| Laptop warm of luid? Batterijverbruik per 30 min (MacBook) | noteer | |
| Beeld: realistisch? Plastic, oververzadigd of cartoonachtig? | jouw oordeel | |
| WebGPU ↔ WebGL2: zie je verschil in helderheid of bloom? (bekend: WebGPU overdag lichter) | jouw oordeel | |

Bekend en niet nieuw melden: voorbij ongeveer 120–160 m zijn er geen zonneschaduwen (geen cascaded shadow maps), er is geen
TAA en er zijn geen volumetrische wolken.

## B. Treinbesturing (± 30 min)
1. Hoofdmenu → **Nieuwe rit** → modus **Machinist**:
   - route **Oostende–Brussel**, vertrekstation Oostende, tijd 08:00, weer helder;
   - start met een **M7** of **AM08**, als ze in de keuzelijst staan.
2. Rij tot Brugge:
   - optrekken;
   - de snelheidsbeperking respecteren;
   - stoppen aan het perron;
   - deuren open en dicht (T);
   - vertrekken.
3. Controleer:

| controle | resultaat |
|---|---|
| Tractie en remmen reageren direct en geleidelijk. De toetsenbalk onderaan toont de percentages. | |
| HUD: snelheid, toegestane snelheid, volgend sein en afstand, volgend station en afstand, ETA en vertraging kloppen met wat je ziet | |
| TBL1+ / ETCS reageert bij te snel rijden (waarschuwing, daarna remming) | |
| Stoppen aan het perron: stopbord en deuren op de juiste plaats | |
| Cabine: hendels en schakelaars met de muis bedienbaar; schermen reageren | |
| Ruitenwissers 3 standen (I), verlichting (L), dimmer (N), klimaat (X) | |
| Koude start: Instellingen → moeilijkheidsgraad **Expert (koude start, alles handmatig)**, nieuwe rit; volgorde batterij (1) → cabine activeren (2) → pantograaf (P) → hoofdschakelaar (O) → remproef (4). *Realistisch* begint in stand-by met remproef. | |
| HUD-niveaus (F7): beginner, standaard, expert, immersief; past alles op je scherm? | |

4. Tweede rit, **Köln–Frankfurt** met een **ICE**:
   - PZB/LZB: reageer met Q bij een 1000 Hz-beïnvloeding;
   - SIFA: druk F wanneer daarom gevraagd wordt;
   - rij boven 250 km/h als de lijn het toelaat.
5. Rij een stuk in **regen** en **'s nachts** (tijd 22:00):
   - regen op de voorruit;
   - zicht;
   - verlichting en verblinding door koplampen.

## C. Stations (± 20 min)
Start in de **reizigersmodus** (zie deel D) of wandel vanuit de machinistenmodus (Y = te voet). Bezoek de vier
referentiestations: **Oostende, Brugge, Gent-Sint-Pieters, Brussel-Zuid**.

| controle | resultaat |
|---|---|
| Je kunt vanaf het plein door de schuifdeuren de hal in. De deuren openen voor jou en voor reizigers. | |
| Hal: kolommen, plafond, glasgevel met zicht op het plein, café, winkels, loketten, automaten, wachtzaal | |
| Roltrap en lift naar de onderdoorgang; trap naar elk perron; geen plek waar je vastloopt of door de vloer valt | |
| Klokken tonen de speltijd; vertrek- en aankomstborden kloppen met de treinen | |
| Verlichting overdag, 's avonds (20:00) en 's nachts; bij regen. Te donker of te fel? | |
| Personeel achter de loketten en in het café (alleen tijdens de openingsuren) | |
| Drukte: spits (08:00) drukker dan nacht (23:00) | |
| Stationsomroep in het Nederlands en Frans (Brussel), met galm in de hal | |
| Oostende: Kusttramhalte, busstation, haven met schepen | |
| Herkenbaarheid van de stations (de maten zijn geschat, zonder bouwtekeningen) | jouw oordeel |

Bekend en niet nieuw melden:
- de beweegbare bruggen in Oostende zijn niet geanimeerd;
- er zijn geen stoelnummers op de 3D-stoelen;
- er is geen sectoraanduiding op het perron.

## D. Reizigersmodus (± 25 min)
1. Hoofdmenu → **Nieuwe rit** → modus **Reiziger**, Oostende, 09:00.
2. Maak een volledige reis Oostende → Gent-Sint-Pieters:
   1. Wandel naar het station: WASD of de pijltjes om te lopen, E voor interactie, 🧭 **Naar perron** voor de looproute.
   2. Koop een ticket aan de automaat of het loket.
   3. Zoek het perron op het vertrekbord.
   4. Stap in en kies een rijtuig en een zitplaats.
   5. Rij mee. Stap uit in Gent.
   6. Verlaat het station.
3. Optioneel: begin in je **woning of hotel** in Oostende en neem eerst de **Kusttram** of de bus naar het station.

| controle | resultaat |
|---|---|
| Ticket kopen werkt; het ticket staat in RailPhone → Tickets | |
| Zitplaatskeuze: reservering alleen bij treinen die dat in werkelijkheid kennen (**een NMBS-IC heeft geen reservering**) | |
| Instappen zonder teleportatie of laadscherm; zitten; uitzicht door het raam | |
| Interieur van de trein: stoelen, bagagerekken, verlichting, reizigers | |
| Omroep in de trein en meldingen bij aankomst | |
| Overstap: lukt de Kusttram → trein-reis? | |

## E. RailPhone (± 15 min)
Open de RailPhone met **N**.

| controle | resultaat |
|---|---|
| **Vervoer** → reisplanner: Oostende → Brussel-Zuid geeft echte treinen met tijden en perrons | |
| **Vervoer** → **🌍 Heel Europa (offline)**: Amsterdam → Brussel, Amsterdam → München, Oostende → Frankfurt (zie deel G) | |
| **Kaart**: je positie en de stations | |
| **Tickets**: je gekochte tickets | |
| **Weer**: actueel of gesimuleerd weer, met de bron vermeld | |
| **Tram & metro** in Gent, Antwerpen, Brussel en Luik | |
| Meldingen bij vertraging of een perronwijziging tijdens een rit | |
| Werkt alles ook zonder internet? (wifi uit, dan opnieuw zoeken) | |

Bekend en niet nieuw melden:
- de Europese planner is alleen in het Nederlands;
- internationale doorgaande treinen tussen routes (Eurostar, ICE Amsterdam–Frankfurt) ontbreken, waardoor er veel
  overstappen zijn.

## F. Geluid (± 15 min)
Gebruik een koptelefoon. Volumes (algemeen, trein, omgeving, stem) staan in **Instellingen**; M zet het geluid aan of uit.

| controle | resultaat |
|---|---|
| Omvormer- en motorgeluid verandert met tractie en snelheid; verschil tussen M7/AM08 (NMBS) en ICE | |
| Remgeluid, compressor, ventilatie, deurwaarschuwing (verschilt per vervoerder) | |
| Wielslag op wissels, flensgeluid in bochten, wind boven 160 km/h | |
| Tunnel: galm en drukgolf | |
| Binnen ↔ buiten (C): gedempt in de trein, open buiten; overgang zonder knal | |
| Passerende treinen met Doppler-effect, hoorbaar vóór ze zichtbaar zijn | |
| Stationsomroepen in de juiste taal (NL/FR in België, DE in Duitsland) | |
| Regen op de voorruit en op de perronkap | |
| Kwaliteit in het algemeen (de treinklank is gemodelleerd, geen opname van het echte type) | jouw oordeel |

## G. Internationale ritten (± 30–60 min, met tijdsversnelling Z)
1. Hoofdmenu → **Nieuwe rit** → in de keuzelijst **Route**, groep *Doorlopende reizen*: **⇢ Oostende – Brussel – Luik – Keulen – Frankfurt**.
2. Rij of reis mee. Gebruik Z (×4 … ×16) op lange stukken.
3. Een tweede reis: **Frankfurt – Würzburg – Nürnberg – München**.
4. Een derde: **München – Salzburg – Linz – Wien**.

| controle | resultaat |
|---|---|
| Overgang tussen routes zonder laadscherm (bij een doorgaande dienst wordt het volgende deel op de achtergrond geladen) | |
| Na de overgang: zelfde trein, snelheid, vertraging, weer en reizigers | |
| Langste hapering bij de overgang (in de container ongeveer 2 s in softwarerendering) | noteer |
| Beveiliging wisselt per land (TBL1+/ETCS → PZB/LZB) | |
| Geheugen na 1 uur (F6) en geen crash of tabblad dat herlaadt | |
| Planner (RailPhone): Amsterdam → Brussel en Amsterdam → München tonen verbindingen | |

Bekend en niet nieuw melden:
- een wereldwissel gebeurt bij de halte, niet tijdens het rijden;
- Oostende → Wenen bestaat uit drie doorgaande reizen na elkaar.

## H. Mobiel (± 30 min): iPhone (Safari) en Android (Chrome)
**Dit is de eerste echte mobiele test.** In de container is alleen geëmuleerd.

1. Start op je computer (in de map van het spel) `HOST=0.0.0.0 node server.mjs 8080`. Op Windows: `set HOST=0.0.0.0` en
   daarna `node server.mjs 8080`.
2. Open op de telefoon in hetzelfde wifi-netwerk `http://<IP-adres-van-de-computer>:8080/` (zie `INSTALL.md`).
   - Via `http://` naar een IP-adres zijn WebGPU en de offline-cache uitgeschakeld. Dat is browserbeleid. Je test dus
     **WebGL2**.
3. Stop de server na de test (Ctrl-C).

| controle | iPhone | Android |
|---|---|---|
| Model en OS-versie, browserversie | | |
| Hoofdmenu leesbaar, knoppen groot genoeg, portret en landschap | | |
| Rit starten (profiel *Mobiel – Gebalanceerd* of *Mobiel – Batterijbesparing*), laadtijd | | |
| Aanraakbediening: tractie, rem, deuren, hoorn, camera; joystick te voet | | |
| Vloeiend? (F3 is er niet op een telefoon: schat het, of gebruik een korte rit) | | |
| Warmte en batterij na 15 min | | |
| Geluid (na de eerste aanraking) | | |
| Crasht of herlaadt het tabblad (geheugen)? | | |
| RailPhone en reizigersmodus bruikbaar op een klein scherm | | |

**Externe toegang** (buiten je thuisnetwerk, bijvoorbeeld via je eigen server of tunnel) valt buiten deze test. De
productieserver blijft ongewijzigd tot je toestemming geeft.

## I. Andere browsers (± 10 min)
| controle | Safari (Mac) | Firefox |
|---|---|---|
| Spel start, renderer (Instellingen → Renderer), rit Oostende–Brugge | | |
| Geluid, toetsenbord, F-toetsen (op een Mac eventueel met fn) | | |

## J. Optioneel: multiplayer lokaal
1. Open een tweede terminal: `cd multiplayer-server`, `npm install` (eenmalig), `npm start`. De server luistert op
   127.0.0.1:8096.
2. Open in twee browservensters Hoofdmenu → **👥 Multiplayer (alpha)**, server `ws://localhost:8096/mp`. Maak een sessie en
   neem in het tweede venster deel met de code.
3. Rollen machinist en conducteur. Controleer:
   - de conducteur geeft het vertreksein;
   - tijd en weer zijn gesynchroniseerd;
   - de verbinding herstelt na het herladen van een venster.

---

## Invulformulier (kopieer en vul in)
```
Toestel / OS / browser:
Profiel gekozen:            Renderer (WebGPU/WebGL2):

A Prestaties   (prestatietest-JSON bijgevoegd: ja/nee)
  FPS vrije lijn / station / nacht+regen:
  Haperingen:                Geheugen na 30 min:
  Beeldkwaliteit (1-10):     Opmerkingen:
B Treinbesturing (1-10):     Problemen:
C Stations (1-10):           Problemen:
D Reizigersmodus (1-10):     Problemen:
E RailPhone (1-10):          Problemen:
F Geluid (1-10):             Problemen:
G Internationale ritten:     Langste hapering bij overgang:      Problemen:
H Mobiel iPhone:             Mobiel Android:
I Safari / Firefox:
J Multiplayer (optioneel):

Blokkerend voor 10.0.0 (moet in RC2):
Mag een bekende beperking blijven in 10.0.0:
Algemeen oordeel: RC2 nodig / 10.0.0 definitief
```

Stuur de rapporten (prestatietest-JSON/CSV, F4-diagnose) en het formulier mee. Dan kan ik gericht oplossen wat nodig is
voor RC2, of 10.0.0 definitief voorbereiden.

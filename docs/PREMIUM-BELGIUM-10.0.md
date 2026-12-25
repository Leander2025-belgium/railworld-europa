# Premium Belgium 10.0 – betreedbare stationshallen

Branch `next-generation-100`. Alle beelden en metingen: SwiftShader (software-GPU) in de e2e-omgeving, geen echte hardware.

## Probleem tot en met 9.8
De landmarkgebouwen van **Gent-Sint-Pieters**, **Brussel-Zuid** en **Brugge** waren alleen een buitenkant (volle dozen).
Het pleinvloer liep onder het gebouw door, dus de speler liep dwars door muren; de trap uit de onderdoorgang kwam binnen
in een dichte doos uit. In Gent lag het terrein bovendien tot 1,3 m boven het loopniveau binnen de gebouwvoetafdruk
(de vlakke stationszone eindigde op ~66 m van de sporen; het gebouw reikt tot 83 m). Brussel-Zuid had achter de glazen pui
een *geschilderde* hal (textuur), geen ruimte.

## Wat er nu is (`src/stations/hall100.js`)
- Binnenwanden, plafond, natuursteenvloer (eigen canvastextuur, 0,6 m-tegels, wereldgeschaalde UV's), lambrisering.
- Muren zijn botsblokken; doorgangen: drie deuren aan de pleinzijde, middendeur + trapgat aan de spoorzijde.
- Trapgat voor de bestaande onderdoorgang met leuningen (botsblok); vloer en onderlaag zijn rond het gat uitgespaard.
- **Loketten**: balie met glazen afscheiding, 6 loketten met scherm en stoel, afgesloten personeelsruimte, interactie `ticket` per loket.
- 4 kaartautomaten, groot vertrekbord (bestaand bordsysteem, live dienstregeling), borden *Sporen* / *Uitgang* / *Info* / *WC*
  (Brussel-Zuid tweetalig NL/FR), infobalie, wc-blok (interactie `wc`).
- **Wachtzaal** met glazen afscheiding en banken; **winkels** (bestaande betreedbare `shop()`) aan de pleingevel.
- Lichtpanelen in raster; knopen `hall`, `counters`, `machines`, `waitroom`, `boardSpot` voor looproutes en reizigers.
- Indeling vermijdt automatisch het trapgat en de middendeur; Gent: hoektoren in de hal als botsblok, loketten ernaast.
- Gebouwen: `realHall`-optie – sokkel en banden van Gent als rand i.p.v. volle plaat; Brussel-Zuid zonder geschilderde achterwand.
- Terrein: eenzijdige vlakke strook onder gebouw + plein (`hall` in `terrainStations` → `corridorHalf`).

Afmetingen van de hallen zijn een eigen, geloofwaardige indeling binnen de bestaande gebouwmaten
(Gent 130×20 m, Brussel-Zuid hal 76×34 m binnen het 220 m-gebouw, Brugge 110×18 m) – **geen** bouwtekeningen of
referentiefoto's gebruikt (Commons-API gaf 429; er zijn geen andere legale bronnen geraadpleegd).

## Verificatie (echt uitgevoerd)
- `npm test`: 639/639 geslaagd. De bereikbaarheidstest `8.1 bereikbaarheid brussel-zuid` faalde eerst echt
  (hal te smal → trap afgesloten; daarna loketzone over het trapgat); de indeling is aangepast, de test niet.
- Bereikbaarheid vanaf het plein (grid-pathfinding, `tools/stationcheck.mjs`): hal, loketten, automaten, wachtzaal,
  bord, trap, onderdoorgang en alle perrons bereikbaar in Gent (6/6 perrons gelopen), Brugge (4/4) en Brussel-Zuid.
- Raycasts vanuit de hal: geen terrein of gebouwdelen meer binnen de ruimte.
- `tests/e2e/station40.cjs` (WebGPU): Gent geslaagd. Brugge en Brussel-Zuid falen op het **avondbeeld** (te donker) –
  identiek zonder deze wijziging (gecontroleerd met `git stash`), dus bestaand probleem, niet opgelost.
- Deterministische benchmark Gent (high, WebGL2): 2534 calls / 6,09 M driehoeken (voor de hallen 2463 / 6,10 M;
  9.8: 4452 / 14,20 M). Winst t.o.v. 9.8 blijft −43 % calls / −57 % driehoeken.
- Beeld: `docs/screenshots-10.0/stationshallen.png`.

## Beperkingen (eerlijk)
- Hallen zijn ruim en vanuit het midden nog vrij leeg; geen kolommen, geen historische plafonddecoratie (Gent),
  geen roltrappen/liften in de hal zelf (die zitten alleen bij de perrons/onderdoorgang).
- Glas van de buitengevel is van binnen ondoorzichtig (bestaand materiaal); geen uitzicht op het plein.
- Hallichten zijn altijd aan; geen aparte dag/nacht- of weersafhankelijke regeling binnen de hal.
- Oostende had al een betreedbare concourse (ongewijzigd). Antwerpen-Centraal/Leuven e.a. vallen buiten deze stap.
- Avondbeeld Brugge/Brussel-Zuid te donker (bestaand, zie boven).

---

# Station Experience 5.0 (vervolg, hal v2 + verlichting + geluid + personeel)

## Wat er nu echt in de hallen staat (Gent-Sint-Pieters, Brugge, Brussel-Zuid)
- **Draagconstructie**: twee kolomrijen met langs- en dwarsliggers; stijl per station – Gent klassiek (voet, schacht,
  kapiteel), Brussel-Zuid moderne ronde stalen kolommen, Brugge stalen I-profielen. Kolommen zijn botsblokken.
- **Hoge middenhal met daglichtkap** (Gent 24 m breed / 13,5 m hoog, Brugge 29 m / 14 m) met spanten; de kap volgt het
  daglicht buiten. Gent: het grote boogvenster in de pleingevel is van binnen doorzichtig (beglaasd tot ~11 m).
- **Doorzichtige glasgevels** met stijlen (Brussel-Zuid |a|<23 m, Brugge |a|<14,5 m): zicht op het plein, 's avonds
  op de verlichte pleinen. De geschilderde achterwanden en volle gebouwdozen zijn bij `realHall` vervangen door schillen
  (Gent: vleugels/middendeel; Brugge: sokkel, vleugels, banden, zijwanden van de middenhal).
- **Automatische schuifdeuren** (4 per hal, 2 glazen bladen): openen voor speler én reizigers binnen 2,6 m, blijven
  open zolang iemand in de deur staat, sluiten ~1,5 s later. Eigen synthetisch deurgeluid (ruimtelijk).
- **Roltrap + lift** van de onderdoorgang naar de hal, met korte gang op onderdoorgangsniveau, glazen borstweringen,
  roltrapgat dat niet betreden kan worden (bestaande trap blijft).
- **Meubilair en functies**: banken rug-aan-rug tussen de kolommen (zitplaatsen), vuilbakken, reclamezuilen met
  **fictieve** affiches, hangende stationsklokken met de **speltijd**, hangende richtingborden, vertrek- én
  aankomstbord, loketten als reiscentrum (interactie `travelcenter`), infobalie (`info`), 4 kaartautomaten met eigen
  scherm, wachtzaal met zitplaatsen, winkels, **café/brasserie** met toog, koffiemachine, schappen en terras
  (tafels/stoelen met zitplaatsen, interactie `restaurant`). Een vrije-ruimte-allocator voorkomt overlap.
- **Personeel** (Living Stations): loketbedienden, infobaliemedewerker, winkel- en cafépersoneel (alleen tijdens de
  openingsuren aanwezig) en een schoonmaker die door de hal loopt.
- **Eigen pleinbestrating**: Gent (Koningin Maria Hendrikaplein) en Brugge (Stationsplein met busstation) ~60 m diep,
  met lantaarnrijen. **Diepte GESCHAT** (geen landmeting); OSM-gras/-velden worden niet meer over spoorcorridor en
  stationsplein gelegd, echte OSM-pleinen blijven.

## Dynamische stationsverlichting (`src/stations/light100.js`)
- Eén toestand uit speltijd, nachtfactor, bewolking, regen, sneeuw en atmosferische duisternis:
  daglicht → minder kunstlicht; bewolking/regen/sneeuw → feller; nacht → volle panelen en invullicht op wanden,
  vloer, meubilair (benadert lichtpanelen zonder honderden echte lampen), daglichtkappen dimmen.
- Lichtplassen onder pleinlantaarns (één InstancedMesh per station), alleen bij schemering/nacht, geleidelijk.
- Winkels/café volgen openingsuren (verlichting en personeel); wachtzaal gaat 's nachts dicht (deur wordt botsvlak);
  stationshal 01:00–04:30 gesloten. **De openingsuren zijn een typische, geschatte regeling**, geen NMBS-gegevens.
- Registraties worden bij het opruimen van een station vrijgegeven (geen groeiende lijsten bij het reizen).

## Station Sound Engine (`src/audio/station100.js`) – alles eigen synthese
- Geroezemoes (vier "spraakbanden" met eigen lettergreepritme) dat meegroeit met het aantal reizigers binnen 30 m;
  roltrap als ruimtelijke bron (HRTF) met brom en tikkende treden; regen dof op het glasdak / helder op de luifel;
  ventilatiezoem in hal/onderdoorgang; schuifdeuren; bevestigingstoon van de kaartautomaat.
- Nagalm via de bestaande (synthetische) ruimteakoestiek; de hal wordt nu ook voor de nieuwe zijhallen herkend.
- Geen opnames, geen externe bronnen. Bestaande omroepen/aankomstgeluiden blijven ongewijzigd.

## Verificatie (echt uitgevoerd, SwiftShader – geen echte GPU)
- `npm test`: **647/647** (639 bestaand + 8 nieuw in `tests/station100.test.mjs`: schuifdeur, vloer-met-gaten,
  openingsuren/lichttoestand, lichtregister + vrijgave, stationsgeluidsmix, en per hal: kolommen, 4 deuren, roltrap
  écht omhoog gereden, lift écht genomen + uitstappen, niet in het roltrapgat vallen, alle functies bereikbaar vanaf het
  plein, route hal → elk perron echt afgelopen). De deurtest vond een echte fout (open deur ging weer dicht terwijl
  iemand erin stond) – de code is gecorrigeerd, niet de test.
- `tests/e2e/station40.cjs` WebGPU, avondbeeld (zwartcriterium onveranderd: >85 % donker of sd<6):
  | station | ffbcdf8 | nu |
  |---|---|---|
  | Brussel-Zuid | gemiddelde 0,5 – zwart (FOUT) | 19,6, 84 % donker – OK |
  | Brugge | 16,3, 85 % donker – zwart (FOUT) | 27,3, 68 % donker – OK |
  | Gent-Sint-Pieters | 12,9, 88 % donker – zwart (FOUT)* | 34,5, 53 % donker – OK |
  *Eerder als "geslaagd" gemeld; bij hermeting op ffbcdf8 (git stash) faalde ook Gent. Correctie hierbij.
- Deterministische benchmark Gent (high, WebGL2): **2557 calls / 6,09 M driehoeken** (9.8: 4452 / 14,20 M) →
  −42,6 % calls, −57 % driehoeken (eis ≥30 % minder calls).
- Beelden: `docs/screenshots-10.0/stationexperience5.png` (hallen dag/avond + pleinen 's avonds).

## Beperkingen
- Stationsgeometrie is eigen indeling, geen bouwtekeningen; plein- en haldieptes geschat.
- Geen echte GPU-/hardwaremeting; WebGPU en WebGL2 alleen via SwiftShader.
- Invullicht is een benadering (emissie), geen echte lichtberekening per lamp; schaduwen in de hal ontbreken.
- Roltrap/lift alleen tussen onderdoorgang en hal; perrons houden hun bestaande trappen/liften.
- Geluiden zijn synthetisch (herkenbaar als model, geen opnames).
- Oostende (referentiestation), meertalige stationsomroepen per station, volledige Belgische infrastructuur rond de
  vier stations en de volledige reizigersreis met RailPhone zijn **nog niet** in deze stap gedaan.

# Premium Oostende (10.0)

## Wat er echt gebouwd is
- **Betreedbare stationshal in het historische gebouw** (`landmarks.js` → `oostendeHall`, `hall100.js` in de gedraaide modus `axis: 'z'`).
  - De vleugels en het middenpaviljoen van het gebouw zijn binnen het halbereik holle schalen. Ze hebben echte vensteropeningen: rondboogvensters in de vleugels en het grote thermenvenster in het paviljoen.
  - Binnen: hal met lantaarnplafond (daglicht), klassieke kolommen, 4 loketten, automaten, wachtzaal, Brasserie De Kaai, 2 winkels, borden, klokken en personeel.
  - 3 automatische deuren naar het portiek en het plein, 4 naar de perrons.
  - Portiek met buitentrap (9 treden) en leuningen naar het plein.
- **Busstation** (`oostendeSquare.js`). De 10 haltes liggen op de OSM-haltepunten; de haltelijn is lineair benaderd (afwijking < 0,6 m, getest).
  - Keerlus, verhoogd perroneiland met boordsteen, gele haltemarkering, zebrapad, schuilhuisjes met zitplaatsen en lantaarns.
  - 5 bussen rijden via de keerlus aan, halteren 120–209 s en vertrekken. Het patroon is een **benadering**, geen officiële dienstregeling; dat staat ook op het bord.
- **Taxistandplaats**: 4 plaatsen. De rij schuift op en nieuwe taxi's sluiten met een U-bocht aan (patroon GESCHAT).
- **Fietsenstallingen**: 3 overdekte stallingen met fietsen als instanced meshes.
- **Plein**: bestrating, plantvakken met bomen en banken, paaltjes, lantaarns met lichtplassen ('s avonds).
- **Haven** (lui geladen zodra de stadsdata van Oostende er zijn):
  - bewegende schepen op routes die tegen de waterpolygonen gecontroleerd zijn;
  - tot 30 jachten in de jachthaven en een generieke driemaster.
  - Kusttramhalte: alleen als er OSM-perronpunten "Oostende Station" bij een tramsegment liggen. In de huidige data zijn er **0 gevonden**, dus er staat nog geen eigen tramhalte.
- **Terrein**: extra vlakke zones voor het busstation en het plein (`HALL100.oostende.pads`, alleen voor Oostende).

## Opgeloste fouten
- Gras stak door het busstation en het plein heen. Oorzaak: het terrein werd daar niet vlak gemaakt en het landgebruiksraster tekende er gras. Oplossing: extra terreinzones en een eigen bestratingslaag.
- Zwarte vloervlakken. Oorzaak: een `clone()` van een gescand (node)materiaal verliest zijn textuurnodes. Oplossing: de gedeelde materialen gebruiken.
- Een houten lambrisering liep dwars door de deuropeningen van álle hallen. Ze is nu gesegmenteerd.

## Verificatie (echt uitgevoerd; SwiftShader-software-rendering, geen echte GPU)
- `tests/oostende100.test.mjs`, 5 tests:
  - haltelijn tegen de OSM-punten, busfasen, routes en haltes ≥ 12 m, taxi en water;
  - terreinzones alleen voor Oostende;
  - bereikbaarheid vanaf het plein: ingang, hal, loketten, automaten, wachtzaal, perron, café en busstation;
  - zitrichting in de gedraaide hal; bussen bewegen mee met de spelklok.
- Volledige `npm test`: 652 tests, allemaal geslaagd.
- `DET=1 tests/e2e/stationload100.cjs` (WebGL2): 2562 draw calls (9.8-baseline: 4452, dus −42 %).
- Screenshots van dag en avond, WebGPU en WebGL2, zonder JS-fouten: `docs/screenshots-10.0/oostende100_*`.

## Schattingen en beperkingen
- Gebouwmaten, vensterritme en hal-indeling zijn **geschat** op basis van publieke foto's en OSM-omtrek; er zijn geen bouwplannen.
- Bus- en taxipatronen zijn geen echte dienstregeling (De Lijn-data is niet gekoppeld).
- Kusttramhalte: geen bruikbare OSM-perronpunten gevonden, dus nog geen halte gebouwd.
- De schepen zijn generiek, met eigen eenvoudige modellen; geen echte scheepsbewegingen.
- Voetgangers op het plein komen uit het bestaande reizigerssysteem; er zijn nog geen aparte bus- en tramoverstappen.

## Vervolg: Kusttramhalte, overstappen, deur-tot-trein-reis
- **Kusttramhalte 'Oostende Station'** (`src/stations/oostendeTram.js`).
  - Vier perrons op de echte OSM-perronlijnen. De zijde van het spoor komt uit de echte tramsporen; de perronrand ligt minstens 1,45 m uit de spooras (getest).
  - Abri's, halte-zuil met naamplaat, DRIS-scherm met de volgende Kusttramvertrekken en lantaarns met lichtplassen.
  - De perrons zijn beloopbaar in de stad op perronhoogte (`cityWalk.cityFloor`).
  - De halte zat al in het bestaande Kusttramnet (9.3): trams halteren hier, en je kunt in- en uitstappen met `tramPlay`.
- **Overstapborden** in de hal en op het plein tonen drie kolommen:
  - treinen: dienstregeling van de simulatie, met vertraging en spoor;
  - Kusttram en bus: alleen een benadering, en zo gelabeld.
- **RailPhone → Tram & metro → "Deur tot bestemming"** (`transitPlan.planOut`). Vanaf je positie in de stad plant de app te voet of te voet + tram naar het station, met 3 min overstapmarge, en daarna de trein.
  - Getoond: vertraging, spoor, alternatieve treinen, ticketknop.
  - "🔔 Volgen" geeft een melding bij vertraging (≥ 2 min verschil), spoorwijziging of afschaffing (`journeyAlerts`).
- Tests: `tests/oostende100.test.mjs` (6) en `tests/journey100.test.mjs` (3). In de game zelf (SwiftShader) is de planner gecontroleerd: Oostende → Brugge gaf een trein met 3 alternatieven.

### Onderzoek indeling (bron: OSM in de stadsdata)
- **Busstation:** OSM-polygoon 'bus_station' plus 13 bus_stop-punten 'Oostende Station' op één lijn ten noorden van het station. Wij gebruiken de 10 stop_position-punten als haltes.
- **Kusttram:** 4 perronlijnen van ongeveer 43 m en 6 stop_positions ten noorden van de sporen, met keersporen en een lus. In de Overture-data ontbreekt ongeveer 245 m spoor tussen het west- en het oostnet (al gemeld in 9.3).
- **Beweegbare bruggen:** OSM geeft 'movable' bij de Mercatorsluis, Natiënkaai, Kapellebrug en Tweebruggenstraat. Ze zijn **nog niet geanimeerd**: het wegdek van de stadslaag ligt vast, en een openende brug vraagt een aparte brugweg-mesh plus verkeersafsluiting. Dat is een open punt.
- Busbestemmingen en lijnnummers zijn niet bekend (geen De Lijn-GTFS), dus de bus staat niet in de reisplanner.

## Belgian Railway Experience 5.0 — fase 1: echte sporenindeling Oostende–Brussel

**Analyse (echt uitgevoerd).** Ik heb de OSM-spoorgraaf (Overture, ODbL; `data/world/network/BE.json`) om de 100 m
loodrecht op het tracé doorgesneden en het aantal parallelle sporen geteld. Uitkomst: tweesporig, met uitzondering van
Brugge–Aalter (km 27–46, 3e spoor op ±9 m), de aanloop naar Gent-Sint-Pieters (km 52–61) en de vier sporen
Denderleeuw–Brussel (km 97–113). In 9.8 ontbraken die extra sporen bijna volledig.

**Oorzaak.** `tools/routegen/sidings.mjs` sloeg elke graafrand met een brug of tunnel volledig over. In deze sterk
vereenvoudigde graaf zijn zo'n randen vaak 9–14 km lang, dus één viaduct liet een heel spoor verdwijnen.

**Oplossing.**
- Randen met een brug worden niet meer overgeslagen. Brugzones van de route zelf vallen al weg via `bad()`.
  Tunnelsegmenten van de rand vallen weg.
- Resultaat: netwerkbreed **22.788 → 32.999** echte sporen. Op Oostende–Brussel gaat het van 79 sporen (43,7 km) naar
  158 sporen (111,7 km).
- Er worden geen sporen verzonnen: elk spoor is nog steeds een echte graafrand op 6,8–45 m naast de route, buiten
  stations, bruggen en overwegen. Tussen Gent en Denderleeuw blijft de lijn tweesporig (test).
- Bovenleiding: lange parallelle sporen (≥ 500 m, ≤ 26 m van de hartlijn) zijn op een geëlektrificeerde lijn nu ook
  bedraad. De steunpunten worden dan portalen over alle sporen, het typische Belgische beeld.
  *Benadering:* OSM vermeldt de elektrificatie per parallel spoor niet betrouwbaar.

**Bijkomende fout gevonden en opgelost: gewassen over het spoor (alleen WebGPU).**
- three r187 past de instancematrix toe vóór `positionNode`. De windbuiging van gewassen (∝ y²) rekende daardoor met de
  absolute hoogte (45–60 m rond Brussel) in plaats van de planthoogte. Bieten- en maïsrijen werden zo tientallen meters
  uitgerekt, over het spoorbed heen. Aan de kust (y ≈ 0) zag je dat niet.
- Fix: buiging uit `positionGeometry`. Bomen gebruikten dezelfde formule en zijn mee hersteld.
- Daarnaast controleert `buildCrops` nu de echte laterale positie van het rijsegment (±6 m naast het monsterpunt,
  plus de halve segmentlengte). Met de oude code kwamen rijen tot op 2,8 m van het spoor bij een corridor van 8 m
  (regressietest).

**Verificatie.**
- `npm test`: 663/663.
- DET-meting stationsbelasting: 2565 draw calls (9.8: 4452 → −42 %), 6,2 M driehoeken.
- Beelden (SwiftShader, geen echte GPU):
  - `l50a100_vier_sporen_km108.png`, `l50a100_portalen_km102.png`, `l50a100_derde_spoor_km33.png`;
  - voor/na gewassen: `l50a100_voor_gewassen_km102_webgpu.png` → `l50a100_na_gewassen_km102_webgpu.png`.

**Geluidsschermen.**
- Ze stonden vast op 7,6 m en zouden nu door de echte 3e/4e sporen lopen. Ze staan nu 3,4 m buiten het verste
  zijspoor aan die kant, met een schuine overgang van 40 m (`noiseBarrierLat`, test).
- Nieuw materiaal `noiseWall100`: eigen procedurele textuur met een betonnen plint van 0,6 m, geribde grijsgroene
  absorptiecassettes van 2 m en een deklijst, met staanders om de 4 m. Vroeger was het donker olijfgroen beton
  zonder structuur.
- *Schatting:* de ligging van de schermen blijft procedureel (in de bebouwing rond stations). OSM-schermen zitten niet
  in de wereldtegels. Beelden: `l50a100_geluidsscherm_voor.png` → `l50a100_geluidsscherm_na.png`.

**Tussenstations en dienstregeling (echte bronnen).**
- Toegevoegd: de echte L50A-haltes Maria-Aalter, Hansbeke, Landegem en Drongen.
  - Coördinaten uit de iRail-stationslijst (CC0, opgehaald 2026-12-25), op het bestaande OSM-tracé geprojecteerd
    (2–16 m; tracélengte ongewijzigd). Tool: `tools/routegen/addStations100.mjs`.
  - Geen wikidata-ID's verzonnen (`null`).
- Dienstregeling herschreven naar de echte stoppatronen per relatie. Gecontroleerd met de iRail-API
  (`/v1/liveboard`, `/v1/vehicle`, 2026-12-25):
  - IC Oostende–Eupen: Oostende, Brugge, Gent-Sint-Pieters, Brussel-Zuid. Stopte vroeger ten onrechte in
    Oostkamp, Beernem, Aalter en Bellem.
  - IC Oostende–Antwerpen: Oostende, Brugge, Gent-Sint-Pieters (verlaat de route bij Gent).
  - IC Blankenberge–Genk en IC Knokke–Luik: Brugge, Aalter, Gent-Sint-Pieters, Brussel-Zuid.
  - L Zeebrugge-Strand–Mechelen: alle haltes Brugge–Gent.
  - S8 Louvain-la-Neuve–Zottegem: Brussel-Zuid en Anderlecht (daarna over de parallelle L50).
  - Verwijderd: de **fictieve** ICE Oostende–Frankfurt.
  - Treinen die de route verlaten, eindigen daar (`noCont`) en rijden niet als spooktrein door naar de routerand.
  - *Benaderd:* vertrektijden en frequenties (elk uur), en de goederentrein Zeebrugge–Antwerpen over Brugge–Gent.
- Beelden: `l50a100_halte_hansbeke.png`, `l50a100_halte_drongen_perron.png`.

**Nog niet gedaan.**
- Seinen op de parallelle sporen. De sporen zijn alleen berijdbaar waar OSM een echte wisselaansluiting heeft.
- Denderleeuw, Liedekerke, Essene-Lombeek en Ternat liggen op de parallelle L50, niet op het L50A-tracé van deze route.
  Daarom zijn ze terecht geen haltes.

## Passenger Experience 3.0 — zitplaatskeuze (`src/gameplay/seatPlan.js`)

**Wat werkt**
- Een ticket kopen in de RailPhone-reisplanner koppelt het ticket aan de eerste trein van de verbinding en opent de rijtuigkeuze.
- Het stoelplan volgt uit de echte samenstelling (`formation`) en het totale aantal zitplaatsen in `data/trains.json`:
  - locomotieven tellen niet als rijtuig;
  - A-rijtuigen (`m7a`, `ic_a`, `ec_a`, `ice1a`, …) zijn eerste klasse.
- Reserveren met een plaatsnummer kan alleen bij producten die in werkelijkheid reserveringen kennen
  (ICE, Eurostar, TGV, OUIGO, Avant, TLK, Railjet, EC, NJ).
  - Bij NMBS-, NS- en S-treinen kies je vrij een rijtuig. Een bezettingsbalk per rijtuig helpt daarbij.
- Bij treinen met reservering geeft een tweede keuze in hetzelfde rijtuig nooit dezelfde plaats. Een vol rijtuig of de verkeerde klasse wordt geweigerd.
- In de trein krijg je bij elke rijtuigwissel begeleiding, bijvoorbeeld "nog 2 rijtuigen naar achteren".

**Geschat**
- De verdeling van de zitplaatsen over de rijtuigen (gelijk verdeeld).
- Het gemengde 1e/2e-klasserijtuig bij treinen zonder A-rijtuigcode.
- De bezetting per rijtuig: afgeleid van de gesimuleerde treinbezetting.

**Verificatie**
- `tests/seatplan100.test.mjs` (5 tests).
- In de game (SwiftShader):
  - plan Brugge → Gent-Sint-Pieters → IC 515 → rijtuigkeuze;
  - het aanbevolen rijtuig kiezen geeft het ticket `{coach:5, seat:null, reserved:false}`: alleen een rijtuigkeuze,
    geen plaatsnummer of reservering (correctie: een eerdere versie gaf hier ten onrechte een plaatsnummer 48 aan een gewone IC).

**Nog niet gedaan**
- De stoelnummers zijn niet zichtbaar op de 3D-stoelen.
- De vertrek-/instapbegeleiding op het perron (sectoraanduiding) ontbreekt.

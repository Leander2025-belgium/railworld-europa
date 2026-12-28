# Bekende beperkingen – RAILWORLD EUROPE (10.1.0; oudere secties onderaan)

## 10.1.0
Volledig overzicht per fase: **`docs/STATUS-10.1.md`**. De belangrijkste beperkingen:
- **Hoofdmenu en opstarten:**
  - niet getest in echte Safari (macOS/iOS), alleen in Playwright-WebKit 26.6 op Linux;
  - de precieze oorzaak in de Safari van de eigenaar is onbekend (`docs/STARTUP-10.1.md`);
  - gebeurt het nog, dan toont de opstartmotor de oorzaak. Diagnose → "Kopiëren" geeft de gegevens.
- **Niets is op echte hardware getest.**
  - Alle prestatie- en geheugenmetingen zijn softwarematige rendering (SwiftShader).
  - De procedure en de rapporttool voor echte apparaten staan klaar (`docs/HARDWARE-TEST-10.1.md`).
- **Piekgeheugen:** −5 tot −11 % tegenover RC2. Het doel was −15 % en is niet gehaald. Het eindgeheugen is wel −14 %.
- **Treinen (fase 2):**
  - geen nieuwe modellen, interieurs, cabines of opnames;
  - FLIRT-tussenrijtuigen hebben geen deuren;
  - 25 treinen gebruiken nog het procedurele model.
- **Netwerk:**
  - geen doorgaande Berlin – Warszawa en Paris – Barcelona: de graaf is op die plekken niet routeerbaar;
  - Den Haag Centraal alleen via Gouda, niet via Leiden;
  - de vijf nieuwe routes gebruiken OSM-maxspeed (Den Haag – Gouda: 93,5 % dekking); de rest is benaderd.
    Validatie: 1 uur AI-verkeer, 0 SPAD (`docs/tests-10.1/speed-validate-new-routes.jsonl`).
- **Dienstregelingen:** gegenereerde patronen naar het echte aanbod, geen officiële dienstregeling.

## 10.0.0-rc.1
Het volledige overzicht staat in **`docs/STATUS-10.0.md`**: volledig af, gedeeltelijk af of ontbrekend, per afgesproken
onderdeel. De belangrijkste beperkingen:
- **Niets is op echte hardware getest.** Er zijn geen FPS-metingen op een MacBook Air of HP ProBook, en iOS Safari en
  Android Chrome zijn alleen in emulatie getest. Alle metingen komen uit headless Chromium met SwiftShader-softwarerendering.
- **Seamless World:** een wereldwissel terwijl de trein rijdt (zonder halte) is nog niet gebouwd. Losse routes uit het menu
  gebruiken nog een laadscherm.
- **Treinmodellen:** het zijn eigen, benaderende Blender-modellen zonder bouwtekeningen. Deuren, pantografen en
  koppelingen zijn procedureel. Er zijn geen vuil- of slijtagetexturen per model.
- **Geluid:** de treinspecifieke klank komt uit modelparameters, niet uit opnames van het echte treintype.
- **Reisplanner:** internationale doorgaande treinen tussen routes (Eurostar Amsterdam–Brussel, ICE Amsterdam–Frankfurt)
  zitten niet in het netwerk. Daardoor geeft de planner veel overstappen.
- **Dienstregelingen:** de gratis gtfs.de-feed is onvolledig. De licenties van iRail en gtfs.de moeten vóór commerciële
  verkoop schriftelijk bevestigd worden.
- **Rendering:** geen cascaded shadow maps, geen volumetrische wolken met eigen schaduw, geen TAA. WebGPU is overdag 4–20 %
  lichter dan WebGL2.

## Beperkingen van 9.8 (`main`, tag `v9.8.0`)

## Open voor 9.9 (resterende beperkingen van 9.8)

**Gegevens**
- OSM-kilometerpalen en -wissels voor de resterende 80 routebestanden. Dit kan al vóór 9.9 als routegegevens-update zonder volledige release:
  - databranch `routedata-98`;
  - workflow "Routegegevens: pakket";
  - op de server `scripts/route-data-update.sh`.
  - Zie `docs/UPDATE-98.md` §5.
- Afbuigende sporen en stationssporen uit OSM-wisselhoeken opbouwen, in plaats van de schematische lay-out.
- Geen eigen geluidsopnames. Reizigersvraag niet geijkt op tellingen. Fysica en spoorstaaftoestand zijn modellen zonder meetdata per treintype.

**Grafisch**
- Blender-modellen voor meer treinen dan M7, AM08 en ICE 3neo.
- Pantograaf, deuren en lampen als Blender-onderdelen.
- Cabine ICE 3neo/ICE 408: het zicht is smaller dan in 9.7.1, omdat de voorruit uit het GLB-model komt; nakijken op echte schermen.
- Knoppenbanken en plafondschakelaars in de cabine zijn decor. Ze moeten nog bedienbaar worden.
- Perroninrichting per station: nu een vast ritme van 16 m.
- Hagen en waterranden volgen het 8 m-landgebruiksraster: trapvormige randen en ontbrekende hagen tussen gelijke percelen.
- Ongewijzigd sinds 9.7.1: bovenleiding, tunnelportalen, bruggen, wissels en dwarsliggers.
- WebGPU: verre gebouwen 's nachts te licht (bijna wit). Al zo in 9.7.1; oorzaak niet gevonden.

**Getest en niet getest**
- Niets is bekeken of gemeten op echte hardware: MacBook Air M4, HP ProBook, telefoons en Safari. Alles kwam uit SwiftShader en emulatie.
  Prestaties zijn alleen als renderbelasting gemeten (draw calls, driehoeken), niet in FPS.
- Geen productie-update. `update.sh`, `rollback.sh` en `route-data-update.sh` zijn alleen in de sandbox (`/srv/railworld`, ontwikkelcontainer) getest.
- Openbare Overpass-servers zijn een externe afhankelijkheid. Bij storingen faalt de import; dat is zichtbaar in de workflowlog, maar wordt niet automatisch hersteld.
- Geen echte SMTP-verzending getest. Echte betalingen en publieke multiplayer blijven uit tot de eigenaar ze bewust aanzet.

## 9.8 REALISM & IMMERSION: wat een model is, wat ontbreekt

**Modellen, geen metingen of opnames**
- **Geluid:**
  - De toonhoogtes van motoren en omvormers zijn per aandrijvingstype gemodelleerd (IGBT/GTO/DC/diesel/stoom), niet per treintype opgenomen.
  - Er zijn geen eigen opnames aangeleverd. Er zijn alleen 8 extra vrij gelicentieerde opnames van Commons bijgekomen (18 in totaal).
  - De fragmenten zijn gekozen op signaalanalyse, niet door te luisteren.
  - Voegen worden alleen gesimuleerd op lijnen tot 80 km/u. Dat is een aanname: langgelaste spoorstaven op hoofdlijnen; spoorgegevens hierover bestaan niet in OSM.
- **Reizigers:**
  - De vraag per uur, dagtype en station, de deurdoorstroming en de overstaptijden zijn een eigen model.
  - Ze zijn niet geijkt op tellingen van NMBS/DB/NS. Bezettingsgraden zijn dus plausibel, niet echt.
- **Fysica:**
  - Kruipmodel, adhesiebenutting per aandrijfgeneratie en voortplanting van de remleiding gebruiken waarden uit de vakliteratuur, geen meetdata per treintype.
  - De trekkrachtcurven per type blijven die van eerdere versies (`data/trains.json`).
- **Weer:**
  - De spoorstaaftoestand (vuilfilm, eerste regen, ijzel) is een model.
  - De Wheaterflow-velden worden alleen gebruikt als de Live Hub ze levert. Getest met vaste testwaarden (unit tests), niet met de echte Wheaterflow-server.
- **Opvolgvertraging:** de oorzaak is de trein vóór je in hetzelfde blok. Echte treindienstleiding (volgordebeslissingen, prioriteiten) zit niet in het model.
- **Automatisch grafisch profiel:**
  - Het beginprofiel volgt uit wat de browser meldt (GPU-naam, geheugen, kernen). Het is geen meting.
  - Op echte toestellen is het niet getest; alleen in SwiftShader en met emulatie.
  - Safari en Firefox melden geen JS-heap: de geheugenbewaking kijkt daar alleen naar GPU-objecten.

**Gedeeltelijk**
- **Infrastructure 3.0, OSM-dekking:**
  - Kilometerpalen en wissels staan alleen waar ze in OSM getagd zijn. Op veel routes ontbreken palen; daar blijven de berekende paaltjes (afstand vanaf het routebegin).
  - De dekking per route staat in `docs/infra/osm-trackside-report.json`.
  - Import onvolledig: 98 van de 178 routebestanden hebben OSM-kilometerpalen/-wissels. De overige 80 konden op 22-12-2026
    niet worden opgehaald omdat alle gebruikte openbare Overpass-servers faalden (overpass-api.de: HTTP 502; kumi.systems en
    private.coffee: database niet beschikbaar). Die routes rijden zoals in 9.7.1 met berekende paaltjes en wissels uit de
    routegeometrie. Een nieuwe import start door een regel toe te voegen aan `tools/osm/import-request.txt` (GitHub Actions, `--skip-done`).
  - Snelheidsborden: de bestaande Lf6/Lf7-borden uit de snelheidszones (OSM maxspeed, 9.5/9.6) blijven. Er is geen aparte import van seinpalen met snelheidsaanduiding.
- **Wisselgeometrie:**
  - Het OSM-wisseltype bepaalt de aandrijving (elektrisch of handbediend; Engelse wissels met twee aandrijvingen) en het puntstukgeluid.
  - De sporen zelf liggen nog volgens het bestaande model: overloopwissels uit OSM en een schematische stationssporenlay-out.
  - Afbuigende sporen worden niet uit OSM-wisselhoeken opgebouwd.
- **Bovenleiding, tunnelportalen, bruggen, wissels, dwarsliggers:** ongewijzigd sinds 9.7.1 (zigzag, steunpunten, B70-dwarsliggers, OSM-bruggen
  en -tunnels met verlichting). In de grafische fase van 9.8 is alleen de ballastkleur aangepast (grijze steenslag).
- **Grafische fase 9.8 (zie `docs/visual-9.8/`):**
  - De nieuwe Blender-modellen bestaan voor M7, AM08 Desiro en ICE 3neo. Andere treinen houden hun 9.7.1-model.
  - Pantograaf, deuren en lampen blijven de spelversies (procedureel), niet uit Blender.
  - De nieuwe knoppenbanken en plafondschakelaars in de cabine zijn decor; ze sturen niets aan.
  - Perroninrichting volgt een vast ritme (om de 16 m), niet de echte inrichting per station.
  - Hagen op perceelgrenzen volgen het landgebruiksraster (8 m-cellen); waar twee percelen dezelfde variant hebben, ontbreekt de haag.
  - Waterranden uit het landgebruiksraster blijven trapvormig (8 m-cellen); alleen het wateroppervlak zelf is vernieuwd.
  - WebGPU (SwiftShader): enkele verre gebouwen worden 's nachts te licht (bijna wit) weergegeven; dit gebeurt ook in 9.7.1 en is niet opgelost.
  - Alle beelden komen uit SwiftShader (software-rendering) in de ontwikkelcontainer. Op een echte GPU (MacBook Air M4,
    HP ProBook, telefoons) is niets bekeken of gemeten.
- **Stoelen in dubbeldekkers:** de stoeltoewijzing per rijtuig (9.7) is behouden. Er is geen nieuw beloopbaar interieur.

**Niet getest**
- Geen test op echte hardware, smartphones of Safari. Mobiel = emulatie (Playwright, SwiftShader). Emulatie is geen hardwaretest.
- Geen productie-update. De update en rollback zijn alleen getest op de sandbox in de ontwikkelcontainer (`/srv/railworld`).


## 9.7.1 CONTINUOUS JOURNEY & STABILITY: wat niet of slechts gedeeltelijk werkt

**Niet gedaan**
- **§10 Cabines:** geen nieuwe of herbouwde cabines voor ICE 3neo, ICE 3, M7, AM08 of HLE 18. De bestaande
  interactieve 3D-cabine (9.6) en Cab 7.0 (9.7) zijn ongewijzigd. Daarvoor is referentiemateriaal nodig dat er niet is.
- **§14 Geluid:** geen nieuwe opnames. Er zijn geen eigen opnames of opnames met gecontroleerde rechten aangeleverd,
  en er wordt niets verzonnen. De bestaande 10 vrij gelicentieerde opnames en de synthetische klanken blijven.
- **§15 Kleine graphics:** alleen de contactschaduw onder rijtuigen is nieuw. Hagen, vuile ruiten, verlichting van
  AI-treinen enz. zijn niet nieuw (of bestonden al in 9.7).
- **§17 Mobiel:** alleen getest met **emulatie** (Playwright, SwiftShader, aanraakemulatie). Dat is geen test op echte
  hardware; prestaties en bediening op een echt toestel zijn niet gemeten.

**Continuous Journey 2.0**
- De overgang naar het volgende deel toont kort een **laadscherm** (het volgende deel wordt vooraf geladen, maar de
  wereld wordt gewisseld). Trein, reizigers, rapport en vertraging lopen door; het beeld is niet naadloos.
- Alleen verbindingen die in `data/routes/connections.json` staan en waarvoor de trein toegelaten is (spanning,
  beveiliging) worden gepland. Voorbeeld: Rotterdam → Brussel met een ICE 3 wordt geweigerd (wel met een NS ICNG).
- De reden bij een onbereikbare bestemming noemt de **eerste** afgewezen keten; die kan omslachtig zijn
  (bijv. via Odense), ook als een andere keten om een andere reden faalde.
- Laden van een save midden in een samengestelde rit in **9.7.0** (na terugdraaien) is niet getest.

**Geometry 4.0 / Speed 6.1**
- 7 van de 175 routes hebben nog geometriefouten volgens de detector (gemiddelde score 95,9). Ze zijn gemeld in het
  Control Center, niet automatisch hersteld.
- De audit meldt waarschuwingen `korteDip` (korte snelheidsdip tussen twee hogere zones, bijv. Köln–Frankfurt km 110,9:
  100 km/h over 375 m). Die komen uit de OSM-gegevens; ze zijn niet weggepoetst omdat ze echt kunnen zijn.
- OSM-maxspeed is alleen toegepast op 6 corridors (65–89 % dekking). Elders blijven de bestaande profielen.

**Overhead line 4.0**
- 0,16 % van de velden wijkt zijdelings meer dan 0,42 m af van de spoorhartlijn, vooral op Bernina/Albula (krappe bogen)
  en bij sprongen in de geometrie.

**Tunnels en bruggen**
- 57 stations liggen met hun hele perron in een tunnel. Daar blijft het gebouw zoals het was (bovengronds); er is
  geen ondergrondse stationshal gemodelleerd.
- Onder bruggen wordt het terrein niet uitgesneden: in zijaanzicht kan het terrein tegen of door de brug lopen
  (bestond al in 9.7, zichtbaar in de vergelijkingsbeelden).
- Nooduitgangen en vluchtwegborden volgen een vast raster (500 m / 50 m), niet de echte posities in elke tunnel.

**Reizigers 7.1**
- Alleen de koppeling zittende reiziger → gemodelleerde stoel is nieuw. Het overige reizigersgedrag is dat van 9.7.
- Als het register meer zitplaatsen telt dan het model (M7: 128 vs 88), wordt een evenredig deel van de zittende reizigers
  getoond; de andere zijn er wel (tickets, in- en uitstappen), maar niet zichtbaar.

**Multiplayer-stabiliteit 1.1**
- Alleen lokaal getest (proxy met vertraging, jitter, onderbrekingen en een stil gat). Niet publiek ingeschakeld,
  geen spelerscapaciteit geclaimd.

**WebGPU / geheugen**
- Het lek met verwijderde chunks is gedicht en gemeten (zie PERFORMANCE.md). Alle metingen gebeurden in SwiftShader
  (software-rendering); op een echte GPU zijn de getallen niet gemeten.

## 9.7 THE LIVING RAILWAY REVOLUTION (branch `living-railway-97`, in ontwikkeling)

**Status:** P0, P1, P2 en P3 zijn gebouwd voor zover hieronder beschreven; wat ontbreekt staat per fase vermeld.

**P1 – wat ontbreekt of gedeeltelijk is**
- **Treinmodellen 7.0:** er zijn géén nieuwe of herbouwde modellen (M6, AM08 Desiro, AM96, AM80, HLE 18, HLE 21 …).
  Alleen de M7 kreeg doorkijk en alle GLB-treinen vervuiling. Een geloofwaardig nieuw model vraagt referentiemateriaal
  en modelleerwerk dat in deze fase niet is gedaan.
- **Stations 5.0:** de 13 gevraagde referentiestations bestonden al als eigen reconstructie (6.0–9.0); ze zijn in 9.7
  niet opnieuw gemodelleerd. Nieuw zijn alleen sectorborden en uitgangsbewegwijzering op alle perrons. De sectorindeling
  volgt de perronlengte, niet de echte sectoren van het station (die staan niet in OSM). Geen maatvaste reconstructies.
- **Landschap 5.0:** akkers wel; hagen, houtwallen, bermvegetatie en dieren in de wei niet.
- **Waterranden:** minder trapjes (afgeschuinde hoeken, vervormde landgebruiklookup), maar de randen volgen nog het
  terreinraster; **gedeeltelijk**.
- **Wolkenschaduwen** vallen op terrein, wegen, daken en muren, niet op bomen en treinen. In WebGPU benaderd via de
  kleur (geen aparte lichtterm).
- **Dienstregeling per dagtype** is een **gesimuleerd patroon** (later beginnen, halve frequentie, minder goederen),
  geen echte weekend-/feestdagdienstregeling. GTFS-ritten (echte gegevens) zijn ongewijzigd voor alle dagtypes.
  Er is geen feestdagkalender; de speler kiest het dagtype. Niets hiervan is gelabeld als realtime.
- **Ingekorte rit** is een gesimuleerde storing; de RailPhone toont de wijziging via de bestaande borden, niet via
  een eigen melding.
- **Ruimteakoestiek** is een synthetisch model (geen gemeten impulsresponsen). Er zijn geen nieuwe opnames toegevoegd;
  de bestaande 10 opnames (vrije licentie) blijven, alle andere klanken zijn synthetisch en zo gelabeld.
- **Weer 5.0:** buien, mistbanken en bladfilm zijn gesimuleerde patronen langs de route, geen radar- of meetgegevens.
  IJzel/rijp en windvlagen bestonden al (9.0). Wheaterflow is **niet** gekoppeld: er is geen API-documentatie.
- **Doorkijk M7** werkt alleen voor de eigen trein binnen ongeveer 40 m, nadat het interieur gebouwd is; andere treinen
  en treinen op afstand tonen donkere ramen.
- **Sneeuw- en regenlucht:** het bewolkte hemelmodel is gekalibreerd op het oog en op pixelwaarden in SwiftShader, niet op
  gemeten luminantie.
- Er zijn geen fps-claims: alle beeldtests draaien in Chromium met SwiftShader (software), mobiel = emulatie.

**Living Passengers 7.0**
- Reizigers lopen in de wagen niet zichtbaar door het gangpad: ze wisselen van pose (zitten → staan bij de deur).
- Rolstoel, fiets en kinderwagen bestaan in het register (bagagesoort) maar hebben geen eigen 3D-model.
- Niet elke zitplaats is gemodelleerd; reizigers op niet-gemodelleerde plaatsen tellen mee in register, massa en comfort,
  maar zijn niet zichtbaar. Zichtbaar staande reizigers: max. 40 per wagen.
- De vraag per station is een model (stationscategorie, spits/dal/nacht), **geen gemeten reizigersaantallen**.
- Bij een versnelde tijd (> 4×) stappen zichtbare perronreizigers niet altijd zelf in vóór vertrek; ze worden dan
  bij vertrek abstract ingestapt (zelfde identiteit, geen verlies).
- Overstappers kiezen de eerste trein die hun bestemming bedient; geen reisplanner met overstaptijden per perron.

**Koplampen**
- Het bundelprofiel is één textuur per lichtstand, berekend voor een vlakke grond en de lamphoogte van de trein;
  bij sterke helling of in een bocht wijkt de lichtverdeling af.
- In regen en mist is het nieuwe profiel niet apart vergeleken; WebGPU-vergelijking volgt in de regressierun.

**Mail 2.0**
- Er is geen echte SMTP-server ingesteld of getest; de gegevens moeten via het Control Center/omgevingsvariabelen
  door de eigenaar worden ingevuld. Alle tests gebruiken het testtransport.


### 9.7 P2
- Loopbaan: werkgevers zijn fictieve spelwerkgevers; een dienst wordt als volle 8 u betaald, los van de gespeelde tijd.
- Maatschappij: spelmodel met spelgeld, geen marktdata; geen weergave van eigen treinen/depots in de 3D-wereld. Geen echt geld, geen gokmechanismen, geen microtransacties.
- Leven: kledingkleur alleen op de eenvoudige avatar.
- Tram/metro: lijnen, haltes en kleuren uit OpenStreetMap; frequenties benaderd (geen GTFS van De Lijn/MIVB/TEC). Geen bussen. Geen ondergrondse metrostations. Geen 3D-bestemmingstekst of omroep in de tram.
- Studio: geen route-, station-, wissel- of treinsamenstellingseditor. Km-posities in de editor zijn langs de waypoints berekend en kunnen enkele tientallen meters afwijken van de 3D-route.
- Wheaterflow- en OVFlow-apps ontbreken (geen API-documentatie).

### 9.7 P3
- Multiplayer-alpha: alleen lokaal/sandbox getest. Op de server voorbereid maar standaard uit (`docs/MULTIPLAYER-97.md`). Geen accountkoppeling (toegang via sessiecode), geen capaciteitsclaim. Elke client simuleert het
  AI-verkeer zelf (zelfde seed); alleen de rijwegen van een menselijke treindienstleider worden gerepliceerd, de automatische
  treindienstleiding kan per client afwijken. Geen matchmaking, vrienden of spraak; geen gedeelde stadswereld.
- Multiplayer is alleen getest met lokale browsers in emulatie (SwiftShader), niet over een echt netwerk of op echte hardware.
- Op een niet-actief (achtergrond)tabblad vertraagt de browser timers; opnieuw verbinden gebeurt dan zodra het tabblad
  weer actief is.
- Winkel: PDF is een bestelbevestiging, geen factuur; geen btw-berekening. Echte verkoop blijft uit tot de eigenaar de
  licenties en administratieve vereisten heeft beoordeeld.
- Control Center: bandbreedte = netwerktellers van de API-container; containerstatus alleen via de hostscripts.
- Wheaterflow/OVFlow: wacht op de officiële API-documentatie (niets verzonnen).
- Geen native macOS-build.

## 9.6.2 THE DETAILS UPDATE: wat (nog) niet of slechts gedeeltelijk werkt

**Displays en borden**
- "Nieuwe bestemming" op de treindisplays verschijnt alleen als een rit een andere geplande bestemming heeft (`run.destPlanned`). Geen enkele gebeurtenis zet dat veld nu; de weergave is getest met een unit-test, niet in een echte rit.
- De borden tonen de dienstregeling van de simulatie. In de modus Live (iRail e.d.) worden de borden met live data gevuld, maar **stationsomroepen worden dan bewust niet afgespeeld** (de live treinen rijden niet in de simulatie).
- Halborden in staande portalen: alleen in de grote stations met een concourse (Antwerpen, Frankfurt, Liège, Oostende). Andere stations hebben perronborden.

**Omroepen**
- Spraak gebruikt de spraaksynthese van de browser/het systeem. Stemmen en uitspraak verschillen per toestel; zonder geïnstalleerde stem voor een taal valt de browser terug op een andere stem.
- Talen van de omroepteksten: NL/FR/DE/EN. Andere landen vallen terug op Engels.

**Verlichting en nachtcabine**
- De lichtbundel in mist en de ruitreflectie zijn benaderingen (een additieve kegel en een vlak), geen volumetrische belichting of echte spiegeling.
- Grootlicht/dimlicht schakelt de speler; AI-treinen rijden altijd met dimlicht.
- **Bloom 's nachts:** de bloom-invoer is begrensd (`bloomCap`). Daardoor wordt het beeld niet meer wit, maar wie vlak vóór een trein met koplampen staat, ziet nog wel een sterke gloed over het grote, fel verlichte grondvlak. De koplampspot is één lichtbron zonder fotometrisch lichtprofiel, dus de grond vlak vóór de neus wordt feller dan in werkelijkheid.

**Deuren en reizigers**
- Reizigers zoeken in de trein geen zitplaats en blijven niet staan bij een volle trein. Ze verdwijnen bij het instappen in de trein (zoals in 9.6.1). In-trein-zitplaatsen: niet gedaan.
- Bezetting per station en tijdstip gebruikt de bestaande drukte-logica (spits/dal); niet opnieuw gekalibreerd.
- Het fluitje van de conducteur en de nieuwe omgevingsklanken (meeuwen, vogels, branding, voetstappen) zijn synthetisch (Web Audio), geen opnames.

**Geluid**
- Wisselgeluid gebruikt het bestaande klikgeluid (sneller op wissels in stations). Geen aparte wisselopname.
- Kustgeluid alleen voor de Belgische kust (lijn De Panne – Knokke). Andere kusten (NL, DK, FR) hebben het nog niet.

**Tunnel**
- Tunnelverlichting, nisjes en nooduitgangsborden bestonden al (9.0). In 9.6.2 is alleen de oogadaptatie toegevoegd; er zijn geen nieuwe noodverlichtingsmodellen.

**QoL**
- Recente ritten en favorieten worden **lokaal** in de browser bewaard (`localStorage`), niet met het account gesynchroniseerd. Cloud Save synchroniseert saves zoals in 9.4.
- Toetsen herdefiniëren bestond al (Instellingen → Toetsen). "Direct in de cabine of reizigersruimte starten" is de bestaande keuze tussen machinist- en reizigersmodus.

**Bugfixes en AI**
- Dubbel-/drievoudige tractie voor zware goederentreinen is een modelkeuze (trekkracht, vermogen en adhesiegewicht × aantal locs, plus 86 t per extra loc). De opdruklocs worden niet apart getekend.
- De AI-remcurve kijkt vooruit naar afdalingen binnen de remweg (max. 3 km). Ze is daarmee voorzichtiger op hellingen; enkele routes hebben 1–4 aankomsten minder per uur (zie `TESTS.md`).

**Niet getest**
- Echte telefoons en echte GPU's: alleen emulatie (SwiftShader). Geen fps-claims.
- Frametijden in de emulatie zijn in deze container veel trager dan bij eerdere metingen; 9.6.1 en 9.6.2 meten hier gelijk (zie `TESTS.md`). Dat zegt niets over echte toestellen.
- Het echte Wheaterflow-systeem: alleen de Docker-sandbox met dezelfde scripts.

## 9.6.1 INTELLIGENT DRIVING SYSTEM: benaderingen en grenzen

Geen enkel systeem in RailWorld is een gecertificeerde of exacte nabootsing. Remcurven zijn **fysisch consistent met de treinsimulatie** (remvermogen, remopbouw, adhesie, helling), maar komen niet overeen met de officiële remcurven van DB, SNCB, SNCF, ERA enz.

**PZB 5.0: wat benaderd is**
- **Bewaakte snelheden** volgen de gepubliceerde PZB 90-tabel:
  - Zugart O: 165→85 km/h in 23 s, 500 Hz 65→45;
  - Zugart M: 125→70 in 29 s, 500 Hz 50→35;
  - Zugart U: 105→55 in 38 s, 500 Hz 40→25;
  - restriktiv: 45 en 25 km/h.
  - De 1000 Hz-curve daalt **lineair in de tijd**. De 500 Hz-curve daalt lineair over 153 m.
- **Overgang naar restriktiv:** na 15 s onder 10 km/h tijdens bewaking (de echte voorwaarden zijn gedetailleerder).
- **Bewakingslengtes:** 1000 Hz eindigt na 1250 m, Frei mag na 700 m, 500 Hz eindigt na 250 m.
- **Tolerantie:** dwangremming bij meer dan +1 km/h boven de curve (echt: afhankelijk van de uitvoering).
- **Zugart wordt afgeleid uit de treingegevens:** expliciet `phys.pzbZugart`; anders G-rem of goederen → U; ≥ 140 km/h of ep-rem → O; anders M. Een echte machinist stelt de Zugart in op basis van de remhundertstel.
- **Lampbeelden** (Zugart-lamp vast of knipperend, 85/70 wisselend, 1000 Hz-lamp de eerste 700 m, 500 Hz-lamp) zijn vereenvoudigd. Geen afzonderlijke H-lampentest, geen storingsmeldingen.
- **Magneetposities:**
  - 1000 Hz bij het voorsein of de stationsingang;
  - 500 Hz 250 m vóór het hoofdsein (echt vaak 150–250 m);
  - 2000 Hz bij het sein.
- Onder LZB is PZB onderdrukt (zoals in de praktijk), maar **zonder** LZB-overgangsprocedures.

**Andere systemen: uitgebreid of vereenvoudigd** (`SYSTEM_INFO` in `src/signalling/systems.js`). Alle systemen leveren hun bewaakte snelheid en doelen aan de Speed Authority.
- **Uitgebreid:** PZB, TBL1+, ATB-EG, ZUB/Signum, KVB, TVM 430, ETCS L2, AWS/TPWS.
- **Vereenvoudigd:** LZB, ZSI 127, SCMT, ATC-2, ATC (DK), SHP, LS, EVM, ASFA.
- **TVM 430** is in 9.6.1 een **bewaakte remcurve** naar het volgende rode sein en lagere doelen, afgerond op TVM-codes (300/270/230/170/80/000). Het is geen echte bloklengte-indeling met vaste codewisselpunten.
- **Aankondigingen** die de Authority gebruikt zijn benaderingen:
  - bakens 250 m vóór een rood sein: TBL1+ 40, AWS/TPWS-OSS 40, ASFA 60 km/h;
  - LS/EVM-codebanden: 1600 m → 120 km/h, 400 m → 40 km/h.
- **Remcurven per systeem** (vertraging, vaste marge, reactietijd) zijn vaste waarden uit één tabel (`CURVES` in `authority.js`). Ze zijn nooit strenger dan 0,9 × het berekende remvermogen van de trein.
- **ETCS L2:** geen niveau-overgangen met aanmeldprocedure, geen modi (SR/OS/SH), geen echte RBC-communicatie.

**Remassistent**
- Hij is alleen een advies, berekend uit dezelfde fysica als de trein. Bij snel wisselende adhesie (blad, ijs) kan het advies achterlopen.
- Hij bedient nooit de rem en schakelt nooit een beveiliging uit.

**Testgrenzen**
- **De beschermde AI-vloot** (`tests/protFleet.mjs`) is een Node-simulatie zonder beeld. Ze negeert een dwangremming binnen 20 s na het aanmaken van een beveiliging: een trein die bij de warme start midden in een bewaking geplaatst wordt, kan niet anders.
- **In-game tests** draaien in SwiftShader (software-WebGL) met een versnelde tijd. Geen test op echte GPU's of echte telefoons.
- **Twee SPAD's op 175 routes** (osnabrueck-amersfoort, rotterdam-amsterdam) vallen in de allereerste fysicastap na de warme start: de AI-trein wordt op dat moment al voorbij een rood sein geplaatst. Dat gebeurt ook in 9.6. Het is een plaatsingsartefact van de dienstregelingsgenerator en geen rijfout, en het is niet opgelost.
- **brussel-koeln:** AI-treinen staan lang stil rond de grens. Dat is identiek in 9.6 en niet door 9.6.1 veroorzaakt; niet opgelost.
- **Regen en sneeuw:** getest via de adhesiefactoren in de Node-tests (remweg en advies). Er is geen in-game rit met regen of sneeuw gedaan.

## 9.6 EARLY ACCESS (BEYOND REALITY): wat gedaan is en wat niet
In `main` staat **9.6 Early Access**. De volledige OSM-snelheidsimport is niet afgewacht. Er zit geen publieke volledige ZIP bij.
Getest in de ontwikkel-sandbox (SwiftShader). **Niets** is getest op de productieserver of op echte GPU's of telefoons.
Legende: ✅ af en getest · ◐ deels · ✗ niet gedaan.

| § | Onderdeel | Stand | Toelichting |
|---|---|---|---|
| 3 | Speed Engine 5.1 | ◐ | De OSM-import loopt in GitHub Actions; Overpass is traag. In Early Access zitten alleen de **gevalideerde** imports: 25 routes (`docs/speed/validated-96-ea.json`, script `tools/speed/validate-osm.mjs`). Validatie: snelheidsprofiel 10–320 km/h, 1 uur AI-verkeer zonder SPAD. Berlin–Hannover gaf 3 SPAD's met de nieuwe zones en is teruggezet naar 9.5. Alle andere routes houden hun 9.5-snelheden tot hun import gevalideerd is. De vergelijking 9.4/9.5/9.6 komt pas na een volledige import. |
| 4 | Graphics 6.0 | ◐ | WebGPU met WebGL2-fallback bestond al (9.x) en is in 9.6 in beide getest. **Niet gedaan:** GI, nieuwe reflecties, HDR-pijplijn en texture streaming. Geen nieuwe GPU-metingen. |
| 5 | Landscape 4.0 | ◐ | Zwevende lantaarns opgelost en zwevende bomen gemeten (0). Fiets- en veldwegen verbeterd. **Niet gedaan:** het landschap is verder visueel gelijk aan 9.5 (vlak gras in de polder, weinig variatie). |
| 6–7 | Infrastructuur, doorlopende wereld | ✗ | Geen nieuw werk in 9.6. |
| 8 | Treinen | ◐ | Import-pijplijn (GLB, glTF, OBJ) met LOD's en licentiecontrole. **Geen nieuwe unieke modellen:** de BE-prioriteitslijst en de internationale treinen zijn niet nieuw gemodelleerd, omdat er geen gelicentieerde bronmodellen beschikbaar waren. Een livery telt niet als model. |
| 9 | M7-vlaggenschip | ✅ | PBR-interieur, doorkijkglas, details, beloopbare dekken. Getest in WebGL2 en WebGPU. In WebGPU verschijnt een klein streeppatroon op de stoelen. |
| 10 | Cab 6.0 | ✅/◐ | Klikbare bediening (bestond al), statusscherm in de landstaal, storingsdiagnose, GSM-R. **Niet:** aparte nachtdimming van de instrumenten. |
| 11–16 | Fysica, reizigers, grote stations, Antwerpen-C, Oostende, levende AI | ✗ | Geen nieuw werk in 9.6, behalve de Albula-veiligheidsfix. |
| 17 | Real Sound | ◐ | 10 echte, gelicentieerde opnames in de game. Hoorns, opstarten, compressor, rem-/flenspiepen, wind en tunnel blijven **synthetisch**: er waren alleen SA-bronnen of geen bronnen. Er is niets verzonnen. |
| 18–19 | Weer, openbaar vervoer (Kusttram, bussen, metro Brussel) | ✗ | Geen nieuw werk; de Kusttram uit 9.3 blijft. |
| 20 | Career 2.0 | ✅ | Jobs-app met de echte loopbaan; ritloon op de RailPhone-rekening. |
| 21–22 | Bedrijf, Life sim | ✗ | Niet gedaan. |
| 23 | RailPhone 4.0 | ◐ | Placeholder-app Jobs vervangen; Instellingen toont de echte status. Er zijn geen nieuwe (lege) apps toegevoegd. |
| 24 | Studio 2.0 | ✗ | Niet gedaan. Er is geen bestaand "Studio"-onderdeel; de livery- en speed-editor zijn ongewijzigd. |
| 25 | HUD | ✗ | Ongewijzigd ten opzichte van 9.5. |
| 26 | Prestaties | ◐ | Geen fps-claims; zie PERFORMANCE.md. |
| 27 | Mobiel | ✅ (emulatie) | WebGL2 en WebGPU apart getest, geen echte telefoon. |
| 28–32 | Download Center, Build Factory, website, account, Control Center | ✗ | Geen wijzigingen in 9.6. Er zijn geen fictieve downloadlinks toegevoegd. |
| 33 | Live Europe (Wheaterflow, OVFlow) | ✗ | Wacht op de echte API-documentatie van de eigenaar. Er zijn geen endpoints verzonnen. |
| 34 | Beveiliging | ✅ | Geen geheimen in de repo. Releases en zichtbaarheid niet gewijzigd. Geen publieke volledige ZIP. Winkel en betalingen ongewijzigd (echte verkoop niet geactiveerd). Nieuwe assets: alleen CC0, PD of CC BY 4.0. |
| 35 | QA, 30 scenario's | ◐ | 9 gerichte e2e-reeksen plus 434 eenheidstests; de volledige reeks van 30 scenario's is niet uitgevoerd. |
| 36 | Visueel bewijs | ✅ | Echte renders 9.5 vs 9.6: M7 en Oostende–Brugge (`docs/tests-9.6/`). |

## 9.5 ULTIMATE REALISM & PLATFORM: wat gedaan is en wat niet
Alles is getest in de ontwikkel-sandbox (Linux-container, Chromium met SwiftShader, Docker) en, voor de desktopbuilds, op de echte Windows- en Ubuntu-runners van GitHub. **Niets** is getest op Wheaterflow zelf, op een echte GPU, op een echte telefoon of op macOS.

| § | Onderdeel | Stand | Toelichting |
|---|---|---|---|
| 2 | Speed Engine 5.0 | ✅ | De OSM-`maxspeed`-import draait in GitHub Actions (Overpass is vanuit de ontwikkelomgeving niet bereikbaar). Waar OSM geen snelheid heeft, blijft het een benadering met lage betrouwbaarheid. Er is geen officiële infrastructuurdatabank (RINF) gebruikt. |
| 3 | Network | ❌ niet gedaan | |
| 4 | Treinen | 🟡 gedeeltelijk | Eurostar (Velaro e320) en NS VIRM hebben eigen geometrie. **Niet gedaan:** PBR-materialen, nieuwe LOD's en een glTF-importpipeline voor externe modellen. |
| 5 | Cabine | ❌ niet gedaan | |
| 6 | Passagiers | ❌ niet gedaan | |
| 7 | Stations (Luik-Guillemins, lopen zonder teleport) | ❌ niet gedaan | |
| 8 | Graphics | ❌ niet gedaan | Alleen het textuuronderzoek uit §24. |
| 9 | Geluid | ❌ niet gedaan | Er zijn geen echte opnames met een licentie die commercieel gebruik toestaat, en er is niets verzonnen. Het geluid blijft gesynthetiseerd. Eigen opnames importeren (WAV/FLAC/MP3/M4A, sinds 9.2) werkt wel. |
| 10–14 | Steden, OV, Carrière, Bedrijf, RailPhone 3.0 | ❌ niet gedaan | Wat er al was (9.3) werkt nog. |
| 15 | HUD 5.0 | 🟡 | Routeprofiel 0–20 km, zones met bron en reden. Geen verdere HUD-vernieuwing. |
| 16 | Mobiel | 🟡 alleen emulatie | Bediening en HUD zijn getest in Playwright-emulatie (iPhone 13, Pixel 7, iPad Pro 11). **Geen** echte toestellen, geen Safari/WebKit, geen fps-cijfers. Op telefoons staat het routeprofiel achter ℹ (te weinig ruimte). |
| 17–18 | Download Center + desktop | ✅ Windows/Linux | Geen macOS- of mobiele app (alleen online, zoals gevraagd). Updates zijn een melding met download en installatie, geen stille achtergrondupdate. Er zijn nog **geen installers gepubliceerd**: dat doe jij in het Control Center na een build met je echte server-URL. |
| 19 | Downloadbeveiliging | ✅ server; ⚠️ repository | Server: rechten per bestand, tijdelijke links, Ed25519. **Maar** de publieke repository en 3 publieke releases bevatten de hele game (zie `docs/SECURITY-AUDIT-95.md`). Dat is jouw beslissing; ik heb niets veranderd. Kopiëren is nooit volledig te voorkomen. |
| 20 | Control Center Downloads | ✅ | Bandbreedtelimiet per download in de API. Geen grafieken van het bandbreedteverbruik over tijd. |
| 21 | Build Factory | ✅ | **Geen codesignering** (geen certificaat): Windows toont SmartScreen "Onbekende uitgever". De starttests op de runners gebruiken software-rendering (geen GPU). |
| 22 | Website | 🟡 | De downloadpagina (4 talen) is nieuw; de rest van de website is ongewijzigd. |
| 23 | Store 3.0 | ✅ | Herinneringen en automatisch annuleren draaien elk uur in de API. Nog geen echte SMTP getest, geen facturen. |
| 24 | Prestatieprofielen / textuurlek | 🟡 | Textuurlek: ✅ gevonden en opgelost (twee oorzaken, gemeten vóór/na). Er zijn geen nieuwe prestatieprofielen gemaakt; de bestaande uit 9.4 blijven. Geen fps-claims, geen meting van het GPU-geheugen in bytes. |
| 25 | Capaciteit | ❌ niet gemeten op de echte server | Geen spelerscapaciteit geclaimd. |
| 26 | Studio | ❌ niet gedaan | |
| 27 | Live Europe met Wheaterflow/OVFlow | ❌ niet gedaan | Er is geen documentatie van de endpoints, en die verzin ik niet. Stuur de API-documentatie als je dit wilt. |
| 28 | 28 praktijktests | 🟡 | Zie `TESTS.md` (9.5): de uitgevoerde tests staan er met omgeving (emulatie/SwiftShader of echte runner). Niet alle 28 zijn gedaan. |

## 9.4.1 STORE: wat werkt en wat ontbreekt
- **Geen bankkoppeling.** Betalingen worden handmatig bevestigd na controle van het rekeninguittreksel. Er is geen automatische import (CODA/CAMT.053) en geen betaalprovider.
- **Geen facturen, boekhouding of btw-aangifte.** Er is alleen een CSV-export en een omzetoverzicht van ontvangen bedragen.
- **Geen herinneringen of automatische annulering.** Onbetaalde bestellingen worden niet herinnerd en niet automatisch geannuleerd na de betaaltermijn; annuleren gebeurt met de hand.
- **De checklist is een verklaring van de eigenaar, geen juridische controle.** Verkoopvoorwaarden en privacyverklaring moeten nog door de eigenaar zelf geschreven en gepubliceerd worden; de huidige pagina's gaan niet over verkoop.
- **Mails en interface:**
  - de bevestigingsmail en de pagina "Mijn bestellingen" zijn er in 4 talen;
  - het Control Center is alleen in het Nederlands;
  - de e-mails zijn alleen tekst.
- **Wat getest is:** de bankoverschrijvingsflow in de browser, met een test-IBAN in een tijdelijke databank. Niet getest: een echte overschrijving en echte SMTP (in de tests is het bestandstransport gebruikt).
- **Toegang na een terugbetaling:** een licentie die na terugbetaling is ingetrokken, verdwijnt meteen online. Een offline licentie op een desktop blijft geldig tot de vervaldatum (maximaal `OFFLINE_LICENSE_DAYS`).


## 9.4 ONLINE PLATFORM: wat werkt, wat getest is en wat ontbreekt
Alles is getest in de ontwikkel-sandbox (Linux-container, Docker, Chromium met SwiftShader). Er is **niets** getest op de echte Wheaterflow-server, via de echte Cloudflare Tunnel, met een echte SMTP-server, op een echte GPU of op een echte telefoon.

| # | Onderdeel | Stand | Beperking / reden |
|---|---|---|---|
| F1 | Docker-installatie `/srv/railworld` | ✅ getest in de sandbox: install, update, automatische rollback, back-up en herstel | Niet getest op de echte server naast Wheaterflow/OVFlow/BookNest/CameraFlow. Cloudflare: alleen instructies, de configuratie wordt niet aangeraakt. |
| F2 | Website NL/EN/FR/DE | ✅ | Schermafbeeldingen zijn echte (software-gerenderde) game-beelden. Een domeinnaam is nog niet ingesteld. |
| F3 | Accounts, 2FA, Argon2id, CSRF, limieten | ✅ API-tests en browsertests | E-mail alleen getest in outbox-modus; echte SMTP nog niet (gegevens nodig). |
| F4 | Licenties + offline licenties (Ed25519) | ✅ | **Browsercode is niet volledig te beschermen.** Wie een geldige sessie heeft, kan geladen bestanden bewaren. De server controleert de rechten per bestand, maar kopiëren na het downloaden kan niet worden verhinderd. |
| F5 | Betalingen | ✅ alleen testmodus | Live blijft geblokkeerd. Eerst de commerciële licenties afhandelen: Open-Meteo, iRail en OVapi zijn niet of onzeker (zie `docs/LICENSING-94.md`). |
| F6 | Cross-platform | ⚠ web getest (pc en telefoon-emulatie) | Desktop-EXE/AppImage en app-stores zijn niet gebouwd. De desktop-API (token, offline licentie) is wel getest. |
| F7 | Mobile Edition | ✅ e2e met emulatie (Pixel 7, iPhone-viewport) | **Geen echte toestellen, geen FPS-cijfers.** De kwaliteitsprofielen zijn niet op hardware gemeten. |
| F8 | Asset Streaming 2.0 | ✅ hervatten, SHA-256, stall-detectie, opslaglimiet | Grote pakketten niet onder belasting getest. |
| F9 | Cloud Save | ✅ conflicten, versies en herstelpunten | — |
| F10 | Control Center 2.0 | ✅ zonder Docker-socket | Containerstatus alleen via `monitor.sh` (elke 5 min), geen bediening vanuit het paneel. |
| F11 | Live API Hub | ✅ ongewijzigd, met fallback | **Wheaterflow- en OVFlow-adapters wachten op jouw API-documentatie.** Er zijn geen endpoints verzonnen. |
| F12 | Prestaties | ⚠ alleen een lokale belastingstest | Geen spelercapaciteit geclaimd (`docs/tests-9.4/loadtest.md`). |
| F13 | Beveiliging | ✅ dreigingsmodel, versleutelde back-ups, geteste restore | Geen externe pentest. |
| F15b | Geheugen | ⚠ korte meting | Over één rit van 27,5 km zakken de JS-heap en het aantal geometrieën terug. Het aantal texturen steeg van 181 naar 356 en viel maar deels terug (stadsmateriaal van Brugge was nog geladen). Een langere meting over meerdere steden is nodig om een textuurlek uit te sluiten. Geen meting op een echt toestel. |
| F15 | 9.3-fouten | ✅ opgelost: zwevende bovenleiding, spawn op het spoor, Duitse meldingen in Belgische stations (§20 a/b/c van 9.3), vastlopende downloads | Taalgebieden zijn benaderd met een eenvoudige grens (lengte/breedte plus namenlijsten). Gemeenten met faciliteiten krijgen de taal van hun gebied. |


## 9.3 OPEN WORLD LIFE: wat werkt, wat getest is en wat ontbreekt
| # | Onderdeel (opdrachtsectie) | Stand | Beperking / reden |
|---|---|---|---|
| 1 | Reality World Engine 3.0 | ✅ stadslaag met gevels, ramen met interieurkaart, balkons, straten, voetpaden, fietspaden, meubilair, nachtverlichting | Gebouwvormen en -hoogtes komen uit Overture. Waar de hoogte ontbreekt, wordt die geschat uit het aantal verdiepingen of de gebouwklasse. Gevelstijlen zijn procedureel per regio en geen reconstructie per gebouw. Seizoenen gebruiken het bestaande weer- en seizoenssysteem; er is geen apart bladverlies per boom. |
| 2 | Zes steden met echte geodata | ✅ data voor alle zes (Overture 2026-11-18.0); Oostende is de referentie | **Echt:** gebouwomtrekken, wegenassen en -klassen, eenrichting, bruggen, tramsporen, haltes, banken, lantaarns, zebrapaden, water en POI-categorieën. **Benaderd:** gebouwhoogtes zonder bronwaarde, gevelmateriaal en -kleur, interieurs, straatbreedtes (uit de wegklasse), bomen zonder OSM-punt. Brugge, Gent, Brussel, Antwerpen en Luik gebruiken dezelfde generator; alleen Oostende is visueel tegen beelden vergeleken. |
| 3 | Stations 4.0 | ⚠ **vijf nieuwe modellen:** Oostende (≈ 22 650 driehoeken, verlichte interieurs), Brugge (modernistisch gebouw met glazen hal, ≈ 41 000), Gent-Sint-Pieters (baksteen met klokketoren, ≈ 40 750), Antwerpen-Centraal (koepel en torens, ≈ 46 500) en Brussel-Zuid (kantoorblok met glazen inkomhal, ≈ 53 000) | **Luik-Guillemins is niet opnieuw gemodelleerd**: het behoudt het dakmodel uit 6.0. Alle modellen zijn reconstructies op basis van openbare beelden, zonder bouwtekening; maatvoering en details zijn benaderd. De Overture-omtrek van de echte gebouwen ligt soms 40–100 m naast de spelperrons (die volgen de routegeometrie); de modellen staan bij de spelperrons. Lopen straat → perron → trein werkt zonder teleport (getest in Oostende en Brugge). De stad Brugge heeft geen aparte modellen voor monumenten (Belfort e.d.); dat zijn gewone Overture-gebouwen. Het bouwen van een stadscel kan een korte hapering geven (gemeten in SwiftShader tot ≈ 300 ms per frame). |
| 4 | Player System 3.0 | ✅ lopen, rennen, 1e/3e persoon, zitten, interactie (E), noodknop "Speler herstellen" | Geen kledingwissel of inventaris-UI buiten tickets en aankopen. Springen en bukken zijn niet uitgebreid. |
| 5 | Passenger Experience 4.0 | ⚠ lopen in de rijdende trein, M7 boven- en benedendek (trap gerepareerd), zitten | De interieurs van Desiro, ICE 3, ICE 4, Eurostar en TGV zijn die uit eerdere versies; in 9.3 zijn er geen nieuwe gemaakt. Eurostar gebruikt nog steeds ICE3-geometrie. |
| 6 | Living Population | ✅ voetgangers met uurafhankelijke doelen (station/haltes, winkels, horeca) over echte voetpaden en trottoirs; dichtheid per uur | De routines zijn eenvoudig: één doel per keer, geen dag-tot-dag-identiteit, geen woon-werkrelatie en geen gesprekken. |
| 7 | Road Traffic 3.0 | ✅ verkeer over de echte wegengraaf: kruispunten, eenrichting, volgafstand, bochtsnelheid, stoppen voor de speler; hoogte op wegdek of brugdek | Geen verkeerslichtcyclus aan kruispunten, geen voorrangsregels tussen kruisend verkeer (alleen volgafstand per rijstrook) en geen parkeermanoeuvres. Auto's kunnen elkaar op een kruispunt kruisen zonder elkaar te zien. |
| 8 | Openbaar vervoer | ⚠ Kusttram in Oostende: echte sporen en haltes, meerijden en besturen | Er ontbreekt ±245 m tramspoor in de Overture-data tussen Oostende Station en de Vismijn. De lijnen zijn daarom gesplitst in een westelijk deel (Mariakerke Bad – Oostende Station, 4,8 km) en een oostelijk deel (6,0 km). De frequentie is een **benadering** (geen De Lijn-GTFS beschikbaar) en staat in het spel ook zo aangeduid. **Bussen** zijn generiek, zonder lijnnummer of dienstregeling. Er zijn geen verzonnen lijnen. Andere steden hebben (nog) geen tram of metro. |
| 9 | RailPhone 1.0 | ✅ 12 apps | Jobs is een voorbereiding voor Career 9.4. Berichten zijn spelmeldingen, geen echte communicatie. |
| 10 | Interactieve gebouwen | ✅ winkels (soort uit Overture, openingsuren, assortiment, kopen), hotel, appartement | Alleen de ingang en het winkelmenu; geen volledig beloopbare interieurs voor elk gebouw. Winkelnamen zijn **fictief**; echte merken worden niet gebruikt. |
| 11 | Woning en hotel | ✅ huren, boeken, inchecken, slapen = tijdsprong naar 07:00 | In de Live-modus wordt slapen geweigerd, omdat de echte klok geldt. |
| 12 | Economie | ✅ spelgeld, tickets, aankopen, huur | Geen echte betalingen, gokmechanismen of microtransacties. Prijzen zijn indicatief. |
| 13 | Dynamische gebeurtenissen | ✅ Live, Simulatie en Offline blijven | Geen nieuwe stadsgebeurtenissen (markten, evenementen) in 9.3. |
| 14 | Sound 4.0 | ❌ **geen nieuwe opnames** | Commercieel bruikbare opnames konden niet worden binnengehaald (Wikimedia gaf in 9.2 HTTP 429; Freesound vereist een account en API-sleutel). Er is niets omzeild. Stadsgeluid (verkeer, meeuwen, zee, tram) gebruikt synthetische terugval. Zelf te downloaden (CC0/CC BY): zeegolven, meeuwen, stadsverkeer, tramgeluid (bel, rijgeluid), voetstappen, winkeldeur. Importeren met `tools/assets/import_sounds.py`. |
| 15 | Assetdoelen | ⚠ zie de telling | Niet gehaald als aantallen. Nieuw en uniek in 9.3: vijf stationsmodellen (Oostende, Brugge, Gent-Sint-Pieters, Antwerpen-Centraal, Brussel-Zuid) en de procedurele gevelgenerator. Kleurvarianten en duplicaten zijn niet geteld. |
| 16 | Prestaties | ❌ **niet gemeten op echte hardware** | Alleen SwiftShader (software). Er worden geen FPS-claims gemaakt; zie PERFORMANCE.md. |
| 17 | Savegame | ✅ open-wereldtoestand in de save; oude saves blijven laden | Accounts en commerciële licenties zijn niet geactiveerd, zoals gevraagd. |
| 19 | Commerciële voorbereiding | ⚠ licentieregister per asset (bestaand: `assets/LICENSES.md`, `assets/manifest.json`) + stadsdata | De EXE-, AppImage-, macOS- en mobiele-webvoorbereiding is die uit 9.0/9.1; er zijn geen nieuwe installers gebouwd of getest. |
| 20 | Bekende fouten | ✅ opgelost in 9.4 (zie F15 hierboven) | (a) Bovenleiding: vanaf de passagiersstart in Oostende zie je boven het gras en de stad zwevende, onderbroken draadstukken. Het zijn rijdraden van de route waarvan de sporen daar niet getekend worden; ze zijn aliasing-gevoelig (zeer dun). Exact hetzelfde beeld staat in 9.2 (vergelijking met hetzelfde camerastandpunt). (b) De passagiersstart in Oostende zet de speler naast/op het sporenveld bij het stationsgebouw, net als in 9.2. (c) Niet onderzocht of dit al in 9.2 voorkwam: op het perron van Brugge verscheen voor IC 505 → Eupen een Duitstalige melding 'Fahrkartenkontrolle'. |

## 9.2: wat werkt, wat getest is en wat ontbreekt
| # | Onderdeel | Stand | Beperking / reden |
|---|---|---|---|
| 1 | Fysica 3.0 | ✅ geïmplementeerd en unit-getest | Coëfficiënten (Davis, adhesiefactoren, remopbouw, koppelveren) zijn **schattingen** binnen ordegroottes uit de literatuur; zie `docs/PHYSICS-9.2.md`. Vermogen, massa en vmax komen uit openbare specificaties. Geen gevalideerd model per echt voertuig. |
| 2 | Beveiliging 3.0 | ✅ alle genoemde systemen aanwezig | **Uitgebreid:** PZB, ETCS L2 (DMI), TVM, AWS/TPWS en (sinds het vervolg) TBL1+, ATB-EG (met Vv), KVB en ZUB/Signum; alle met benaderde, niet-officiële parameters. **Vereenvoudigd:** LZB, SCMT, ATC, SHP, LS, EVM, ASFA, ZSI 127. Er is geen echte rijwegtabel per emplacement. Belgische seinen zijn het NMBS-seinbeeld in het algemene blokmodel. |
| 3 | Netwerk 3.0 | ✅ zijsporen, wissels, koppelen, ontkoppelen en kopmaken (`shunt92`); **overloopwissels en tegenspoor** (`xo92`); **kopmaken te voet** (`walk92`) | Alleen zijsporen met een echte OSM-aansluiting zijn berijdbaar (7 van 79 op Oostende–Brussel). Overloopwissels komen uit de spoorweggraaf (4.873 op 173 routes); waar de graaf er geen heeft, zijn er geen. Tegenspoor is vereenvoudigd: max. 40 km/h op bevel, geen banalisatieseinen, traject per overloop vastgelegd. Lopen gaat alleen door rijtuigen met interieur; een locomotief zonder interieur wordt vanaf het laatste rijtuig ingenomen. **Ontbreekt:** omleidingen via andere lijnen en volledige emplacementen met rijwegtabellen. |
| 4 | Ultra-realistische treinen | ❌ **geen nieuwe modellen in 9.2** | Er zijn geen nieuwe, unieke treinmodellen gemaakt. De bestaande catalogus blijft, met dezelfde eerlijkheidsnoten: VIRM gebruikt KISS-rijtuigen en Eurostar gebruikt ICE3-geometrie. Kleurvarianten tellen niet als nieuwe modellen. |
| 5 | Professionele cabine | ✅ koude start, 4 niveaus, DMI en checklist; e2e-scenario `cold` | De meters zitten in de HUD, niet als werkende 3D-knoppen in elke cabine. Vulsnelheden en zelftestduur zijn geschat. |
| 6 | Stations 3.0 | ⚠ bestaande stations, looproutes gecontroleerd | De 6 Belgische stations zijn niet opnieuw gemodelleerd. `tools/stationcheck.mjs` liep voor alle 6 van plein naar elk perron zonder blokkade (Oostende 4/4, Brugge 4/4, Gent-Sint-Pieters 6/6, Brussel-Zuid 12/12, Antwerpen-Centraal 4/4, Luik-Guillemins 4/4). Reizigersstromen zijn zoals in 9.0/9.1. |
| 7 | Geluid 3.0 | ⚠ importprocedure en geluidsrollen klaar, **geen nieuwe opnames** | Wikimedia Commons antwoordde met HTTP 429; dat is niet omzeild. Freesound vereist een account en API-sleutel voor downloads. Het manifest `assets/audio/manifest.json` is leeg en elke rol gebruikt de synthetische terugval. Zie de lijst hieronder. |
| 8 | Live 2.0 | ✅ AI-treinen volgen echte vertragingen, afschaffingen en perronwijzigingen; posities op het spoor met type | Werkt alleen waar de hub realtime-vertrekken heeft (BE via iRail, NL via OVapi). DE is gepland. **OVFlow en Wheaterflow:** adapters klaar, maar zonder endpoints en documentatie van de eigenaar niet getest tegen een echte server. |
| 9 | Gebeurtenissen | ✅ 7 nieuwe soorten, frequentie en zwaarte instelbaar; unit-getest | Een evacuatie is een stilstand met deuren open en een melding; er lopen geen reizigers-NPC's over de baan. |
| 10 | HUD | ✅ nieuwe panelen; responsive gecontroleerd met het e2e-scenario `res` (1920×1080, 1280×720, 390×844) | — |
| 11 | Prestaties | ⚠ meshopt en Draco worden ondersteund; compressietool aanwezig | De game-GLB's zijn **niet** gecomprimeerd: kwantisatie verandert de geometrie licht en "verlaag nooit kwaliteit" heeft voorrang. **De doelen van 60 FPS op een M4 en 30 FPS op oudere laptops zijn niet gemeten**; er is geen echte hardware beschikbaar (SwiftShader). |
| 12 | Assets | ✅ herkomst en checksums via de manifesten | — |

### Geluiden die je zelf moet downloaden
Zoek per rol een opname met licentie **CC0**, **CC BY 3.0/4.0** of eigen opname. Gebruik Freesound met de licentiefilter "Creative Commons 0" of "Attribution", of Wikimedia Commons. Importeer daarna met `python3 tools/assets/import_sounds.py import.json`. De rollen zijn:

- `traction_motor`: tractiemotorgezoem of choppergeluid van een elektrische trein, liefst opgenomen in de cabine;
- `compressor`: hoofdluchtcompressor in bedrijf, als lus;
- `cooling_fans`: koelventilatoren van een locomotief;
- `brake_squeal`: piepende remmen bij lage snelheid;
- `flange_squeal`: flenzengepiep in een krappe boog;
- `wind_train`: windgeruis bij hoge snelheid, in de cabine;
- `rain_roof`: regen op een metalen dak;
- `tunnel_roar`: rijgeluid in een tunnel.

Geen NC- of ND-bestanden. CC BY-SA alleen met `--allow-sa`, en dat wordt afgeraden.


## 9.0: doelen uit de opdracht en de echte stand
| # | Doel | Echte stand | Reden |
|---|---|---|---|
| 1 | WebGPU met WebGL2-terugval | ✅ sinds de WebGPU-update (Three.js r187, automatische terugval) | Getest met SwiftShader (software), niet op echte GPU's; zie "9.0 WebGPU: eerlijke stand". |
| 1 | PBR, schaduwen, AO, bloom, SMAA, mist, HDR-tonemapping | ✅ bestond al (GTAO, ACES) | — |
| 1 | Automatische oogaanpassing | ✅ nieuw in 9.0 | — |
| 1 | Wind in vegetatie | ✅ bomen (stam + bladkaarten) en gras bewegen in de vertexshader; sinds deze update volgt de sterkte het weer (mist ≈ windstil, storm sterk, met vlagen). Eerder stond hier ten onrechte ❌. | — |
| 1 | Plassen en sneeuw op oppervlakken | ✅ bestond al (`src/weather/surfaceFx.js`: plassen op verharding vanaf ±25 % natheid, sneeuwlaag in de kou) | — |
| 1 | Volumetrische wolken/mist, atmosferische scattering, contactschaduwen, 4K/8K-texturen | ⚠ volumetrische wolken, fysieke lucht en hoogtemist ✅ (beide renderers); contactschaduwen en 4K/8K-texturen ❌ | zie "Grafische effecten" |
| 2 | ≥ 25.000 km (doel 50.000) | ✅ **26.151 km** speelbare routegeometrie (som van de routelengtes, incl. ±2 km uitloop per kopstation). 50.000 km is niet gehaald. | Elke route is gegenereerd uit de OSM-spoorgraaf (Overture) en gecontroleerd op omwegen en knikken. |
| 2 | ≥ 150 routes | ✅ **175** speelbare routes (42 uit 8.x, 28 uit 9.0 deel 1, 105 uit 9.0 deel 2). Geen dubbele routes: vervangen of gedropte routes zijn niet meegeteld. | — |
| 2 | ≥ 3.000 stations | ✅ **3.009** unieke stations op speelbare routes (uniek op Wikidata/UIC/naam + land). Bereikbaarheid: zie TESTS.md (`stationcheck --all`). | — |
| 2 | ≥ 15 landen | ✅ **15**: AT BE CH CZ DE DK ES FR GB HU IT LU NL PL SE | Spanje: alleen de normaalspoor-LAV (de graaf onderscheidt Iberisch breedspoor niet; alleen gecontroleerde LAV-trajecten zijn speelbaar). |
| 2 | Pipeline met cache/hervatten/versies/licenties | ⚠ gedeeltelijk | DEM-cache en Overture-importscripts zijn reproduceerbaar; de pakketversie is de SHA-256 over alle bestanden. Er is geen automatische licentiecontrole per bron. |
| 3 | Netwerkengine (wissels, emplacementen, …) | ⚠ | 9.0: 22.795 echte zij- en emplacementsporen (6.076 km) uit OSM naast de routes, met wisselaandrijving waar ze op het hoofdspoor aansluiten. Ze zijn **decor**: treinen rijden er niet over en er is geen rangeerbediening. Wissels hebben liggers, tongen, puntstuk en geleiderails als vereenvoudigde geometrie; de tongen bewegen niet mee met de wisselstand. Sporen die op 4,5 m naast de hoofdsporen liggen worden niet getekend (de route heeft zelf twee sporen). **Stationswissels lopen om**: de tongen draaien in ±3 s naar afbuigend zodra de beveiliging een rijweg naar dat stationsspoor instelt of het spoor bezet is (unit- en e2e-test). |
| 4 | Gevraagde lijnen | ⚠ 133 nieuwe routes in 9.0 | **Niet gemaakt of ingekort (data ontbreekt of is onbetrouwbaar):** Paris–Strasbourg (station ontbreekt in de graaf), Barcelona–Figueres en Córdoba–Málaga (breedspoor niet te onderscheiden), Valladolid–León (breedspoorstations), Zürich/Olten–Luzern (kopstation Luzern onbereikbaar in de graaf), Berlin–Poznań (grensbrug ontbreekt; vervangen door Erkner–Frankfurt (Oder) en Rzepin–Poznań), Ancona (gaten Rimini–Ancona–Pescara), Genova–La Spezia en Civitavecchia–Roma (gaten), Cardiff (gat Newport–Cardiff), Montpellier–Sète (gat). |
| 5 | 100 individueel gebouwde grote stations | ⚠ | 150 stations met eigen parametrische reconstructie; niet maatvast uit bouwtekeningen |
| 6 | Navigatie naar perron, trein, winkel of uitgang; derdepersoonscamera | ✅ perron, winkel, automaat, uitgang ⚠ naar een specifieke trein: via "Naar perron" (perron van de volgende trein) | De avatar is een eenvoudige capsule, geen personagemodel. |
| 7 | 150 unieke treintypes | ✅ met voorbehoud: **196** treinen, **156** verschillende kopvormen. Elke vorm is een parametrische benadering (neus, front, ramen, dakuitrusting), niet maatvast. Zelfde echte type telt één keer. BB 7200 en S-130 zijn ruwe benaderingen. | Treinen dupliceren of hertinten om het doel te halen is uitdrukkelijk niet gedaan. |
| 8 | 60 interactieve cabines | ✅ met voorbehoud: 185 verschillende cabines | Indeling afgeleid uit beveiligingssystemen, bouwjaar, tractie en land; plafondschakelaars bedienbaar. Niet knop-voor-knop nagebouwd. |
| 9 | Interieurs 3.0 (restaurant- en slaaprijtuig) | ⚠ zoals 8.1 | — |
| 10 | Live weer, geografisch, motregen/hagel/rijp | ✅ | Open-Meteo is in de testomgeving **niet bereikbaar**. Getest zijn de offline-terugval en de WMO-mapping, niet een echte API-respons. |
| 11 | Gedocumenteerde fysica, framerate-onafhankelijk | ✅ test toegevoegd | Waarden per treintype zoals in 8.x |
| 12 | Levend Europa (schepen, vliegtuigen, dieren) | ⚠ **binnenvaart ✅** (vrachtschepen op echte OSM-rivieren/-kanalen, alleen waar het water ≥ ±40 m breed is; getest op de Rijn bij Boppard). Vliegtuigen en dieren ❌ | Vliegtuigen: er zitten geen luchthaven- of vliegroutegegevens in het pakket, en verzonnen routes zijn niet toegestaan. Schepen keren aan het einde van een vaarbaan en varen niet onder spoorbruggen door (de corridor heeft geen wateroppervlak). |
| 15 | Gelicentieerde audio-opnames | ❌ | 19 kandidaten met commercieel bruikbare licentie (CC0/PD/CC BY) zijn geselecteerd, maar konden in de ontwikkelomgeving niet worden gedownload (Wikimedia antwoordt met HTTP 429, Freesound is niet bereikbaar). Het geluid blijft synthetisch. |
| 16 | KTX2/Draco/meshopt, workers | ⚠ KTX2 ✅ voor alle gescande PBR-texturen (transcoder in workers); Draco/meshopt ❌ | Streaming, LOD, pooling bestonden al. Procedurele canvastexturen (gevels, treinen) zijn niet gecomprimeerd. |
| 17 | 30/60 FPS op MacBook Air M4 | ❓ **niet gemeten** | Geen M4-hardware beschikbaar. Er is geen claim. Nieuw: ingebouwde **prestatietest** (Instellingen → Prestaties) die je zelf op de MacBook kunt draaien; het JSON-rapport levert de echte cijfers. Zie PERFORMANCE.md. |
| 17 | Safari | ❓ niet getest | Geen macOS/WebKit in de testomgeving. De code gebruikt geen Chromium-only API's, behalve `performance.memory`, dat optioneel is. |
| 18 | Wereldpakketten | ✅ downloadbeheer en offline | "Ultra HD"-textuurpakketten en audiopakketten bestaan niet: er is geen bronmateriaal. |
| 19 | Route-, station- en netwerkeditor, assetmanager | ❌ | Het Control Center toont status. Bewerken kan alleen in `tools/routegen/routes.json`. |
| 20 | Echte GPU-metingen | ❌ | Alle metingen zijn met SwiftShader (software). De FPS-cijfers in de tests zeggen dus niets over echte hardware. |

| 2 | Verbonden Europees net | ⚠ **15 netwerkdelen.** Het hoofdnet telt 139 routes, 17.838 km en 12 landen (AT BE CH CZ DE DK FR HU IT LU NL SE), verbonden via 241 overstapstations. Los: Polen (8 routes; de grensbrug Frankfurt (Oder)–Słubice ontbreekt in de graaf), Spanje (LAV-net), Groot-Brittannië (West Coast en East Coast apart: Euston en King's Cross zijn verschillende kopstations), Parijse kopstations (Est, Lyon, Montparnasse) en enkele Hongaarse lijnen (Keleti/Nyugati). Zie `WORLD_COVERAGE.md`. | Geen verzonnen verbindingen: waar de echte koppellijn niet als route bestaat of de graaf een gat heeft, blijft het deel los. |

## 9.1 Live Europe: eerlijke stand
| Doel | Stand |
|---|---|
| Echt weer | ✅ Open-Meteo via de hub, getest. De gratis API is **niet** voor commercieel gebruik; voor 10.0 is een betaald abonnement nodig (`RW_OPENMETEO_KEY` ontbreekt). WeatherFlow Tempest (publiek weerstation, los van Wheaterflow): voorbereid, **niet getest** (geen token, host niet toegelaten in de ontwikkelomgeving). |
| Echte dienstregelingen en vertragingen | ⚠ België en Nederland realtime, Duitsland alleen gepland (langeafstand), andere landen niet. NMBS-, NS-, DB- en SBB-API's vereisen een sleutel of registratie en zijn niet geïntegreerd. |
| Treinen in de 3D-wereld | De gesimuleerde treinen volgen **niet** de echte treinen. Alleen borden, omroepen, drukte, weer en storingsniveau reageren op live gegevens. |
| Echte voertuigposities | ⚠ Echte GPS alleen voor Nederlandse bus, tram, metro en veer. Treinposities in NL en BE zijn **geschat** (lineair tussen haltecoördinaten uit realtime-tijden, niet over het spoor). In DE alleen **gepland**. Op de kaart zijn de vier soorten duidelijk verschillend getekend. |
| België op de kaart | Alleen treinen uit 6 knooppunten (max. 36 ritten) om de fair-use-grens van iRail te respecteren; de eerste opbouw duurt ±20 s. |
| Reizigersdrukte | Er bestaan geen open realtime-reizigersaantallen. Drukte is **afgeleid** uit het aantal echte vertrekken en de bezettingsgraad van iRail. |
| Omroepen | Gegenereerde Nederlandse tekst met de spraaksynthese van de browser; geen echte stationsomroepen. |
| Docker | ✅ Beide images zijn in de ontwikkelomgeving gebouwd en draaiden `(healthy)`: `hub` (239 MB) en `full` (4,4 GB; spel vanuit de container geladen en gespeeld in Live World). **Niet getest op de HP EliteDesk zelf.** |
| Commerciële rechten | Open-Meteo: betaald. iRail: **onzeker**. OVapi realtime: waarschijnlijk, bevestigen. gtfs.de: CC BY 4.0 (nalezen op de website). Zie `docs/LIVE.md`. |
| OVFlow / Wheaterflow | Eigen projecten van de eigenaar (correctie op 9.1). Configureerbare adapters aanwezig en getest met een nep-API; echte endpoints ontbreken tot de API-documentatie er is (`docs/OWN-APIS.md`). |
| Online webversie, accounts, licenties | Ongewijzigd: voorbereid, niet actief. |

## 9.0 Real World Quality Expansion: eerlijke stand
| Doel | Stand |
|---|---|
| PBR-materialen en KTX2 | ✅ 24 CC0-scansets als KTX2 (UASTC/zstd), terugval naar JPG; getest in WebGL2 en WebGPU (SwiftShader). Winst in videogeheugen (±4×) is berekend uit het formaat, niet op echte hardware gemeten. Op schijf zijn de KTX2-bestanden groter dan de JPG's. |
| Assetpipeline Poly Haven / ambientCG / Freesound | ⚠ Poly Haven ✅ (`fetch_pbr.mjs`, met licentie en SHA-256 in het manifest). ambientCG: script `fetch_ambientcg.mjs` bestaat, maar de downloadserver is in de ontwikkelomgeving geblokkeerd → niet getest met echte downloads. Freesound: ❌ niet bereikbaar; bovendien vereist de API een sleutel en zijn veel geluiden CC BY-NC (niet commercieel). |
| Gedetailleerde architectuur | ❌ niet gedaan in deze update. Gebouwen blijven OSM-contouren met procedurele gevels. Nieuwe metaal- en tegelmaterialen staan klaar, maar zijn nog niet op gebouwen toegepast. |
| Herkenbare stations met voetgangerstunnels, winkels, reizigers | ❌ geen nieuw werk in deze update (de bestaande 9.0-stations met winkels, automaten en reizigers blijven). |
| Treinmodellen, cabines, interieurs | ❌ niet verbeterd in deze update; alleen de voorruit (regen en wissers) is nieuw. |
| Echte treingeluiden | ❌ zie regel 15 hierboven. |
| Levende steden | ⚠ wegverkeer (auto's, bestelwagens, vrachtwagens, bussen) op echte OSM-wegen ✅. Trams ❌ (de wereldpakketten bevatten geen tramsporen; verzonnen tramlijnen zijn niet toegestaan). Voetgangers op straat ❌ (alleen in stations). Voertuigen zijn generieke vormen, zonder verkeerslichten of kruispuntlogica; ze rijden niet door elkaar heen op dezelfde weg, maar kunnen elkaar op kruispunten kruisen. |
| Voorruitregen, wissers, plassen, spatten | ✅ (plassen bestonden al). |
| Hoofdmenu en UI | ✅ nieuw hoofdmenu; de schermen in het spel zelf zijn niet herontworpen. |
| Geheugen en streaming | ⚠ alleen KTX2; geen verdere optimalisatie van de wereldstreaming in deze update. |
| Web/EXE/AppImage/mobiel/accounts/licenties | ⚠ architectuur voorbereid (`src/platform`, `platform/desktop`), Electron-schil getest onder Linux (xvfb). Er is **geen** EXE of AppImage gebouwd, er is geen accountserver en het licentiesysteem staat uit. |
| Grootte 10–15 GB | De speelbare map (zonder ontwikkelcaches) is nu ongeveer 2,3 GB. Er zijn geen bestanden toegevoegd om een grootte te halen. |

## 9.0 Grafische effecten: eerlijke stand
- "Volumetrische mist" is hoogtemist (dichtheid neemt af met de hoogte) plus de bestaande weermist; er is geen volledig volumetrische lichtverstrooiing in de mist. De wolken zijn wel volumetrisch (raymarching).
- Lichtstralen zijn een schermruimte-effect: ze verdwijnen als de zon buiten beeld is, en bij een sterk overstraalde zon (heiige ochtend) zijn ze subtiel.
- Neerslag wordt nog op de CPU bewogen (posities per frame), getekend als GPU-billboards. Spatten op de grond en druppels op de voorruit bestaan sinds de Real World Quality-update.
- Alles getest met software-rendering (SwiftShader) in headless Chromium, apart voor WebGL2 en WebGPU; geen FPS-metingen op echte hardware.

## 9.0 Rij-HUD: eerlijke stand
- In fotomodus is de HUD bewust verborgen.
- Beveiligingslampen tonen alleen de systemen die de route werkelijk gebruikt (bv. ETCS alleen op ETCS-trajecten).
- Getest in headless Chromium (WebGL2, SwiftShader) op vijf resoluties; niet op echte tablets/smartphones of in Safari. De HUD is HTML/CSS en hangt niet af van de renderer, maar een aparte WebGPU-run van `hud90.cjs` is niet gedaan.

## 9.0 WebGPU: eerlijke stand
- Getest met Chromium headless en SwiftShader (software-WebGPU) – alleen functioneel, **niet** voor prestaties. Er zijn **geen FPS-cijfers** van WebGPU of WebGL2 op echte hardware; gebruik de knop *WebGPU vs WebGL2 vergelijken* in Instellingen → Prestaties op je eigen laptop.
- In deze headless omgeving breekt het tonen op een WebGPU-canvas de GPU-instantie af (ook zonder three.js aangetoond). De tests renderen daarom met `?gpuOffscreen` naar een render target. Op echte hardware is dit pad niet nodig en niet actief.
- Alleen in WebGL2: volumetrische wolkenlaag, scherptediepte (fotomodus), automatische belichting, hoogtemist met zonnestrooiing, SMAA. WebGPU toont de wolken uit de hemelshader (dunner) en een iets lichtere horizon.
- Safari: WebGPU vraagt Safari 26 of nieuwer; anders kiest Automatisch WebGL2. WebGPU werkt alleen via `localhost` of https (de meegeleverde server gebruikt localhost).

## 9.0 Next Generation Overhaul: eerlijke stand
* **Volledig werkend en getest (e2e):** pakketscherm zonder verplichte downloads, installatiecontrole (alle 45 modellen, 361 treinmodellen, 120 fototexturen, 175 routes aanwezig), diagnosescherm, terreincorrecties (geel → realistisch, grind in stations). Getest met software-rendering (swiftshader), niet op echte GPU's.
* **Nog niet gedaan:** WebGPU-renderer, nieuwe stationsmodellen voor de zeven Belgische stations (de bestaande reconstructies blijven), verbeterde treinexteriors/-interieurs, voetgangers/verkeer/betreedbare gebouwen buiten stations, smartphone, editors en import (GLB/OBJ/fotogrammetrie). Prestaties op Windows-laptops en MacBook Air M4 zijn niet gemeten: er is geen echte hardware beschikbaar.
* **Grind in de corridor** volgt het sporenplan per station. Waar het OSM-sporenplan onvolledig is, kan er gras tot dicht bij een niet-gemodelleerd spoor lopen.

## 9.0: overige kanttekeningen
* **Dienstregelingen** van de nieuwe routes zijn gegenereerd volgens het patroon van het echte aanbod. Het zijn geen officiële GTFS-dienstregelingen.
* **Osnabrück–Amersfoort.** De echte dienst is de IC Berlijn–Amsterdam (Vectron BR 193 + IC-rijtuigen). Die samenstelling zit niet in de catalogus; de ICE 3M is gebruikt als gemarkeerde vervanging.
* **Karlsruhe–Basel Bad Bf.** Freiburg-Herdern is alleen een routeringspunt en wordt niet als halte getoond.
* **Live weer** is alleen beschikbaar als je de modus "live" kiest. Het is nooit verplicht.
* **Service worker.** Code wordt altijd eerst van het netwerk geladen; de cache is alleen terugval. Uitschakelen kan met `?nosw` in de URL.


## 8.1
* **Safari** is niet getest: er zijn geen macOS, Safari of WebKit beschikbaar in de testomgeving. Getest is alleen Chromium met software-rendering (SwiftShader), zonder echte GPU, M4-Mac of iPhone. Prestaties op die toestellen zijn niet gemeten.
* **Tunnels:** verlichting en overgang zijn gecontroleerd in twee tunnels (Noord-Zuidverbinding met NMBS, Siegburg met ICE). De test bij Anderlecht is niet afgerond. De tunnelbuis is één doorlopend model, zonder echte nissen of variatie in de wandtextuur.
* **Instappen** gebeurt met een korte, vloeiende overgang van 0,5 s van het perron naar het portaal. Er is geen springen of teleport, maar ook geen fysieke tree. De perronspleet wordt dus niet gesimuleerd.
* **Bovendek van dubbeldeksrijtuigen:** de modellen hebben ~1,5 m stahoogte, dus het oog staat daar lager (≈ 1,4 m). Aan de trapgaten staat geen leuning; men kan er niet in vallen, want de vloerrand houdt de speler tegen.
* **Straal in treinen:** 0,22 m in plaats van 0,28 m, zodat smalle gangpaden en toiletdeuren passeerbaar zijn.
* **Navigatie:** een looproute naar het perron van de eerstvolgende trein, of naar perron 1 als er geen trein bekend is. Er is nog geen keuzemenu per perron of trein. NPC-reizigers gebruiken de nieuwe navigatie niet; zij volgen hun eigen knooppuntpaden.
* **Bereikbaarheidsrapport:** controleert het plein, de hal, de onderdoorgang en drie punten per perron. Winkels, toiletten en liftkooien in stations zijn geen apart doel (liften worden wel in de e2e-test gereden).
* **Opname:** er is geen echte video-opname. SwiftShader haalt maar 1–2 fps. Wel meegeleverd: een diashow van de echte screenshots van de reis.


## 8.0
* **Netwerk:** 42 speelbare routes, samen ongeveer 5.034 km. Het doel van 10.000 km en 70 routes is **niet** gehaald: er zijn geen nieuwe routes uit echte data toegevoegd in 8.0. Doorlopende reizen en de nieuwe reisplanner verbinden bestaande routes.
* **Reisplanner:** zoekt alleen over routes die elkaar in een gedeeld station raken (tot 5 delen). Aansluitingen met een te scherpe knik worden afgewezen; dan is er geen reis. Geen dienstregeling-optimalisatie.
* **Krappe bogen** die overblijven zijn echt of komen uit de brondata: Bernina (R ≈ 26 m) en Gouvy – Luik bij Angleur (R ≈ 45 m).
* **Cabines:** 15 handgemaakte indelingen + afgeleide indelingen voor alle andere treinen (185 fysiek verschillend, conservatief gemeten). Varianten zijn benaderingen (consoles, meters, bureau), niet knop-voor-knop nagebouwd. Geen merknamen op panelen.
* **Grand Station:** Antwerpen-Centraal, Frankfurt Hbf, Oostende en Luik-Guillemins hebben een dwarshal + galerij. Bij Luik alleen op Gouvy – Luik, waar Guillemins eindpunt is; op doorgaande routes (Brussel – Keulen) is er geen kopse hal.
* **Grand Station op echte routes:** de routes lopen enkele km door voorbij het kopstation (uitloopspoor). De kopse hal ligt over dat uitloopspoor; het spoor eronder blijft zichtbaar doorlopen.
* **Liften:** één kooi per lift, twee niveaus. NPC-reizigers gebruiken liften en roltrappen niet (zij volgen hun eigen paden).
* **Slapen:** versnelt de tijd tot maximaal ×20 (of hoger als dat al ingesteld was); geen echte tijdsprong over de halte heen.
* **Winkels:** aankopen hebben geen effect op de gameplay (alleen portemonnee en bon). Portemonnee in localStorage.
* **Geluid:** gesynthetiseerd (WebAudio), geen echte opnames.
* **Fotomodus:** scherptediepte gebruikt een eigen, eenvoudiger render-pijplijn (zonder GTAO en bloom) zolang ze aan staat. Hoge resolutie is begrensd door de GPU-textuurlimiet (max. 8192 px). Camerapaden worden niet opgeslagen tussen sessies.
* **Museum:** livrei-voorbeeld gebruikt de 5 voorinstellingen; opslaan gebeurt in de livrei-editor.
* **Opdrachten:** alleen machinistenmodus; geen eigen tijdslimiet.
* **Lokale server:** ongewijzigd t.o.v. 7.x (optioneel, `server/`).

## 7.2 – P3
* **Uitdagingen** zijn uitgetest door een eindrapport te simuleren. Een volledige rit van begin tot eind is niet geautomatiseerd gereden: onder SwiftShader duurt een rit te lang.
* **Scenario-editor**: scenario's beginnen altijd in de machinistenmodus. Er zijn geen eigen storingen of gebeurtenissen op een gekozen tijdstip; alleen storingen aan of uit. Scenario's staan in de browser (localStorage); gebruik export/import om ze te bewaren of te delen.
* **Livrei-editor**:
  - alleen vier kleurvlakken;
  - geen eigen patronen, teksten of afbeeldingen;
  - een trein met eigen livrei ziet er minder gedetailleerd uit dan het GLB-model, omdat GLB-kleuren in de geometrie zitten.
* **Fotofilters** zijn CSS-filters op het canvas en geen nabewerking in de 3D-pijplijn. Een externe schermopname zonder de fotoknop toont het filter ook.
* Er is **geen route- of stationseditor** in de game. Routes worden gemaakt met de bestaande routegenerator (`tools/routegen`).

## 7.1 – P1/P2
* **GLB-treinen:** 31 families zijn GLB; de overige treintypes blijven procedureel. Ook de nieuwe modellen zijn parametrisch (zie 7.0 P1) en gebruiken de lichtere LOD-reeks. Eurostar en Ouigo hergebruiken de vormen van ICE 3 resp. TGV Duplex met eigen maten en kleuren; het zijn geen exacte e320/Euroduplex-modellen.
* **Goederenwagens** (bij BR 185) zijn nog procedureel; alleen de locomotief is GLB.
* **Eigen cabines per nieuwe familie:** niet gemaakt. De nieuwe families gebruiken de bestaande cabine-indeling van hun type.
* **Routes:**
  - Lötschberg is geschrapt: de Lötschberg-basistunnel/bergtunnel ontbreekt in de spoorgraaf, waardoor de route via een omweg van 185 km liep. Vervangen door Basel – Bern en Bern – Interlaken.
  - Bonn Hbf en Strasbourg ontbreken in de OSM-stationslijst; de Linke Rheinstrecke stopt daarom niet in Bonn en de Elzasroute begint in Sélestat.
  - Stationsnamen die in meerdere landen voorkomen (bijv. Münsingen in CH en DE) moeten in de spec met land worden opgegeven; anders kiest de generator het verkeerde station.
  - De Overture-corridors (± 1 GB voor alle routes) worden niet meegeleverd; alleen de afgeleide rasters in `data/world/lc/`.
* **Plassen/sneeuw** zijn een shader-effect (ruismasker), geen echte waterophoping of sneeuwgeometrie; ze volgen het weer maar niet het reliëf. Op treinen en gebouwvoetafdrukken uit OSM komt geen sneeuwlaag.
* **Winkels:** je kunt binnenlopen en met E iets kopen (bestaand winkelmenu); er is geen winkelpersoneel. Stations met een individueel (landmark-)gebouw zonder onderdoorgang hebben geen winkel.
* **Wegverkeer** rijdt alleen op de wegen bij overwegen (bestaand systeem), niet op het volledige OSM-wegennet.
* **Echte geluidsopnames:** niet toegevoegd. Er zijn geen opnames met een geschikte licentie gevonden die we zonder twijfel mogen meeleveren; het geluid blijft synthetisch (Web Audio).
* **WebGPU:** niet gedaan. De render-pijplijn gebruikt WebGL-specifieke onderdelen (EffectComposer, GTAO, SMAA, `onBeforeCompile`-shaders voor weer en kanteling) die in three.js r160 geen WebGPU-tegenhanger hebben. Overstappen vraagt een nieuwere three.js en het herschrijven van alle shader-aanpassingen naar TSL.

## 7.0 – P1 treinen en stations
* **17 GLB-treinfamilies.** De 14 nieuwe zijn **parametrisch**: maten, deuren, ruiten en strepen komen uit de spelgegevens; de neus is een van twee vormtypes (lange hogesnelheidsneus of stompe kop) met parameters per type. Herkenbaar van vorm en kleur, maar minder gedetailleerd dan ICE 3, TGV Duplex en M7 (geen ruitenwissers of veren op LOD0, lampen benaderd). Geen logo's.
* De andere treintypes bleven in 7.0.1 procedureel. (Sinds 7.1 wordt per treintype een model gebouwd, zodat ook families met gedeelde rijtuigcodes, zoals NS VIRM, een GLB hebben.)
* **15 individuele stations.** De 12 nieuwe zijn opgebouwd uit gedeelde bouwstenen (hal, luifels, gebouw met torens/koepel). Herkenbare hoofdkenmerken, niet maatvast; interieurs, perronindeling en sporen blijven die van de route.

## 7.0
De 7.0-opdracht is veel groter dan één sessie. Volgens de opgegeven prioriteiten zijn eerst de P0-punten uitgevoerd: cabine, beweging, camera, bediening, prestaties en diagnose.

**Niet gerealiseerd**, met de huidige stand tussen haakjes:
- betreedbare winkels;
- 40 routes en 5.000 km (nog 22 routes en 2.605 km);
- 80 treintypes (nog 60);
- nieuwe bergspoorlijnen;
- echte geluidsopnames;
- uitgebreid AI-wegverkeer;
- nieuw weer (plassen, sneeuwophoping);
- WebGPU;
- liften, roltrappen en slapen in nachttreinen.

**Treinfysica**: niet herschreven. Tractie en remmen hadden al een geleidelijke opbouw (tractie-tijdconstante, remcilinderdruk).

**Mobiel**: het profiel, de knopgrootte en de smalle lay-out zijn alleen getest met een smalle viewport in Chromium. Op een echte iPhone, iPad of in Safari is niets getest.

**Prestaties**: de dynamische resolutie en de profielen zijn ingebouwd, maar niet gemeten op echte hardware (MacBook Air M4). De testomgeving gebruikt software-rendering. Temperaturen worden niet gemeten, want browsers geven die niet.

**Bewegingsonscherpte**: bestaat niet in de game, dus er is ook geen optie om ze uit te schakelen.

**Taal**: de nieuwe camera-instellingen, de bedieningsbalk en het bedieningsoverzicht zijn alleen in het Nederlands.

---

# Bekende beperkingen – RailWorld Europe 6.0 (eerlijk overzicht)

## 6.0 "Continental Reality"
Wat werkt, staat in `CHANGELOG.md` en `TESTS.md`. Hieronder staat wat **niet** of **slechts gedeeltelijk** gerealiseerd is.

### Continentale wereld
* **Geen vrij doorlopende wereld.** Er zijn 7 vaste, doorlopende reizen tussen routes die al bestonden. Je kunt niet op elk punt van het Europese net afslaan of een eigen reis samenstellen.
* Een reis bestaat alleen waar de spoorweggraaf een overgang zonder sprong, knik of kopmaken toelaat. Geweigerd, met reden in `tools/routegen/journeys.mjs`:
  - Garmisch – Innsbruck – Brenner: kopmaken in Innsbruck;
  - Luxemburg – Troisvierges – Gouvy – Luik: de oude geometrie van de Troisvierges-route sluit niet aan;
  - koppelingen waar de standaardtrein niet op elk segment toegelaten is.
* Spooraansluitingen, seinen, perrons en snelheden op de reizen blijven procedureel of benaderd, zoals op de afzonderlijke routes.

### Treinen, cabines, interieur
* **Drie** treinfamilies hebben een eigen GLB-model (ICE 3, TGV Duplex, NMBS M7, samen 9 modellen). De andere 57 treintypes blijven procedureel.
* De modellen zijn **eigen reconstructies** op basis van publiek bekende maten en vormen (lengte, dubbeldeks, neusvorm). Het zijn geen maatvaste replica's uit fabrieksgegevens.
* **Drie cabines** volgen de voorruit van het model. De andere treinen gebruiken de 5.0-cabine-indelingen. De instrumentindeling is geloofwaardig, maar niet knop-voor-knop nagebouwd.
* Het M7-interieur is getest in conducteursmodus: 96 zitplaatsen, benedendek op 0,78 m, bovendek op 2,63 m. Een eerdere opname toonde de camera op het dak; na de hoogtecorrectie staat hij op beide dekken binnen (`docs/screenshots-6.0/bewijs/m7_interior_*.png`). Dat is visueel gecontroleerd; er is geen geautomatiseerde zichtbaarheidstest. Op het bovendek zijn vanuit dat standpunt geen ramen in de zijwanden zichtbaar.

### Megastations
* Liège-Guillemins, Frankfurt (Main) Hbf en Oostende zijn **geloofwaardige reconstructies** (vorm, materiaal, orde van grootte), **niet** maatvast uit bouwtekeningen.
  - Geografisch geverifieerd: de ligging (OSM-stationspunt op het echte tracé) en of het een kop- of doorgangsstation is. Het aantal perrons en sporen is procedureel bepaald.
  - Gereconstrueerd: gewelfvorm, aantal spanten, gevelindeling en materialen.
* Interieurs van de stationshallen (loketten, winkels) blijven generiek.

### Netwerk
* 22 routes en 2.605 km (het 5.0-doel was ≥ 3.000 km). Frankfurt – Mannheim begint in Frankfurt-Louisa, niet in Frankfurt Hbf: de verbinding in de graaf loopt door de S-Bahn-tunnel.
* Innsbruck – Brenner stopt in Gries am Brenner, vóór de Italiaanse grens (Italië is niet geïmporteerd).

### Toetsenbordbediening
* De labels op de toetsenbalk en in de instellingen zijn **alleen in het Nederlands**. De rest van het spel blijft vijftalig.
* De e2e-test drukt echte toetsen in via Playwright (Chromium, Linux). **Windows en macOS zijn niet op echte toestellen getest.** De ondersteuning steunt op `KeyboardEvent.code` (fysieke toetspositie), dat op beide systemen gelijk is. Met Cmd of Ctrl ingedrukt worden toetsen niet afgevangen.
* In de vrije camera en de fotomodus sturen de toetsen de camera. Rijden kan dan alleen via de klikbare toetsenbalk of een gamepad.

### Prestaties en tests
* Er zijn nog steeds **geen gemeten FPS-cijfers**. De bouwomgeving rendert met SwiftShader (soms minder dan 1 beeld per seconde), dus metingen daar zeggen niets over echte hardware.
* Geen tests op echte GPU's, mobiele toestellen, Safari of Firefox.

---

# Bekende beperkingen – RailWorld Europe 5.0

De 5.0-opdracht ("Next Generation Reality", 48 secties) vraagt veel meer dan in één ontwikkelsessie te bouwen valt. Het werk volgde de opgegeven terugvalprioriteit:

1. een afgewerkte assetpipeline;
2. enkele uitzonderlijk gedetailleerde treinen;
3. unieke cabines;
4. realistische stations;
5. minstens één nieuwe internationale verbinding.

Dit document zegt per onderdeel wat **niet** of **slechts gedeeltelijk** gerealiseerd is. Wat wel werkt (en getest is) staat in `FEATURES.md`, `CHANGELOG.md` en `TESTS.md`. Alle aantallen hieronder zijn geteld in de opgeleverde bestanden.

## Doelen uit de opdracht die niet gehaald zijn

| Gevraagd | Gerealiseerd | Toelichting |
|---|---|---|
| ≥ 100 hoogwaardige assets | **38 assets** | Licenties gecontroleerd. 9 PBR-modellen (Khronos), 29 low-poly modellen (Kenney, kayquer). Poly Haven, ambientCG, Sketchfab, kenney.nl, OpenGameArt en Freesound zijn vanuit de bouwomgeving geblokkeerd. Alleen GitHub-bronnen waren bereikbaar. |
| ≥ 70 treintypes | **60 treintypes** | 53 uit v4 en 7 nieuwe: TGV Duplex, TGV POS, Ouigo, Eurostar e320, HLE18 + M7, Re 460 + IC2000, BB 26000. |
| ≥ 15 unieke premium cabines | **6 cabine-indelingen** | Locomotief, motorwagen, ICE, stoom en twee nieuwe: TGV (TVM 430, KVB, manipulator, GSM-R-console) en NMBS M7 (TBL1+-kastje, DIS, spreeksleutel). Ze krijgen een kleurthema per land. Er zijn géén 15 afzonderlijk gemodelleerde cabines. |
| 15 gedetailleerde echte stations (Frankfurt, Antwerpen-Centraal, Liège-Guillemins, …) | **0 architectonisch nagebouwd** | Stations hebben nu wel een gebouw, een hal met wachtzaal, winkel en lounge, een stationsplein, een parking en branding per land. Het gebouw is echter een generiek blok; de echte architectuur is niet gemodelleerd. |
| ≥ 20 routes, ≥ 3000 km | **19 routes, 2 407,9 km** | v4 had 8 routes en 1 007,8 km. |
| Frankrijk speelbaar met HSL | **ja: Paris Nord – Lille-Europe (222,7 km)** | Zie *Routes* voor de beperkingen. |
| WebGPU | **nee** | Het blijft WebGL2 (three.js r160). |
| Opgenomen geluiden | **nee** | Het geluid blijft gesynthetiseerd (Web Audio); Freesound is geblokkeerd. |
| 3D-showroom, 3D-kaart, smartphone-apps, Control Center 5.0, downloadcentrum | **niet nieuw** | Wat uit v3/v4 bestaat, bleef behouden en is niet uitgebreid. |
| Deursysteem 5.0, levend verkeer 5.0, natuur/weer 5.0, Physics 5.0, nationale seinlogica 5.0 | **niet uitgebreid** | Het bestaande v4-gedrag bleef. Alleen KVB/TVM-weergave is nieuw in de TGV-cabine. |
| 20 voor/na-screenshotparen | **20 paren** | Zie `docs/screenshots-5.0/`. Zie *Tests* voor wat wel en niet vergelijkbaar is. |

## Assets
* **Kwaliteit is gemengd.**
  - Hoog-detail PBR: Lantern, CesiumMan, CesiumMilkTruck, Fox, CarConcept, SheenChair, GlamVelvetSofa, CommercialRefrigerator, DiffuseTransmissionPlant.
  - Bewust low-poly (≤ 1 500 driehoeken): banken, vuilnisbakken, lantaarns, kiosk, koeien, struiken enz. Ze passen bij de bestaande grafiek, maar zijn geen fotorealistische scans.
* **Zware modellen zijn vereenvoudigd.** CarConcept en de koelkast hadden > 200 000 driehoeken. LOD0 is met meshoptimizer teruggebracht tot ~47 000 en ~21 000 driehoeken. Van dichtbij is dat zichtbaar aan afgeronde details.
* **Geen eigen 3D-treinmodellen als GLB.** Treinen blijven procedureel. Er bestaan geen vrij gelicentieerde, herkenbare modellen van ICE, TGV of M7.
* **Branding**: Cesium- en Khronos-logo's staan als "legal mark" in de modellen. Volgens hun metadata zijn ze niet auteursrechtelijk beschermd (zie `assets/LICENSES.md`).
* **Kenney Starter Kits** hebben een **MIT**-licentie (niet CC0). Ze zijn opgenomen met de volledige licentietekst.
* Geen KTX2/Basis: texturen zijn WebP. De GLTFLoader ondersteunt WebP en kwantisatie zonder extra decoders.

## Treinen en cabines
* De nieuwe TGV- en M7-vormen zijn **procedureel benaderd** (neusvorm, kleuren, dubbeldeks). Het zijn geen exacte replica's. Bewegende delen beperken zich tot wat v4 al had: stroomafnemers, deuren, wielen en ruitenwissers.
* De **TVM 430-weergave** volgt de toegestane snelheid van het bestaande beveiligingsmodel. Het is geen volledige TVM-blokcodesimulatie.
* De M7-stuurstand rijdt nu vooraan aan de Oostende-zijde. De HLE18 duwt (push-pull). De rijrichting van echte omlopen is niet gemodelleerd.
* Interieurs per type (dubbeldek, restaurant, nacht, panorama) zijn niet uitgebreid ten opzichte van v4. Alleen de NaN-fout in restaurant- en coupérijtuigen is opgelost.

## Stations
* **Generiek gebouw.** 244 stations op gegenereerde routes (stijl `city` en `town`) hadden in v4 **geen** gebouw. Nu krijgen ze een gebouw, hal, plein en assets. De vorm is generiek (baksteen, rechthoekig).
* **OSM-stationsgebouwen** (`building=train_station`) krijgen voorrang op het generieke gebouw en worden niet meer dubbel getekend.
  - Veel echte stations zijn in OSM niet zo getagd, onder meer Oostende. Daar komt dan het generieke gebouw.
  - Een OSM-voetafdruk die het spoor zelf omsluit (bv. de hal van Paris Nord) wordt niet meer als massief blok over de trein gezet. Die hal ontbreekt dan wel.
* Objecten worden niet boven water of op een talud gezet. Bij Oostende vervalt daardoor de parking: die zou in de haven liggen.

## Routes
* **Paris Nord**: de bovengrondse kopsporen van Gare du Nord ontbreken in de geïmporteerde OSM-graaf (alleen de RER-tunnelsporen zijn aanwezig).
  - De eerste ~1,15 km tot het perron is daarom **procedureel recht doorgetrokken** naar het echte stationspunt. Dat is gemarkeerd in `provenance.runoutProceduralM`.
  - De rest (LGV Nord, TGV Haute-Picardie, Lille-Europe) is echte OSM-geometrie.
* **Geen Parijs–Brussel over HSL 1.** De Belgische HSL 1 is in de geïmporteerde graaf niet verbonden. Brussel is vanuit Lille alleen bereikbaar via **Lille-Flandres** (route Gent–Kortrijk–Lille). Lille-Europe en Lille-Flandres zijn verschillende stations en daarom **geen** overstap in de game.
* **Doorreizen**: de keten Oostende → Brussel-Zuid → Keulen → Frankfurt is aaneengesloten.
  - **Frankfurt → Alpen ontbreekt.** Er is geen route ten zuiden van Frankfurt. München–Garmisch–Innsbruck en de Albulalijn zijn losse routes.
  - Overstappen herlaadt de wereld (laadscherm). Het is geen naadloos streamen over routegrenzen.
* Spoorindeling, seinen, perrons en snelheden blijven procedureel of benaderd (zie `provenance` per route).

## Grafiek en prestaties
* De nieuwe profielen **Batterijbesparing** (FPS-limiet 30), **Zeer laag** (zonder assets) en **Fotorealistisch** (grotere zichtafstand) wijzigen alleen bestaande instellingen. Fotorealisme is **niet** bereikt.
* **Geen gemeten prestatiecijfers.** In de bouwomgeving draait de browser met software-rendering (SwiftShader). FPS-waarden daar zeggen niets over echte hardware en zijn daarom niet vermeld.

## Tests
* De e2e-tests draaien headless met SwiftShader. Op echte GPU's zijn ze niet uitgevoerd.
* Voor/na-paren:
  - De v4-opnames zijn gemaakt met de opgeleverde 4.0-zip, de v5-opnames met deze versie: dezelfde route, trein, startstation, tijd, weer en camera.
  - Sommige verschillen komen door gecorrigeerde gegevens en zijn dus geen grafische verbetering. Voorbeeld: de M7 rijdt nu met de stuurstand vooraan.
  - **Regressie (paar 04, Oostende, zijcamera):** de zijcamera (30 m opzij, ±4,6 m boven de trein) hangt in v5 net boven het nieuwe overkappingsdak van het naburige perron. Het dak verbergt daardoor de trein. In v4 was er geen overkapping. Bij Brussel-Zuid (paar 12) treedt dit niet op.
  - In de achtervolgcamera (paren 17 en 20, Garmisch en København) verbergen de overkappingen van de perrons links en rechts de trein. De daken liggen alleen boven de perrons, maar vanuit 12,6° hoogte vallen ze voor het spoor.
  - Een poging om de camera onder de dakrand te laten zakken, is niet opgenomen: ze werkte in de test niet aantoonbaar. Workaround in het spel: met het muiswiel inzoomen of de camera draaien.

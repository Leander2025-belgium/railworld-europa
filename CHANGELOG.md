# Changelog

## 10.2.0 – Performance & Experience (conceptrelease, branch `performance-experience-102`; niet op `main`)

Gebouwd en gemeten in de ontwikkelcontainer: headless Chromium met **SwiftShader-softwarerendering**, zonder echte GPU, iPhone of Mac.
- **Geen** van de cijfers hieronder is een hardwaremeting. Gemiste doelen staan in `docs/STATUS-10.2.md` en `docs/TESTREPORT-10.2.md`.
- Echte apparaten testen: `docs/TESTVERSIE-10.2.md` (beveiligde testversie, ook naast de productie op een eigen server) en `docs/HARDWARE-TEST-10.2.md`.

**Freeze Prevention en camerawissels**
- Vaste lichtpool: onder WebGPU worden de shaders niet meer herbouwd bij camerawissels.
- Shaders worden voorverwarmd per shader in plaats van per materiaal (116 in plaats van 450 vervangers). Dit gebeurt niet-blokkerend, in tijdsblokjes.
- Waakhond en herbouw na contextverlies; echt apparaatverlies zit in de vriestest.

**Memory Engine 4.0** (`docs/tests-10.2/memory/`)
- Wat op aanvraag geladen of vrijgegeven wordt:
  - fotoscansets laden op aanvraag;
  - OSM-opbouwbuffers worden vrijgegeven;
  - borden op afstand slapen.
- Een GPU-schatting voedt het adaptieve geheugenbudget, ook in Safari/iOS.
- Een geheugenlek is gedicht.
- Gemeten piekgeheugen (PSS, mediaan van 3 runs): −2 % tot −8 %, JS-heap −15 tot −20 %. **Het doel van −25 % is niet gehaald.**

**Instant Loading Engine 2.0** (`docs/tests-10.2/load/RESULTS-2.0.md`)
- Laadketen per fase gemeten.
- Verre steden slapen bij de start.
- Procedurele texturen worden byte-identiek in een Web Worker voorberekend.
- Warme start: een volgende rit in dezelfde sessie hergebruikt de renderer en de shaderprogramma's.
- Koud, gecacht en warm gemeten met 5 herhalingen, 3 scenario's en 2 renderers:
  - spel klaar −21 tot −48 %;
  - speelbaar meestal −2 tot −48 %, maar Oostende mobiel onder WebGPU +1 tot +8 %.
- Warme start tegenover koude start (10.2, tijd tot speelbaar):
  - WebGPU: sneller, 29,9 s tegen 32,1 s en 30,3 s tegen 36,6 s;
  - Oostende mobiel onder WebGL2: sneller, 5,9 s tegen 8,1 s;
  - de twee high-scenario's onder WebGL2: **trager**, 16,9 s tegen 15,2 s en 17,5 s tegen 15,5 s. De oorzaak is niet gevonden.

**Adaptive Graphics en mobiel**
- Zes hoofdprofielen: Ultra Light … Cinematic. De oude profielen blijven bestaan.
- Mobile HD met MSAA.
- **Ultra Mobile**: 60 FPS, met automatische terugval naar stabiele 30 FPS.
- De cabine blijft op telefoon en tablet scherp: de resolutievloer is 0,9.
- Snelle keuze voor beeldkwaliteit en energiebesparing in de mobiele instellingen.
- Vectoriconen in plaats van emoji; PWA.
- Performance Control Center (F7 / Diagnose) met frametijdmeting en wisseltijden.
- Benchmarkpakket in het menu.

**Algemene soepelheid** (`docs/tests-10.2/smooth/RESULTS.md`)
- Meetscript voor RailPhone, instellingen, lopen, regen, sneeuw, nacht, achtergrondtaken, een druk station en instappen.
- Gemeten: FPS, 1%-low, p95/p99 en blokkades van de hoofdthread.

**Testversie**
- `tools/testbuild/serve-test.mjs` (token-cookie, alleen lezen, automatische stop).
- `--bind` voor een privé-adres naast een bestaande productie-installatie.

## 10.1.0 – Connected Realism (uitgebracht 2026-12-29; `main`, tag `v10.1.0`)

Gebouwd en getest in de ontwikkelcontainer (headless Chromium, **SwiftShader-softwarerendering**, geen echte GPU of Mac) en op
GitHub-runners (desktopbuilds). Status per fase, met wat niet gedaan is: `docs/STATUS-10.1.md`. Herstelversies: 10.0.2
(branch `hotfix-10.0.2`, commit d8b451c, conceptrelease `v10.0.2-full-20261228-1807`) en 9.8 (commit 5c76659).

**Hoofdmenu en opstartmotor (kritieke prioriteit)** (`docs/STARTUP-10.1.md`)

Melding: in Safari, met RC2, had het menu knoppen zonder tekst, een lege rode hoofdknop en knoppen die niet reageerden.

Lokaal gereproduceerd in RC2 met WebKit: als één module niet laadt, krijgen 12 van de 20 knoppen geen tekst, geen enkele knop
krijgt een actie en er verschijnt geen melding. Wat in de Safari van de eigenaar de module laat falen, is niet vastgesteld:
er was geen echte Safari beschikbaar.

- Statische teksten voor alle menuknoppen en `data-i18n`-elementen. Een ontbrekende vertaling toont nooit meer de ruwe sleutel.
- Nieuwe opstartmotor, inline en in ES5:
  - laadscherm met echte voortgang;
  - foutmelding met de oorzaak, plus Opnieuw proberen, Noodmodus, Service worker herstellen en Diagnose;
  - automatisch opnieuw proberen bij tijdelijke fouten;
  - controle op import maps.
- Diagnosescherm, ook bereikbaar als de game niet start (`?diag`, Ctrl/Cmd+Shift+D).
- Noodmodus `?safe`: WebGL2, geen showroom en geen service worker.
- Het 3D-showroom is optioneel: een WebGL-fout houdt het menu niet meer tegen.
- Knopacties vangen hun fouten op en tonen een melding.
- Gegevens worden tot 3 keer geladen.
- Cloud Save wordt vóór "menu klaar" binnengehaald. Herladen na een cloud-download gebeurt nu achter het laadscherm.
- Service worker per versie (`sw.js?v=…`, `updateViaCache: 'none'`). De cache gaat veilig van `rw-packs-v1` naar `rw-packs-v2`:
  eerst kopiëren en controleren, dan pas de oude wissen. Saves en instellingen worden niet aangeraakt.
- Nieuwe tests:
  - `tests/boot101.test.mjs`;
  - `tests/e2e/menu101.cjs` (9 scenario's × Chromium/WebKit/Firefox);
  - `tests/e2e/webupdate101.cjs` (update RC2 → 10.1 van een webinstallatie met bestaande browsercaches).

**Fase 1 – Stabiliteit en prestaties**
- WebGPU: bijna zwarte beelden bij een start in een tunnel opgelost. Oorzaak: materialen bemonsterden een vrijgegeven
  omgevingstextuur. Helderheidsverschil WebGPU/WebGL2 verkleind, ook in de profielen Laag en Zeer laag (`tests/stability101.test.mjs`).
  **Correctie eindfase:** de helderheid is *niet* gelijk. In de tunnelmatrix (`docs/tests-10.1/tunnel101/`, SwiftShader) is WebGPU
  bij de start in de tunnel nog 0,3–0,6 keer zo helder als WebGL2 (de WebGL2-beelden bevatten de HUD; zonder HUD in de stabiele toestand ongeveer 0,73). Bij 20:30 met regen en profiel Ultra bleef het beginbeeld
  zelfs zwart (2 van 2 runs, oude code).
- WebGPU: de automatische belichting mat pas na 8–15 s voor het eerst, omdat bij softwarerendering weinig beelden echt getekend worden.
  Nu meet ze bij het eerste beeld (beide renderers; `src/rendering/eyeAdapt.js`, test in `tests/stability101.test.mjs`).
  Gemeten in de tunnel van Bologna (20:30, regen, Ultra, zonder HUD): na 3 s is het beeld 15,7 helder, vroeger 9,0. In de eerste
  ~1,5–2 s blijft het tunnelbeeld donker: de tunnelwanden zijn dan nog niet verlicht. Die oorzaak is **niet gevonden**. Drie
  geteste verklaringen bleken fout: extra opwarmbeelden, `prewarm` en de lichtbundeltextuur.
- **Donkere tunnelbeelden – eindfase, oorzaken gevonden en opgelost** (`tests/e2e/depth101.cjs`, `tests/firstframe101.test.mjs`):
  - *WebGL2, diepte:* de schermvullende pass van post100 schreef diepte 0 in de MSAA-dieptebuffer. Daardoor zagen GTAO
    (omgevingsschaduw) en godrays een lege diepte: GTAO was vlak en godrays werkten niet, in alle post100-profielen.
    Godrays waren al in 10.0.2 getroffen; GTAO sinds commit 3865c90 (hergebruik van de diepte). **De prestatiewinst die
    toen voor dat hergebruik werd gemeld, is gemeten met een niet-werkende GTAO en is dus niet geldig.** Nu wordt de
    scènediepte direct na de scènepass gekopieerd (`renderer.js`, `depthCopy`). depth101: alle afnemers ≈ referentie (0,998).
  - *WebGPU, GTAO:* de MRT-normalen gaven radiale banden (AO-spreiding 54 tegenover 3–7 in WebGL2). GTAO reconstrueert de
    normalen nu uit de diepte (`rendererGPU.js`); de AO is daarmee gelijkmatig.
  - *Eerste zichtbare beeld:* de belichtingsmeter van WebGPU is asynchroon, dus het eerste beeld na het laadscherm werd
    nog met belichting 1,0 getekend (beeld 10,6 tegenover 18,4 daarna). `Game.start()` wacht nu, achter het laadscherm, tot
    de eerste meting en één volledig getekend beeld (`awaitFirstExposure`, maximaal 60 s; alleen als de automatische belichting
    actief is). Gemeten in de tunnel van Bologna (20:30, regen, Ultra, SwiftShader): eerste beeld 18,3, daarna 18,4–18,7.
    Verhouding WebGPU/WebGL2 in de stabiele toestand nu ≈ 0,93 (was ≈ 0,7–0,8).
  - Bisectie van het eerste beeld: textuur, schaduwen, CSM, pixelverhouding, wolken, zichtafstand, lichtvolumes,
    omgevingskaart en shadercompilatie waren **niet** de oorzaak.
- TGV Duplex en andere dubbeldekkers: het benedendek had geen plafond met lichtlijnen (plafondhelderheid 37 → 175–188).
- Geheugen en renderbelasting (`docs/PERFORMANCE-10.1.md`, SwiftShader):
  - schaduwproxy's;
  - CPU-kopieën van statische geometrie en KTX2-mipmaps vrijgegeven na upload;
  - Int8-normalen.
  - WebGL2 High: −16 % tekenaanroepen, −14 % eindgeheugen.
  - Piekgeheugen −5 tot −11 %: het doel van 15 % is **niet** gehaald (reden in het rapport).
- Prestatietest herkent echte GPU, virtuele GPU en softwarerendering. Rapporttool `tools/bench/report101.mjs`; procedure voor
  echte hardware in `docs/HARDWARE-TEST-10.1.md`. Er zijn geen hardwaremetingen: geen echte GPU beschikbaar.
- Centrale versie 10.1.0 in spel, desktop, platformserver, website, handleidingen en release-workflow.

**Fase 3 – Connected Europe** (`docs/CONNECTED-EUROPE-10.1.md`, `docs/NETWORK-101-COVERAGE.md`)
- Kanaaltunnel en High Speed 1: London St Pancras International – Calais-Fréthun – Lille-Europe. Echte Overture-geometrie van
  de tunnelbuizen; 160 km/h in de tunnel.
- Nieuwe routes:
  - Lorraine TGV – Strasbourg (LGV Est);
  - Strasbourg – Kehl – Karlsruhe;
  - Figueres – Barcelona (LAV);
  - Den Haag Centraal – Zoetermeer – Gouda (haltes volgens de NS-dienstregeling, OVapi GTFS CC0).
  - In totaal 185 routes (RC2: 180).
- 15 nieuwe doorgaande reizen (30 in totaal): o.a. München ↔ Budapest (Railjet), London ↔ Paris, London ↔ Brussel, Amsterdam ↔ London, Paris ↔ Strasbourg/Karlsruhe,
  Perpignan → Barcelona, Brussel → Paris via Fretin.
- **Fout gevonden en opgelost (eindfase):** op de zes doorgaande Eurostar-reizen (London ↔ Brussel/Paris/Amsterdam) gold in de
  Kanaaltunnel 300 km/h in plaats van 160 km/h. `composeJourney` nam de vaste limieten van london-lille niet mee. Gevonden met
  de nieuwe speelbaarheidstest `tests/e2e/channel101.cjs`; regressietest in `tests/connected101.test.mjs`.
- **Fout gevonden en opgelost (eindvalidatie, multiplayer):** een speler verstuurde zijn positie alleen bij beweging. Wie later
  klaar was met laden, zag een stilstaande medespeler nooit (`mp97` faalde reproduceerbaar in 10.1, 10.0.2 slaagde). Nu herhaalt
  een stilstaande speler zijn positie elke 2 s (`src/net/mpGame.js`, alleen client). Daarna slaagt `mp97` volledig.
- **Fout gevonden en opgelost (eindvalidatie, macOS-app):** de app meldde zich op macOS als `linux-deb`. Een updatecontrole zou
  daardoor een Linux-pakket aanbieden met `sudo apt install`. Nu `macos-arm64`. De updateserver kent nog geen macOS-pakket:
  op macOS wordt daarom niet automatisch bijgewerkt en meldt "Controleren op updates" (4 talen) dat de nieuwe versie via het
  Download Center komt. Test: `tests/desktop101.test.mjs`.
- Vertrekbord: als er in de komende twee uur niets vertrekt (bijvoorbeeld 's nachts), toont het bord nu een melding in plaats
  van een lege tabel (NL/FR/DE/EN).
- Live Data reproduceerbaar: `tests/e2e/live101fixed.cjs` speelt opgenomen hubantwoorden af met een vaste testklok
  (`tests/fixtures/live101/`), overdag en 's nachts (synthetisch: zonder treinen). Dit komt naast de bestaande test met echte
  livegegevens (`live91.cjs`).
- Alle 15 verplichte stations (St Pancras, Lille Europe, Calais-Fréthun, Brussel-C/Zuid, Paris Nord, Den Haag C, Strasbourg,
  Frankfurt Hbf, Basel SBB, Zürich HB, Milano C, Barcelona Sants, Berlin Hbf, Wien Hbf) liggen op een speelbare route.
- De RailPhone-reisplanner onderscheidt een interne routegrens (doorgaande reis) van een echte overstap.
- Niet opgenomen, met reden: Berlin – Warszawa doorgaand, Paris – Barcelona doorgaand, Strasbourg – Offenburg regionaal.
  Er is geen spoor of dienst verzonnen.

**Fase 2 – Train Experience 7.0** (`docs/TRAINS-10.1.md`, `docs/trains-101-matrix.md`)
- Functiematrix van de 16 prioriteitstreinen (M7, M6, AM08, AM96, HLE18, HLE19, ICE 3, ICE 3neo, ICE 4, ICNG, VIRM, e320, e300,
  TGV Duplex, Railjet, FLIRT): interieur, klassen, toiletten, stoelnummers, stroomafnemers, cabinepanelen.
- Alle 16 hebben nu 1e en 2e klas, toiletten en unieke stoelnummers (`tests/te7_101.test.mjs`). 1e klas en toiletten per rijtuig
  via `interiorPlan` in `data/trains.json` (M6, HLE18/19, VIRM, ICNG, AM08, AM96, FLIRT, TGV Duplex).
- TGV Duplex: echte dubbeldeksindeling met korte portalen (Jakobsdraaistellen), 1e klas 2+1 boven (`dosto1`), 258 zitplaatsen
  (was 115).
- ICE 3 / ICE 3neo: stroomafnemers op de transformatorrijtuigen; ICE 4-cabine met ETCS-, GSM-R- en PZB/LZB-panelen.
- **Fout van vóór 10.1 opgelost:** in de stuurstandrijtuigen van M6 en VIRM kon de cabine niet worden ingenomen (einde gemeten
  tot het rijtuigeinde in plaats van de cabinewand; VIRM-start lag in de cabine). `walk92` slaagt nu voor M6, VIRM, M7, ICNG,
  AM08 en TGV Duplex.
- 15 schermafbeeldingen uit het echte spel (`docs/screenshots-10.1/te7/`).
- **Niet gedaan:** nieuwe Blender-modellen, nieuwe animaties, Sound 4.0 (opnames), stroomafnemers van ICE 4, ICNG, VIRM, AM08,
  AM96, e320/e300 en FLIRT (geen referentie: Wikimedia Commons gaf "429"), stoelindelingen volgens fabrikantplattegrond.
  Een trein met alleen een vernieuwd exterieur geldt niet als afgewerkt.

**Eindfase 10.1 (28–29 december 2026)**
- München – Wien – Budapest als doorgaande Railjet-reis (beide richtingen, 706 km, 94 stations); seamless over Salzburg Hbf en
  Wien Hbf getest in WebGL2 en WebGPU. 30 doorgaande reizen (10.0.2: 15). Geen Nightjet-reis: de echte Nightjet-lijnen zitten
  niet volledig in het netwerk (`docs/NETWORK-10.1.md`).
- Vieruurstests WebGL2 en WebGPU geslaagd: heap −3,3 % / +1,5 % (doel < 5 %), 0 fouten (`docs/PERFORMANCE-10.1.md`).
- Testcorrecties (criteria nooit verlaagd): herstarttest WebGPU nu met `?gpuOffscreen` zoals alle WebGPU-tests;
  `tunnel101` laat de trein echt rijden en eist > 100 m rijden (de trein bleef eerder in de halte staan).
- Update 10.0.2 → 10.1 in de Docker-sandbox via HTTPS/HTTP2 met bestaande profielen, rollback en opnieuw update geslaagd
  (`docs/UPDATE-10.1.md`).
- Status per onderdeel: `docs/STATUS-10.1.md`; testrapport: `docs/TESTREPORT-10.1.md`.

## 10.0.0-rc.2 – Performance & European Expansion (release candidate; branch `next-generation-100`; nog **niet** gemerged, geen productie-update)

Alles is gebouwd en getest in de ontwikkelcontainer (headless Chromium, **SwiftShader-softwarerendering**, geen echte GPU of Mac)
en op GitHub-runners (desktopbuilds). Testverslag: `docs/TESTS-RC2.md`. Status per onderdeel: `docs/STATUS-10.0.md` (deel RC2).
RC1 (`v10.0.0-rc.1-…`, concept) en 9.8 (`main`, `v9.8.0`) blijven ongewijzigd als herstelversies.

**Eindfase RC2 (RC2+ en laatste correcties, 27 december 2026)**
- Meertaligheid: alle 463 kandidaat-teksten beoordeeld; 129 vertaald (FR/DE/EN), 334 gemotiveerde uitzonderingen; de test laat geen ongeklasseerde tekst toe.
- Treinmodellen (Blender): HLE 13, HLE 19, klassieke ICE 3, FLIRT-kop, 4 goederenwagens, I11/Railjet/EU44-rijtuigen; kleurgrenzen AM96/ICNG.
  Eindcontrole van alle 58 herbouwde modellen: 53 726 driehoeken zonder oppervlak verwijderd, beeld identiek (`docs/TRAINS-RC2.md`).
- Stations: zadeldaken stonden 90° gedraaid (dakplaat van 120 m over plein en sporen); opgelost voor Luxembourg, Aachen en 27 andere
  stations. Frankfurt Hbf: grijze wand uit de hal verwijderd. Rotterdam Centraal: puntdak in roestvrij staal. Hamburg, Utrecht,
  Brussel-C, Lille en Rotterdam: eerdere fouten uit de RC2-beelden opgelost (`docs/STATIONS-RC2.md`).
- Internationaal: nieuwe echte route Haute-Picardie – Brussel (190,5 km) en doorgaande reis Paris – Brussel zonder kopmaken.
- Graphics: cascaded shadow maps in WebGPU (Ultra en hoger, schakelaar). Donkere streepjeslijn op de horizon opgelost: dat was de
  rijdraad als 1-pixellijn, die nu verder dan 600 m niet meer getekend wordt (beide renderers).
- Bekende beperkingen en de lijst voor 10.1: `docs/STATUS-10.0.md` en `docs/ROADMAP-10.1.md`.

**Memory Engine 2.0** (`docs/MEMORY-RC2.md`)
- Steden slapen buiten een afstand per geheugenprofiel; hoogtecache begrensd; geheugenbewaking met drukniveaus.
- Geheugenprofielen 4/8/16/32/64 GB en Automatisch; diagnose in Instellingen → Geheugen.
- JS-heap, GPU-objecten (aantallen) en procesgeheugen (alleen desktopapp) apart gemeten; niets geschat.
- Gemeten (seamcross100, SwiftShader): WebGL2 piek −43 %, gemiddeld −38 %; WebGPU piek −35 %, gemiddeld −34 % t.o.v. RC1.

**Language Engine 3.0**
- Eén centraal vertaalsysteem; NL/FR/DE/EN in game, website, installers en desktopapp.
- Taal wisselen zonder herstart; datum-, getal- en bedragnotatie per taal (Intl).
- Automatische controle op ontbrekende sleutels en hardgecodeerde teksten (`tools/i18n/check.mjs`, in de tests).

**Seamless World 3.0** (`docs/SEAMLESS-RC2.md`)
- Getest met echte treinen over 6 routegrenzen (zelfde treinobject, geen laadscherm, geen sprong, geen noodrem).
- Grenzen liggen in grote stations met 60 km/h; hoge snelheid getest met vrije camera (300 km/h) en de duurrit (284 km/h).

**European Network 3.0** (`docs/NETWORK-RC2.md`)
- Nieuwe echte routes: Arnhem–Duisburg, Berlin–Dresden, Gotthard-basislijn tot Milano, Lyon–Montpellier (179 routes).
- Doorgaande reizen als één trein: o.a. Amsterdam–Köln, Berlin–Praha, Paris–Montpellier, München–Wien.
- Niet gebouwd (geen data of geen echte verbinding in het extract): Kanaaltunnel, Figueres–Barcelona, Oderbrug; gedocumenteerd.

**Train Experience 6.0** (`docs/TRAINS-RC2.md`)
- GLB-validatie van alle 363 modellen: 0 fouten, 3 LOD's per rijtuig. Geen goede modellen opnieuw gebouwd.

**Desktop Engine 2.0**
- Windows EXE (NSIS), Linux AppImage/DEB en macOS Apple Silicon (DMG/ZIP, niet ondertekend) via de Build Factory.
- Gebruikersgegevens blijven behouden bij update, herinstallatie en verwijderen (getest op de runners).

**Graphics Engine 6.0** (`docs/GRAPHICS-RC2.md`)
- Temporele anti-aliasing: WebGL2 eigen TAA-pass, WebGPU three.js TRAANode; aan vanaf profiel High, schakelaar in de instellingen.
- +2 draw calls door TAA; de −42 % t.o.v. 9.8 blijft. Geen cascaded shadow maps (niet gebouwd, gedocumenteerd).

**Station Experience 6.0** (`docs/STATIONS-RC2.md`)
- 24 stations met betreedbare hal uit een gedeelde module + 3 met bestaande eigen landmark; 3 niet mogelijk (geen route).
- Sporen echt (OSM), gebouwen en hallen geschat — per station gedocumenteerd.

**Overig**
- Windows-checkout: Commons-bestandsnaam die op een punt eindigde, hernoemd; test op Windows-ongeldige bestandsnamen.
- Profiel "Battery Saver" vertaald in FR/DE/NL.

## 10.0.0-rc.1 – NEXT GENERATION (release candidate; branch `next-generation-100`; nog **niet** gemerged, geen productie-update)

Alles hieronder is gebouwd en in de ontwikkelcontainer getest (headless Chromium, **SwiftShader-softwarerendering**, geen
echte GPU of Mac). Details, metingen en eerlijke beperkingen per onderdeel staan in `docs/*-10.0.md`. Testverslag:
`docs/tests-10.0/TESTREPORT-10.0.md`.

**Rendering** (`docs/RENDERING-10.0.md`)
- Natte reflecties (SSR) en bewegingsonscherpte, in WebGL2 en WebGPU.
- Fysisch treinglas (IOR 1,52 + clearcoat).
- Regendruppelrimpels in plassen en opspattend water bij de wielen.
- Volumetrische lichtkegels van straatlantaarns.
- Nachthemel: de maan met echte positie en fase, sterren en Melkweg volgens de sterrentijd.
- Betere schaduwen zonder extra draw calls.
- Variabele mist en lichtbalans.
- WebGPU-nachtpariteit.

**Performance** (`docs/PERFORMANCE-10.0.md`)
- Zware stationsscène (deterministische benchmark): ruim 40 % minder draw calls en ongeveer 55 % minder driehoeken dan
  9.8. De eis was minstens 30 %. Meetwaarden staan in het verslag.
- Boom-LOD op camera-afstand.
- Stationsbatching.
- Culling van het wegverkeer.

**Seamless World** (`docs/SEAMLESS-10.0.md`)
- Bij een doorgaande dienst wordt het volgende deel op de achtergrond opgebouwd. De wissel gebeurt zonder laadscherm.
- Er is één gedeelde renderer.
- Routegrenzen binnen een samengesteld tracé zijn op volle snelheid getest.

**Train Experience 5.0** (`docs/TRAINS-10.0.md`)
- Blender-pijplijn met LOD0/1/2 en manifest met SHA-256.
- Nieuwe of vernieuwde modellen:
  - Eurostar e320, HLE 18, Taurus-familie;
  - AM96, AM80, ICNG, VIRM, ICE T, ICE 4, TGV Duplex, M6;
  - Vectron.
- Referentiefoto's van Commons. Hun licentie is gecontroleerd en ze zitten niet in de ZIP.
- Interieurkit met stoelen per klasse, bagagerekken en lichtlijnen.
- Reizigers met gezicht, handen en bagage.
- Cabinekit met machinistenstoel, plafondpaneel en daglicht.

**Sound Engine 3.0**
- Eigen omvormerklank per treintype, deurwaarschuwing per vervoerder en hoorn per land.
- Dit zijn modelparameters, geen opnames.

**Premium Belgium / Station Experience 5.0** (`docs/PREMIUM-BELGIUM-10.0.md`)
- Betreedbare stationshallen in Gent-Sint-Pieters, Brussel-Zuid en Brugge. Elke hal heeft:
  - kolommen, daglichtkap, glasgevels en schuifdeuren;
  - roltrap, lift en café.
- Dynamische stationsverlichting.
- Eigen stationsgeluid.
- Personeel en openingsuren. De openingsuren zijn geschat.
- Premium Oostende:
  - betreedbare hal in het historische gebouw;
  - busstation, taxi, fietsen, plein en haven;
  - Kusttramhalte;
  - deur-tot-trein-planner.
- Belgian Railway 5.0 op Oostende–Brussel:
  - echte 3e en 4e sporen uit OSM;
  - geluidsschermen;
  - echte haltes: Maria-Aalter, Hansbeke, Landegem en Drongen.

**Passenger Experience 3.0**
- Rijtuig- en zitplaatskeuze volgens de echte samenstelling.
- Reservering alleen voor producten die in werkelijkheid reserveren.
- Begeleiding in de trein.
- Reizigers gaan zitten zodra er na het uitstappen plaatsen vrijkomen.

**Europese dienstregelingen offline** (`docs/TIMETABLES-RAILPHONE-10.0.md`)
- Echte dienstregelingen:
  - DE: gtfs.de, 45 routes;
  - BE: iRail, 16 routes plus de Belgische kant van grensroutes;
  - NL: OVapi.
- De importeur koppelt stations via meerdere ouderhaltes en op naam.
- Treinen die de route verlaten, eindigen daar. Ze rijden niet als spooktrein door.
- Bij een onvolledige fernverkehrfeed blijven de gegenereerde ICE/IC-lijnen staan. Ze zijn gemarkeerd als gegenereerd.
- Heropbouwen: `tools/import/import_all100.sh`.

**RailPhone 3.0: reisplanner voor heel Europa (offline)**
- Connection Scan over alle 175 routes.
- Overstappen tussen routes, met minimaal 4 minuten overstaptijd.
- Wandelverbindingen tussen nabije stations.
- Opties met minder overstappen.
- Bronvermelding in de app.
- Amsterdam–München loopt over de bestaande speelbare lijnen, via Brussel en Köln.
- Dezelfde trein die over een routegrens doorrijdt, telt niet als overstap.

**Treindienstleiding – stabiliteit**
- Drie impasses opgelost. Ze kwamen aan het licht door de echte dienstregelingen:
  - doorrijdende trein met een uitrijweg vóór het inrijsein;
  - inhaalwacht terwijl de snelle trein zelf vaststaat;
  - trein die in de wisselzone verschijnt.
- Lange reizen van 4 uur: 0 roodseinpassages en 0 lange blokkades.
- Foute UIC-codes in 6 routebestanden geven geen onmogelijke overstappen meer (overstapgroepen liggen < 3 km uit elkaar).
- Vier extra oorzaken van lange blokkades (QA RC, 175 routes):
  - Brussel-Zuid: de langst wachtende trein vertrekt nu eerst wanneer meerdere treinen tegelijk aan hun uitrijsein staan. Vroeger werd één trein 7 keer na elkaar overgeslagen.
  - Inhalen (Fulda–Hannover): een trage trein wacht alleen als de snelle trein binnen 8 minuten aankomt. De berekening telt nu ook de geplande haltes van de snelle trein mee. Vroeger wachtte de trage trein tot 15 minuten op een ICE die nog 12 minuten in Göttingen stond.
  - Seinplaatsing: het inrijsein ligt nooit meer vóór het uitrijsein van het vorige station (Magdeburg-Buckau ↔ Hbf, + 1 route). Zo'n bloksectie met negatieve lengte gaf een wederzijdse blokkade.
  - AI-machinist op steile afdalingen: hij plant met het werkelijke maximum van de bedrijfsrem (luchtrem + elektrische rem − helling), en de oude ondergrenzen gelden alleen nog als de trein die ook echt haalt. Volstaat de volle bedrijfsrem gemeten niet om vóór een stoppunt (< 300 m) te stoppen, dan gebruikt de AI de noodrem. Aanleiding: een goederentrein van 689 t op 3,5 % bij Ronco Scrivia (Milano–Genova) kroop door rood, omdat de elektrische rem bij lage snelheid wegviel en de G-luchtrem traag opbouwde. Andere treinen rijden ongewijzigd: Brussel–Keulen gaf een identieke simulatie.
  - Bernina: de Bernina Express rijdt met ABe 8/12 Allegra in plaats van Ge 4/4 III + panoramarijtuigen. De Ge 4/4 III rijdt niet op de Berninalijn (7 %, 1000 V DC) en bleef in het spel op de helling staan.
- Lokale treinen: 367 S-Bahn-, RE-, RB- en Sprinterlijnen in 36 dienstregelingen hadden hogesnelheidsmaterieel gekregen door een terugval in de import. Ze krijgen nu passend regionaal materieel per land (`tools/import/local_stock100.py`, ook in `gtfs_import.py`).
- Adhesie: 16 treinvarianten van 9.0 hadden een verkeerd berekende adhesieverhouding (trekkracht / gewicht in plaats van het aandeel gewicht op aangedreven assen). Ze stonden daardoor stil op hellingen. Nu erven ze de waarde van hun basistype (`tools/trains90.mjs`).

**Verkeersleiding** (`src/traffic/control100.js`)
- Aansluitingen bewaken: een trein wacht op een vertraagde aanvoertrein, tot 3, 5 of 10 minuten (de laatste trein van de dag).
- Vertragingsbeheer: een trein die zwaar vertraagd is, keert eerder om.
- Meldingen in het spel en in het dispatcherscherm.

**Overig**
- NS ICNG: het rijtuigmodel had geen LOD0-carrosserie, omdat overlappende ramen de Blender-boolean braken. Het model is opnieuw gebouwd. De bouwstraat kort overlappende ramen nu in en valt veilig terug. Er is een regressietest bij gekomen (`tests/glbbody100.test.mjs`).
- HUD: de klimaatchip verschijnt alleen bij mist, met de klimaatregeling uit, of op expertniveau. Zo past de HUD weer op 1024×600.
- Tests: cj971, seamless100 en mem971 starten de echte ICE uit de gtfs.de-dienstregeling via `tests/e2e/realice100.cjs`. Op de dienstdag rijden de ICE's naar München via Köln Messe/Deutz, dus ze komen pas bij Siegburg/Bonn op de route. sound98 meet langer, omdat de trein in de dichtere echte dienstregeling langer aan het uitrijsein wacht. Geen enkel criterium is versoepeld.
- Wind in de treinfysica.
- Cabineklimaat en aanslag op de voorruit.
- HUD-niveaus.
- Wegverkeer staat naast de weg en zweeft niet meer.
- Versie: `10.0.0-rc.1`.

**Na de RC1-build (in de branch, niet in het RC1-ZIP van 2026-12-26; het spel zelf is ongewijzigd)**
- Installatiescripts voor macOS, Windows en Linux in `tools/release/`. Ze voegen de ZIP-delen samen, controleren de SHA-256,
  pakken uit en controleren elk bestand tegen het manifest. Ze zijn getest op de echte releasedelen, onder Linux met sh en
  met PowerShell 7. De release-workflow voegt ze voortaan als losse bestanden toe.
- `INSTALL.md` (alle systemen) is nieuw. `INSTALL-macOS.md` was nog voor 9.1 geschreven en is herschreven voor 10.0.0-rc.1.
- Nieuwe testprocedure voor de eigenaar: `docs/TESTPROCEDURE-10.0.md`.
- Nieuwe implementatiestatus (volledig, gedeeltelijk of ontbrekend): `docs/STATUS-10.0.md`.
- Versienummers gecorrigeerd. Het spel toonde al overal 10.0.0-rc.1: tabblad, hoofdmenu, laadscherm.
  - Diagnoserapport (F4): `9.6` → actuele versie.
  - Banner van de lokale server: `9.3` → actuele versie.
  - Websitevoet: `v9.7` → actuele versie, plus de changelogpagina.
  - Kopjes van README, LIMITATIONS, PERFORMANCE, SECURITY en WORLD_COVERAGE: oude versies → actuele versie.
  - De downloadlink in de README verwees naar een niet-bestaand 9.4-bestand en is vervangen.
  - `WORLD_COVERAGE.md` is opnieuw gemeten: 3 014 stations, 196 treintypes en 17 netwerkdelen (het oude bestand was verouderd).
- De multiplayerserver houdt bewust zijn protocolversie `9.7.0-alpha`: het protocol is sinds 9.7 ongewijzigd.

**Bekende beperkingen** (zie de documenten)
- Geen hardwaremetingen: MacBook Air en HP ProBook zijn niet getest, en FPS onder SwiftShader is niet representatief.
- Een wereldwissel terwijl de trein rijdt (zonder halte) is nog niet gebouwd.
- Stoelnummers zijn niet zichtbaar op de 3D-stoelen. Er is geen sectoraanduiding op het perron.
- Op de parallelle sporen L50A staan geen seinen.
- Beweegbare bruggen in Oostende zijn niet geanimeerd.
- De gratis gtfs.de-feed is onvolledig. De licenties van iRail en gtfs.de moeten vóór de commerciële verkoop schriftelijk
  bevestigd worden. Betalingen blijven uit.

## 9.8 – REALISM & IMMERSION (met toestemming van de eigenaar naar `main` gemerged op 2026-12-22, tag `v9.8.0`; geen productie-update, volledige ZIP alleen als concept-release)

### Uitlevering
- **Routegegevens-update zonder volledige release** (`tools/routedata/routedata.mjs`, workflow "Routegegevens: pakket",
  `deploy/scripts/route-data-update.sh`): later geïmporteerde OSM-routes worden als klein, met SHA-256 gecontroleerd pakket
  geïnstalleerd, op de server als nieuwe, terugdraaibare release. Alleen routebestanden en het pakketmanifest zijn toegestaan.
  Database, sleutels en saves worden niet aangeraakt. Uitleg: `docs/UPDATE-98.md` §5.
- Workflow "Release: full ZIP": te bouwen vanaf een tag of commit (`ref`) en standaard als **concept** (draft), dus niet openbaar.
- De OSM-importworkflow draait nooit meer op `main`.
- 9.7.1 blijft als volledige herstelversie beschikbaar: tag `v9.7.1` en branch `continuous-journey-971`.
Testresultaten en beelden: `docs/tests-9.8/` en `TESTS.md`. Alles hieronder is gebouwd en getest. Waar iets een model of een
benadering is (en geen meting of opname), staat dat er uitdrukkelijk bij.

**Sound Engine 2.0** (`src/audio/soundEngine2.js`, `acoustics.js`, `samples.js`)
- Geluid per aandrijving en treintype:
  - tractiemotor/omvormer (IGBT, GTO, gelijkstroom, diesel, stoom);
  - compressor (zuiger, schroef);
  - ventilatoren, remmen en deuren.
- De toonhoogtes zijn een model op basis van het aandrijvingstype, geen opname per treintype.
- Spoorgeluid uit echte routegegevens:
  - puntstukken van echte wissels: overloopwissels, zijspooraansluitingen en (nieuw) OSM-wissels in het hoofdspoor;
  - geïsoleerde lassen bij seinen;
  - voegen alleen op lijnen tot 80 km/u (aanname: langgelaste spoorstaven daarboven);
  - bruggen.
- Doppler voor AI-treinen, berekend uit de verandering van de afstand.
- Akoestiek in tunnel, station, cabine en rijtuig (convolutie). Regen, wind en onweer.
- Audiostreaming: opnames worden geladen wanneer ze nodig zijn en vrijgegeven na 90 s zonder gebruik.
- Opnames:
  - 8 nieuwe opnames van Wikimedia Commons (18 in totaal), allemaal CC0, PD of CC BY; geen share-alike.
  - `tools/audio/verify_licenses.py` controleert automatisch licentie, auteur en SHA-256. De workflow `audio-license-verify.yml` controleert ook online.
  - Laatste run op de branch: geslaagd, 18 opnames, 0 problemen.
- Fragmentkeuze: de gebruikte fragmenten zijn gekozen op signaalanalyse, niet door te luisteren.

**Passenger Engine 3.0** (`src/passengers/demand.js`, `doorFlow.js`, `ledger.js`, `crowd.js`, `people.js`)
- Vraagmodel per uur, dagtype (werkdag/weekend), stationsgewicht, soort dienst en spitsrichting.
- Halteertijd per deur volgens het deurstroommodel:
  - eerst uitstappen, dan instappen;
  - deurbreedte, treden, bagage en drukte;
  - wachtrijen en instaptempo per deur.
- Minimale overstaptijd: 60 s op hetzelfde perron, tot 360 s in een hoofdstation.
- Stationsdrukte volgt het uurprofiel. Verre stations worden minder vaak bijgewerkt.
- Animatie-LOD voor mensen. Gemeten in Node (CPU, 900 personen): 2,30 → 0,60 ms per frame.
- Het vraagmodel is een model; de parameters zijn niet uit tellingen van vervoerders geijkt.

**Station Experience 2.0** (`src/stations/experience98.js`)
- Werkende stationsklokken:
  - nevenklok met verspringende minuutwijzer;
  - Zwitserse stop-to-go-secondewijzer (58,5 s);
  - ook op de stationsgebouwen (7.0).
- Vertrekborden tonen de verwachte tijd. Die is gesynchroniseerd met het verkeer: nooit vóór nu en niet vóór het einde van de halte.
- Automatische omroep in de lokale taal (BE: NL/FR/DE per gewest):
  - binnenrijdende trein, vertrek en vertraging;
  - afgeschafte trein en perronwijziging;
  - doorrijdende trein, met het spoor erbij.

**Railway Physics 3.0** (`src/physics/physics98.js`, `trainPhysics.js`)
- Wielslip als kruipmodel in plaats van aan/uit:
  - antislipregeling;
  - koppelval bij serieschakelingsmotoren;
  - herstel.
- Adhesiebenutting per aandrijfgeneratie (IGBT 0,99 … stoom 0,85).
- Adhesiegewicht: bij locgetrokken treinen het locgewicht; bij treinstellen volgt het de bezetting.
- Remleiding met voortplantingstijd: ep 0,15 s; anders 200/250 m/s.
- Trekkracht valt af boven vmax.
- Alle beveiligingssystemen (TBL1+, ETCS, PZB, …) ongewijzigd en getest.

**Weather 3.0** (`src/weather/weather.js`, `src/trains/windshield.js`)
- Spoorstaaftoestand:
  - een vuilfilm bouwt op in droge periodes; de eerste regen is extra glad;
  - ijzel bij ≤ 0 °C en natheid.
- Wheaterflow-velden via de Live Hub: neerslag, zicht, sneeuwhoogte en temperatuur.
- Druppels op de voorruit vloeien samen; de wisser laat een natte boog achter.
- Bestaand en behouden: sneeuwbedekking en mist/zicht.

**Infrastructure 3.0** (`tools/osm/trackside98.mjs`, `routeCore.js`, `infra.js`, `trackMesh.js`)
- Echte OSM-gegevens (ODbL), opgehaald via Overpass op een GitHub-runner (workflow `osm-trackside-import.yml`); de ontwikkelcontainer kan Overpass niet bereiken.
- Kilometerpalen (`railway=milestone`, `railway:position`) tonen de echte lijnkilometrering op hun echte plaats en spoorzijde.
  - Parallelle lijnen met een eigen nummering worden in ketens gescheiden.
  - Routes zonder (genoeg) OSM-palen houden de berekende paaltjes.
- Wissels (`railway=switch`):
  - type: gewoon, Engels wissel, driewegwissel, …;
  - elektrische aandrijving of handwisselbok;
  - puntstukgeluid in het hoofdspoor.
- Dekking: zie `docs/infra/osm-trackside-report.json`.

**Dynamic Events** (`src/traffic/dynamic98.js`, `events.js`)
- Opvolgvertraging: een trein die voor rood wacht, krijgt een oorzaak, met de grondoorzaak doorgegeven langs de keten (defect, halte, sein).
- Nieuw: drukte-piek in een station. Meer instappers betekent via het deurstroommodel een langere halteertijd.
- Elke soort gebeurtenis is afzonderlijk uit te schakelen in de instellingen. De globale schakelaar en frequentie blijven.

**Performance 4.0** (`src/core/perf98.js`, `main.js`, `settings.js`)
- Automatisch beginprofiel uit wat de browser meldt: GPU-naam, geheugen, kernen, schermresolutie, mobiel, databesparing.
  - Dit is een startpunt, geen meting.
  - De bestaande dynamische resolutie en kwaliteitstrappen sturen daarna bij op gemeten frametijden.
- Geheugenbewaking:
  - houdt JS-heap (alleen Chromium meldt die) en GPU-objecten tegen een budget;
  - eerst worden ongebruikte opnames vrijgegeven, daarna gaat de kwaliteit één trap omlaag (afkoeltijd 30 s).
- Behouden: WebGPU en WebGL2, dynamische LOD, audiostreaming, animatie-LOD voor reizigers, smartphoneprofielen.

**Graphics 9.8 – zichtbare kwaliteitsfase** (vergelijkingsrapport: `docs/visual-9.8/`)
Vijf gebieden, allemaal eigen werk; geen nieuwe externe assets of bibliotheken. Getest in WebGL2 en WebGPU (SwiftShader).
- **Treinmodellen in Blender** (`tools/blender/spec98.mjs`, `train98.py`, `build98.mjs`; Blender 4.0, headless):
  - NMBS M7 (stuurstand en rijtuig), NMBS AM08 Desiro (beide eindrijtuigen) en DB ICE 3neo (eind-, midden- en bistrorijtuig).
    De ICE 3neo (`ice408`) had tot nu toe geen GLB-model en werd procedureel opgebouwd; nu heeft hij een eigen model.
  - Maten en indeling (deuren, ramen, draaistellen, lichten, cabine-oog) komen uit de bestaande treingegevens;
    Blender bouwt daarop de vorm: geloft koetsprofiel met neus per type, echte raamopeningen (boolean) met kozijnen en
    verzonken glas, deurkaders en treeplanken, dakuitrusting (airco, pantograafplatform met isolatoren), onderbakken met
    roosters, kabelgoten, balgen, koppeling, draaistellen (zijramen, asdozen, schroefveren, luchtveren, dempers,
    remunits, schijfremmen) en ambient occlusion die in de vertexkleuren gebakken is.
  - Drie detailniveaus per rijtuig: M7-stuurstand 70 470 / 7 494 / 1 006 driehoeken (9.7.1: 125 432 / 26 692 / 5 768),
    AM08-eindrijtuig 69 266 / 7 538 / 954 (9.7.1: 34 672 / 8 284 / 5 500), ICE 3neo-eindrijtuig 58 842 / 6 206 / 818 (nieuw).
    Het M7-model heeft dus mínder driehoeken dan in 9.7.1: de oude tessellatie was zwaar maar niet gedetailleerder; de
    LOD1/LOD2 zijn 3,5–6× lichter. Bestanden: M7-stuurstand 3,4 MB → 1,4 MB.
  - Zelfde GLB-formaat als de bestaande pijplijn (LOD0/1/2, WHEELSET, DOOR, extras, `KHR_mesh_quantization`); de livrei
    blijft een vertexkleur, dus eigen livreien werken nog. Pantografen, deuren en lampen tekent het spel zoals voorheen.
- **Stations** (`src/stations/furnish98.js`, voor elk station, dus ook Oostende, Brugge, Brussel-Zuid, Köln Hbf en
  Frankfurt Hbf): om de 16 m een element in een vast ritme – dubbele bank, vuilnisbak met verlichte reclamevitrine,
  infomonitor op paal (BE: met valideerautomaat), glazen wachthuisje op het onoverdekte deel, enkele bank. Geleidelijnen op
  0,8 m van de perronrand, lichtlijnen onder de overkapping, botsvolumes voor alles; trapzones blijven vrij. Bestaande
  liften, trappen, roltrappen en borden blijven.
- **Cabines** (`src/trains/cab98.js`; M7, AM08, ICE 3neo/ICE 3): lessenaar met fijne korrel, aluminium sierlijsten,
  schermranden met softkeys en zonnekappen, knoppenbanken met verlichte ringen, plafondconsole, ontwasemingsrooster langs de
  voorruit, brandblusser, documentenhouder, voetsteun, antislipvloer; nachtgloed (amber led-strip, knopringen) die met de
  cabinedimmer meegaat en een vullamp bij cabinelicht. De nieuwe knoppenbanken zijn decor; alle bestaande bediening
  (hendels, schakelaars, wissers, zonnescherm, stoel) blijft werken zoals in 9.7.1.
- **Landschap en spoor:**
  - terrein: macrovariatie op drie schalen (380/95/26 m) en een tweede textuurschaal, in GLSL én TSL (WebGPU);
  - gras: fijnere textuur (256 px, ~150 halmen, zaadpluimen), dubbele dichtheid en polletjes in plaats van losse plukjes;
  - hagen en houtwallen op perceelgrenzen (uit de landgebruiksraster), niet langs wegen of water;
  - gevels: winkelpuien met luifels, gordijnen, luiken, bloembakken, regenstrepen, verwering en kleurspreiding per gebouw;
  - water: eigen golf-normal map (vervangt de betonkaart), bewegend in beide renderers;
  - spoorballast: grijze steenslag (de CC0-scan was bruin).
- **Kleur en licht:** kleurcorrectie (contrast, verzadiging, mild vignet) nu ook in de profielen hoog, ultra en M4-kwaliteit,
  met dezelfde waarden in WebGL2 en WebGPU.
- **Niet veranderd in deze fase:** bovenleiding, bruggen, tunnels (verlichting bestond al), wissels; zie `LIMITATIONS.md`.

## 9.7.1 – CONTINUOUS JOURNEY & STABILITY (tag `v9.7.1`; via de 9.8-merge in `main` opgenomen; geen publieke volledige ZIP)
Upgrade en terugdraaien: `docs/UPDATE-971.md`. Testresultaten en beelden: `docs/tests-9.7.1/`.
- Na de eerste merge gevonden: `data/packs/manifest.json` had een verouderde SHA-256 voor `src/passengers/trainPax.js` (Asset Streaming zou dat bestand weigeren). Manifest opnieuw gegenereerd; `tests/packs90.test.mjs` controleert nu ook het `core`-pakket.

**Continuous Journey 2.0** (`src/gameplay/through.js`, `serviceInfo.js`)
- Een dienst met een eindbestemming buiten de gekozen route wordt automatisch gepland over echte overstapstations.
  Voorbeeld: Köln → Frankfurt → München.
- Kopstations (Frankfurt Hbf, München Hbf) splitsen de dienst in delen.
- Een onbereikbare bestemming wordt vóór de start gemeld. Er worden geen verbindingen verzonnen.
- Overgang naar het volgende deel tijdens de halte, met dezelfde trein:
  - treinnummer, bestemming, fysica, energie en kilometerteller;
  - rapport, reizigers met hun bestemming en de vertraging.
- Het volgende deel wordt vooraf geladen. Bewaren en laden midden in een samengestelde rit werkt.
- Destination Intelligence: één bron (`serviceInfo`) voor eindbestemming, speelbaar deel, overgang en gewijzigde bestemming, in alle weergaven.
- Fouten opgelost in de samengestelde dienstregeling (`continental.js`, `timetable.js`, `traffic.js`, `infra.js`).
  Ze bestonden al in 9.7 en zijn gevonden met de nieuwe lange-afstandsregressie (`tools/longdist971.mjs`):
  - bij een segment in tegenrichting werden de haltes omgekeerd, waardoor AI-treinen hun haltes achterstevoren afreden;
  - segmentlijnen reden aan een overgang tussen segmenten door tot de rand van de hele reis (bv. stoptrein Amsterdam–Rotterdam tot Brussel);
  - GTFS-tijden schoven op als haltes buiten het segmentdeel wegvielen;
  - een trein die bij de warme start al aan zijn eindperron stond, bleef als rijdende trein zonder halte staan;
  - het stoppunt in een eindstation aan de rand van de reis lag buiten het tracé (de trein verdween vóór aankomst).
  - Gevolg op Amsterdam → Brussel (4 u verkeer): 20 → 1 542 aankomsten, 70 → 4 stilstaande treinen op het eindmoment
    (geen enkele langer dan 10 min), de doorgaande EC komt nu aan (0 → 4 ritten). Op alle 8 geteste reizen: 0 SPAD's.

**Railway Geometry 4.0** (`src/world/geometry.js`, `tools/geometry971.mjs`)
- Detector voor geometriefouten per route.
- Kwaliteitsscore per route in het (lokale) Control Center (`tools/control`).
- Kopstations Frankfurt/München gecorrigeerd: het tracé liep door de S-Bahn-tunnel verder; het perron stopt nu vóór het stootjuk. Details: `docs/tests-9.7.1/terminus-fix.json`.

**Timetable 6.0 – dynamische ETA** (`src/gameplay/eta.js`)
- Rijtijd berekend vanaf de huidige plek. Houdt rekening met:
  - snelheid, beperkingen per 50 m, tractie/vermogen, rijweerstand (Davis);
  - helling, massa, adhesie en halteertijd;
  - nooit vroeger vertrekken dan gepland.
- Rood sein = onzekerheid; de ETA toont dan een ondergrens.
- Gekalibreerd tegen de AI-machinisten: de unittest eist ≥ 75 % binnen 20 %.

**PZB-uitleg met live waarden**
- Restrictieve bewaking toont live: frequentie (1000/500 Hz), Zugart, toegestane snelheid en resterende afstand.
  Er staat geen vaste "45 km/h" meer bij 500 Hz.
- Ook de herstelstappen tonen deze live waarden.
- Een spelerrit zonder vertrekstation start nu aan het eerste station (eindigde vroeger meteen).

**Speed 6.1** (`tools/speed/audit971.mjs`, `validate-osm.mjs`)
- Echte OSM-maxspeed toegepast op 6 corridors, alle gevalideerd met 0 SPAD's:

  | Corridor | OSM-dekking |
  |---|---|
  | Köln–Frankfurt | 65 % |
  | Frankfurt–Nürnberg | 73 % |
  | Nürnberg–München | 82 % |
  | Oostende–Brussel | 80 % |
  | Paris–Lille | 89 % |
  | Rotterdam–Amsterdam | 71 % |

- Geen enkele maximumsnelheid verhoogd boven de gedocumenteerde lijnsnelheid. De audit meldt afwijkingen zonder iets automatisch te wijzigen.

**Overhead line 4.0** (`src/railway/ocs.js`, `trackMesh.js`)
- Rechte rijdraad tussen de steunpunten. De veldlengte volgt de boogstraal: kortere velden in bochten.
- Zigzag; geen knik meer aan chunkgrenzen.
- Draagkabel met doorhang en hangers.
- 0,16 % van de velden wijkt meer dan 0,42 m zijdelings af, vooral op de Bernina/Albula en bij geometriesprongen.

**Tunnels en bruggen** (`src/world/structures.js`)
- Nooit een stationsgebouw aan een tunnelmond: het gebouw schuift op, en vervalt als er geen plaats is.
- Tunnels:
  - nooduitgangen om de 500 m, met deur en verlicht bord;
  - vluchtwegborden om de 50 m, met pijl en afstand naar de dichtstbijzijnde uitgang;
  - kabelgoten aan beide zijden, oriëntatieverlichting op leuninghoogte.
- Bruggen: randbalken of stenen borstwering, kabelgoot op het dek, leuning.
- Fout opgelost: de kabelbundel in tunnels en de brugleuning waren één rechte balk over de hele chunk en sneden in bochten dwars door de buis.
- De vrije camera en de fotocamera kunnen nu een tunnel in; voorheen werden ze op het maaiveld erboven gezet.

**HUD 7.1** (`src/ui/hudLayout.js`, `drivingHud.js`)
- Vier niveaus: Beginner, Standard, Expert en Immersive. Wisselen met F7.
  Immersive verbergt ook de toetsenbalk; de aanraakknoppen blijven.
- Panelen zijn verplaatsbaar en vergroot- of verkleinbaar, met instelbare transparantie en inklapbaar.
  De indeling wordt per apparaattype (telefoon/tablet/desktop) bewaard. Shift+F7 zet ze terug.
- Het linkerpaneel wordt niet meer afgeknipt (getest op 1024×600, 1280×720, 1366×768 en 844×390).

**Pauzemenu en opslaan**
- Snelle opslag (F5 en knop in het pauzemenu).
- Na het opslaan wordt de save teruggelezen en gecontroleerd.
- Het pauzemenu toont de lokale opslagstatus (niet opgeslagen, opgeslagen en gecontroleerd met slot/leeftijd/speltijd/grootte, mislukt, sindsdien gewijzigd) en een tweede regel met de echte Cloud Save-toestand: alleen lokaal, synchroniseren, gesynchroniseerd, lokale wijzigingen niet geüpload, offline, conflict of mislukt. Cloud Save meldt nu de echte spelversie (was vast 9.6).

**Versie**
- 9.7.1 overal uit één bron (`package.json` → `tools/version-sync.mjs`).
- Geen cachemenging: `no-cache` voor code, SHA-256-controle in de service worker en een eenmalige herlaadactie bij een andere versie.

**Reizigers**
- Zittende reizigers staan op vaste gemodelleerde stoelen, en de zichtbare bezetting volgt de echte bezetting.
  - Het register telt de echte capaciteit (M7: 128 per rijtuig), het 3D-interieur heeft minder stoelen (88).
  - Elke modelstoel staat voor een vast deel van de registerplaatsen; zo is een rijtuig dat voor 60 % bezet is ook in beeld ~60 % bezet.
  - Voorheen gingen zittende reizigers boven het aantal modelstoelen onzichtbaar verloren en bleef het beeld leger dan de trein.
  - Een tussenversie in 9.7.1 vulde het model te vol, waardoor de speler geen vrije stoel meer vond; gevonden met e2e `journey93` en verbeterd.

**Multiplayer-stabiliteit** (alleen lokaal, niet publiek)
- De client detecteert een "stille" verbinding (geen sluiten, geen data) met een waakhond en hervat dan zelf.
- Nieuwe tests met vertraging, jitter, herhaalde onderbrekingen en een stil gat.

**Geheugen / WebGPU**
- Fout opgelost: met WebGPU bleef elke verwijderde chunk in het geheugen.
  - Gemeten: ~12 MB JS-heap per gereden km, 2,3 GB na ~190 km.
  - Oorzaak: three.js' WebGPU-renderer houdt per object een render-object vast tot het object zelf een `dispose`-gebeurtenis krijgt.
  - Oplossing: `src/rendering/release.js`, gebruikt bij chunks, verre terreinmesh, stadsblokken, stations en treinen.
- De omzetting naar node-materialen houdt haar lijst nu ook zwak vast.

**Kleine graphics**
- Contactschaduw onder elk rijtuig, ook zonder schaduwkaarten.

**Niet gedaan in 9.7.1** (zie LIMITATIONS.md): geen nieuwe cabinemodellen voor ICE 3neo/ICE 3/M7/AM08/HLE 18, geen nieuwe geluidsopnames, de meeste punten uit §15 (hagen, vuile ruiten, AI-treinverlichting, …) niet nieuw.

## 9.7 – THE LIVING RAILWAY REVOLUTION (branch `living-railway-97`, met toestemming van de eigenaar naar `main` gemerged op 2026-12-20; geen publieke volledige ZIP)
Voortgang per onderdeel: `docs/PROGRESS-97.md`.

**Serverdeploy (bij de merge):**
- multiplayer voorbereid maar standaard uit (`scripts/multiplayer.sh`, nginx-route `/mp` geeft 404 tot `public on`; `docs/MULTIPLAYER-97.md`);
- desktop-app 9.7.0;
- `update.sh` geeft geen foutcode meer na een geslaagde update;
- `deploy/.env.example` (sjabloon zonder geheimen) stond door `.gitignore` niet in de repository, waardoor `install.sh` vanuit een git-checkout faalde. Het staat er nu in, met de 9.7-instellingen.

**Living Passengers 7.0** (`src/passengers/ledger.js`, `crowd.js`, `trainPax.js`)
- Persistent reizigersregister: herkomst, bestemming, overstap, klasse, leeftijdscategorie, bagage, uiterlijk, zitplaats of staanplaats en ticket blijven de hele rit behouden.
- Reizigers verdwijnen niet meer bij het instappen; uitstappen alleen aan de eigen bestemming of het overstapstation; overstappers nemen een aansluitende trein.
- Bezetting bepaalt treinmassa, halteertijd (in-/uitstapstroom per deur) en comfort.
- Stationsmenigte en wagens tonen de registerreizigers; in machinistmodus zijn de wagens niet langer leeg. Uitstappers staan op vóór hun halte.
- Conducteurscontrole toont de echte herkomst en bestemming.

**Koplamp** (`src/rendering/headlightBeam.js`)
- Lichtverdeling als bij een echte koplamp (lichtsjabloon): weinig licht steil naar beneden, gelijkmatige verlichting tot de reikwijdte, licht boven de horizon voor seinen en bovenleiding.
- Lagere lichtsterkte (12 000 / 21 000 i.p.v. 40 000 / 70 000). Lost de overbelichte vlek vóór de trein op aan de bron, niet alleen in de bloom.

**Mail 2.0** (`platform-server/src/mail.mjs`, migratie `006_mail_outbox.sql`)
- Wachtrij met herpogingen (1 min, 5 min, 30 min, 2 u, 6 u), geldigheid per soort, begrijpelijke diagnose van SMTP-fouten zonder geheimen.
- Inhoud gewist en adres gemaskeerd na verzending of vervallen.
- Registratie en wachtwoordherstel falen niet meer bij een tijdelijke SMTP-storing.
- Control Center: tab E-mail met verbindingstest, wachtrij en testbericht (alleen naar het eigen adres van de beheerder).

**Cloud Save**
- Recente ritten en favoriete routes synchroniseren nu echt (snapshot v2); een oudere cloudstand wist ze niet.

**P1 – Wereld, treinen, stations, geluid, dienstregeling, weer**
- Grafisch: sneeuwlucht volgens een CIE-bewolkt hemelmodel (minder witte waas); natte materialen (donkerder, glanzender) op ballast, dwarsliggers, perrons, wegen, daken en muren; drijvende wolkenschaduwen bij half bewolkt weer; treinvervuiling op lak en onderbouw (instelbaar: schoon/normaal/vuil).
- M7: van buiten zie je door de ramen het interieur (zetels, reizigers, trappen), in WebGL2 en WebGPU. Zittende reizigers zitten echt (dij + onderbeen), niet meer als staande pop.
- Landschap: akkers met maïs, tarwe en suikerbieten in rijen per perceel, volgens seizoen, bewegend in de wind; minder trapjes aan waterranden (gedeeltelijk).
- Cabine: als de trein niet vertrekt, legt de game uit waarom (noodrem, stuurstroom, pantograaf, hoofdschakelaar, hoofdleiding, remproef, deuren, rijrichting, rem, helling).
- Dienstregeling: werkdag, zaterdag en zon-/feestdag (gesimuleerd patroon: later beginnen, halve frequentie, minder goederentreinen); GTFS-ritten blijven ongewijzigd. Nieuwe storing "ingekorte rit": een trein eindigt eerder, de bestemmingsborden tonen de nieuwe bestemming met de oorspronkelijke.
- Stations: sectorborden (A, B, C …) langs elk perron en bewegwijzering naar de uitgang in de landstaal (NL geel/blauw, elders blauw/wit), met lift- en roltrapsymbool.
- Geluid: ruimteakoestiek per plek (cabine, rijtuig, perron, stationshal, onderdoorgang, tunnel) als synthetisch model; in de instellingen een eerlijke lijst van alle geluidsbronnen (opname met licentie of synthetisch).
- Lucht bij zware bewolking, regen en sneeuw: neutraal grijs en helderder, geen zonneschijf meer door het wolkendek, wolken zonder blauwe/oranje zweem (WebGL2 en WebGPU).
- Weer: lokale buien langs de route die met de wind meedrijven, naderend onweer met waarschuwing en betrekkende lucht, smeltende sneeuw maakt rails nat, mistbanken op koude ochtenden, plaatselijke bladfilm in de herfst met minder adhesie.
- Vergelijkingsbeelden 9.6.2 ↔ 9.7: `docs/tests-9.7/p1/vergelijking/` (39 paren, met eerlijke beschrijving per beeld).

**P2 – Loopbaan, maatschappij, leven, openbaar vervoer, Studio**
- Loopbaan 4.0 (`career4.js`): rollen machinist, conducteur en treindienstleider; 15 fictieve werkgevers (één per land); bevoegdheden (theorie, materieel, route, land) die je echt verdient; weekrooster vroeg/laat/nacht met pauze; loon met nacht- en weekendtoeslag (spelgeld); beoordeling na elke 5 diensten; promotie; dossier.
- Treindienstleidersdienst met echte score (vertraging, rijwegen, conflicten, STS-passages) en "Dienst afsluiten".
- Spoorwegmaatschappij (`company.js`, knop 🏢 Maatschappij): fictief bedrijf met spelgeld; materieel kopen/leasen, depots, personeel, diensten met vraagmodel, onderhoud, goederenopdrachten, dagresultaat en financiën.
- Life Simulation (`life.js`): energie en honger, eten en drinken uit de winkels, kleding (kleur op de eenvoudige avatar), agenda met diensten en herinneringen, reisgeschiedenis.
- RailPhone: nieuwe apps Dienstrooster, Bedrijf, Ik, Agenda, Reishistoriek, Statistieken en **Tram & metro**.
- Public Transport 3.0: echte tram- en metrolijnen uit OpenStreetMap voor Gent (T1–T4), Antwerpen (11 lijnen), Brussel (metro 1/2/5/6 + 14 tramlijnen) en Luik (T1): rijdende trams met lijnkleur, instappen met spelgeldticket, meerijden, besturen; metro rijdt ondergronds (onzichtbaar in tunnels). Frequenties zijn een benadering en zo gelabeld.
- Multimodale planner in de RailPhone: trein (dienstregeling van de simulatie) → te voet → tram/metro met hoogstens één overstap.
- Route & Scenario Studio (scenario v2, v1 blijft werken): weerscenario, geplande verstoringen (8 soorten, op km), eigen treinservices in de dienstregeling, eigen haltes en halteertijd voor je trein, validatie die opslaan blokkeert bij fouten, voorvertoning van het traject, ongedaan maken/opnieuw.
- Cloud Save v3: maatschappij en leven synchroniseren mee.

**P3 – Multiplayer-alpha, Control Center, winkel, website** (alleen lokaal/sandbox getest; productie niet aangeraakt)
- Multiplayer-alpha (`multiplayer-server/`, `src/net/`, `src/ui/mpui.js`): autoritatieve WebSocket-server met lobby, uitnodigingscode/-link, rollen (machinist, conducteur, treindienstleider, reizigers), klaar/start, één gedeelde sessietrein (positie, snelheid, deuren), vertreksein, gerepliceerde rijwegen, avatars met naam, chat, serverklok, opnieuw verbinden met hervattingssleutel en servervalidatie (rollen, snelheid, sprongen, berichtlimieten). Standaard alleen op 127.0.0.1; geen publieke server.
- Control Center 4.0: storingsmeldingen (weinig schijfruimte, mislukte of verouderde back-up, falende gezondheidscontrole, mislukte e-mails), één e-mail per open periode aan beheerders, automatisch afgesloten na herstel, "gezien"-bevestiging met auditlog; multiplayerstatus (via `MP_STATUS_URL`), softwareversies en databasemigraties. Migratie `007_admin_alerts.sql` (alleen toevoegend). Geen Docker-socket, geen shell.
- Store 4.0: PDF-bestelbevestiging (geen factuur) voor de eigen bestelling en in het Control Center; boekhoudjournaal (CSV) met betalingen (+) en terugbetalingen (−), datumfilter, testbestellingen apart; er wordt geen btw berekend. Bestaande beveiligingen tegen dubbele betalingen/licenties ongewijzigd; echte verkoop blijft uit.
- Website 4.0: nieuwe pagina's Routes, Treinen (tabellen uit de gamedata) en Handleiding (spelmodi en toetsenbediening uit de game zelf), in NL/EN/FR/DE; PDF-knop bij Mijn bestellingen.

## 9.6.2 – THE DETAILS UPDATE (branch `details-update-962`; geen publieke volledige ZIP)
Alleen de game is gewijzigd; `platform-server/` en `deploy/` niet. Serverupdate: `docs/UPDATE-962.md`. Tests: `TESTS.md` (sectie 9.6.2). Beperkingen: `LIMITATIONS.md` (sectie 9.6.2). Beelden: `docs/tests-9.6.2/`.
Bestaande systemen zijn verbeterd, niet gedupliceerd. De treinbeveiliging is nergens uitgeschakeld of versoepeld.

**Treindisplays** (`src/trains/displays.js`, `view.js`)
- Frontdisplay aan de stuurstandkant, zijdisplays per rijtuig, binnenscherm.
- Inhoud uit de echte rit: bestemming, treinnummer, volgende halte, via, vertraging, eindpunt, afgeschafte rit.
- LED-weergave met lopende tekst, helderheid dag/nacht/tunnel, stijlen BE/NL/DE/FR (+ terugval).
- Spelersritten toonden "D 0" (nummer 0): nu categorie en nummer uit de rit-id.

**Stationsborden** (`src/stations/boards.js`, `stations.js`, `concourse.js`)
- Halborden vertrek en aankomst, perronborden met groot spoornummer.
- Via en status wisselen om de 4 s; afgeschafte ritten doorstreept; spoorwijziging, "binnenkomend", "instappen", vertraging in de taal van het station.
- Goederentreinen staan niet meer op reizigersborden.
- **Oorzaak taalfout (Oostende Duits/Frans):** de stations in de infrastructuur hadden geen land (`cc`) en coördinaten. Opgelost in `src/railway/infra.js`.
- Antwerpen, Frankfurt, Liège en Oostende: het oude oranje vlak hing achter de galerij (onzichtbaar). Nu een staand portaal met twee borden.

**Omroepen** (`src/audio/announcer.js`, `audio.js`, `game.js`, `passenger.js`)
- Eén wachtrij met prioriteiten (info / dienst / veiligheid), geen overlap, geen herhaling (sleutel + cooldown), verlopen meldingen vallen weg.
- Aparte kanalen station / trein / cabine: alleen hoorbaar waar de speler is.
- Vroeger brak `speechSynthesis.cancel()` de lopende omroep af.
- Nieuwe teksten (NL/FR/DE/EN): binnenkomende trein, vertraging, afgeschaft, "let op de opening", "vergeet niets".

**Train Lighting 3.0** (`view.js`, `game.js`, `cab.js`, `driver.js`)
- Witte frontlichten aan de leidende kant, rode sluitlichten aan de achterkant, ook na kopmaken.
- Uit / dimlicht / grootlicht (L); lichtbundel in mist; natte rails glanzen meer.
- **Fout:** de koplamp-spot wees bij rijrichting −1 naar achteren. Opgelost.
- GLB-lampglazen brandden op elk rijtuig; de cabineschakelaar toonde wit en rood tegelijk. Beide opgelost.
- **Nachtcabine:** dimbare instrumenten (N: 100/65/35 %), verlichte knoppen, leeslamp, gloed, ruitreflectie.

**Door System 6.0 en Boarding 2.0** (`src/trains/doors.js`, `traffic.js`, `view.js`, `crowd.js`)
- Deurtypes per trein: plug / S-Bahn / hogesnelheid / schuif / draai / geen; eigen tijden.
- Sluitwaarschuwing met zoemer en knipperende knoppen; deuren individueel en gespreid; selectieve vrijgave alleen langs het perron.
- Tractie geblokkeerd tot de deuren dicht zijn; de vertrekmoment van de AI blijft gelijk.
- Reizigers verzamelen bij de deuren, laten eerst uitstappen, stappen niet meer in tijdens de waarschuwing.
- Conducteur op het perron (fluitje in BE/FR/LU/NL/IT); synthetisch fluitsignaal.

**Sound 5.0 en Tunnel 3.0** (`src/audio/audio.js`, `src/audio/ambience.js`, `src/world/tunnelLight.js`)
- Tunnelecho (vertraging met terugkoppeling volgens de tunneldiepte).
- Branding en meeuwen aan de Belgische kust (Oostende); vogels overdag bij droog weer; voetstappen van de speler.
- **Fout:** AI-geluid nam de eerste 6 treinen in lijstvolgorde, niet de dichtstbijzijnde, en bronnen bleven op hun laatste volume hangen. Nu de 6 dichtstbijzijnde binnen 900 m; de rest wordt vrijgegeven.
- Alle nieuwe klanken zijn synthetisch (Web Audio); de 10 echte opnames blijven ongewijzigd.
- Tunnel: geleidelijke oogadaptatie in en uit de tunnel, begrensd zodat er nooit een witte flits ontstaat.

**QoL, laadscherm, hoofdmenu** (`src/ui/recent.js`, `manual.js`, `ui.js`, `main.js`, `index.html`)
- Recente ritten in het hoofdmenu (direct opnieuw starten) en favoriete routes (★) in de ritkeuze.
- Bevestiging vóór het verlaten van een niet-opgeslagen rit (pauzemenu en sluiten van het tabblad).
- HUD-grootte (75–150 %); autosave elke 5 min (was 2 min).
- Handleiding per treintype in de collectie, afgeleid uit de treingegevens. De beveiligingsregel toonde altijd "PZB 90"; nu de echte systemen van de trein.
- Laadscherm: trein, van → naar, afstand, stations, weer (echte ritgegevens). Hoofdmenu: "9.6.2 · The Details Update".
- Meldingen van tram, navigatie en hotel waren alleen in het Nederlands. Nu in 5 talen.

**Bugfixes (gereproduceerd in de verkeerssimulatie)**
- **2 warmStart-SPAD's** (osnabrueck-amersfoort, rotterdam-amsterdam):
  - een rijdend opgewarmde trein werd 5 m vóór een sein geplaatst dat pas daarna rood werd;
  - nu wordt de beginsnelheid zo begrensd dat de trein vóór het eerste rode sein kan stoppen (`warmSafeSpeed`).
- **Brussel–Keulen, AI-treinen vast bij de grens:**
  - een goederentrein van 517 t met één loc (adhesie ≈100 kN) kon de helling bij Aken (≈30 ‰, hellingskracht ≈150 kN) niet op;
  - daardoor stonden 12 treinen achter hem vast;
  - nu rijden zware AI-goederentreinen met dubbel- of drievoudige tractie, zoals in werkelijkheid (`src/traffic/banking.js`).
- **Bern–Lausanne (SPAD die verscheen na de vorige fix):**
  - de AI-remcurve gebruikte alleen de helling op de huidige plek;
  - een zware goederentrein die bergop naderde en vlak vóór het rode sein de afdaling in reed, remde te laat;
  - de remcurve kijkt nu vooruit naar de steilste afdaling binnen de remweg (`aheadDown`).
- **Wit scherm vóór een trein met koplampen 's nachts** (gevonden in vergelijkingspaar 20, Frankfurt Hbf 22 h):
  - de koplampspot zet de grond vlak vóór de trein op extreme HDR-waarden; de bloom smeerde dat over het hele beeld;
  - in 9.6.1 gebeurde hetzelfde aan de achterkant, omdat de spot daar bij rijrichting −1 op de verkeerde kop zat;
  - nu begrenst de renderer 's nachts de luminantie die de bloom ingaat (`bloomCap`, WebGL2 en WebGPU); overdag verandert niets.

## 9.6.1 – INTELLIGENT DRIVING SYSTEM (branch `intelligent-driving-961`; geen publieke volledige ZIP)
Alleen de game is gewijzigd; `platform-server/` en `deploy/` niet. Serverupdate: `docs/UPDATE-961.md`. Tests: `TESTS.md` (sectie 9.6.1). Beperkingen: `LIMITATIONS.md` (sectie 9.6.1). Beelden: `docs/tests-9.6.1/`.

**Oorzaken (gereproduceerd)**
- **HUD 140 km/h terwijl PZB 85/70 wisselt, gevolgd door een noodremming (Duitse routes):**
  - de HUD, de AFB en de autopiloot volgden alleen de baanvak- en seinsnelheid;
  - de PZB-bewaking (1000 Hz-curve, 500 Hz, restriktiv 45/25) zat in een apart object dat niemand anders las;
  - een speler die de HUD volgde, reed dus boven de bewakingscurve en kreeg een terechte dwangremming.
  - Gemeten in 9.6 (Node, AI volgt de HUD): hamburg-hannover 125, munchen-garmisch 39 PZB-dwangremmingen per uur.
  - In 9.6 in-game (munchen-garmisch, Desiro HC, 25 speelminuten): 5 dwangremmingen.
- **Berlin–Hannover: SPAD's met de OSM-snelheden:**
  - een instapsein bleef groen nadat de trein het gepasseerd was, zolang zijn rijweg lag (Signalhaltfall ontbrak);
  - een volgtrein reed daardoor het bezette perronspoor op;
  - blokseinen vielen daarna 200–420 m vóór een trein van ~117 km/h op rood.
- **Vals "End of Authority" (ETCS) en vroegtijdig remmen:** `targetsAhead` gaf een net gepasseerd bloksein dat op rood viel nog als doel.
- **SIFA-noodremming onder de autopiloot:** de autopiloot bevestigde PZB en de nationale systemen wel, maar bediende de dodemansinrichting niet. Na ±30 s zonder invoer volgde een noodremming (in 9.6 in-game 5× in 25 min).
- **HUD-limiet één beeldframe te laat:** de HUD wordt per frame opgebouwd. Een magneet in de laatste fysicastap (ná de Authority) bleef één frame onzichtbaar; bij een 500 Hz-magneet scheelde dat tot ~55 km/h.

**Oplossingen**
- **Unified Speed Authority** (`src/signalling/authority.js`): één bron voor HUD, cabine, AI, autopiloot, AFB en remassistent.
  - toegestaan = min(baanvak, trein, seinen, TSR, bewaking van het actieve systeem);
  - elke beperking heeft een bron en een reden (zichtbaar in de HUD);
  - de HUD rekent zelf niets uit en past de actuele bewaking per frame live toe;
  - de beveiliging wordt nooit uitgeschakeld of versoepeld.
- **PZB 5.0** (`src/signalling/protection.js`):
  - Zugart O/M/U per trein;
  - 1000/500/2000 Hz; restriktiv; lampbeelden (85/70 wisselend);
  - Wachsam/Frei/Befehl met redenen waarom Frei (nog) niet mag;
  - herstel na een noodremming; logboek; momentopname in opslagbestanden; onderdrukt onder LZB.
- **Autopiloot bedient SIFA**, net zoals hij PZB en de nationale systemen al bevestigde. Handmatig rijden en AFB: SIFA ongewijzigd.
- **Signalhaltfall** (`interlocking.js`): instap- en uitrijseinen vallen op stop zodra de kop van de rijwegtrein ze passeert.
- **Nationale systemen leveren aan de Authority:**
  - PZB: 500 Hz-punt vóór een rood sein;
  - TBL1+, AWS/TPWS, ASFA: bakensnelheid;
  - LS/EVM: codebanden;
  - remcurveparameters per systeem, nooit strenger dan wat de trein kan remmen (treinremvermogen × 0,9);
  - TVM 430 is herschreven als bewaakte curve met afgeronde codes.
- **HUD 6.0:**
  - snelheidsmeter met toegestane zone, tolerantie en overschrijding;
  - doelmarkering; bronnen en redenen; remmoment; volgende beperking;
  - logboek; rijmodus;
  - desktop, tablet en telefoon; NL/EN/FR/DE (DA = EN).
- **Remassistent (optioneel, instelling):** advies uit de werkelijke remweg (fysica, adhesie, helling). Hij bedient en vervangt de beveiliging nooit.
- **Noodremdiagnose:** paneel met oorzaak, systeem, zone, snelheid, toegestane snelheid, remdruk, tractie en de stappen om verder te rijden. Plus een beveiligingslogboek.
- **Rijmodi:** Beginner (uitleg, automatisch bevestigen), Realistisch, Expert (minimale HUD).
- **Berlin–Hannover:** de gevalideerde OSM-snelheden zijn terug (0 SPAD). `docs/speed/validated-961.json` telt 26 routes.

**Resultaten:** zie `TESTS.md` (9.6.1).
- Beschermde AI-vloot over 19 routes en 16 systemen, 30 min elk: 283 noodremmingen in 9.6 → 0 in 9.6.1, en 0 keer sneller dan de bewaking.
- SPAD's over 175 routes (1 u): 8 → 2. De twee resterende vallen in de eerste fysicastap na de warme start (plaatsingsartefact, ook in 9.6).

## 9.6 Early Access – BEYOND REALITY (gemerged naar `main` op 2026-12-15; geen publieke volledige ZIP)
- Snelheidsgegevens: alleen de gevalideerde OSM-imports (25 routes) zitten erin; zie `docs/speed/validated-96-ea.json`. Berlin–Hannover is teruggezet naar de 9.5-gegevens (3 SPAD's in AI-verkeer met de nieuwe zones). De overige routes behouden hun 9.5-snelheden tot hun import gevalideerd is.
- Voortgang per fase: `docs/PROGRESS-96.md`.
- Wat niet gedaan is: `LIMITATIONS.md` (sectie 9.6).
- Tests: `TESTS.md` (sectie 9.6). Beelden en JSON: `docs/tests-9.6/`.
- **Serverupdate:** `docs/UPDATE-96.md`. Alleen de game is gewijzigd; `platform-server/` en `deploy/` niet.

**Uitgevoerd en getest**
- **M7-vlaggenschip:**
  - PBR-interieur met gescande CC0-materialen: stof, linoleum, leder;
  - doorkijkglas: van buiten zie je het interieur;
  - bagagerekken, afvalbakjes, stopcontacten, kapstokken, plinten;
  - beloopbare trap naar het bovendek;
  - 9.5-vs-9.6-beelden in WebGL2 en WebGPU.
- **Cab 6.0:**
  - statusscherm in de taal van het land (NL/FR/DE);
  - storingsdiagnose uit de echte simulatietoestand;
  - **GSM-R-cabineradio** met belknop naar de seinpost: het antwoord volgt uit het echte rode sein of de echte vertraging, en er zijn automatische meldingen;
  - e2e op M7, ICE en TGV.
- **Real Sound:** 10 echte opnames van Wikimedia Commons, opgehaald via GitHub Actions met licentiecontrole. Alleen CC0, PD en CC BY 4.0; geen share-alike.
  - overwegbel België en Duitsland;
  - NMBS reeks 41-diesel;
  - deuren open en dicht;
  - tractiemotor;
  - regen;
  - EMU-interieur;
  - wielgeklop;
  - stationshal.
- **Treinmodellen importeren** (`tools/assets/import_train.mjs`):
  - GLB, glTF of OBJ+MTL → LOD0/1/2, met correctie van schaal, oriëntatie en positie op de rail;
  - licentiecontrole; maker en bron zijn verplicht.
- **Landscape 4.0:**
  - zwevende straatlantaarns opgelost: 139 van 3196 (9.5) → 1 van 3196, gemeten;
  - bomen: 0 zwevend (gemeten);
  - fietspaden in rood asfalt en veldwegen in grind (CC0-scans) in plaats van een zwarte strook.
- **Speed Engine 5.1:**
  - de OSM-`maxspeed`-import is hervatbaar per batch van 10 routes;
  - OSM-zones boven de profielsnelheid van de route worden genegeerd. Een parallel normaalspoor in Chur gaf anders een AI-roodseinpassage op de Albulalijn.
- **Career 2.0:**
  - de RailPhone-app Jobs toont de echte loopbaan: rang, XP, opdrachten aannemen, laatste ritten;
  - ritloon en bonus komen als virtueel spelgeld op de RailPhone-rekening.
- **RailPhone:** Instellingen toont de echte account- en cloudstatus.
- **Referentietraject Oostende–Brugge:** renders van 9.5 en 9.6 vanuit dezelfde standpunten.
- **Mobiel:** emulatie van iPhone, Pixel en iPad, apart in WebGL2 en WebGPU. Alles geslaagd.

## 9.5 – THE ULTIMATE REALISM & PLATFORM UPDATE (branch `ultimate-95`)
Bijwerken van de server: `docs/UPDATE-95.md`. Wat niet gedaan is: `LIMITATIONS.md` (sectie 9.5). Tests: `TESTS.md` (sectie 9.5).

**P0 – uitgevoerd en getest**
- **§2 Speed Engine 5.0** (`docs/SPEED-ENGINE-95.md`):
  - boogstraal over 60 en 180 m in plaats van losse knikken, en de gangbare boogformule (h+I = 250 mm, HSL 280 mm);
  - samengevoegde zones, elk met bron, betrouwbaarheid en reden;
  - modi Realistisch, Balanced (standaard) en Free Drive (met waarschuwing "ontsporingsrisico");
  - Route Speed Editor (`/tools/speed-editor/`).
  - Gemeten over 175 routes (zonder OSM-import):
    - snelheidswisselingen van 246 naar 36 per 100 km;
    - zones korter dan 1 km van 61.201 naar 4.078;
    - afstand onder de baanvaksnelheid van 55 % naar 25 %.
  - OSM-`maxspeed`-import als GitHub-workflow. Overpass is vanuit de ontwikkelomgeving niet bereikbaar.
- **§15 HUD:** routeprofiel van 0–20 km vooruit (toegestane snelheid, seinen, haltes, helling), plus de huidige en volgende zone met bron en reden.
- **§16 Mobiel:** controle in emulatie (iPhone 13, Pixel 7, iPad Pro 11):
  - aanraakbediening en de rij-HUD overlappen niet;
  - het routeprofiel is bereikbaar via ℹ;
  - de hendel werkt met echte touch-events.
  - **Bug opgelost:** het infopaneel (ℹ) overlapte op telefoons de knoppen "Deuren" en "Dodemansknop" en viel op de iPhone buiten beeld. Het staat nu links van de knoppen; bij lage hoogte zijn de details verborgen, zodat halte, vooruitblik en routeprofiel passen.
  - Er zijn geen metingen op echte toestellen gedaan.
- **§17–18 Desktopapp** (Electron) voor Windows 64-bit (NSIS-installatie) en Linux (AppImage, DEB) (`docs/DESKTOP-95.md`):
  - inloggen, licentie, betaalde inhoud per bestand van de server, cloud saves, update-melding;
  - offline licentie (Ed25519, publieke sleutel vastgepind; de privésleutel staat alleen op de server).
- **§19–20 Download Center:**
  - releases, hervatbare uploads (32 MB-stukken, SHA-256 op de server), publiceren en intrekken;
  - tijdelijke HMAC-links via nginx `X-Accel-Redirect` met Range;
  - limieten per download, gebruiker en server; controle van de schijfruimte;
  - opslag in `/srv/railworld/downloads`;
  - Control Center-tab Downloads;
  - downloadpagina in 4 talen met OS-detectie en alleen echte bestandsgegevens.
- **§19 Beveiligingsaudit** (`docs/SECURITY-AUDIT-95.md`):
  - de publieke repository en 3 publieke releases bevatten de volledige game;
  - migratievoorstel ter beslissing van de eigenaar (niets gewijzigd).
- **§21 Build Factory** (`.github/workflows/build-factory.yml`):
  - bouwt de EXE, AppImage en DEB, plus `SHA256SUMS` en een manifest;
  - **installeert, start en verwijdert** ze op echte Windows- en Ubuntu-runners van GitHub;
  - geen publieke release;
  - **niet ondertekend** (geen certificaat).

- **§24 Textuurlek opgelost:**
  - de skeletten van geanimeerde figuren worden nu vrijgegeven;
  - de cache met nummerborden van seinen groeit niet meer mee met de route.
  - Gemeten: op de lijn blijft het aantal texturen vlak (166 → 177 over 20 km, vroeger 170 → 209). Zie `PERFORMANCE.md`.

**P1/P2 – gedeeltelijk**
- **§4 Treinen:**
  - Eurostar heeft nu een eigen Velaro e320-geometrie (16 rijtuigen, 389,5 m) in plaats van ICE 3;
  - NS VIRM heeft een eigen dubbeldekker (6 rijtuigen, 162,2 m) in plaats van de KISS-geometrie;
  - getest met unittests en in het spel.
  - PBR, LODs en glTF-import zijn **niet** gedaan.
- **§23 Store 3.0:**
  - HTML-e-mails (4 talen);
  - betalingsherinneringen en automatisch annuleren na de betaaltermijn plus een respijtperiode (instelbaar, standaard 7 + 7 dagen; migratie 005);
  - beheerknop "Nu controleren".
  - Een speler kan nooit zelf betalen of bevestigen, en echte verkoop blijft uit.

**Niet in 9.5:** §3, §5–§14, §26 en §27, en grote delen van §4, §8 en §22. Zie `LIMITATIONS.md`.

**Versie:** game, platformserver en desktopapp 9.5.0. Migraties 004 en 005 zijn alleen additief.

## 9.4.1 – STORE & BANK TRANSFER (branch `store-941`)
Details: `docs/STORE-941.md`.
- **Winkel** met Demo, Standard en Premium Edition. Naam, prijs, beschrijving, kenmerken, volgorde, looptijd en licentietype (toegangsrechten) zijn per editie aan te passen in het Control Center.
- **Betaling via bankoverschrijving:**
  - elke bestelling krijgt een uniek bestelnummer, een unieke gestructureerde mededeling, het exacte bedrag, begunstigde, IBAN, optioneel BIC, instructies, besteldatum en betaalstatus;
  - statussen: Wacht op betaling, Betaling ontvangen, Licentie geactiveerd, Geannuleerd, Terugbetaald.
- **Handmatige bevestiging** door een beheerder registreert in één transactie de betaling, koppelt de licentie aan het account (meteen toegang) en maakt een betalingsbevestiging aan. Daarna volgen een e-mail en een regel in het auditlog.
  - Dubbele verwerking wordt geweigerd: de status wordt voorwaardelijk bijgewerkt en de databank heeft een unieke index.
  - Spelers kunnen nooit zelf bevestigen.
- **Account → Mijn bestellingen:** instructies met kopieerknoppen, status, aankoopgeschiedenis, betalingsbevestigingen en beschikbare licenties.
- **Control Center → Winkel:**
  - winkel openen (eigenaar, 2FA) of sluiten;
  - bankgegevens (eigenaar, 2FA, e-mailmelding);
  - verkopergegevens, commerciële checklist en databronnen;
  - openstaande bestellingen, bevestigen, annuleren, heropenen en terugbetaling registreren;
  - omzet (echt/test gescheiden) en CSV-export.
- **Veilig standaard:**
  - na de update is de winkel gesloten;
  - echte verkoop vereist `PAYMENTS_ALLOW_LIVE`, bankgegevens, verkopergegevens en een volledige checklist;
  - live databronnen zonder commerciële toestemming worden dan automatisch uitgeschakeld.
- **Migratie 003** is alleen additief en laat accounts, licenties, cloud saves, oude bestellingen en zelf gewijzigde producten ongemoeid.
- **Tests:** platformserver 34/34 (nieuw: `store`, `store-live`, `migrate`), game 413 geslaagd / 0 mislukt. Update met `update.sh` getest op de sandbox-installatie met 101 accounts en 100 saves: hashes van accounts en saves zijn ongewijzigd en de ondertekeningssleutel is ongewijzigd.

## 9.4 – ONLINE PLATFORM (branch `online-platform-94`)
Installatie: `docs/DEPLOYMENT-94.md`. Wat ontbreekt of niet getest is: `LIMITATIONS.md` (sectie 9.4).
- **Platformserver (`platform-server/`):** Node + PostgreSQL 16, zonder framework. Accounts (registratie, e-mailverificatie, wachtwoord vergeten/wijzigen, avatar, sessies, apparaten, login-geschiedenis, export, verwijdering), 2FA (TOTP) met herstelcodes, Argon2id, HttpOnly-cookies, CSRF-token, snelheidslimieten, accountvergrendeling, auditlog.
- **Licenties:** zes types met rechten per route/land/trein, codes (alleen als hash bewaard), verlengen/upgraden/intrekken, apparaatlimieten, ondertekende offline licenties (Ed25519, privésleutel alleen op de server), tijdelijke downloadlinks (HMAC + nginx X-Accel, optioneel private R2).
- **Beschermde game:** `/play/` controleert elk bestand via nginx `auth_request`; online-poort in de game (inloggen, 2FA, code inwisselen, 7 dagen offline-respijt). De ZIP/lokale versie blijft zonder account speelbaar.
- **Cloud Save:** meerdere slots, versies, herstelpunten, conflictdetectie (baseVersion), offline saves die later synchroniseren.
- **Asset Streaming 2.0:** per rit alleen route + trein ophalen, SHA-256, hervatten, reparatie, opslaglimiet; downloads met stilstand-bewaking en herhalen (lopen niet meer vast).
- **Website** in NL/EN/FR/DE (home, over, spelen, downloads, nieuws, changelog, vereisten, screenshots, account, licenties, support, status, privacy, voorwaarden) en **Control Center 2.0** (`/admin/`, verplicht 2FA, zonder Docker-socket).
- **Betalingen:** Mollie/Stripe alleen in testmodus; live geblokkeerd zonder expliciete toestemming.
- **Mobile Edition:** rijhendel, knoppen, zwevende joystick, multi-touch, safe area, compacte HUD; profielen Mobile Battery Saver / Balanced / Quality / Tablet / Desktop Ultra.
- **Docker-installatie (`deploy/`):** preflight (verandert niets), install, update met automatische rollback, rollback, dagelijkse en versleutelde back-ups, getest herstel, healthchecks, limieten, monitoring; raakt geen andere diensten of de Cloudflare-configuratie aan.
- **Gamefixes (F15):**
  - zwevende bovenleiding in Oostende: masten ontbraken onder een "hal" die er niet is, en dunne draden vielen zonder anti-aliasing uiteen in streepjes (nu ook 1-pixellijnen);
  - spoor liep voorbij het kopgebouw van kopstations door (uitloop in de routedata); het eindigt nu aan stootjukken, en de passagiersstart staat op het plein in plaats van op het spoor;
  - omroepen, vertrekborden, binnenschermen en conducteur in de taal van het station (Vlaanderen NL, Wallonië FR, Brussel FR+NL, Oostkantons DE, Zwitserland per taalgebied, andere landen de landstaal) in plaats van altijd Duits;
  - versie en aantallen in het menu kloppen weer (175 routes, 15 landen, 196 treintypes).
- **Belastingstest** (`platform-server/test/loadtest.mjs`, alleen lokaal in de sandbox; `docs/tests-9.4/loadtest.md`). Gevonden en opgelost: deadlock in de verbindingspool bij gelijktijdige eerste cloud saves (100 VU's: 98× HTTP 500 → 0). nginx antwoordt bij een snelheidslimiet nu met 429 in plaats van 503.

## 9.3 – OPEN WORLD LIFE (branch `open-world-93`)
Plan en architectuur: `docs/PLAN-9.3.md`. Wat ontbreekt of benaderd is: `LIMITATIONS.md` (sectie 9.3).
- **Stadslaag (Reality World Engine 3.0, `src/city/`):**
  - echte Overture Maps-data (release 2026-11-18.0) per stad in `data/world/city/<stad>.json`: gebouwen, wegen, spoor/tram, infrastructuur (banken, lantaarns, zebrapaden, haltes…), water, land, landgebruik en POI-categorieën;
  - zes steden: Oostende (referentie), Brugge, Gent, Brussel, Antwerpen en Luik (32 000–64 000 gebouwen per stad); ze laden automatisch op elke route die door hun bbox loopt;
  - gevels met verdiepingsbanden, kroonlijsten, ramen met diepte en interieurkaart, winkelpuien, balkons, deuren; straten met voetpad (stoeprand), fietspad en zebrapaden; straatmeubilair op echte OSM-posities; zee, strand en Zeedijk (Oostende); LOD-streaming per cel; nachtverlichting.
- **Station Oostende 4.0 (`src/stations/oostende40.js`):** volledig nieuw gebouwmodel (≈ 22 650 driehoeken): blauwsteensokkel, vleugels met pilasters, boogramen met zichtbare interieurs, balkons, mansardedak met dakkapellen, hoekpaviljoens met koepels, middenpaviljoen met thermenraam, klok, opschrift, glazen luifel, centrale koepel met lantaarn. 's Avonds verlichte ramen. Een reconstructie op basis van openbare beelden, geen bouwtekening.
- **Stations 4.0 — andere steden:** nieuwe gebouwmodellen voor Brugge (`brugge40.js`: modernistische vleugels met lintramen, 30 m glazen hal, fietsenstallingen), Gent-Sint-Pieters en Antwerpen-Centraal (`historic40.js`: vleugels met mansardedaken, boogramen met interieurs, torens met klokken, koepel met lantaarn) en Brussel-Zuid (`buildModern40`: kantoorblok met rastergevel, glazen inkomhal, tweetalig opschrift). Navigatieknopen ongewijzigd; alle knopen bereikbaar (node-controle). Luik-Guillemins behoudt het 6.0-model.
- **Lopen zonder teleport:** straat → stationsplein → hal → perron → trein, met hysterese op de grens station/stad; A*-navigatie in de stad (`cityNav.js`); stationsnavigatie naar perron of deur.
- **M7:** het bovendek is nu echt bereikbaar via de trap in het instapportaal. Voorheen blokkeerde de ruimte onder de trap de trap zelf (gevonden door de nieuwe praktijktest; unit-test toegevoegd).
- **Speler:** zichtbaar geanimeerd personage (1e/3e persoon), zitten/opstaan in de trein, lopen in een rijdende trein (lokale treincoördinaten).
- **Levende stad (`src/city/cityLife.js`):**
  - auto's en (generieke) bussen rijden over de echte wegengraaf: kiezen aan kruispunten, respecteren eenrichtingsstraten, remmen voor bochten, houden afstand tot hun voorligger en stoppen voor de speler;
  - voetgangers lopen over voetpaden en trottoirs naar een doel dat van het uur afhangt (spits → station/haltes, overdag → winkels, avond → horeca); 's nachts minder volk.
- **Kusttram (alleen Oostende):** sporen en haltes uit de Overture-data, met lijnen in beide richtingen (De Panne / Knokke). Meerijden met ticket (€ 2,50 spelgeld) of zelf besturen (B, T = deuren, W/S). Andere steden krijgen géén verzonnen tramlijnen.
- **Bedieningsfixes:** de zitcamera behoudt de kijkrichting (keek voorheen in de eigen rugleuning); Escape sluit eerst de RailPhone; zetels naast het trapgat van de M7 zijn enkelzits aan het raam (het gangpad was 0,37 m en onbereikbaar). Nieuwe e2e-test `controls93` (toetsenbord en mobiele touch met echte invoer).
- **RailPhone 1.0 (`src/ui/railphone.js`):** 12 apps: Kaart, Vervoer, Tickets, Weer, Bank, Camera, Galerij, Hotels, Woningen, Jobs, Berichten, Instellingen.
- **Interactieve gebouwen:** winkels met soort uit de Overture-categorie, openingsuren en assortiment, met **fictieve namen**; producten bekijken en kopen met spelgeld.
- **Woning en hotel:** appartement huren, hotel boeken en inchecken, slapen = echte tijdsprong naar 07:00 (dienstregeling opnieuw opgewarmd). In de Live-modus wordt slapen geweigerd (echte klok).
- **Economie:** alleen spelgeld; geen echte betalingen, geen gokmechanismen en geen microtransacties. Klaargezet voor Career 9.4.
- **Savegame:** open-wereldtoestand (positie, ruimte, portemonnee, woning, hotel) wordt mee opgeslagen; oude saves blijven laden.
- **Behouden uit 9.2:** alle routes, treinen, beveiliging, fysica, Live/Simulatie/Offline, WebGPU/WebGL2 en platformen.
- **Niet in 9.3** (eerlijk, zie LIMITATIONS): een nieuw stationsgebouw voor Luik-Guillemins; nieuwe treininterieurs voor Desiro/ICE 4/Eurostar/TGV; nieuwe geluidsopnames; busdienstregelingen; FPS-metingen op echte hardware.

## 9.2 – RAILWAY SIMULATION PRO (branch `railway-pro-92`)
Details en de herkomst van alle waarden: `docs/PHYSICS-9.2.md`. Eigen API's: `docs/OWN-APIS.md`.
- **Fysica 3.0:**
  - tractiekrommen en vermogensgrens;
  - Davis-weerstand met helling en bogen;
  - massa inclusief reizigers en lading;
  - Curtius-Kniffler-adhesie met toestandsfactoren (nat, sneeuw, bladeren, ijzel), zandstrooiers (toets 0), ASR/WSP;
  - pneumatische, ep- en elektrodynamische rem met remopbouwtijd en noodrem; remwegvoorspelling in de HUD;
  - multi-massa-koppelkrachten (koppelingsbreuk mogelijk);
  - energiemeter met terugvoeding;
  - cabinebeweging en wisselschokken;
  - geen stroom in spanningsloze secties (bovenleidingsstoring).
- **Beveiliging 3.0:**
  - niveau per systeem (`SYSTEM_INFO`: uitgebreid of vereenvoudigd);
  - ETCS-DMI (toegestane, waarschuwings-, SBI- en EBI-snelheid, doel, releasesnelheid);
  - PZB, TBL1+, ATB, TVM, KVB, AWS/TPWS, ZUB en andere systemen; zie de tabel in `docs/PHYSICS-9.2.md`.
- **Netwerk 3.0 (`src/railway/network.js`):**
  - berijdbare zijsporen, alleen met een echte OSM-aansluiting (7 van 79 op Oostende–Brussel);
  - omlegbare, vergrendelde wissels (toets 7); openrijden geeft een noodremming;
  - conflictdetectie voor AI-treinen, dwergsein bij het uitrijden, stootjukken;
  - opgestelde wagens met echte voertuiglengtes; koppelen (8), ontkoppelen (9) en kopmaken (6).
  - Er zijn geen verbindingen verzonnen.
- **Cabine:**
  - koude start met een volledige opstartvolgorde: batterij, stuurpost, hulpcompressor, pantograaf, hoofdschakelaar, compressor, hoofdleiding, remproef;
  - moeilijkheidsgraden Beginner, Normaal, **Realistisch** (nieuw) en Expert;
  - checklist, DMI en extra meters in de HUD.
- **Gebeurtenissen:**
  - nieuw: lage adhesie (bladeren of ijzel), bovenleidingsstoring, deurstoring, defect aan de eigen trein, perronwijziging, vertraging en evacuatie (zonder slachtoffers);
  - frequentie en zwaarte instelbaar in de instellingen.
- **Geluid:**
  - `tools/assets/import_sounds.py`: import van WAV/FLAC/MP3/M4A met licentiecontrole (geen NC/ND; SA alleen expliciet), normalisatie, lus, SHA-256-manifest en CREDITS;
  - nieuwe geluidsrollen in de motor, elk met synthetische terugval.
- **Live 2.0:**
  - echte vertrekken sturen AI-treinen: vertraging, afschaffing (alleen nog niet vertrokken treinen) en perronwijziging;
  - voertuigposities worden op het spoor gelegd (≤ 80 m), met het type gps, geschat of gepland.
- **OVFlow en Wheaterflow:**
  - de 9.1-tekst die ze als niet-gevonden publieke API behandelde, is gecorrigeerd: het zijn eigen projecten van de eigenaar;
  - configureerbare adapters (`server/hub/providers/ownProjects.mjs`, `config/*.example.json`); het token staat alleen in een omgevingsvariabele;
  - de endpoints zijn nog niet bekend.
- **Prestaties:**
  - GLB-lader met meshopt en Draco (decoders van three r187);
  - optionele compressietool `tools/assets/compress_glb.mjs`, niet toegepast op de game-assets.
- **Tests:**
  - 7 nieuwe unit-testbestanden (29 tests);
  - e2e `shunt92.cjs` en `pro92.cjs`;
  - stationscheck voor 6 Belgische stations.

### 9.2 vervolg – ontbrekende onderdelen
- **Overloopwissels (echt, uit de spoorweggraaf):** 4.873 op 173 routes via `tools/routegen/crossovers.mjs`; zichtbaar in het spoor (wissels, aandrijvingen) en bedienbaar met **7**.
  - Tegenspoor met vastgelegd traject tot de overloop terug (≤ 20 km); geweigerd bij een halte op het traject, een tegentrein binnen 3 km of een bezette of vergrendelde wissel.
  - Tegentreinen worden vastgehouden, AI-treinen krijgen flankbescherming; max. 40 km/h op tegenspoor; openrijden van een omgelegde overloopwissel geeft een noodremming.
- **Kopmaken te voet (Y / E):** door de trein lopen via de doorgangen tot de andere stuurpost.
  - Opgelost: M7-dubbeldekker was onbegaanbaar (gangpad onder de trap 0,30 m, botsing van de stoelen in het gangpad, verkeerd niveau na een doorgang). Dit gold ook voor reizigers in de passagiersmodus.
- **Beveiliging:** TBL1+, ATB-EG (met Vv), KVB en ZUB/Signum zijn nu uitgebreid (geheugenlamp, remcriterium, remingreep met opheffen, remcurven met vrijgavesnelheden, VISU 000/00/b/FU, gong/bel).
- Tests: `crossover92` (5), `atp92ext` (5), e2e `xo92` en `walk92` (WebGL2 en WebGPU).

## 9.1 – LIVE EUROPE (branch `live-91`)
- **Drie wereldmodi** in het ritscherm: **Live World** (echte klok, echt weer, echte vertrekken), **Simulatie** (zoals voorheen) en **Offline** (geen enkel netwerkverzoek; live weer uitgeschakeld). Zie `docs/LIVE.md`.
- **RailWorld API Hub** (`/api/v1`, in `server.mjs`, map `server/hub/`): één toegangspunt voor alle live bronnen, zonder externe pakketten:
  - cache in geheugen en op schijf; laatst bekende gegevens bij uitval (`stale`);
  - herhaalpogingen met Retry-After, fair-use-tempo per host, ETag en HTTP-Range;
  - foutstatus per bron; `RW_LIVE=off`.
  - Eigen GTFS-Realtime-decoder (protobuf, incl. OVapi-uitbreidingen), ZIP-lezer die via HTTP-Range alleen de nodige bestanden uit een GTFS-archief van 240 MB haalt, GTFS-tijdzonelogica.
- **Bronnen, echt getest:**
  - Open-Meteo: weer;
  - iRail: België, vertrekken met vertraging, perron, afschaffing en bezetting, plus ritten;
  - OVapi GTFS-RT: Nederland, treinupdates, GPS-posities van bus/tram/metro/veer, meldingen;
  - OVapi GTFS: haltes, CC0;
  - gtfs.de: Duitse langeafstandsdienstregeling, gepland;
  - WeatherFlow is voorbereid (token nodig, niet getest).
- **Live World in het spel:**
  - vertrekborden (3D-bord, perronschermen, bordvenster) met echte vertrekken, een LIVE- of GEPLAND-label en bronvermelding;
  - omroepen bij echte vertragingen ≥ 5 min, afschaffingen en perronwijzigingen;
  - reizigersdrukte afgeleid uit echte vertrekken en bezetting;
  - storingskans in de gesimuleerde dienst volgt het echte vertragingsniveau;
  - live weer via de hub.
  - De treinen in de 3D-wereld blijven gesimuleerd en dat staat erbij.
- **Live-kaart** (Europakaart → Live-posities): echte GPS-posities, geschatte posities uit realtime-tijden, geplande posities en gesimuleerde treinen, elk met een eigen symbool en een teller. Klik voor details.
- **Docker** voor de thuisserver (HP EliteDesk): `docker compose up -d --build`, doel `full` (spel + hub) of `hub` (±240 MB), gezondheidscontrole, data-volume, `.env.example`.
- **Licentiecontrole** van alle databronnen voor 10.0 (`/api/v1/sources`, `LICENSES.md`, `docs/LIVE.md`).
- Tests:
  - `tests/hub91.test.mjs` (unit);
  - `tools/live/hubcheck.mjs` (echte bronnen);
  - `tests/e2e/live91.cjs` (WebGL2 en WebGPU apart: Live, Offline, Simulatie, zonder hub, live-kaart).

## 9.0 – BEYOND REALITY (tussenstand, in ontwikkeling)
### Real World Quality Expansion (branch `quality-9`)
- **KTX2-textuurcompressie**: alle 24 gescande PBR-sets (Poly Haven, CC0) bestaan nu ook als KTX2 (Basis UASTC + zstd, met mipmaps; 144 bestanden in 1k en 2k), gebouwd met `tools/assets/build_ktx2.mjs` (KTX-Software 4.4.2, SHA-256 vastgepind). De transcoder kiest per GPU een gecomprimeerd formaat (BC7, ASTC of ETC2), wat ongeveer 4× minder videogeheugen per textuur kost dan uitgepakte JPG's. Zonder ondersteuning of bij een fout wordt per textuur teruggevallen op de JPG; Instellingen-sleutel `ktx2: false` zet het uit. De KTX2-bestanden zijn op schijf groter dan de JPG's (352 MB tegenover 266 MB): de winst zit in GPU-geheugen en laadtijd op de GPU, niet in downloadgrootte.
- Opgelost tijdens het testen: met KTX2 bleef de start hangen op "Treinverkeer plaatsen…" omdat de terreinmenging pixels van de textuur op de CPU uitleest, wat met een GPU-gecomprimeerde textuur niet kan. De 9 terreinlagen gebruiken daarvoor nu eenmalig de JPG (daarna vrijgegeven); een mislukte laag wordt neutraal in plaats van de start te blokkeren.
- **Nieuwe Poly Haven-materialen (CC0)**: geleidetegels, staalplaat, gegalvaniseerd staal, groen geverfd staal (1k/2k + KTX2); materiaalsleutels `tactile`, `steel`, `galv`, `steelGreen` in `materials.js`.
- **Wegverkeer**: auto's, bestelwagens, vrachtwagens en bussen rijden op de echte OSM-wegen in elke geladen wereldchunk (`src/world/roadTraffic.js`): rechts rijden, snelheid per wegklasse, volgafstand, keren aan doodlopende einden; één instanced mesh per voertuigtype per chunk. Dichtheid volgt het gebouwprofiel; `roadTraffic: false` zet het uit. Eenvoudige generieke voertuigvormen, geen merken.
- **Voorruitregen en ruitenwissers** (`src/trains/windshield.js`): druppels in meters op het echte ruitvlak, groter en sneller bij hogere snelheid, luchtstroom duwt grote druppels omhoog; de wisser veegt exact de doorlopen sector; sneeuwvlokken; in tunnels droog. Regenspatten (ringen) op de grond rond de camera en geen regen binnen de cabine.
- **Nieuw hoofdmenu**: merk met logo, primaire knoppen, spelmodi als kaarten met beschrijving, secties Spelen/Verkennen/Maken, systeembalk; responsief tot 390 px breed. Alle knoppen en sneltoetsen behouden.
- **Platformlaag** (`src/platform/`): detectie van web/PWA/desktop, opslag-abstractie, voorbereide account- en licentiediensten die in 9.0 **uitgeschakeld** zijn (`ACCOUNTS_ENABLED=false`, `LICENSING_ENABLED=false`). Electron-desktopschil in `platform/desktop/` (eigen `rw://`-protocol; doelen Windows NSIS en Linux AppImage voorbereid, nog niet gebouwd). Zie `docs/PLATFORMS.md`.
- **Licenties**: `LICENSES.md` vermeldt per bron of commercieel gebruik en verspreiding is toegestaan (CC0/PD/MIT/Apache-2.0/CC BY; geen NC/ND/SA).
- Tests: `tests/e2e/quality90.cjs` (KTX2 tegenover JPG op hetzelfde standpunt, wegverkeer), `windshield90.cjs`, `desktop90.cjs`, unit `roadtraffic90` en `platform90` – WebGL2 en WebGPU apart.

### Grafische effecten (branch `gfx-9`)
- **WebGPU: fysieke lucht en volumetrische wolken** – de atmosfeer- en wolkenshader van WebGL2 is naar WGSL overgezet (zelfde parameters, halve-resolutie-pass met tijdelijke menging); hoogtemist (`scene.fogNode`) en automatische belichting (asynchrone HDR-meting) werken nu ook in WebGPU.
- **Lichtstralen (god rays)** in beide renderers met hetzelfde algoritme: 40 stappen naar de zon op het scherm; alleen de onbedekte zonnekern is bron (drempel relatief t.o.v. de zonhelderheid, dus renderer-onafhankelijk), zodat masten, bomen, gebouwen en bovenleiding het licht blokkeren. Volgt zonnestand, bewolking, mist en nacht; uit te zetten met `godrays: false`.
- **Neerslag**: regen en sneeuw/hagel zijn camera-gerichte billboards met echte afmetingen (regenstrepen in de valrichting incl. wind en eigen snelheid, zachte ronde vlokken), 's nachts gedimd. Voorheen lijnen en punten – in WebGPU zijn punten altijd 1 pixel groot, waardoor sneeuw daar nauwelijks zichtbaar was.
- Tests: `tests/e2e/godrays90.cjs` (aan/uit/aan met vaste belichting en driftcontrole) en `tests/e2e/precip90.cjs` (zichtbaarheid en deeltjesgrootte), telkens apart voor WebGL2 en WebGPU.

### Professionele rij-HUD
- **Oorzaak van de ontbrekende/half verborgen HUD**: de toetsenbalk onderaan (vast gepositioneerd, loopt op 1366 px breed over 2–3 rijen) werd maar met een vaste 132 px ontweken, waardoor snelheidsmeter en panelen eronder verdwenen; daarnaast was de oude HUD versleepbaar en werd een opgeslagen positie niet binnen het scherm gehouden.
- Nieuwe rij-HUD (`src/ui/drivingHud.js`): grote snelheidsmeter met limietboog, overschrijdingsboog en toegestane snelheid van de treinbeveiliging; actuele maximumsnelheid; doelsnelheid en -afstand; volgende snelheidsbeperking, sein (beeld + afstand) en halte (afstand, spoor, geplande en verwachte aankomst, vertraging); bestemming en volledige lijst van volgende haltes; tractie- en rempercentage; helling; deuren, pantograaf, hoofdschakelaar, rijrichting; lampen van de actieve beveiligingssystemen (ETCS, TBL1+, PZB/LZB, KVB/TVM, … volgens de route) en dodemansknop; waarschuwing bij snelheidsoverschrijding; routeprofiel (8 km) met seinen, haltes, beperkingen en helling.
- Alle waarden komen rechtstreeks uit de simulatie (dienstregeling, seinen, `limitAt`, hellingsprofiel van de route); niets is vast ingevuld.
- Drie modi: **Uitgebreid**, **Compact**, **Realistische cabine** (DMI-stijl, verticaal planningsgebied) en Uit – knop ⇄ in de HUD of Instellingen → HUD.
- De HUD staat bovenaan en meet de werkelijke hoogte van de toetsenbalk/aanraakbediening (`--kbH`), zodat de bediening de meter nooit meer bedekt. Zichtbaar in alle camerastanden behalve fotomodus (bewust leeg beeld).
- Responsief: getest op 1366×768, 1920×1080, 1280×800, 1024×768 en 844×390 (smartphone liggend) in alle drie de modi – `tests/e2e/hud90.cjs` controleert zichtbaarheid, gelijkheid met de simulatiewaarden en geen overlap met de bediening.

### WebGPU-renderer (branch `webgpu-renderer`)
- Three.js r160 → r187 (lokaal meegeleverd in `vendor/three`, geen CDN). WebGL2-pad visueel gelijk aan r160 (zelfde camerastandpunten vergeleken) en de volledige e2e-regressieset slaagt.
- Nieuwe renderer op basis van `WebGPURenderer` met TSL-node-materialen: hemel (wolken, sterren, maan), triplanaire scans, terreindetail (9 lagen incl. spoorgrind), landgebruik, plassen/sneeuw, wind in bomen en gras, gevels met ramen, water. Post-processing via `RenderPipeline` (bloom, GTAO op ultra/cinematic, kleurcorrectie, vignet).
- Instellingen → Renderer: **Automatisch / WebGPU / WebGL2** (geldt vanaf de volgende rit). Automatisch kiest WebGPU wanneer de browser het aanbiedt; lukt de start niet, of verliest WebGPU het apparaat, dan volgt automatisch WebGL2 met een melding.
- De actieve renderer, GPU en eventuele terugvalreden staan in het Control Center, het diagnosescherm en het diagnoserapport.
- Prestatietest: nieuwe knop **WebGPU vs WebGL2 vergelijken** – zelfde route, camerarit en profielen per renderer, met een vergelijkingstabel en JSON-rapport. Bedoeld voor echte hardware (MacBook Air M4, HP ProBook 455 G8); in de ontwikkelomgeving zijn geen FPS gemeten.
- Bomen op afstand (impostors) waren in WebGPU donkere blokken: WebGPU negeert `setViewport` op een render target, waardoor elke soort over de hele atlas werd getekend. Opgelost; regressietest `tests/e2e/impostor90.cjs` vergelijkt de atlas per boomsoort met WebGL2.

### Next Generation Overhaul – fase 1 (stabiliteit) en fase 2 stap 1 (terrein)
- Wereldpakketten: het pakketmanifest was verouderd (143 van 614 hashes klopten niet → elke download faalde met "hash klopt niet"). Het manifest wordt nu bij elke volledige build opnieuw gegenereerd (`tools/package_full.py`) en een test bewaakt de hashes. Het pakketscherm herkent dat alle gegevens al in de installatie staan ("geen download nodig"); een offline kopie maken is optioneel.
- Nieuw diagnosescherm (🩺 in het menu, F6 in het spel): systeem/GPU/WebGPU-beschikbaarheid, controle van elk bestand van de installatie per categorie, wereldtellers (chunks, gebouwen, bomen, gras, stations, treinen, fototexturen, draw calls, geheugen), laatste fouten, JSON-export.
- Terrein: de tint van de gescande bodemtexturen (droog geelbruin gras) kleurde alle weiden en akkers verzadigd geel. Scanlagen worden nu per kleurkanaal genormaliseerd; de kleur komt uit het echte landgebruik, de scan levert alleen detail. Realistischer palet en variatie per perceel.
- Spoorcorridor: gras liep door tot tussen de stationssporen. Het landgebruik wordt nu gemaskeerd waar echte sporen en perrons liggen (per kant berekend uit het sporenplan) en daar ligt spoorgrind met een eigen CC0-scanlaag. Geen donkere golvende band meer aan de rand van het landgebruik.
- Daken: fotoscan-dakpannen/leien (CC0) in plaats van effen kleur.
- Voor/na-beelden (zelfde camerastandpunten, 10:30, zomer, swiftshader-software-rendering): `docs/compare/9.0-terrein/`.

### Ultimate Realism Update – deel 1 (M4-prioriteit)
* **Ingebouwde prestatietest** (Instellingen → Prestaties): vaste camerarit van 40 s over Köln–Frankfurt per profiel (`m4battery`, `m4balanced`, `m4quality`);
  gemiddelde FPS, 1%-low, frametijd p50/p95/p99, CPU-tijd, draw calls, heap; profieladvies en JSON-rapport. Eigen instellingen worden na de test hersteld.
* **Energiebesparing**: uit / altijd aan / automatisch op batterij (< 50 %, Battery Status API; niet in Safari). Max. 30 FPS en resolutie ≤ 85 %.
* Diagnose: draw calls en driehoeken tellen nu alle renderpasses van een frame (voorheen alleen de laatste post-processingpass).
* **Omlopende stationswissels**: tongen draaien om de hiel en lopen in ±3 s om volgens rijweg en spoorbezetting van de beveiliging.
* **Wind in vegetatie volgt het weer** (was vast): mist bijna windstil, storm sterk, met vlagen.
* **Binnenvaart**: droge-lading-, container-, tank- en duwschepen varen over echte OSM-rivieren en -kanalen, alleen waar het landgebruiksraster breed water toont.
* Rivieren en meren: het wateroppervlak had een dambordpatroon met gaten (schuine rasterbemonstering sloeg cellen over); opgelost.
* Wissels: een volledig omgelopen wissel trilde (liep elk frame een stukje terug); opgelost.

### Netwerk: 175 routes, 26.151 km, 3.009 stations, 15 landen
* **105 nieuwe echte routes** (`tools/routegen/routes90b.py`, gegenereerd met `bash tools/routegen/gen90b.sh`).
  * **Nieuwe landen:**
    * GB: West Coast Main Line London–Glasgow en East Coast Main Line London–Edinburgh (beide in etappes), plus London–Newport;
    * IT: Milano–Bologna–Firenze–Roma–Napoli–Salerno, Torino, Verona–Venezia, Verona–Brennero, Genova, Rimini, Pescara–Bari, La Spezia–Civitavecchia;
    * ES: alleen de normaalspoor-LAV (Madrid–Zaragoza–Tarragona, Valencia, Córdoba, Valladolid, Perpignan–Figueres);
    * SE: Västra en Södra stambanan, Västkustbanan, Mälarbanan, Ostkustbanan;
    * PL: Warszawa–Kraków/Gdańsk/Poznań/Łódź, Wrocław, Przemyśl, Rzepin;
    * CZ: Praha–Česká Třebová–Brno/Ostrava, Praha–Děčín, Plzeň, České Budějovice, Brno–Wien;
    * HU: Wien–Budapest, Debrecen, Miskolc, Szeged, Siófok, Pécs.
  * **Bestaande landen:** tientallen extra hoofd- en regionale lijnen in DE, FR, CH, AT, NL, BE en DK. De regionale lijnen hebben alle echte haltes (min. 1,2 km uit elkaar).
  * **Koppelroutes:**
    * Øresund (DK ↔ SE);
    * Fredericia–Odense (Jutland ↔ Funen/Seeland);
    * Leiden–Rotterdam;
    * Innsbruck–Brenner/Brennero (AT ↔ IT, met de echte Schmirntal-lus);
    * Salzburg–Schwarzach-St. Veit (Tauernbahn);
    * Zürich–Zug–Arth-Goldau (Gotthard);
    * Saint-Louis–Basel en de Basler Verbindungsbahn (DE ↔ CH).
* **Niet gemaakt of ingekort**, omdat de data niet klopt: zie LIMITATIONS.md. Er zijn geen verbindingen verzonnen.
* **Spoorweggrafen** voor GB, IT, ES, SE, PL, CZ en HU geïmporteerd (Overture/OSM). Stations zijn samengevoegd in `data/world/stations.json`.
* **Landgebruik en gebouwen** (Overture/OSM) voor alle nieuwe routes (`tools/import/overture_corridor.py`, `landcover_raster.mjs`).
### routegen
* Hoofd- en staartverlenging gemeten over minstens 40 m.
* Lussen en Z-overgangen opgeruimd, hoeken afgerond (Chaikin). Per route uit te schakelen met `keepLoops` of `noSmooth`.
* Optie `straightTail` en tussenpunten op het spoor (`{wp:[lon,lat]}`).
* Hoofdstations (majors) krijgen voorrang op halten bij de minimale stationsafstand.
* `RW_CC` kiest welke landengrafen geladen worden.
* Nieuwe hulpmiddelen: `segcheck.mjs` (vrije kortste route tegenover vogelvlucht), `kinkcheck.mjs` (zelfde controle als test p80) en `setvia.py`.
* `connections.mjs` voegt overstapstations samen op afstand (< 120 m) of op naam (< 1 km): 241 overstapstations.
### Kwaliteitsfase: treinen, cabines, stations
* **196 treintypes, 156 verschillende kopvormen.** Elke trein met `shape` in `data/trains.json` krijgt een eigen parametrisch model (neusprofiel, front, lampen, frontdeur, ramen, dakuitrusting). Meting: `node tools/trainmodels/uniq.mjs` (kopprofiel eerste 4,5 m, tolerantie 6 cm; identieke vorminvoer en hetzelfde echte type tellen één keer). Benaderingen, niet maatvast.
* **185 fysiek verschillende cabines.** `deriveCab` in `src/trains/cabVariants.js` leidt schermen (ETCS/PZB/KVB/TBL/ATB/GSM-R …), meters, lessenaar, pedaal, handrem en schakelaars af uit de echte kenmerken van elke trein. Plafondschakelaars (cabinelicht, koplampen, wissers, pantograaf, hoofdschakelaar, zand, deuren) zijn bedienbaar.
* **150 stations** met eigen parametrische reconstructie; kopstations gebruiken de echte eindzijde van de route (Frankfurt stond verkeerd op routes met een aanloopstuk).
* Onderdoorgangen hebben trapwangen; de looptest schaalt de tijdslimiet met de afstand.
* **Echte zij-, opstel- en emplacementsporen:** `tools/routegen/sidings.mjs` haalt uit de spoorweggraaf (OSM via Overture, ODbL) elk echt spoor dat 6,8–45 m naast een route ligt, buiten stationszones, tunnels, bruggen en overwegen. 22.795 sporen, 6.076 km over alle routes. Waar het echte spoor het hoofdspoor raakt, komt een wissel(aandrijving). Sporen tot 14 m van de hartlijn krijgen bovenleiding met portalen over alle sporen; het terrein eronder wordt vlak. Ook in doorlopende reizen (geografisch opgeslagen).
* **Wisselgeometrie** voor alle stationswissels en zijsporen (`turnout` in `src/railway/trackMesh.js`): wisselliggers die meegroeien tot voorbij het puntstuk, wisselstangen, taps toelopende tongen, een V-vormig puntstuk en geleiderails.
* **Nacht in de stad:** de echte OSM-gebouwen kregen 's nachts nooit verlichte ramen (`setOsmNight` werd niet aangeroepen); nu wel, gedimd. **Straatverlichting** langs echte OSM-straten (primary t/m residential/voetgangersgebied, om de 24–34 m, afwisselend links/rechts, niet bij het spoor): mast, armatuur en een lichtvlek op straat die alleen 's nachts zichtbaar is. Vanaf profiel medium. E2E: `tests/e2e/night90.cjs`.
* **Tunnels:** wand met betontextuur, ringvoegen om de 10 m, vochtstrepen en roet naar de kruin; dienstpaden met leuning aan beide kanten; vluchtnissen om de 50 m met bord om de 250 m; lichtgloed rond de tunnellampen. Unittest bouwt een echte tunnel (`tests/p90b.test.mjs`); een fout in de tunnelbouw liet het laden eerder stil hangen.
* Kopstations zonder eigen kophal gebruiken weer de geometrische kopzijde (regressie uit de Frankfurt-fix: 46 kopstations waren onbereikbaar).

### Treinen en compatibiliteit
* `tools/trains90.mjs` voegt **16 treintypes** toe voor de nieuwe landen. Het zijn varianten op bestaande vormfamilies, geen nieuwe 3D-vormen.
* De GLB-modellen worden met `tools/trainmodels/build.mjs` gebouwd.
* Railjet, Vectron, EC en TGV Duplex krijgen toelating voor de nieuwe landen. De X2000 is tweespanningsuitvoering voor de Øresund.
* `src/core/compat.js`: stroomsystemen en treinbeveiliging voor GB (AWS/TPWS), IT (SCMT), ES (ASFA/LZB), SE (ATC), PL (SHP), CZ (LS) en HU (EVM).
### Documentatie en hulpmiddelen
* `tools/coverage.mjs` schrijft `docs/coverage.json`, `docs/network_components.json` en `WORLD_COVERAGE.md`.
* Nieuwe documenten: `PERFORMANCE.md`, `WORLD_COVERAGE.md`, `COMPLETION_REPORT.md` en `PROGRESS.md`.

## 9.0.0 – BEYOND REALITY
### Spoorwegnetwerk (echte data, geen verzonnen verbindingen)
* **28 nieuwe routes** (4.014 km), gegenereerd met `tools/routegen` uit de echte OSM-spoorgraaf (Overture) en Terrarium-DEM:
  * **België:** Brussel-Zuid–Nijvel–Charleroi, Oostende–Brugge–Torhout–Roeselare–Kortrijk, Brugge–Zeebrugge, Antwerpen–Sint-Niklaas–Gent, Gent–Dendermonde–Mechelen, Hasselt–Mol–Herentals–Lier–Antwerpen, Hasselt–Diest–Aarschot–Leuven.
  * **Duitsland:** Köln–Düsseldorf–Duisburg–Essen–Bochum–Dortmund, Frankfurt–Hanau–Fulda, Fulda–Kassel–Göttingen–Hannover, Frankfurt–Aschaffenburg–Würzburg–Nürnberg, Nürnberg–Ingolstadt–München, München–Rosenheim–Salzburg, Mannheim–Stuttgart, Karlsruhe–Offenburg–Freiburg–Basel Bad Bf, Berlin–Wittenberg–Leipzig, Leipzig–Riesa–Dresden, Berlin–Stendal–Wolfsburg–Hannover, Hannover–Osnabrück, Osnabrück–Bad Bentheim–Hengelo–Amersfoort, Ulm–Augsburg–München, Hamburg–Bremen, Saarbrücken–Kaiserslautern–Mannheim.
  * **Nederland:** Utrecht–'s-Hertogenbosch–Eindhoven.
  * **Internationaal en overig:** Brussel-Zuid–Lille-Europe (LGV 1), Paris Gare de Lyon–Lyon Part-Dieu (LGV Sud-Est), Basel SBB–Zürich HB, Salzburg–Linz–St. Pölten–Wien Hbf.
* Per route: landgebruik en gebouwen uit Overture/OSM, een dienstregeling volgens het patroon van het echte aanbod (gegenereerd, niet officieel), en compatibele standaardtreinen (spanning, beveiliging, toelating).
* **Omwegcontrole.** Elke etappe is vergeleken met de afstand in vogelvlucht. Vijf omwegen door gaten in de graaf of de rijrichtingsvergrendeling zijn gecorrigeerd met echte tussenstations.
* **routegen:**
  * `surface`-stations sluiten stedelijke tunnelranden van meer dan 400 m binnen 3 km uit, zodat ICE's bij Frankfurt niet door de S-Bahn-tunnel rijden;
  * nieuwe optie `exclude` in `RailNetwork.route`.
* Niet gemaakt, omdat de data ontbreekt:
  * Paris–Strasbourg: Strasbourg-Ville staat niet in de stationsdata;
  * routes naar Italië (Milaan), Tsjechië en Polen: die landen zijn niet geïmporteerd.
### Motor en prestaties
* Auto-exposure (`src/rendering/eyeAdapt.js`):
  * één `readPixels` van 64×36 px per 0,5 s;
  * licht → donker in ±2,5 s, donker → licht in ±0,6 s;
  * begrensd op ×0,7–1,7; uit te schakelen in de instellingen.
* Profiel *Extreme Reality* (`extreme`) en namen van de profielen (Battery Saver … Extreme Reality).
* Een verborgen tabblad rendert en simuleert niets meer. Voorheen draaide het op 10 fps.
* Test die bewijst dat de fysica framerate-onafhankelijk is: 30/60/144 fps en haperende frames geven hetzelfde resultaat.
### Weer
* Nieuwe types: motregen, hagel (snelle korrels, bliksem) en rijp/vorst (bouwt op, wit waas, adhesie tot −30 %).
* WMO-codes 51–55 → motregen, 96/99 → hagel, helder en < −1 °C → vorst.
* Het live weer wordt tijdens de reis elke 10 spelminuten opnieuw opgehaald bij het station dat het dichtst bij de trein ligt.
### Voetgangers
* `game.navTargets()`/`navTo()` en een keuzelijst in de HUD: elk perron, winkels, ticketautomaat en uitgang.
* Derdepersoonscamera `tp` in passagiers- en conducteursmodus.
### Wereldpakketten en offline
* `tools/worldpacks/build.mjs` maakt `data/packs/manifest.json`: 10 pakketten met SHA-256 per bestand.
* `src/world/packs.js` is de downloadbeheerder. `sw.js` maakt offline spelen mogelijk.
### Control Center 3.0
* Live prestaties via BroadcastChannel.
* Dekking met doelen (25.000 km, 150 routes, 3.000 stations, 150 treinen) en datakwaliteit per route.
### Titel
* Het spel start als **RAILWORLD EUROPE 9.0 — BEYOND REALITY**. De oude titel "Treinsimulator Deutschland 2.0" in de HTML is vervangen.

## 8.1.0 – Stability & Accessibility
### P0 – tunnels
* **Wit scherm in tunnels opgelost.** Oorzaak: lichte mistkleur met een mistafstand die tot 250 m kromp. Nu donkere tunnelmist (`src/world/tunnelLight.js`), mistafstand ≥ 600 m, vloeiende in- en uitrit (`tunnelBlend`), gedempte zon en warm omgevingslicht. Muren, gewelf, kabelgoot, tunnellampen en sporen blijven zichtbaar.
* **Koplamp** zit nu aan de neus van de trein, schijnt in de rijrichting en wordt in de tunnel gedimd. Vroeger zat hij midden in het eerste rijtuig en verlichtte hij de cabine en de tunnelwanden wit.
### P1 – centrale loop-engine voor stations (`src/stations/walk.js`)
* **Maaiveldvloer** rond elk station: plein, ingang en straat zijn begaanbaar. Vroeger stonden sommige knooppunten buiten elke vloer.
* **Trapgaten:** vloeren boven een trap of helling worden uitgespaard, en ook de vloer *onder* een trap. Zo kan men niet meer boven een trapgat blijven zweven of onder de treden door lopen.
* **Zwevende botsblokken** boven trapgaten (automaten, wanden) worden verwijderd.
* **Ruimtelijke index:** een raster van 8 m voor vloeren en blokken. Dat versnelt de botsingscontrole, ook in grote stations.
* **Onzichtbare muren verwijderd:**
  * de perronrandblokken reikten tot 2 m onder het perron en sloten zo de voetgangerstunnel af;
  * de trapleuning stond dwars over de uitgang van de perrontrap en de roltrap;
  * Hamburg: de voetbrug overspande niet alle sporen, de glazen wand was gesloten en er ontbrak een trap van de hal naar de Wandelhalle;
  * kopstations (Frankfurt, Oostende): gesloten binnengevel, en het plein lag buiten de vloer.
* **Loopparameters centraal** (`WALK` in `player.js`): stap 0,5 m, val max. 0,65 m, straal 0,28 m (in treinen 0,22 m), ooghoogte 1,65 m.
* **Ontwikkelaarsmodus** (Instellingen → *botsingen en vloeren tonen*): toont botsblokken in rood, open deuren in geel, vloeren in groen, hellingen in blauw en trapgaten in magenta.
### P2 – naadloze reizigerservaring
* **Instappen vanaf het perron werkte niet.** De rijtuiginterieurs werden niet aangemaakt als men een open deur in liep, waardoor het instappen stil mislukte. Opgelost in `boardAt`. Instappen kan alleen bij een stilstaande trein met open deur.
* **Dubbeldeksrijtuigen (M6/M7, Dosto, KISS, TGV Duplex):**
  * gangpad benedendek: was 0,38 m, nu 0,58 m;
  * doorgang van portaal naar benedendek: was 0,32 m, nu 0,69 m;
  * geen zetels meer in de trap;
  * trapgat in de bovenvloer (zowel botsing als model), zodat men de trap op én af kan;
  * het oog blijft onder het plafond van het bovendek.
* **Alle 65 rijtuigtypes** zijn van eind tot eind (of tot de cabine) te belopen. Het middenpad is minstens 0,62 m. In regionale motorwagens staan geen zitbanken meer in het toilet.
* **Vloeiend lopen:** optrekken en natuurlijk uitlopen; instelbare wandelsnelheid en sprintfactor (Instellingen → *Lopen*). Muisgevoeligheid, loopbeweging (standaard uit) en de touch-joystick zijn ongewijzigd.
* **Navigatie** (`src/stations/nav.js`): de knop *🧭 Naar perron* berekent een looproute over de echte loopgeometrie naar het perron van de eerstvolgende trein. Groene pijlen op de vloer, met richting, afstand en *trap op/af* in de HUD. Dezelfde code levert het bereikbaarheidsrapport.
### P3 – stabiliteit
* **⟲ Speler herstellen:** terug naar de laatst geldige plek. Lukt dat niet, dan naar het stationsplein of het middenpad van het rijtuig.
* **Bereikbaarheidsrapport** `tools/stationcheck.mjs`: controleert alle 782 stations. Vanaf het plein moet elke plek bereikbaar zijn en loopt een gesimuleerde speler naar elk perron.

## 8.0.0 – Immersive Reality
### P0 – stabiliteit
* **Geometrie:** 180°-haarspelden aan kopstations verwijderd (`Route._dropHairpins`, o.a. Blankenberge, München Hbf, Stuttgart Hbf, Helsingør, St. Moritz, Lille, Troisvierges, Köln). Nieuw meetscript `tools/geomcheck.mjs` (elk 10 m: hoogtesprong, hellingsverandering, koerswijziging, verkantingsverandering, minimale straal).
* **Externe camera's** (volg, zij, drone): gedempte koers-only-baan, geen rol of schokken bij 30/60 fps of wisselende frametijd.
* **Invoer:** alle toetsen worden losgelaten bij focusverlies, tabwissel of geannuleerde aanraking (`Input.releaseAll`). Pijltjestoetsen ongewijzigd.
* **Prestaties:** adaptieve kwaliteitstrappen L0–L3 met hysterese bovenop de dynamische resolutie; lus begrensd op 10 fps bij pauze of verborgen tabblad.
* **Mobiel/iPad:** iPadOS krijgt het mobiele profiel; pinch-zoom, sleep-rondkijken (iOS-correctie), joystick-reset, grotere knoppen met safe-area, compacte HUD in liggende stand, draaihint in staande stand.
### P1 – immersief
* **Cabines:** 9 nieuwe cabinevarianten (BE/AT-locomotief, NL dubbeldeks en ICNG-achtig, BE Desiro-achtig en AM96, DK, LU dubbeldeks, ICE 4) bovenop de 6 basisindelingen.
* **GLB-treinen:** alle 84 modellen (31 families) opnieuw gebouwd met extra detail (dakgoten, deurgrepen, treeplanken, typeplaat, dakleiding, onderstelleidingen en kabelgoten).
* **Interieurs:** eerste klas (tapijt, armleuningen, leeslampjes, glazen tussenwand), restaurant- en bistrorijtuig (tafellinnen, lampjes, vitrine, krukken, menubord), slaaprijtuig (kussens, dekens, ladder, wastafel, rolgordijn).
* **Slapen in de nachttrein:** in een bed gaan liggen versnelt de tijd tot de volgende halte; wakker worden bij aankomst of bij interactie.
* **Grand Station Engine** (`src/stations/concourse.js`): dwarshal en galerij met roltrappen, lift, winkels en vertrekbord in Antwerpen-Centraal, Frankfurt (Main) Hbf, Oostende en Luik-Guillemins (als eindpunt).
* **Verticaal transport** (`src/stations/vertical.js`): echte liften (roepen, deuren, rijden) en roltrappen die de speler meenemen; trappen. Ook op brede perrons met onderdoorgang.
* **Winkels:** 8 winkeltypes met openingsuren, prijzen in lokale munt (EUR/CHF/DKK), portemonnee en aankopen (station en trein).
* **Alpen:** alpenweiden, rots naar helling en hoogte met gesteentelagen, puin, seizoensgebonden sneeuwgrens en boomgrens (ook in de vegetatie).
### P2 – wereld
* **Vrije internationale reisplanner:** van elk station naar elk station over meerdere routes (tot 5 delen), met controle op aansluitingen; resultaat meteen rijden of meerijden.
### P3 – extra's
* **Livreien op GLB-modellen:** eigen livreien herkleuren nu de GLB-vertexkleuren in plaats van terug te vallen op het procedurele model.
* **Fotomodus:** scherptediepte (Bokeh, focusafstand), brandpuntsafstand 14–200 mm, camerapad met sleutelposities en vloeiend afspelen, PNG tot 3× resolutie, fotobalk verbergen.
* **Museum:** de showroom is een museumhal (sokkel met spoor, wand, spots), met GLB-modellen, 4 belichtingssferen, draaitafel aan/uit, livrei-voorbeeld, 1–4 rijtuigen en PNG-export.
* **Loopbaan-opdrachten:** drie dagelijkse opdrachten (dienst, stipte dienst, nachtdienst, winterdienst) met bonus en XP.
* **Uitdagingen:** 4 nieuwe (Oostende, Antwerpen-Centraal, Ourthedal, Luxemburg).
* **Menu:** knop Reisplanner.

## 7.2.0 – P3: speelmodi, editors, cosmetisch
* **Uitdagingen** (nieuwe speelmodus): 8 vaste ritten op de nieuwe routes (o.a. Gotthard in de winter, Nachtregen naar Berlijn, Comfortabel over de Bernina, Storingsdag in het Zwarte Woud). Elke uitdaging heeft meetbare doelen op het ritrapport (stiptheid, stopnauwkeurigheid, veiligheid, energie, comfort, totaalscore, aantal haltes, rood sein voorbij, noodremmingen, beveiligingsingrepen). Het eindrapport toont per doel gehaald of niet gehaald. De beste score per uitdaging wordt bewaard.
* **Willekeurige dienst** (nieuwe speelmodus): kiest een route, een toegelaten personentrein, de rijrichting, een tijd en weer dat bij het seizoen past.
* **Scenario-editor**: kies route, trein (alleen toegelaten treinen), traject, tijd, seizoen, weer, moeilijkheid, verkeer, storingen en doelen. Opslaan in de browser, spelen, exporteren als JSON en importeren. Geïmporteerde bestanden worden gevalideerd (onbekende velden en waarden worden genegeerd of begrensd).
* **Livrei-editor**: eigen kleuren per treintype (romp, streep, front, ramen), 5 voorinstellingen, live voorbeeld, terugzetten naar standaard. Een trein met eigen livrei gebruikt het procedurele model.
* **Fotomodus**:
  - 7 filters, live zichtbaar en meegenomen in de opgeslagen foto;
  - vignet en bijschrift met route, trein en tijd;
  - fotobalk met knoppen; sneltoetsen 1–7, 0, 9 en Enter.
* **Fix**: beste score van een uitdaging werd overschreven door een lagere, wel gehaalde poging.
* Tests: `tests/p3.test.mjs` (5 tests), e2e `tests/e2e/p3.cjs`.

## 7.1.0 – P1/P2: treinen, netwerk, weer, winkels, wegverkeer
* **31 GLB-treinfamilies** (was 17), 84 modellen. Nieuw: NS VIRM, NS ICNG, CFL KISS, NMBS AM96, NMBS AM08, ÖBB Cityjet, DSB IR4, SBB Re 460 + rijtuigen, NMBS I11-rijtuigen, NMBS M6 (eigen livrei), IC2 (dubbeldeks), BR 185, Eurostar (e320-type) en Ouigo (dubbeldeks). Livreien zitten in het model, daarom één model per treintype.
* **20 nieuwe routes, 42 in totaal, 5.034,0 km** (was 22 / 2.605 km). Alpen: Gotthard-Bergstrecke, Berninabahn, Semmering, Arlberg, Tauern, Zürich – Chur, Basel – Bern, Bern – Interlaken. Duitsland: Geislinger Steige, Linke Rheinstrecke, Moselstrecke, Schwarzwaldbahn, Hamburg – Berlin. Benelux/Frankrijk: Amsterdam – Arnhem, Zwolle – Groningen, Liège – Namur – Charleroi – Mons, Sélestat – Mulhouse – Saint-Louis. Denemarken: Kystbanen, Fredericia – Aarhus, Aarhus – Aalborg. Allemaal met OSM-spoorgeometrie, DEM-hoogtes, landgebruik/gebouwen (Overture), dienstregeling en alleen toegelaten treinen.
* **Weer op oppervlakken** (`src/weather/surfaceFx.js`): plassen op perrons, asfalt, beton en terrein bij natheid (donkerder en spiegelend), sneeuw die geleidelijk naar boven gerichte vlakken bedekt. Ruis in wereldcoördinaten, stabiel bij verschuiving van de oorsprong.
* **Betreedbare winkels**: winkels zijn nu echte ruimtes met deuropening, vloer, wanden, verlichting, schappen en toonbank. Ze staan in de onderdoorgang van stations met onderdoorgang (dus ook bij stations met een echt OSM-gebouw) en in de procedurele stationshallen.
* **Wegverkeer**: zes voertuigtypes (hatchback, sedan, stationwagen, bestelwagen, vrachtwagen, bus) met koplampen en achterlichten; drie voertuigen per rijstrook per overweg met volggedrag (afstand houden, aanschuiven in de rij).
* **Bugfix**: een onbekende weernaam (bijv. `rain`) gaf een NaN-weertoestand en een volledig zwart beeld. Nu alias/terugval (`weatherType`).
* **Routegenerator**: landen worden alleen bepaald tussen eerste en laatste station (een doorloop over de grens gaf foutieve toelatingseisen).
* Tests: `tests/p2.test.mjs` (5 tests); e2e `tests/e2e/shop.cjs` (nieuw).

## 7.0.1 – P1: treinen en stations
* 14 nieuwe GLB-treinfamilies (samen 17, 51 modellen): ICE 1, ICE 4, ICE T, KISS-, FLIRT-, Coradia-, Desiro HC-, Mireo- en Talent 2-type, S-Bahn 423, IC (BR 101), NMBS HLE 18 + M6, EC (BR 193), ÖBB Railjet. Locomotieven hebben een kop aan beide zijden.
* 12 nieuwe individuele stations (samen 15): Antwerpen-Centraal, Brussel-Zuid, Gent-Sint-Pieters, Brugge, Leuven, Mechelen, Amsterdam Centraal, Rotterdam Centraal, Aachen Hbf, Luxembourg, Paris-Nord, Namur.
* Tests: `tests/p1.test.mjs`; e2e `glbtrains.cjs`, `cabs.cjs` en `megastations.cjs` nemen nu een lijst treinen/stations.

## 7.0.0 – "Ultimate Smooth Reality" (P0: rijcomfort, camera, prestaties)
* **Schuddende cabine opgelost.** Er waren drie oorzaken:
  1. De fysica liep op een vaste stap van 1/30 s, maar de weergave werd **niet geïnterpoleerd**. Bij 60 FPS stond de trein daardoor om het andere frame stil.
  2. De camera werd **vóór** het plaatsen van de trein bijgewerkt, waardoor hij één frame achterliep op de cabine.
  3. Drie kunstmatige sinustrillingen stonden standaard aan.

  Nu interpoleert de weergave tussen de fysicastappen, volgt de camera de actuele cabinetransformatie, en staan alle effecten standaard uit (preset Stable).
* **Wagenkanteling** komt uit een verkantingsprofiel dat over ±24 m gemiddeld wordt. Vroeger kwam ze uit getrapte boogstraal-buckets, wat sprongen gaf.
* **Floating origin**: de oorsprong verschuift nu vóór het plaatsen van treinen en camera, zodat er geen verspringing van één frame meer is.
* **Camera-instellingen**:
  - presets Stable, Realistic en Cinematic;
  - trillingen, zijwaartse en verticale beweging, kanteling en vloeiendheid, elk van 0 tot 100 %;
  - camerahoogte en camera-afstand;
  - vloeiende overgang bij het wisselen van cameramodus;
  - loopbeweging van de reiziger standaard uit.
* **Prestaties**:
  - profielen MacBook Air M4 (Batterij 30 FPS, Gebalanceerd 60 FPS, Kwaliteit) en Mobiel;
  - handmatige FPS-limiet 30, 45, 60, 90 of 120;
  - dynamische resolutie op basis van gemeten frametijden.

  Een Mac zonder touchscreen start standaard met M4 Gebalanceerd, een mobiel toestel met Mobiel.
* **Bedieningsbalk**:
  - een tweede rij met deuren, hoorn, licht, wissers, pantograaf, hoofdschakelaar, beveiliging, camera, kaart en hulp;
  - de toetsen worden gelezen uit dezelfde tabel die de cabine gebruikt;
  - klikbaar en geschikt voor aanraking, met instelbare knopgrootte;
  - F1 toont een volledig bedieningsoverzicht.

  De pijltjesbediening is ongewijzigd.
* **Vertrekken**: tractievergrendeling zolang de deuren open zijn. Een vak toont waarom de trein niet vertrekt (deuren, rem, noodrem, pantograaf, hoofdschakelaar, rijrichting, beveiliging, rood sein).
* **Diagnose** (F3): frametijd-percentielen, CPU-tijd, draw calls, chunks, treinen, reizigers en resolutieschaal. F4 exporteert een JSON-rapport.
* **Tests**: `tests/v7.test.mjs` (6 tests) en `tests/e2e/motion.cjs`.

## 6.0.0 – RailWorld Europe 6.0 "Continental Reality"
Uitbreiding van 5.0, niets is verwijderd. Wat niet of maar gedeeltelijk gehaald is, staat in `LIMITATIONS.md`.

### Camera (A)
* Oorzaak van de 5.0-regressie gevonden: de zijcamera hing 0,6 m boven het overkappingsdak van het naburige perron.
* Nu wordt een straal van doel naar camera getrokken. De camera zakt eerst onder de dakrand en wordt pas daarna ingekort. Dunne palen en kolommen tellen niet als obstakel. Geldt voor de zij-, achtervolg- en cinematische camera.

### Continentale wereldlaag (B)
* `src/world/continental.js` stelt meerdere routes samen tot één doorlopend spoor in één gemeenschappelijk coördinatenstelsel.
  - Hoogtedata, landgebruik en OSM-objecten van de bronroutes worden tijdens het spelen affien herprojecteerd, niet gekopieerd.
  - Een eigendomsraster bepaalt per plek welke bronroute geldt.
* **7 doorlopende reizen** (`data/routes/journeys.json`, gemaakt door `tools/routegen/journeys.mjs`): Oostende – Frankfurt (524,7 km), Oostende – Keulen (348), Oostende – Amsterdam (341), Amsterdam – Brussel (230,2), Oostende – Knokke (118,2), München – Innsbruck (162,6) en Hamburg – København (517,5).
  - Elke overgang is gecontroleerd: geen sprong, geen knik, geen kopmaken. De standaardtrein moet op elk segment toegelaten zijn.
  - Onderzochte maar geweigerde koppelingen (o.a. Innsbruck – Brenner wegens kopmaken) staan met reden in `journeys.mjs`.

### Nationale seinlogica (C)
* Per land eigen dodemansinrichting, seinvorm, seinbeeldnamen en balises: SIFA (DE) en VACMA (FR, remt pas na 60 s) als dodemansinrichting; seinvormen ÖBB-lichtsein (AT), Signal L (CH), SNCF-cible (FR), NMBS (BE), ProRail (NL) en Banedanmark (DK).
* Ks-seinen, Zs3 en SIFA verschijnen niet meer buiten Duitsland.

### Treinmodellen (D)
* `tools/trainmodels`: eigen procedurele modelpipeline.
  - geloft koetsprofiel, conforme vlakken, supersampled livrei;
  - eigen GLB-schrijver met `KHR_mesh_quantization`.
* **9 eigen GLB-modellen** in `assets/trains/` (ICE 3, TGV Duplex, NMBS M7: kop-, tussen- en stuurrijtuigen). Licentie CC0-1.0; manifest met SHA-256.
  - Drie LOD-niveaus, bijvoorbeeld 120.560 / 26.080 / 4.360 driehoeken voor het ICE 3-eindrijtuig.
  - Draaiende wielstellen en schuifdeuren.
  - Geen merknamen of logo's.

### Cabines en interieur (E/F)
* De cabine volgt de schuine voorruit van het GLB-model (`cabEye`). Elk type heeft een eigen inrichting:
  - **ICE 3:** omsluitende lessenaar, treinbusscherm en glazen scheidingswand.
  - **TGV Duplex:** analoge klokken, ampèremeter en VACMA-pedaal.
  - **NMBS M7:** ETCS-DMI met softkeys en een gele combihendel.
* **Nieuw M7-dubbeldeksinterieur**: drie niveaus, trappen, 2+2- en 2+1-zitplaatsen. De dekhoogtes zijn afgestemd op de ramen en het dak van het model.

### Megastations (G)
* `src/stations/landmarks.js`: drie individueel herbouwde stations. Het zijn **geloofwaardige reconstructies**, niet maatvast.
  - **Liège-Guillemins:** wit stalen en glazen gewelf over alle sporen, met lange luifels.
  - **Frankfurt (Main) Hbf:** kopstation met parallelle tongewelfhallen en een zandstenen kopgebouw.
  - **Oostende:** kopstation met een stenen stationsgebouw: middenpaviljoen met leien dak en lantaarn, en hoekpaviljoens.
* OSM-gebouwen in de zone van deze stations worden onderdrukt, zodat ze niet dubbel staan.

### Netwerk (H)
* 3 nieuwe routes uit de echte spoorweggraaf, DEM en OSM-landgebruik:
  - **Innsbruck – Brenner:** 33,6 km, 572 tot 1347 m, 11 tunnels.
  - **Gouvy – Liège-Guillemins:** lijn 42/43 door de Ardennen, 78 km.
  - **Frankfurt-Louisa – Mannheim:** Main-Neckar-Bahn, 85,5 km.
* In totaal 22 routes en 2.605 km.
* De routegenerator knipt een te lange aanloop binnen lange graafranden af op 2,2 km.

### Toetsenbordbediening
* Nieuwe bediening voor **alle** treintypes:
  - ↑ tractie+, ↓ rem+, → tractie−, ← rem−;
  - spatie: noodrem;
  - WASD blijft als tweede binding.
* Waarden veranderen geleidelijk zolang een toets ingedrukt is. De snelheid volgt de echte tijd, zodat de bediening bij een lage framerate niet traag wordt.
* **Toetsenbalk** onderaan het scherm (`src/ui/keyControls.js`):
  - de vier pijltjestoetsen en de noodrem, met hun functie;
  - een toets licht op zolang hij ingedrukt is;
  - tractie- en rempercentage met balkjes;
  - klikbaar met muis of vinger.
* **Aanpasbare bindingen** in Instellingen: twee per functie, één toets per functie, en een knop om de standaard te herstellen.
* Geen scrollen tijdens het rijden. Geen conflict met de vrije camera, de fotomodus of de reizigersmodus. Cmd- en Ctrl-sneltoetsen van de browser blijven werken.
* De noodrem (ook een gedwongen remming door PZB, LZB, SIFA of ATP) telt als 100 % rem in de weergave.

### Overig
* Versie 6.0.0.
* Nieuwe tests: `tests/v6.test.mjs` (10) en de e2e-tests `seamless`, `glbtrains`, `trainmodels`, `cabs`, `megastations` en `keyboard`.
* `compare_versions.cjs` met `SET=v6` en vaste standpunten.

## 5.0.0 – RailWorld Europe 5.0 "Next Generation Reality" (eerste fase)
Gebouwd volgens de terugvalprioriteit uit de opdracht: assetpipeline, gedetailleerde treinen, unieke cabines, realistischere stations, nieuwe internationale verbindingen. Wat niet gehaald is, staat met cijfers in `LIMITATIONS.md`.

### Assetpipeline (nieuw)
* `tools/assets/fetch_assets.mjs`:
  - controleert per asset de licentie **aan de bron**: Khronos `metadata.json` (`legal`), het LICENSE-bestand van Kenney (MIT) en dat van kayquer (CC0);
  - downloadt het model en berekent de SHA-256;
  - optimaliseert met glTF-Transform: dedup, prune, weld, kwantisatie en WebP-texturen;
  - maakt een LOD1 met meshoptimizer;
  - schrijft `assets/manifest.json` en `assets/LICENSES.md`.
  - Een niet-bevestigde licentie leidt tot weigering met melding, niet tot stil overslaan.
* **38 assets** opgenomen, 0 geweigerd: 9 PBR-modellen (Khronos), 5 Kenney en 24 kayquer. Licenties: 26 CC0, 5 CC-BY 4.0, 5 MIT, 2 gemengd. Samen 5,9 MB.
* `src/assets/AssetManager.js`:
  - GLTFLoader met cache;
  - normalisatie naar echte hoogte;
  - InstancedMesh + `THREE.LOD`;
  - geanimeerde modellen met skelet (wandelende reizigers, vossen) via SkeletonUtils + AnimationMixer, alleen bijgewerkt binnen 250 m.
* `src/assets/scatter.js`: koeien en hekken in weiden, boomstammen en stronken in bos, rotsen, struiken, bloemen en grassen volgens het echte landgebruik. Er wordt niets op spoor, wegen of water gezet.

### Treinen en cabines
* **7 nieuwe treintypes** (60 in totaal): TGV Duplex, TGV POS, Ouigo, Eurostar e320, NMBS HLE18 + M7, SBB Re 460 + IC2000, SNCF BB 26000.
* **TGV-cabine** met:
  - TVM 430-snelheidsweergave (groen VL / aankondiging / uitvoering / rood);
  - KVB-paneel;
  - manipulator, zijconsole en GSM-R;
  - Frans kleurthema.
* **NMBS M7-cabine** met TBL1+-kastje, DIS-scherm en gele spreeksleutel.
* M7-samenstelling met de stuurstand vooraan en de HLE18 duwend.
* Alle 60 treinen en hun interieurs bouwen zonder NaN. Dit verhelpt de ICE-restaurant-/coupéfout.

### Compatibiliteit
* Trein/route-controle op spanning, spoorwijdte en beveiliging, met **sandbox-modus**.
* Vier routes hadden een niet-toegelaten standaardtrein; dat is gecorrigeerd. Is de standaardtrein niet toegelaten, dan valt de keuze terug op de eerste toegelaten trein.

### Routes en doorreizen
* **11 nieuwe routes**, samen 19 routes en 2.407,9 km:
  - **Paris Nord – Lille-Europe** over de LGV Nord (222,7 km), waarmee Frankrijk speelbaar is;
  - Köln – Frankfurt (NBS);
  - Brussel – Antwerpen;
  - Gent – Kortrijk – Lille-Flandres;
  - Brugge – Knokke;
  - Brugge – Blankenberge;
  - Hamburg – Flensburg – Odense;
  - Luxembourg – Metz;
  - Brussel – Namen – Luxembourg;
  - Rotterdam – Amsterdam;
  - München – Garmisch.
* Routegenerator:
  - `headTo`/`headPast`/`headStation` (procedurele kop waar OSM-sporen ontbreken; Paris Nord begint nu bovengronds in plaats van in de RER-tunnel);
  - `surface` filtert tunnelkandidaten.
* **Doorreizen zonder menu:** `data/routes/connections.json` bevat 14 overstapstations. Op zo'n station toont de HUD de knop *Overstappen*; de nieuwe route start op hetzelfde station met de klok 4 minuten verder.

### Stations
* Stations op gegenereerde routes (stijl `city`/`town`, 244 stations) krijgen een gebouw met hal, wachtzaal, winkel en lounge, een stationsplein met fietsenrekken, bushokje, kiosk, lantaarns, auto's en vrachtwagens, en branding per land.
* Er lopen geanimeerde reizigers rond. Banken, vuilnisbakken en bloembakken zijn GLB-assets.
* OSM-stationsgebouwen krijgen voorrang en worden niet meer dubbel getekend.
* Pleinen boven water of op een talud worden overgeslagen.

### Grafiek
* Nieuwe profielen:
  - **Batterijbesparing**: FPS-limiet 30 en minder assets;
  - **Zeer laag**: zonder assets;
  - **Fotorealistisch**: grotere zichtafstand.
* Correctie van de mist in tunnels (near > far gaf een volledig grijs beeld).

### Overige correcties
* `setCam('free')` crashte (fout uit v4).
* De OSM-klasse `train_station` werd niet doorgegeven aan de bezettingstest.
* `startStation` werd niet gezet in de machinistmodus.

### Tests
* `npm test`: 81/81 geslaagd, waarvan 14 nieuw in `tests/v5.test.mjs`.
* Playwright: `tests/e2e/transfer.cjs` (doorreizen) en `tests/e2e/compare_versions.cjs` (20 v4/v5-paren).

## 4.0.0 – RailWorld Europe 4.0 "Photorealistic Revolution" (eerste fase)
Prioriteit volgens de opdracht: cabine, vegetatie, landschap, spoorinfrastructuur, grafische kwaliteit. Wat **niet** is gelukt staat in `LIMITATIONS.md`.

**Echt landschap uit OpenStreetMap (via Overture Maps 2026-11-18.0)**
* Nieuwe importstap `tools/import/overture_corridor.py`: haalt gebouwen, landgebruik, landbedekking, water en wegen op in een corridor van 1,3 tot 3 km rond elke route. Dat gebeurt rechtstreeks uit de publieke Parquet-bestanden (HTTP-range-reads).
  - Oostende–Brussel alleen al: 238.662 gebouwen, 41.003 landgebruikvlakken, 11.741 waterobjecten en 60.733 wegsegmenten.
* `tools/import/landcover_raster.mjs`: zet die data om naar een landgebruikraster van 8 m (`data/world/lc/*.lc.gz`, 0,6 tot 3 MB per route) plus gebouwen, wegen en waterlopen per tegel (`*.feat.gz`).
* **Terrein**: elk perceel krijgt de kleur van zijn echte landgebruik (akker, weide, bos, bebouwing, park, boomgaard, water, moeras …) via een landgebruiktextuur per chunk met scherpe perceelgrenzen. Gewassen verschillen per perceel en hebben rijen.
* **Water**: sloten, kanalen en vijvers verlagen het maaiveld en krijgen een wateroppervlak; waterlopen zijn linten op hun echte ligging.
* **Gebouwen**: echte voetafdrukken (Oostende–Brussel: ±103.000 gebouwen binnen 650 m van het spoor).
  - Muren worden geëxtrudeerd, met zadeldaken op de best passende rechthoek of platte daken.
  - Gevel- en dakstijl per regio: Vlaamse baksteen, Noord-Duitse klinker, Deense gele baksteen, Ardense steen, Alpenchalet, industriehallen, appartementen.
  - Stationsgebouwen uit OSM (o.a. Oostende, Brugge) krijgen een eigen stijl.
* **Wegen**: OSM-wegen als linten op het terrein (autosnelweg tot veldweg, rode fietspaden), met markering op hoofdwegen.

**Vegetatie-engine (`src/world/trees.js`)**
* 9 boomsoorten met vertakte stam, schorstextuur en normal map, en bladkaarten per soort: gelobd eikenblad, ovaal beukenblad, hangende berk, zuilpopulier, knotwilg, den, spar, handvormige kastanje en fruitboom.
* Seizoenskleuren, wind en "zachte" kroonnormalen.
* 3 varianten per soort, twee detailniveaus en impostors die bij het opstarten uit het echte model worden gerenderd.
* Alfa-behoud over mipmapniveaus, zodat bomen op afstand niet kaal worden.
* Plaatsing volgens het echte landgebruik en de regio:
  - bos, park, tuinen, boomgaarden;
  - rijen populieren en knotwilgen langs sloten en wegen;
  - riet langs water;
  - sparrenbossen in de Alpen, beukenbossen in Denemarken.

**Stuurcabine**
* Volledig nieuw cabine-interieur:
  - geëxtrudeerde lessenaar met een schuin instrumentenvlak dat in beeld valt;
  - smalle A-stijlen aan de rand (de grote zwarte balk is weg), een zonnekap, zijramen, een plafond met lamp en een verstelbare stoel;
  - kleurthema per land.
* Zittende ooghoogte, en instelbaar gezichtsveld (FOV), kijkhoek en camerabeweging.
* Lampen en schermen per beveiligingssysteem:
  - TBL1+ (België), ATB-EG (codes 40/60/80/130/140), ETCS/ATC/ZSI met een **DMI-achtige** snelheidsweergave en doelafstand;
  - PZB/LZB alleen in Duitsland en Oostenrijk.
* Rijweg-/dienstregelingsscherm met de titel en huiskleur van het land.

**HUD**
* Compact, met 3 modi: beginner, realistisch en expert. Versleepbaar, en de positie wordt onthouden.
* Seinbeelden met nationale namen: in België "Rood / Groen / Dubbel geel" in plaats van "Hp0/Ks1".

**Spoorinfrastructuur**
* Nationale seinkoppen: België/Luxemburg, Nederland, Zwitserland/Denemarken; Ks blijft in Duitsland en Oostenrijk.
* Nationale snelheidsborden: Belgische ruit en uitvoeringsbord, Nederlandse driehoek en bord.
* Belgische krokodillen in plaats van PZB-magneten; geen magneten in Nederland.
* Bovenleiding per land:
  - H-profiel- en buismasten, isolatoren;
  - Belgische portieken, Nederlandse jukken;
  - dubbele rijdraad bij gelijkstroom.
* 3D-betondwarsliggers met onderlegplaten en klemmen, en ballast net onder de bovenkant van de ligger.

**Lucht en weer**
* Nieuwe wolken: domeinvervorming, zelfschaduw richting de zon, een zilverrand, cirrus en luchtperspectief.
* Optioneel live weer via Open-Meteo, met een cache van 1 uur en een offline terugval.

**Overig**
* **Alle 53 treinen kiesbaar op alle routes**, met een waarschuwing bij een andere spoorwijdte.
* Diagnosescherm toont de backend (WebGL2), de GPU, de pixelratio, het profiel en de OSM-status.
* Tests: 56 Node-tests, waarvan 14 nieuw in `tests/v4.test.mjs`.
* Voor/na-opnames: `docs/screenshots/v3` en `docs/screenshots/v4`, vanuit identieke camerastandpunten (`tests/e2e/compare.sh`).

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

# RAILWORLD EUROPE 10.2.0 — Connected Realism

**Status:** uitgebracht. `main` = 10.1.0, tag **`v10.1.0`**. Release: https://github.com/Leander2025-belgium/railworld-europa/releases/tag/v10.1.0

**Herstelversies** (blijven ongewijzigd beschikbaar):
- **10.0.2**: branch `hotfix-10.0.2` (commit d8b451c) en de conceptrelease `v10.0.2-full-20261228-1807`;
- **9.8**: commit 5c76659, de vorige stand van `main`.

Wat af is, wat gedeeltelijk af is en wat ontbreekt: **`docs/STATUS-10.1.md`**. Testresultaten: **`docs/TESTREPORT-10.1.md`**.

## Download
Alle bestanden staan in de release `v10.1.0`: https://github.com/Leander2025-belgium/railworld-europa/releases/tag/v10.1.0

| Bestand | Wat |
|---|---|
| `RAILWORLD-EUROPE-10.1.0-FULL.zip.part00`, `.part01`, `.sha256` | het volledige, zelfstandig speelbare spel (ZIP > 2 GiB, daarom in twee delen) |
| `RailWorld-Europe-10.1.0-Setup-x64.exe` | Windows-installer (niet ondertekend) |
| `RailWorld-Europe-10.1.0-x86_64.AppImage`, `RailWorld-Europe-10.1.0-amd64.deb` | Linux |
| `RailWorld-Europe-10.1.0-macOS-arm64.dmg` / `-macOS-arm64.zip` | macOS, Apple Silicon (niet ondertekend of genotariseerd) |
| `SHA256SUMS-desktop.txt` | controlesommen van de installers |
| `railworld-installeren*.sh/.ps1/.bat/.command` | installatiescripts voor het ZIP |

Een publieke GitHub-release is geen beveiligde betaalde download.

## Installatie en starten (kort)
1. Download `RAILWORLD-EUROPE-10.1.0-FULL.zip.part00`, `.part01` en `.sha256` in één map.
2. Zet het installatiescript voor je systeem in diezelfde map:
   - macOS: `railworld-installeren-macos.command`;
   - Windows: `railworld-installeren-windows.bat` + `railworld-installeren.ps1`;
   - Linux: `railworld-installeren.sh`.
3. Start het script. Het voegt de delen samen, controleert de SHA-256, pakt uit en controleert elk bestand tegen
   `MANIFEST-SHA256.txt`.
4. Start het spel met `start-macos.command`, `start-windows.bat` of `start-linux.sh`, of met `node server.mjs 8080`.
   Open daarna http://localhost:8080/. Node.js 18 of nieuwer wordt aanbevolen. Zonder Node start het spel via Python 3,
   maar dan zonder Control Center.
5. Een eigen server (Docker) bijwerken van 10.0.2 naar 10.1.0: **`docs/UPDATE-10.1.md`**.
6. Uitleg per systeem: **`INSTALL.md`** en **`INSTALL-macOS.md`**. Wijzigingen: `CHANGELOG.md`.
7. Tests: `npm test` (Node 22). Voor de e2e-tests in `tests/e2e/` heb je Playwright en Chromium nodig (zie `TESTS.md`).

## Bekende beperkingen van 10.1.0
- Niet getest op echte GPU's, een echte Mac, iPhone of Safari. Alle grafische tests draaiden met softwarematige rendering
  (SwiftShader) en zijn geen hardwarebenchmark.
- De installers zijn niet ondertekend. Op macOS werkt automatisch bijwerken nog niet: de nieuwe versie komt via de release.
- WebGPU-tunnelmatrix 28/30: in 2 combinaties (Bologna–Firenze 20:30, regen, Ultra) is WebGPU iets donkerder dan de grens.
- Geheugendoel (≥ 15 % minder piek) niet gehaald: −10 % (WebGL2) en −4 % (WebGPU).
- Ontbrekende doorgaande reizen: Paris–Brussel–Amsterdam, Paris–Brussel–Köln en London–Marne-la-Vallée/Alpen.
- Pantograafposities van een aantal treinen zijn niet opgelost (geen betrouwbare bron bereikbaar).
- Multiplayer: alleen lokaal getest, niet publiek geactiveerd. Winkel: echte bestellingen blijven uit.

## Nieuw in 9.8 — Realism & Immersion (herstelversie, commit 5c76659)
- **Graphics (nieuwe generatie, vergelijking 9.7.1 ↔ 9.8 in `docs/visual-9.8/`):**
  - nieuwe Blender-modellen voor NMBS M7, NMBS AM08 Desiro en DB ICE 3neo (3 detailniveaus, echte raamopeningen, draaistellen, gebakken AO);
  - ingerichte perrons (banken, vuilnisbakken, vitrines, infomonitors, wachthuisjes, geleidelijnen, lichtlijnen);
  - gedetailleerdere cabines (schermranden, zonnekappen, knoppenbanken, sierlijsten, nachtgloed);
  - landschap: terreinvariatie, dichtere grasmat, hagen, gevelvariatie, bewegend water, grijze ballast; kleurcorrectie ook op hoog/ultra/M4.
- **Geluid:**
  - geluid per aandrijving (motor/omvormer, compressor, ventilatoren, remmen, deuren);
  - wielslag op echte wissels en lassen, Doppler;
  - akoestiek in tunnel, station, cabine en rijtuig;
  - regen, wind en onweer;
  - audiostreaming;
  - 18 vrij gelicentieerde opnames met automatische licentiecontrole.
- **Reizigers:**
  - vraag per uur, dagtype, station en dienst;
  - halteertijd volgens deurdoorstroming (eerst uitstappen, wachtrijen per deur);
  - minimale overstaptijd;
  - drukte per uur; LOD voor animaties.
- **Stations:**
  - werkende klokken (ook de Zwitserse stop-to-go-klok);
  - verwachte tijden gesynchroniseerd met het verkeer;
  - omroep in de lokale taal, ook voor doorrijdende treinen.
- **Fysica:**
  - wielslip als kruipmodel met antislip;
  - adhesiebenutting per aandrijfgeneratie;
  - remleiding met voortplantingstijd;
  - adhesiegewicht volgens de bezetting.
- **Weer:** gladde eerste regen, ijzel, Wheaterflow-waarnemingen, samenvloeiende druppels op de voorruit.
- **Infrastructuur:** echte OSM-kilometerpalen (lijnkilometrering) en wisseltypes (aandrijving, geluid), waar OSM ze heeft.
- **Gebeurtenissen:**
  - opvolgvertraging met grondoorzaak;
  - drukte-piek met langere halteertijd;
  - elke soort apart uit te schakelen.
- **Prestaties:** automatisch beginprofiel per toestel en geheugenbewaking.
- **Meer informatie:**
  - wat een model is en wat ontbreekt: `LIMITATIONS.md`;
  - testresultaten: `TESTS.md`.

## Nieuw in 9.4 — Online Platform
Eigen server (Docker Compose) met website, accounts, licenties, cloud saves en beheer. De ZIP blijft volledig zelfstandig
speelbaar zonder account (standalone). Details: `CHANGELOG.md`; eerlijke grenzen: `LIMITATIONS.md`.
- **Installatie op je eigen server** (geïsoleerd in `/srv/railworld`, via de bestaande Cloudflare Tunnel): `docs/DEPLOYMENT-94.md`.
- **Accounts:** registratie met e-mailverificatie, 2FA met herstelcodes, sessies en apparaten, gegevensexport en verwijdering (`docs/SECURITY-94.md`).
- **Licenties:** Demo, Beta, Standard, Premium, Developer, Custom; codes, gratis uitdelen, offline licentie voor desktop (`docs/LICENSING-94.md`).
- **Speel overal met hetzelfde account:** online in de browser (`/play/`), op iPhone/Android met aanraakbediening (`docs/MOBILE-94.md`), cloud saves met conflictdetectie.
- **Asset Streaming 2.0:** alleen laden wat een rit nodig heeft, met SHA-256, hervatten en reparatie (`docs/ASSET-STREAMING-94.md`).
- **Control Center 2.0** (`/admin/`, verplicht 2FA): gebruikers, licenties, codes, support, nieuws, serverstatus, audit (`docs/ADMIN-94.md`).
- **Betalingen:** alleen testmodus (Mollie/Stripe-test); echte betalingen pas na toestemming van de eigenaar.
- **Gerepareerd:** zwevende bovenleiding en spawn op het spoor in Oostende, Duitse omroepen in Belgische stations, vastlopende pakketdownloads.
- Back-ups en herstel: `docs/BACKUP-94.md`. API: `docs/API-94.md`. **Let op:** een publieke GitHub-release is geen beveiligde betaalde download.

## Nieuw in 9.3 — Open World Life
Details: `CHANGELOG.md`, `docs/PLAN-9.3.md`. Wat ontbreekt of benaderd is, staat eerlijk in `LIMITATIONS.md`.
- **Open wereld in zes Belgische steden** met echte Overture/OSM-data: Oostende (referentie), Brugge, Gent, Brussel, Antwerpen en Luik. Gevels met ramen en interieurs, straten met voetpaden en fietspaden, straatmeubilair, zee en Zeedijk.
- **Stations 4.0:** nieuwe gebouwmodellen voor Oostende, Brugge, Gent-Sint-Pieters, Antwerpen-Centraal en Brussel-Zuid (Luik-Guillemins behoudt het 6.0-model). Je loopt van de straat naar het perron en de trein zonder teleport.
- **Te voet:** **W/A/S/D** lopen, **Shift** rennen, **E** gebruiken (deuren, winkels, zitplaatsen, tram), **C** wisselt de camera (onder meer 1e en 3e persoon), **N** opent de RailPhone. In de M7 neem je de trap naar het bovendek.
- **Levende stad:** auto's en bussen over het echte wegennet (kruispunten, eenrichting) en voetgangers met dagroutines.
- **Kusttram in Oostende:** meerijden met een ticket of zelf besturen (**B**, **T** deuren, **W/S**).
- **RailPhone 1.0** (12 apps): tickets, kaart, vervoer, weer, bank, hotels, woningen en meer.
- **Winkels, hotel en appartement:** alleen met spelgeld. Slapen springt naar 07:00, behalve in de Live-modus.

## Nieuw in 9.2 — Railway Simulation Pro
De details staan in `CHANGELOG.md`, `docs/PHYSICS-9.2.md` en `LIMITATIONS.md`. Dat laatste document zegt eerlijk wat ontbreekt.
- **Fysica 3.0:**
  - tractiekrommen, Davis-weerstand, massa inclusief reizigers;
  - adhesie bij regen, sneeuw, bladeren en ijzel;
  - zandstrooiers (toets **0**);
  - pneumatische, ep- en elektrodynamische rem;
  - koppelkrachten, energiemeter en cabinebeweging.
- **Beveiliging 3.0:** het niveau per systeem staat in de code en in de documentatie. ETCS heeft een DMI met remcurven. TBL1+, ATB-EG (met Vv), KVB en ZUB/Signum zijn uitgebreid (geheugen, remcriterium, remingreep, remcurven, vrijgavesnelheden).
- **Netwerk 3.0:**
  - berijdbare zijsporen met een echte aansluiting;
  - wissel omleggen (**7**, ook echte overloopwissels naar het tegenspoor, max. 40 km/h), koppelen (**8**), ontkoppelen (**9**) en kopmaken (**6**);
  - kopmaken te voet: door de trein lopen (**Y**, W/A/S/D) en de andere stuurpost innemen (**E**).
- **Koude start:**
  - batterij (**1**), stuurpost (**2**), hulpcompressor (**3**), remproef (**4**) en compressor (**5**), daarna pantograaf (**P**) en hoofdschakelaar (**O**);
  - moeilijkheidsgraden: Beginner, Normaal, Realistisch en Expert.
- **Gebeurtenissen:** lage adhesie, bovenleidingsstoring, deurstoring, defect, perronwijziging, vertraging en evacuatie. Frequentie en zwaarte stel je in bij de instellingen.
- **Live 2.0:**
  - echte vertragingen, afschaffingen en perronwijzigingen sturen de AI-treinen;
  - adapters voor de eigen projecten OVFlow en Wheaterflow (`docs/OWN-APIS.md`).

9.2 bouwt verder op 9.1, 9.0 en 8.1. Er is geen functionaliteit verwijderd: alle modi en alle bestaande routes blijven. De modi zijn machinist, passagier, conducteur, dispatcher, carrière, tutorial, foto, museum/collectie en scenario-editor.

### Wat de 9.0-tussenstand echt bevat (gemeten met `node tools/coverage.mjs`)
| | Doel | Gehaald |
|---|---|---|
| Speelbare routes | 150 | ✅ **175** (133 nieuw in 9.0) |
| Spoor-km | 25.000 | ✅ **26.151 km** |
| Unieke stations op speelbare routes | 3.000 | ✅ **3.009** |
| Landen | 15 | ✅ **15**: BE NL DE FR LU CH AT GB IT ES DK SE PL CZ HU |
| Verbonden net | één net | ⚠ hoofdnet van 139 routes / 17.838 km / 12 landen; daarnaast 14 losse delen (PL, ES, GB, Parijse kopstations, …) |
| Doorlopende reizen zonder hoofdmenu | — | 11, waaronder Oostende → Brussel → Keulen → Frankfurt → München |
| Treintypes | 150 uniek | ✅ 196 treintypes, **156 verschillende kopvormen** (gemeten, `tools/trainmodels/uniq.mjs`); parametrische benaderingen |
| Stuurcabines | 60 | ✅ **185** fysiek verschillende cabines (afgeleide indelingen, interactieve schakelaars) |
| Individueel nagebouwde stations | 100 | ⚠ 150 parametrische reconstructies, niet maatvast |
| WebGPU, 4K/8K-texturen, volumetrische effecten | — | ❌ niet gebouwd (WebGL2-renderer met PBR, GTAO, ACES, auto-exposure) |
| Gelicentieerde audio-opnames, GTFS-dienstregelingen | — | ❌ geluid blijft synthetisch; dienstregelingen volgen het patroon van het echte aanbod |
| Meting op MacBook Air M4 / Safari | — | ❓ niet gemeten (geen hardware); zie PERFORMANCE.md |

Het volledige overzicht per punt van de opdracht staat in **COMPLETION_REPORT.md**. De dekking per land en per route staat in **WORLD_COVERAGE.md**, de prestatiemetingen in **PERFORMANCE.md** en alle beperkingen in **LIMITATIONS.md**.

### Nieuw in de 9.0-tussenstand (bovenop 9.0 deel 1)
* **105 extra echte routes** in 15 landen, gegenereerd uit de OSM-spoorgraaf (Overture) met Terrarium-DEM, OSM-gebouwen en -landgebruik. Dat zijn 7 nieuwe landen: GB, IT, ES, SE, PL, CZ en HU.
  * Elke etappe is gecontroleerd op omwegen (km tegenover vogelvlucht).
  * Elke route is gecontroleerd op knikken, keerlussen en hoogtesprongen.
  * Routes waarvan de data niet klopt (gaten in de graaf, Spaans breedspoor) zijn ingekort of weggelaten. Er is niets verzonnen.
* **Koppelroutes** die losse delen echt verbinden:
  * Øresund (København–Malmö) en Fredericia–Odense;
  * Leiden–Den Haag–Rotterdam en Innsbruck–Brenner/Brennero (Italiaans net ↔ Oostenrijk);
  * Salzburg–Schwarzach-St. Veit (Tauernbahn), Zürich–Zug–Arth-Goldau (Gotthard) en Saint-Louis–Basel (Elzas).
* **16 treintypes voor de nieuwe landen**, plus stroomsystemen en treinbeveiliging voor GB, IT, ES, SE, PL, CZ en HU in de compatibiliteitscontrole:
  * GB: Azuma, Pendolino, Class 350 en Class 800;
  * IT: Frecciarossa 1000 en Pop;
  * ES: AVE S-103 en S-114;
  * SE: X2000 en X55;
  * PL: ED250, ED160 en EU44;
  * CZ: Railjet ČD en RegioPanter;
  * HU: FLIRT.

  Het zijn varianten op bestaande vormfamilies: eigen livery, samenstelling, lengtes en fysica, maar géén eigen 3D-vorm.
* **routegen:**
  * opruimen van lussen en Z-overgangen, en afronden van hoeken;
  * tussenpunten op het spoor;
  * hoofdstations krijgen voorrang op halten;
  * overstapstations worden gevonden op naam + afstand;
  * een dekkingstool met analyse van de netwerkcomponenten (`tools/coverage.mjs`).
* **Streaming bij 316 km/h** gemeten (SwiftShader), plus een doorlopende reis over meerdere routes (zie TESTS.md).

### 9.0 deel 1 (eerdere levering)
* **28 nieuwe echte routes.** Ze komen uit de OSM-spoorgeometrie via Overture, met Terrarium-DEM-hoogtes, OSM-gebouwen en OSM-landgebruik: 4.014 routekm en ±445 nieuwe stations (494 stationsvermeldingen). Totaal: **70 routes, ±9.000 km unieke routegeometrie, 8 landen** (AT, BE, CH, DE, DK, FR, LU, NL). De lijst staat in `CHANGELOG.md`.
* **Motor:**
  * automatische oogaanpassing (auto-exposure, gemeten op het echte beeld);
  * het profiel *Extreme Reality*, naast Battery Saver, Low, Medium, High, Ultra, Cinematic en de M4-profielen;
  * geen rendering en geen simulatie in een verborgen tabblad.
* **Weer:**
  * motregen, hagel en rijp/vorst, met effect op de adhesie;
  * optioneel live weer (Open-Meteo), dat tijdens de reis elke 10 spelminuten wordt bijgewerkt op de positie van de trein. Offline blijft het gekozen weer actief.
* **Voetgangers:**
  * navigatie naar een gekozen doel: elk perron, winkel/kiosk, ticketautomaat of uitgang, met pijlen op de vloer;
  * optionele derdepersoonscamera (eenvoudige avatar; de camera wordt ingekort tegen muren).
* **Wereldpakketten:**
  * een downloadbeheer per land, plus de treinmodellen en het basisspel;
  * voortgang, benodigde ruimte, pauzeren/hervatten, SHA-256-controle, bijwerken en verwijderen;
  * offline spelen via een service worker.
* **Control Center 3.0:** live FPS, frametijd, draw calls, chunks, geheugen en GPU uit het spel, plus dekking, datakwaliteit, bronnen en waarschuwingen per route.

---

## Eerder: RailWorld Europe 8.1 – Stability & Accessibility


**Starten:**
- macOS: `cd` naar deze map en voer `python3 -m http.server 8080` uit. Open daarna http://localhost:8080/.
- Met het Control Center: `node server.mjs 8080`.

**Nieuw in 8.1:**
* tunnels donker maar zichtbaar, zonder wit scherm;
* alle 782 stations te voet bereikbaar: plein, hal, voetgangerstunnel en perrons;
* instappen bij een open deur;
* begaanbare treininterieurs, ook het bovendek van dubbeldeksrijtuigen;
* navigatie naar je perron (🧭), de knop ⟲ Speler herstellen en een ontwikkelaarsmodus voor botsingen;
* zie CHANGELOG.md.

**Nieuw in 8.0:**
- Grand Stations met galerij, liften en roltrappen (Antwerpen-Centraal, Frankfurt Hbf, Oostende, Luik-Guillemins);
- winkels met openingsuren en portemonnee; slapen in de nachttrein; nieuwe interieurs (1e klas, restaurant, slaaprijtuig);
- 9 nieuwe cabinevarianten, extra detail op alle GLB-treinen, eigen livreien op GLB-modellen;
- Alpen met rots, sneeuw- en boomgrens; geen haarspelden meer aan kopstations;
- vrije internationale reisplanner; museum-showroom; fotomodus met scherptediepte, brandpuntsafstand, camerapaden en 2–3× PNG;
- loopbaan-opdrachten en 4 nieuwe uitdagingen; adaptieve kwaliteit en betere bediening op iPad/mobiel.
- Fotomodus-toetsen: 1–7 filter, 8 scherptediepte, −/= brandpuntsafstand, ,/. focus, Y sleutelpositie, L pad afspelen, ` balk verbergen, Enter foto.

**Nieuw in 7.2:**
- Uitdagingen: 8 ritten met meetbare doelen en een bewaarde beste score;
- Willekeurige dienst;
- Scenario-editor met opslaan, spelen en JSON-export/-import;
- Livrei-editor;
- Fotomodus met filters, vignet en bijschrift. Toetsen: 1–7, 0, 9, Enter.

**Nieuw in 7.1:**
- 42 routes, samen 5.034,0 km (20 nieuw, o.a. Gotthard, Bernina, Semmering, Arlberg, Tauern, Schwarzwaldbahn, Linke Rheinstrecke, Hamburg – Berlin, Kystbanen);
- 31 GLB-treinfamilies (84 modellen);
- plassen en sneeuwophoping op perrons, wegen en terrein;
- betreedbare stationswinkels;
- gevarieerder wegverkeer bij overwegen (6 voertuigtypes, volggedrag).

**Nieuw in 7.0:**
- een stabiele cabine zonder schudden: de weergave wordt tussen de fysicastappen geïnterpoleerd en de camera volgt de cabine in de juiste volgorde;
- camerapresets: Stable (standaard), Realistic en Cinematic, plus instelbare sliders;
- profielen voor de MacBook Air M4 en voor mobiel, een FPS-limiet en dynamische resolutie;
- een uitgebreide bedieningsbalk en een bedieningsoverzicht (F1);
- het vak "Trein kan niet vertrekken";
- een diagnoserapport (F3 tonen, F4 exporteren).

Zie `STATUS.md`, `CHANGELOG.md`, `TESTS.md` en `LIMITATIONS.md`.

---

# RailWorld Europe 6.0 – Continental Reality

Spoorwegsimulator in de browser (Three.js, geen build-stap), met spoorgeometrie uit **OpenStreetMap** (via Overture Maps) en **echte hoogtedata** (AWS Terrain Tiles / Terrarium).

**Nieuw in 6.0** (details in `CHANGELOG.md`, wat ontbreekt in `LIMITATIONS.md`):
- een continentale wereldlaag: 7 doorlopende reizen over meerdere routes zonder laadscherm (o.a. Oostende → Frankfurt, 524,7 km);
- drie eigen, gedetailleerde GLB-treinmodellen (ICE 3, TGV Duplex, NMBS M7) met LOD, draaiende wielstellen en deuren;
- drie eigen cabines op de echte voorruit van die modellen en een nieuw M7-dubbeldeksinterieur;
- drie individueel herbouwde grote stations (Liège-Guillemins, Frankfurt (Main) Hbf, Oostende);
- nationale seinregels per land, 3 nieuwe routes (22 routes, 2.605 km);
- pijltjestoetsbediening voor alle treintypes met een toetsenbalk onderaan en aanpasbare toetsen;
- de camera wordt niet meer door perronoverkappingen geblokkeerd.

Versie 5.0 ("Next Generation Reality", eerste fase) voegt een assetpipeline met 38 licentiegecontroleerde 3D-modellen, 7 nieuwe treintypes, twee nieuwe cabines (TGV en NMBS M7), stationsgebouwen en -pleinen, 11 nieuwe routes (o.a. Paris Nord – Lille-Europe), doorreizen zonder menu en drie nieuwe grafische profielen toe. Versie 4.0 voegde echt landgebruik, echte gebouwvoetafdrukken, wegen en water uit OSM toe, plus een nieuwe vegetatie-engine, een nieuwe stuurcabine en nationale spoorinfrastructuur (zie `CHANGELOG.md`; wat ontbreekt staat in `LIMITATIONS.md`). Opvolger van *Treinsimulator Deutschland 2.0*. Alle v2-modi blijven bestaan: machinist, reiziger, conducteur, treindienstleider, carrière, tutorial en collectie.

## Snel starten
| Systeem | Opdracht |
|---|---|
| Windows | `start-windows.bat` dubbelklikken |
| macOS | `start-macos.command` dubbelklikken (de eerste keer: rechtsklik → Open) |
| Linux | `./start-linux.sh` |
| Elk systeem | `node server.mjs 8080` → http://localhost:8080/ |
| Docker | `docker compose up --build` → http://localhost:8080/ (zie de opmerking in LIMITATIONS) |

- Vereist Node.js 18+. Zonder Node valt het script terug op Python 3, maar dan zonder Control Center.
- Browser: recente Chrome, Edge, Firefox of Safari met WebGL2.
- **Windows in detail:** installeer Node.js LTS (nodejs.org), pak de zip uit ("Alles uitpakken"), dubbelklik `start-windows.bat` en laat het zwarte venster open. Bij SmartScreen: "Meer informatie → Toch uitvoeren"; bij de firewall: toestaan. Is poort 8080 bezet, gebruik dan `node server.mjs 8081`.
- **macOS in detail:** installeer Node.js LTS, pak de zip uit, en rechtsklik op `start-macos.command` → Open. Lukt dat niet, voer dan in Terminal uit: `cd` naar de map en daarna `node server.mjs`.
- **Trage computer?** Instellingen → Grafisch profiel Low of Medium.
- **Control Center:** http://localhost:8080/control. Toont CPU, RAM, opslag, datagroottes, de status per land/regio en taken voor route-generatie.

## Inhoud (gemeten, niet geschat)
**42 speelbare routes, samen 5.034,0 km** (7.0: 22 routes, 2.605,0 km; v5: 19 routes, 2.407,9 km; v4: 8 routes, 1.007,8 km), gegenereerd uit het OSM-spoornet:

| Route | Landen | km | Stations | Tunnels | Bruggen | Hoogte | Beveiliging |
|---|---|---|---|---|---|---|---|
| Hamburg – Lüneburg – Uelzen – Celle – Hannover | DE | 179,7 | 16 | 0 | 22 | -1 tot 118 m | PZB/LZB |
| Oostende – Brugge – Gent – Brussel | BE | 112,0 | 9 | 1 | 6 | -1 tot 68 m | TBL1+ |
| Brussel – Leuven – Luik – Aken – Keulen | BE→DE | 232,2 | 43 | 12 | 29 | 14 tot 286 m | TBL1+ / ETCS / PZB |
| Antwerpen – Roosendaal – Dordrecht – Rotterdam | BE→NL | 94,5 | 18 | 3 | 3 | -3 tot 27 m | TBL1+ / ATB-EG |
| Luxembourg – Ettelbruck – Clervaux – Troisvierges | LU | 70,0 | 18 | 15 | 10 | 198 tot 433 m | ETCS L1 / Memor II+ |
| København – Roskilde – Storebælt – Odense | DK | 166,6 | 15 | 5 | 8 | -8 tot 60 m | ATC / ETCS |
| Garmisch-Partenkirchen – Mittenwald – Seefeld – Innsbruck | DE→AT | 61,0 | 15 | 11 | 16 | 571 tot 1185 m | PZB |
| Albulabahn: Chur – Thusis – Filisur – Bergün – Preda – St. Moritz | CH | 91,8 | 24 | 28 | 23 | 559 tot 1854 m | ZSI 127 |
| Paris Nord – LGV Nord – TGV Haute-Picardie – Lille-Europe | FR | 222,7 | 6 | 2 | 14 | 19 tot 144 m | TVM 430 / KVB |
| Köln – Siegburg/Bonn – Montabaur – Frankfurt Flughafen – Frankfurt (Main) Hbf | DE | 179,2 | 10 | 26 | 26 | 43 tot 393 m | LZB/ETCS / PZB |
| Brussel-Zuid – Brussel-Centraal – Brussel-Noord – Mechelen – Antwerpen-Centraal | BE | 50,4 | 15 | 2 | 7 | 3 tot 29 m | TBL1+ / ETCS |
| Gent-Sint-Pieters – Kortrijk – Moeskroen – Lille-Flandres | BE→FR | 71,7 | 11 | 0 | 10 | 4 tot 44 m | TBL1+ / KVB |
| Brugge – Knokke | BE | 20,9 | 4 | 1 | 3 | 0 tot 10 m | TBL1+ |
| Brugge – Blankenberge | BE | 22,7 | 3 | 0 | 3 | 0 tot 10 m | TBL1+ |
| Hamburg – Neumünster – Rendsburg – Flensburg – Padborg – Odense | DE→DK | 359,9 | 32 | 0 | 19 | 0 tot 62 m | PZB / ATC |
| Luxembourg – Thionville – Metz | LU→FR | 61,8 | 10 | 1 | 7 | 150 tot 296 m | ETCS / KVB |
| Brussel-Luxemburg – Namen – Ciney – Libramont – Aarlen – Luxembourg | BE→LU | 220,8 | 35 | 6 | 10 | 60 tot 487 m | TBL1+ / ETCS |
| Rotterdam Centraal – Den Haag HS – Leiden Centraal – Schiphol – Amsterdam Centraal | NL | 84,8 | 16 | 6 | 22 | -7 tot 8 m | ATB-EG |
| München Hbf – Weilheim – Murnau – Garmisch-Partenkirchen | DE | 105,2 | 18 | 1 | 13 | 518 tot 841 m | PZB |
| Innsbruck – Patsch – Matrei – Steinach – Gries am Brenner (6.0) | AT | 33,6 | 7 | 11 | 4 | 572 tot 1347 m | PZB |
| Gouvy – Vielsalm – Trois-Ponts – Aywaille – Liège-Guillemins (6.0) | BE | 78,0 | 12 | 7 | 12 | 67 tot 494 m | TBL1+ |
| Frankfurt-Louisa – Darmstadt – Bensheim – Weinheim – Mannheim Hbf (6.0) | DE | 85,5 | 19 | 0 | 7 | 94 tot 143 m | PZB / LZB |
| Gotthard-Bergstrecke: Arth-Goldau – Erstfeld – Göschenen – Airolo – Bellinzona (7.1) | CH | 140,4 | 17 | 37 | 20 | 239 tot 1149 m | ZUB / ETCS |
| Berninabahn: St. Moritz – Pontresina – Alp Grüm – Poschiavo – Campocologno (7.1) | CH | 53,8 | 18 | 11 | 13 | 557 tot 2244 m | ZSI 127 |
| Semmeringbahn: Wien Meidling – Wiener Neustadt – Gloggnitz – Semmering – Mürzzuschlag (7.1) | AT | 112,4 | 26 | 12 | 26 | 210 tot 899 m | PZB |
| Arlbergbahn: Innsbruck – Landeck-Zams – St. Anton – Bludenz – Feldkirch (7.1) | AT | 156,6 | 27 | 18 | 25 | 456 tot 1304 m | PZB |
| Tauernbahn: Schwarzach-St. Veit – Bad Gastein – Mallnitz – Spittal – Villach (7.1) | AT | 112,8 | 16 | 5 | 22 | 499 tot 1311 m | PZB |
| Filstalbahn / Geislinger Steige: Stuttgart – Plochingen – Göppingen – Geislingen – Ulm (7.1) | DE | 92,5 | 27 | 1 | 8 | 225 tot 591 m | PZB / LZB |
| Linke Rheinstrecke: Köln – Remagen – Koblenz – Boppard – Bingen – Mainz (7.1) | DE | 183,6 | 40 | 5 | 19 | 53 tot 97 m | PZB / LZB |
| Moselstrecke: Koblenz – Cochem – Bullay – Wittlich – Trier (7.1) | DE | 111,0 | 29 | 4 | 15 | 76 tot 195 m | PZB |
| Schwarzwaldbahn: Offenburg – Hausach – Triberg – St. Georgen – Villingen – Singen – Konstanz (7.1) | DE | 179,7 | 28 | 23 | 14 | 158 tot 809 m | PZB |
| Rhijnspoorweg: Amsterdam Centraal – Utrecht Centraal – Ede-Wageningen – Arnhem Centraal (7.1) | NL | 97,2 | 14 | 0 | 9 | -2 tot 45 m | ATB-EG |
| Zwolle – Meppel – Assen – Groningen (7.1) | NL | 104,0 | 8 | 0 | 1 | 1 tot 15 m | ATB-EG |
| Sambre-Maas-as: Liège-Guillemins – Huy – Namur – Charleroi – Mons (7.1) | BE | 136,5 | 38 | 3 | 6 | 32 tot 171 m | TBL1+ / ETCS |
| Hamburg – Ludwigslust – Wittenberge – Berlin-Spandau – Berlin Hbf (7.1) | DE | 286,2 | 27 | 2 | 8 | 7 tot 44 m | PZB / LZB |
| Elzas: Sélestat – Colmar – Mulhouse – Saint-Louis (7.1) | FR | 92,2 | 13 | 0 | 3 | 174 tot 252 m | KVB |
| Kystbanen: København H – Hellerup – Klampenborg – Humlebæk – Helsingør (7.1) | DK | 45,3 | 12 | 2 | 2 | 7 tot 23 m | ATC / ETCS |
| Zürich HB – Thalwil – Ziegelbrücke – Sargans – Landquart – Chur (7.1) | CH | 116,0 | 33 | 6 | 6 | 404 tot 584 m | ZUB / ETCS |
| Fredericia – Vejle – Horsens – Skanderborg – Aarhus H (7.1) | DK | 109,6 | 10 | 2 | 12 | 2 tot 66 m | ATC / ETCS |
| Aarhus H – Randers – Hobro – Aalborg (7.1) | DK | 139,0 | 12 | 2 | 8 | 7 tot 73 m | ATC / ETCS |
| Basel SBB – Liestal – Olten – Langenthal – Burgdorf – Bern (7.1) | CH | 101,8 | 19 | 7 | 13 | 263 tot 551 m | ZUB / ETCS |
| Bern – Münsingen – Thun – Spiez – Interlaken Ost (7.1) | CH | 58,4 | 12 | 4 | 4 | 530 tot 637 m | ZUB / ETCS |

**Doorlopende reizen (6.0):** 7 reizen die meerdere routes tot één doorlopend spoor samenvoegen, zonder laadscherm of verplaatsing van de trein: Oostende – Frankfurt (524,7 km), Oostende – Keulen (348 km), Oostende – Amsterdam (341 km), Amsterdam – Brussel (230,2 km), Oostende – Knokke (118,2 km), München – Innsbruck (162,6 km) en Hamburg – København (517,5 km). Kies ze in de routekeuze onder *Doorlopende reizen*.

**Doorreizen (5.0):** op 14 overstapstations verschijnt in de HUD de knop *Overstappen*. Daarmee rijd je verder op een aansluitende route zonder via het hoofdmenu te gaan. Aaneengesloten keten: Oostende → Brussel-Zuid → (via Leuven en Luik) Keulen → Frankfurt. Frankfurt → Alpen bestaat (nog) niet; zie `LIMITATIONS.md`.

**Geïmporteerd maar nog niet speelbaar:** het volledige OSM-spoornet van DE, BE, NL, LU, FR, CH, AT en DK. Dit is zichtbaar op de Europakaart in het spel.
- 276.180 graafranden.
- 14.271 stations en haltes.
- Kilometers per land: DE 81.589 · FR 62.159 · AT 12.140 · CH 10.435 · BE 8.935 · NL 7.368 · DK 4.862 · LU 729. Dit zijn afzonderlijke sporen inclusief emplacementen, geen lijnkilometers.
- FR is speelbaar via Paris Nord – Lille-Europe (LGV Nord), Lille-Flandres en Metz.

**60 treintypes:** de 30 uit v2, 23 uit v3 en 7 nieuwe in 5.0 (TGV Duplex, TGV POS, Ouigo, Eurostar e320, NMBS HLE18 + M7, SBB Re 460 + IC2000, SNCF BB 26000). Elke trein krijgt per route een compatibiliteitscontrole (spanning, spoorwijdte, beveiliging); de *sandbox*-optie heft die op.
- NMBS: M6, M7, I11, AM08, AM96, AM80 en Lineas HLE 13.
- NS: ICNG, VIRM, ICM, SNG, SLT.
- CFL: KISS, Coradia.
- DSB: IC3, IR4, Vectron.
- ÖBB: Railjet, Cityjet, Talent 3.
- RhB: Allegra, Ge 4/4 III, Glacier Express.

**5 talen:** NL, DE, EN, FR, DA.

Zie `FEATURES.md` (wat precies werkt), `LIMITATIONS.md` (wat ontbreekt) en `TESTS.md` (testresultaten).

## Bediening (machinist)
Geldt voor **alle** treintypes (motorwagens, locomotieven, stoom, smalspoor):

| Toets | Functie | Alternatief |
|---|---|---|
| ↑ | tractie verhogen (meer gas) | W |
| ↓ | remkracht verhogen | D |
| → | tractie verminderen | S |
| ← | remkracht verminderen (rem lossen) | A |
| Spatie | noodrem | |

- Zolang je een toets ingedrukt houdt, verandert de waarde geleidelijk (ongeveer 55 % per seconde, met Shift sneller). De snelheid volgt de echte tijd, dus ook bij een lage framerate.
- **Toetsenbalk onderaan:** toont de vier pijltjestoetsen en de noodrem, met hun functie, het actuele tractie- en rempercentage. Een toets licht op zolang hij ingedrukt is. Je kunt de toetsen ook met de muis (of vinger) ingedrukt houden.
- **Aanpassen:** Instellingen → *Rijbediening (toetsen)*. Per functie twee toetsen. Klik en druk een nieuwe toets (Escape annuleert). Een toets hoort altijd bij één functie. *Standaard herstellen* zet alles terug.
- De bindingen gebruiken de fysieke toetspositie (`KeyboardEvent.code`). Dat werkt gelijk op Windows en macOS en op AZERTY-, QWERTY- en QWERTZ-toetsenborden. Met Ctrl of Cmd ingedrukt blijven de sneltoetsen van de browser werken.
- De pagina scrolt niet tijdens het rijden: pijltjes, spatie, PageUp/PageDown en alle gebonden toetsen worden afgevangen.
- **Geen conflicten:** in de vrije camera en de fotomodus sturen de pijltjes en WASD de camera, niet de trein (de muisknoppen op de balk werken wel). In reizigers- en conducteursmodus is de balk verborgen. Een toets die je aan een rijfunctie koppelt, voert niet ook nog een andere sneltoets uit.
- PZB, SIFA, LZB, TBL1+, ATB, TVM/KVB, ETCS en de andere beveiligingssystemen werken ongewijzigd: elke bediening telt als activiteit voor de dodemansinrichting, en een gedwongen remming kan niet met ← worden opgeheven.
- Q: bevestigen. Afhankelijk van het land is dat PZB Wachsam, TBL1+-bevestiging of de ATB-bel.
- R: vrijgeven · F: SIFA · T: deuren · C: camera · N: smartphone · Esc: menu.

## Data opnieuw opbouwen (optioneel, internet nodig)
```sh
pip install pyarrow fsspec aiohttp requests
python3 tools/import/overture_rail.py --out raw_rail.ndjson          # ~380.000 segmenten, ~3-4 min
python3 tools/import/overture_stations.py --out raw_stations.ndjson --borders borders.json
python3 tools/import/build_network.py --raw raw_rail.ndjson --stations raw_stations.ndjson --borders borders.json --out data/world
node tools/routegen/routegen.mjs [route-id ...]   # specs in tools/routegen/routes.json; DEM-tegels worden gecachet in tools/cache/dem
node tools/routegen/mapdata.mjs                   # data voor de Europakaart
node tools/trains/add_v3_trains.mjs               # treindatabase v3
# 4.0: landgebruik, gebouwen, wegen en water langs de routes
python3 tools/import/overture_corridor.py --routes oostende-brussel,albula # schrijft data/world/corridor/ (±210 MB, niet meegeleverd)
node tools/import/landcover_raster.mjs [route-id ...]      # schrijft data/world/lc/<id>.lc.gz + .feat.gz (meegeleverd)
```

Een nieuwe route toevoegen:
1. Voeg een spec toe aan `tools/routegen/routes.json`. Geef daarin op:
   - `via`-stations (namen uit `data/world/stations.json`);
   - `classes`;
   - `maxGrade`;
   - `sections` (snelheden);
   - `landmarks` (namen van tunnels en bruggen).
2. Draai `routegen`.

De route verschijnt daarna automatisch in het spel en op de kaart.

## 3D-assets opnieuw ophalen (optioneel, internet nodig)
```sh
cd tools/assets && npm install      # glTF-Transform, meshoptimizer, sharp
node fetch_assets.mjs               # of: node fetch_assets.mjs bench fox  (alleen deze ids)
```
Het script controleert per asset de licentie aan de bron (alleen CC0, CC-BY 4.0 en MIT worden aanvaard), downloadt, optimaliseert (WebP-texturen, kwantisatie, LOD1 met meshoptimizer) en schrijft `assets/models/`, `assets/manifest.json` (met SHA-256) en `assets/LICENSES.md`. Bronnen staan in `tools/assets/sources.json`. Assets waarvan de licentie niet bevestigd wordt, komen niet in het manifest en worden gemeld.

## Grafische profielen
Batterijbesparing (FPS-limiet 30, minder assets) · Zeer laag (geen assets) · Low · Medium · High · Ultra · Cinematic · Fotorealistisch (grotere zichtafstand) · Custom.

## Tests
- `npm test`: 94 Node-tests (v6-tests in `tests/v6.test.mjs`) (o.a. compatibiliteit, alle 60 treinen zonder NaN, assetmanifest + SHA-256 + licenties, overstapgraaf, nieuwe routes, profielen, en de v3/v4-tests voor fysica, beveiliging, interlocking, dienstregeling, routes, netwerkgraaf, server, landgebruik/OSM, boomsoorten, nationale ATP en weer).
- `node tests/e2e/keyboard.cjs <uitmap> [aantal] [vanaf]`: pijltjesbediening met echte toetsaanslagen bij elk treintype.
- `node tests/e2e/cabs.cjs`, `megastations.cjs`, `glbtrains.cjs`, `seamless.cjs`: de 6.0-cabines, stations, GLB-treinen en doorlopende reizen.
- `SET=v6 node tests/e2e/compare_versions.cjs <spelmap> <uitmap> <label>`: de v5/v6-opnames (`docs/screenshots-6.0/`).
- `node tests/e2e/compare_versions.cjs <spelmap> <uitmap> <label>`: maakt de 20 v4/v5-opnames vanuit identieke standpunten (`docs/screenshots-5.0/`).
- `node tests/e2e/transfer.cjs`: doorreizen Oostende → Brussel-Zuid → Keulen zonder menu.
- `sh tests/e2e/compare.sh <map>`: maakt de 12 voor/na-opnames vanuit vaste camerastandpunten (`docs/screenshots/v3` en `docs/screenshots/v4`).
- `node tests/e2e/smoke.cjs '<scenario-json>' <map>`: end-to-end test met Playwright, inclusief screenshots.

## Bronnen en licenties
Zie `LICENSES.md`.
- © OpenStreetMap-bijdragers (ODbL), via Overture Maps.
- Hoogtedata: AWS Terrain Tiles (Mapzen/Terrarium; bronnen o.a. SRTM en EU-DEM).
- Three.js (MIT), incl. GLTFLoader.
- 3D-modellen: Khronos glTF Sample Assets, Kenney Starter Kits, kayquer (CC0/CC-BY 4.0/MIT), zie `assets/LICENSES.md`.

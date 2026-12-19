# RailWorld Europe — officiële repository

Dit is de enige, permanente repository voor RailWorld Europe (gemigreerd uit `files-17-/treinsimulator` met volledige geschiedenis). Ontwikkel uitsluitend hier.

## Permanente opleveringsregels (van de eigenaar)
- Lever altijd **één** volledig ZIP-bestand: `RAILWORLD-EUROPE-<versie>-FULL.zip` (nu 9.6). Nooit meerdere ZIP's, nooit alleen patches.
- Het ZIP bevat de volledige, zelfstandig speelbare game (routes, stations, treinen, interieurs, texturen, geluiden, geografische gegevens, wereldpakketten); geen bestanden uit eerdere versies nodig. macOS-instructies: `INSTALL-macOS.md`.
- Bouwen + verifiëren: `python3 tools/package_full.py <uitvoer.zip> --version <versie>`; daarna uitgepakt opstarten en routes laden.
- Publicatie **uitsluitend via GitHub Releases**: workflow `.github/workflows/release-full-zip.yml` (Actions → "Release: full ZIP" → Run workflow). Claude-sessies mogen geen Releases aanmaken: meld dat en laat de eigenaar de workflow starten. Directe link: `https://github.com/Leander2025-belgium/railworld-europa/releases/latest/download/RAILWORLD-EUROPE-9.0-FULL.zip` — geef die bij iedere afgeronde update.
- **Geen** ZIP-bestanden lokaal bouwen of in de chat versturen (verspilt tijd en credits); besteed de ontwikkeltijd aan de game zelf. `tools/package_full.py` wordt door de workflow gebruikt.
- Push alle wijzigingen regelmatig naar deze repository. Splits de game nooit over meerdere ZIP's; verwijder geen spelbestanden.
- Blijf onder versie **9.0** werken tot alle oorspronkelijke doelstellingen echt gerealiseerd zijn. MacBook Air M4-prestaties zijn een absolute prioriteit; claim 60 FPS pas na meting op echte hardware.
- Na elke belangrijke ontwikkelfase: tests (`npm test`, relevante e2e in `tests/e2e/`), commit, push, en een nieuwe volledige ZIP beschikbaar maken.
- Behoud alle bestaande werkende functionaliteit. Bestandsgrootte is geen beperking; nooit kwaliteit verlagen of gamebestanden weglaten om onder een limiet te blijven.
- Eerlijk rapporteren: geen verzonnen cijfers, routes, treinen of screenshots; de naam "COMPLETE EDITION" pas als alle doelen echt gehaald en gecontroleerd zijn.

## 9.6.2 The Details Update (aanvullende regels)
- **Verbeter bestaande systemen, bouw geen duplicaten:**
  - displays: `src/trains/displays.js` (inhoud is een zuivere functie `displayContent`);
  - borden: `src/stations/boards.js`;
  - deuren: `src/trains/doors.js`;
  - omroepen: `src/audio/announcer.js`;
  - omgevingsgeluid: `src/audio/ambience.js`;
  - QoL: `src/ui/recent.js` en `src/ui/manual.js`.
- **Alle omroepen via de wachtrij:** `audio.announceParts(parts, onText, { channel, station, prio, key, cooldown, maxAge, valid })`.
  - Kanalen: `station`, `train`, `cab`. Prioriteiten: `PRIO.info`, `PRIO.service`, `PRIO.safety`.
  - Roep nooit rechtstreeks `speechSynthesis.speak` of `cancel` aan.
- **Taal van borden en omroepen:** volgt het land van het station (`st.cc` uit `infra.js`). Hardcode nooit een taal.
- **Nieuwe UI-meldingen:** altijd via `t('…')` met sleutels in `data/i18n/*.json` (nl, en, de, fr, da).
- **Nieuwe geluiden:**
  - synthetisch (Web Audio), of een opname met een licentie die commercieel gebruik toelaat, ingevoerd via `tools/assets/import_sounds.py` met bronvermelding;
  - de 10 bestaande opnames blijven.
- **AI en verkeer:** elke wijziging aan `traffic.js`, `driverAI.js` of `banking.js` vraagt:
  - `npm test`;
  - de regressie over alle 175 routes (1 u verkeer: 0 SPAD, totaal aantal aankomsten niet lager dan de vorige versie, zie `TESTS.md` 9.6.2);
  - `tests/protFleet.mjs` (0 dwangremmingen) en `tools/speed/validate-osm.mjs` (0 SPAD).
- **e2e-tests onder SwiftShader:** wacht op de spelstatus (`waitForFunction` op `game.time`, deurstand, omroeplog), nooit op een vaste wachttijd. De speltijd loopt daar ±3× trager dan de echte tijd.
- **Licht en nabewerking:** nieuwe lichtbronnen of emissieve materialen controleren 's nachts met `tests/e2e/compare_versions.cjs` (`SET=v962`, ook de standpunten vlak vóór en achter de trein). De bloom-invoer is 's nachts begrensd (`bloomCap` in `godrays.js`): houd die grens in WebGL2 (`renderer.js`) en WebGPU (`rendererGPU.js`) gelijk.
- **Veldtest:** `tests/e2e/field962.cjs <map> [uur] [weer] [label]` rijdt met de M7 van Oostende naar Brugge. Draai die overdag en 's nachts na wijzigingen aan deuren, displays, borden, verlichting of reizigers.
- **Werkbranch:** `details-update-962`.

## 9.6.1 Intelligent Driving System (aanvullende regels)
- **Eén bron voor snelheid:** `speedAuthority()` in `src/signalling/authority.js`. De HUD, de cabine, de AI, de autopiloot, de AFB en de remassistent lezen alleen de Authority (`game.auth`, `game.limitNow`, `t.atpAuth`). Laat nooit een UI-onderdeel zelf een limiet uitrekenen. Een nieuw beveiligingssysteem levert zijn bewaakte snelheid en doelen via `protectionAuthority()`, `pzbSignalTargets()`, `beaconTargets()` en `CURVES`.
- **De beveiliging nooit uitschakelen of versoepelen om een test groen te krijgen.** Los fouten op bij de bron: de AI of HUD die de bewaking negeert, de interlocking, de doelen.
- **Elke wijziging aan beveiliging, interlocking of AI vraagt deze tests:**
  - `tests/authority961.test.mjs` (in `npm test`);
  - de beschermde vloot `tests/protFleet.mjs` (0 dwangremmingen, 0 keer boven de bewaking);
  - `tools/speed/validate-osm.mjs` voor routes met OSM-snelheden (0 SPAD).
  - In-game: `tests/e2e/pzb961.cjs`, dat per beeldframe controleert dat de HUD-limiet ≤ de bewaking is.
- **Benaderingen:** documenteer ze in `LIMITATIONS.md` (sectie 9.6.1). Claim nooit exacte overeenkomst met echte remcurven.
- **Werkbranch:** `intelligent-driving-961`. Merge naar `main` pas na volledige regressie.

## 9.6 Beyond Reality (aanvullende regels)
- Werkbranch `beyond-reality-96`. GitHub Actions-workflows (audio, OSM-snelheden) pushen naar dezelfde branch: altijd `git fetch origin beyond-reality-96 && git merge FETCH_HEAD` vóór een push.
- **Geen publieke volledige game-ZIP** publiceren zonder expliciete toestemming van de eigenaar. Bestaande releases en de zichtbaarheid van de repository niet wijzigen.
- Nieuwe assets alleen met een licentie die commercieel gebruik toelaat. Geen NC of ND; SA vermijden. Registreer elk asset in `LICENSES.md`.
- Geluiden: ophalen via `audio-commons-fetch.yml` en importeren met `tools/assets/import_sounds.py`. Nooit opnames verzinnen.
- Treinmodellen: `tools/assets/import_train.mjs` (licentie, maker en bron verplicht).
- Voortgang en hervatten: `docs/PROGRESS-96.md`.

## 9.4 online platform (aanvullende regels)
- Server: `platform-server/` (Node, PostgreSQL) + `deploy/` (Docker Compose, scripts). Nooit andere diensten op de server van de eigenaar wijzigen, herstarten of verwijderen; Cloudflare-configuratie niet aanpassen (alleen instructies geven).
- Geen geheimen, gebruikersgegevens, privésleutels of dumps in Git. Echte betalingen pas na expliciete toestemming van de eigenaar.
- Geen API-endpoints verzinnen (Wheaterflow/OVFlow: documentatie van de eigenaar vragen). Geen spelerscapaciteit of FPS claimen zonder meting.
- Tests: `npm test` (game) en `cd platform-server && npm test` (server); servertests in `docs/tests-9.4/`.

## 9.5 Ultimate Realism & Platform (aanvullende regels)
- **Werkwijze:**
  - ontwikkel op een eigen branch;
  - merge pas naar `main` als het getest is;
  - de server wordt bijgewerkt via `deploy/scripts/update.sh`: eerst een back-up, automatische rollback, geen herinstallatie (`docs/UPDATE-95.md`);
  - migraties zijn alleen additief.
- **Publiek ≠ beschermd.**
  - Een publieke GitHub-release of een artefact is nooit een beveiligde betaalde download.
  - Desktopinstallers worden alleen via het Download Center van de eigen server verspreid (`docs/DESKTOP-95.md`).
  - Repo-zichtbaarheid en het verwijderen van releases beslist de eigenaar (`docs/SECURITY-AUDIT-95.md`).
  - Beweer nooit dat kopiëren onmogelijk is.
- **Desktop-builds:**
  - Windows/Linux via `.github/workflows/build-factory.yml`, met starten, installeren en verwijderen getest;
  - zonder certificaat zijn ze **niet ondertekend**: meld dat altijd;
  - de private licentiesleutel komt nooit in de client;
  - macOS en mobiel zijn alleen online (browser).
- **Winkel:**
  - een speler kan nooit zelf een betaling bevestigen;
  - echte verkoop gaat nooit automatisch aan;
  - herinneringen en annuleren staan in Control Center → Winkel.
- **Snelheden:** Speed Engine 5.0 (`docs/SPEED-ENGINE-95.md`); elke zone heeft een bron, een betrouwbaarheid en een reden. Geen verzonnen snelheden.
- **Tests:**
  - `npm test`, `cd platform-server && npm test` en de e2e in `tests/e2e/*95.cjs` en `platform-server/test/e2e-desktop95.mjs`;
  - vermeld altijd of iets op echte hardware of in emulatie/SwiftShader liep.
- **Volledigheid:** markeer een onderdeel nooit als klaar als er alleen voorbereiding, placeholders of documentatie is. Wat niet gedaan is, staat in `LIMITATIONS.md`.

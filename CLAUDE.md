# RailWorld Europe — officiële repository

Dit is de enige, permanente repository voor RailWorld Europe (gemigreerd uit `files-17-/treinsimulator` met volledige geschiedenis). Ontwikkel uitsluitend hier.

## Permanente opleveringsregels (van de eigenaar)
- Lever altijd **één** volledig ZIP-bestand: `RAILWORLD-EUROPE-<versie>-FULL.zip` (nu 9.4.1). Nooit meerdere ZIP's, nooit alleen patches.
- Het ZIP bevat de volledige, zelfstandig speelbare game (routes, stations, treinen, interieurs, texturen, geluiden, geografische gegevens, wereldpakketten); geen bestanden uit eerdere versies nodig. macOS-instructies: `INSTALL-macOS.md`.
- Bouwen + verifiëren: `python3 tools/package_full.py <uitvoer.zip> --version <versie>`; daarna uitgepakt opstarten en routes laden.
- Publicatie **uitsluitend via GitHub Releases**: workflow `.github/workflows/release-full-zip.yml` (Actions → "Release: full ZIP" → Run workflow). Claude-sessies mogen geen Releases aanmaken: meld dat en laat de eigenaar de workflow starten. Directe link: `https://github.com/Leander2025-belgium/railworld-europa/releases/latest/download/RAILWORLD-EUROPE-9.0-FULL.zip` — geef die bij iedere afgeronde update.
- **Geen** ZIP-bestanden lokaal bouwen of in de chat versturen (verspilt tijd en credits); besteed de ontwikkeltijd aan de game zelf. `tools/package_full.py` wordt door de workflow gebruikt.
- Push alle wijzigingen regelmatig naar deze repository. Splits de game nooit over meerdere ZIP's; verwijder geen spelbestanden.
- Blijf onder versie **9.0** werken tot alle oorspronkelijke doelstellingen echt gerealiseerd zijn. MacBook Air M4-prestaties zijn een absolute prioriteit; claim 60 FPS pas na meting op echte hardware.
- Na elke belangrijke ontwikkelfase: tests (`npm test`, relevante e2e in `tests/e2e/`), commit, push, en een nieuwe volledige ZIP beschikbaar maken.
- Behoud alle bestaande werkende functionaliteit. Bestandsgrootte is geen beperking; nooit kwaliteit verlagen of gamebestanden weglaten om onder een limiet te blijven.
- Eerlijk rapporteren: geen verzonnen cijfers, routes, treinen of screenshots; de naam "COMPLETE EDITION" pas als alle doelen echt gehaald en gecontroleerd zijn.

## 9.4 online platform (aanvullende regels)
- Server: `platform-server/` (Node, PostgreSQL) + `deploy/` (Docker Compose, scripts). Nooit andere diensten op de server van de eigenaar wijzigen, herstarten of verwijderen; Cloudflare-configuratie niet aanpassen (alleen instructies geven).
- Geen geheimen, gebruikersgegevens, privésleutels of dumps in Git. Echte betalingen pas na expliciete toestemming van de eigenaar.
- Geen API-endpoints verzinnen (Wheaterflow/OVFlow: documentatie van de eigenaar vragen). Geen spelerscapaciteit of FPS claimen zonder meting.
- Tests: `npm test` (game) en `cd platform-server && npm test` (server); servertests in `docs/tests-9.4/`.

# RailWorld Europe — officiële repository

Dit is de enige, permanente repository voor RailWorld Europe (gemigreerd uit `files-17-/treinsimulator` met volledige geschiedenis). Ontwikkel uitsluitend hier.

## Permanente opleveringsregels (van de eigenaar)
- Lever altijd **één** volledig ZIP-bestand: `RAILWORLD-EUROPE-<versie>-FULL.zip` (nu 9.0). Nooit meerdere ZIP's, nooit alleen patches.
- Het ZIP bevat de volledige, zelfstandig speelbare game (routes, stations, treinen, interieurs, texturen, geluiden, geografische gegevens, wereldpakketten); geen bestanden uit eerdere versies nodig. macOS-instructies: `INSTALL-macOS.md`.
- Bouwen + verifiëren: `python3 tools/package_full.py <uitvoer.zip> --version <versie>`; daarna uitgepakt opstarten en routes laden.
- Publicatie: workflow `.github/workflows/release-full-zip.yml` (Actions → "Release: full ZIP" → Run workflow). Directe link: `https://github.com/Leander2025-belgium/railworld-europa/releases/latest/download/RAILWORLD-EUROPE-9.0-FULL.zip`. (Releases rechtstreeks aanmaken is vanuit Claude-sessies niet toegestaan; directe bestandslevering in de chat is beperkt tot 500 MiB.)
- Na elke belangrijke ontwikkelfase: tests (`npm test`, relevante e2e in `tests/e2e/`), commit, push, en een nieuwe volledige ZIP beschikbaar maken.
- Behoud alle bestaande werkende functionaliteit. Bestandsgrootte is geen beperking; nooit kwaliteit verlagen of gamebestanden weglaten om onder een limiet te blijven.
- Eerlijk rapporteren: geen verzonnen cijfers, routes, treinen of screenshots; de naam "COMPLETE EDITION" pas als alle doelen echt gehaald en gecontroleerd zijn.

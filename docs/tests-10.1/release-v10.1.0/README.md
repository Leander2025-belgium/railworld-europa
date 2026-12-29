# Controle van de gepubliceerde release v10.1.0 (2026-12-29)

Release: https://github.com/Leander2025-belgium/railworld-europa/releases/tag/v10.1.0. Tag `v10.1.0` → commit
`4012452a61ef2c1d58f28bbcd24c2d7652095ea2` (`main`). Workflow-run 52628692823; desktopbuilds uit Build Factory-run
52626079844 (zelfde commit).

Uitgevoerd in de ontwikkelcontainer, met de openbare downloadlinks:
- `RAILWORLD-EUROPE-10.1.0-FULL.zip.part00` + `.part01` samengevoegd: `sha256sum -c` **OK**
  (`a0b812907ccb294af1ddc299a5e1d5837af54d2cf7a71ff876ba13290d1ffbc7`); `MANIFEST-SHA256.txt` **OK**; versie 10.1.0; 188 routebestanden.
- Byte-voor-byte gelijk aan commit 4012452: `src`, `data`, `assets`, `vendor`, `platform-server`, `deploy`, `tools/release`,
  `index.html`, `sw.js`, `server.mjs`, `package.json`, `docker-compose.yml`, `CHANGELOG.md`, `README.md`. Elk bestand van
  de commit staat in het ZIP. Uitzondering: `assets-src/references/` (referentiefoto's van derden, alleen voor het
  modelleren), die `tools/package_full.py` bewust weglaat.
- `SHA256SUMS-desktop.txt` komt voor alle 5 installatiebestanden overeen met de SHA-256 die GitHub toont (`github-asset-sha256.txt`).
- Gamecode gelijk aan het eerder volledig geteste ZIP van commit a837a54 (185/185 routes, 0 SPAD's; `../release-zip/`):
  `git diff a837a54 4012452` is leeg voor de game-, desktop- en servercode.
- `node server.mjs` uit de uitgepakte map: index, routelijst (185 routes), treinen, `london-lille.json`,
  `oostende-brussel.json` → HTTP 200; `src/net/mpGame.js` bevat de multiplayerfix (`POS_HEARTBEAT`).
- Ritstart in de browser (Chromium, SwiftShader, geen echte GPU): London–Lille met Eurostar vanaf Calais-Fréthun en
  Oostende–Brussel met NMBS M7 → **geen JS-fouten** (`smoke_*.log`). Twee eerdere pogingen mislukten door verkeerde
  scenarioparameters van de tester zelf (`routeId` in plaats van `route`, niet-bestaande trein-ID's); dat zijn geen fouten van het spel.
- Build Factory 52626079844, macOS-job: de app meldt `"platform": "macos-arm64"` en versie 10.1.0.

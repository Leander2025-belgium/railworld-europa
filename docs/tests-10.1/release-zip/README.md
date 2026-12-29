# Test van het uitgepakte release-ZIP (10.1.0)

Conceptrelease `v10.1.0-full-20261229-2125` (commit a837a54), gedownload van GitHub in de ontwikkelcontainer.

- `RAILWORLD-EUROPE-10.1.0-FULL.zip.part00` + `part01` samengevoegd: SHA-256 `985309c2…b73d` → **OK** (`sha256sum -c`).
- Uitgepakt: `MANIFEST-SHA256.txt` → **alle bestanden OK**; versie 10.1.0; 188 bestanden in `data/routes`.
- Bevat de definitieve code: multiplayer-positieherhaling (`POS_HEARTBEAT`), macOS-platform-ID, Kanaaltunnel 160 km/h.
- `node server.mjs` vanuit de uitgepakte map: `index.html`, `src/main.js`, `sw.js`, routelijst en `london-lille.json` → HTTP 200.
- Alle routes laden en simuleren (`allroutes.json`): **185/185**, 107 754 treinritten, **0 SPAD's**. Identiek aan de
  eindvalidatie op de broncode. `stuckNow` (109) is een momentopname van treinen die op dat moment voor een sein wachten, geen
  fout, en is ook identiek aan de eindvalidatie.
- Ritstart in de browser (Chromium, SwiftShader): London–Lille vanaf Calais-Fréthun met Eurostar en Oostende–Brussel →
  **geen JS-fouten** (`smoke_*.log`).

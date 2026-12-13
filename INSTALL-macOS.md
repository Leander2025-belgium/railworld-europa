# RAILWORLD EUROPE 9.1 — installeren en starten op macOS

Alles zit in **één** bestand: `RAILWORLD-EUROPE-9.1-FULL.zip`. Je hebt geen bestanden uit eerdere versies nodig.

## 1. Eenmalig: Node.js installeren
1. Ga naar https://nodejs.org en download de **LTS**-versie voor macOS (Apple Silicon of Intel kiest de site zelf).
2. Open het `.pkg`-bestand en volg de stappen.
3. Controle (optioneel): open **Terminal** en typ `node -v`. Je ziet iets als `v22.x`.

Zonder Node.js werkt het spel ook (via de ingebouwde Python 3 van macOS), maar dan zonder Control Center.

## 2. Uitpakken
1. Dubbelklik `RAILWORLD-EUROPE-9.1-FULL.zip` in Finder. Er verschijnt een map `RAILWORLD-EUROPE-9.1`.
2. Zet die map waar je wilt (bijvoorbeeld in `Programma's` of je thuismap). Het uitgepakte spel is ongeveer 2 GB.

## 3. Starten
1. Open de map `RAILWORLD-EUROPE-9.1`.
2. **Rechtsklik** (of Ctrl-klik) op `start-macos.command` → **Open** → bevestig met **Open**.
   De eerste keer vraagt macOS dit omdat het bestand van internet komt. Daarna volstaat dubbelklikken.
3. Er opent een Terminal-venster (laat dat open staan) en je browser opent http://localhost:8080/.
4. Stoppen: sluit het Terminal-venster of druk daarin op Ctrl-C.

### Lukt dubbelklikken niet?
Open Terminal en typ (pas het pad aan):
```
cd ~/Downloads/RAILWORLD-EUROPE-9.1
chmod +x start-macos.command
./start-macos.command
```
Of zonder script: `node server.mjs 8080` en open daarna http://localhost:8080/ in je browser.

Krijg je "poort in gebruik"? Start dan met een andere poort: `./start-macos.command 8090` en open http://localhost:8090/.

## Browser
Gebruik bij voorkeur **Chrome** of **Edge** (getest met Chromium). Safari en Firefox zouden moeten werken, maar Safari is niet getest.

## Inhoud controleren (optioneel)
In de map staat `MANIFEST-SHA256.txt` met de SHA-256 van elk bestand. Controle in Terminal:
```
cd ~/Downloads/RAILWORLD-EUROPE-9.1
shasum -a 256 -c MANIFEST-SHA256.txt --quiet && echo "Alles compleet"
```

## Live World (9.1)
Start het spel met `start-macos.command` of `node server.mjs`. Dan draait de RailWorld Live Hub mee op dezelfde poort en kun je in het ritscherm **🌍 Live World** kiezen: echte klok, echt weer en echte vertrektijden (België en Nederland realtime, Duitsland volgens dienstregeling). Zonder internet kies je **📴 Offline**: het spel doet dan geen enkel netwerkverzoek. Meer uitleg, ook over Docker op een thuisserver: `docs/LIVE.md`.

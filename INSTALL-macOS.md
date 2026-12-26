# RAILWORLD EUROPE 10.0.0-rc.1 — installeren en starten op macOS

Voor alle systemen (ook Windows en Linux) en meer details: **`INSTALL.md`**.

## 1. Eenmalig: Node.js installeren (aanbevolen)
1. Ga naar https://nodejs.org en download de **LTS**-versie voor macOS. De site kiest zelf tussen Apple Silicon en Intel.
2. Open het `.pkg`-bestand en volg de stappen.
3. Controle (optioneel): typ in **Terminal** `node -v`. Je ziet iets als `v22.x`.

Zonder Node.js werkt het spel ook via de Python 3 van macOS, maar dan zonder Control Center en Live Hub.

## 2. Downloaden en installeren
De release bevat het ZIP in twee delen, plus een controlebestand. Zet in **één map** (bijvoorbeeld `~/Downloads/RailWorld`):
- `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part00`
- `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part01`
- `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.sha256`
- `railworld-installeren-macos.command` (uit `tools/release/` in de repository)

Open Terminal en typ:
```
cd ~/Downloads/RailWorld
sh railworld-installeren-macos.command
```
Het script:
- voegt de delen samen;
- controleert de SHA-256 (`429b5f675739fc852197ca9e15ed6f1e578acbf89e7d286677eee34ee890ce15`);
- pakt uit met `ditto`;
- controleert elk bestand tegen `MANIFEST-SHA256.txt`;
- haalt de quarantainemarkering van alleen deze map;
- vraagt of je meteen wilt starten.

Liever in Finder? Rechtsklik op het script → **Open** → **Open**. Op macOS 15 en nieuwer kan het nodig zijn om daarna via
**Systeeminstellingen → Privacy en beveiliging → Toch openen** te bevestigen.

Je hebt een volledig ZIP in plaats van delen? Dubbelklik het in Finder. Er verschijnt dan een map `RAILWORLD-EUROPE-10.0.0-rc.1`.

## 3. Starten
1. Open de map `RAILWORLD-EUROPE-10.0.0-rc.1`.
2. Dubbelklik `start-macos.command`. Heeft het installatiescript de quarantaine niet verwijderd, gebruik dan de eerste keer
   rechtsklik → **Open**.
3. Er opent een Terminal-venster. Laat dat open staan. Je browser opent http://localhost:8080/.
4. Stoppen: sluit het Terminal-venster of druk daarin op Ctrl-C.

### Lukt dubbelklikken niet?
```
cd ~/Downloads/RailWorld/RAILWORLD-EUROPE-10.0.0-rc.1
chmod +x start-macos.command
./start-macos.command
```
Of zonder script: `node server.mjs 8080`. Open daarna http://localhost:8080/.

Krijg je "poort in gebruik"? Start dan met een andere poort: `./start-macos.command 8090`. Open daarna http://localhost:8090/.

## Browser
Gebruik bij voorkeur **Chrome** of **Edge**: WebGPU en WebGL2, getest met Chromium. Safari werkt via WebGL2 (WebGPU afhankelijk
van de Safari-versie), maar is in de ontwikkelcontainer **niet getest**. Juist daarom staat Safari in de praktijktest:
`docs/TESTPROCEDURE-10.0.md`.

Grafisch profiel voor een MacBook Air: kies in Instellingen het profiel **Apple Silicon** (gebalanceerd of batterij). Start
daarna de **Prestatietest** in Instellingen → Prestaties. Die meet FPS, frametijden en geheugen en exporteert ze als JSON/CSV.

## Inhoud controleren (optioneel)
In de map staat `MANIFEST-SHA256.txt` met de SHA-256 van elk bestand. Controle in Terminal:
```
cd ~/Downloads/RailWorld/RAILWORLD-EUROPE-10.0.0-rc.1
shasum -a 256 -c MANIFEST-SHA256.txt --quiet && echo "Alles compleet"
```

## Live World
Start het spel met `start-macos.command` of `node server.mjs`. Dan draait de RailWorld Live Hub mee op dezelfde poort en kun je in het ritscherm **🌍 Live World** kiezen: echte klok, echt weer en echte vertrektijden (België en Nederland realtime, Duitsland volgens dienstregeling). Zonder internet kies je **📴 Offline**: het spel doet dan geen enkel netwerkverzoek. Meer uitleg, ook over Docker op een thuisserver: `docs/LIVE.md`.

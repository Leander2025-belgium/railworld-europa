# RailWorld Europe 10.0.0-rc.1: downloaden en installeren (macOS, Windows, Linux)

De game is één volledig ZIP-bestand: `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip` (2,26 GB, uitgepakt ongeveer 3 GB).
Je hebt geen bestanden uit eerdere versies nodig. GitHub staat per bestand hoogstens 2 GiB toe. Daarom staat het ZIP in de
release in **twee delen** en een controlebestand:

| bestand | grootte |
|---|---|
| `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part00` | 1 992 294 400 bytes (1900 MiB) |
| `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part01` | 272 548 272 bytes |
| `RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.sha256` | SHA-256 van het samengevoegde ZIP: `429b5f675739fc852197ca9e15ed6f1e578acbf89e7d286677eee34ee890ce15` |

De delen zijn samen byte voor byte hetzelfde ZIP. Er is niets weggelaten.

> De release is een **concept**: je ziet hem alleen als je met een account met schrijfrechten bent aangemeld op GitHub
> (repository → *Releases* → "RAILWORLD EUROPE 10.0.0-rc.1 — FULL (2026-12-26)").

## Wat heb je nodig
- Ongeveer **8 GB vrije schijfruimte** tijdens de installatie: de delen, het samengevoegde ZIP en het uitgepakte spel.
  Achteraf mogen de delen en het ZIP weg. Dan blijft ongeveer 3 GB over.
- **Node.js 18 of nieuwer** (LTS van https://nodejs.org) wordt aanbevolen. Zonder Node start het spel via Python 3, maar
  dan zonder Control Center en Live Hub.
- Een recente browser: **Chrome of Edge** wordt aanbevolen (WebGPU en WebGL2). Safari en Firefox werken via WebGL2. Safari
  is in de ontwikkelcontainer niet getest.

## Stap 1: downloaden
1. Download de drie bestanden hierboven uit de release in **één map**, bijvoorbeeld `Downloads/RailWorld`.
2. Download in dezelfde map het installatiescript voor je systeem. Je vindt het in de repository onder `tools/release/` (en
   als het in de release staat, ook daar):
   - **macOS:** `railworld-installeren-macos.command`;
   - **Windows:** `railworld-installeren-windows.bat` **en** `railworld-installeren.ps1` (allebei nodig);
   - **Linux:** `railworld-installeren.sh`.

## Stap 2: installatiescript starten
Het script doet automatisch het volgende:
1. Het controleert of alle delen er zijn en aaneensluiten (part00, part01, …). Een ontbrekend laatste deel herkent het
   aan de grootte.
2. Het voegt de delen samen tot één ZIP.
3. Het controleert de **SHA-256** van het ZIP tegen het `.sha256`-bestand. Klopt die niet, dan stopt het met een duidelijke
   melding: download het betreffende deel dan opnieuw.
4. Het pakt uit naar de map `RAILWORLD-EUROPE-10.0.0-rc.1`, naast het ZIP.
5. Het controleert **elk uitgepakt bestand** (3 644 stuks) tegen `MANIFEST-SHA256.txt`.
6. Het haalt de internetmarkering van de uitgepakte map: de quarantaine op macOS, de blokkering op Windows.
7. Het biedt aan het spel meteen te starten.

Het script overschrijft nooit een bestaande map en verwijdert niets. Draai je het een tweede keer, dan slaat het het
samenvoegen over als het ZIP al correct is.

### macOS
**Eenvoudigst via Terminal**, omdat macOS dan geen beveiligingsvraag stelt over het script:
```
cd ~/Downloads/RailWorld
sh railworld-installeren-macos.command
```
**Of in Finder:** rechtsklik (of Ctrl-klik) op `railworld-installeren-macos.command` → **Open** → bevestig met **Open**.
Toont macOS alleen "Verplaats naar prullenmand", ga dan naar **Systeeminstellingen → Privacy en beveiliging**, scrol naar
beneden en kies **Toch openen**. Dat gebeurt op macOS 15 en nieuwer.

### Windows 10/11
Dubbelklik `railworld-installeren-windows.bat`. Toont Windows SmartScreen "Windows heeft uw pc beschermd", kies dan
**Meer informatie → Toch uitvoeren**. Het script gebruikt de ingebouwde Windows PowerShell en wijzigt geen
systeeminstellingen (`-ExecutionPolicy Bypass` geldt alleen voor deze ene uitvoering).

Tip: gebruik een kort pad, bijvoorbeeld `C:\RailWorld` of `Downloads\RailWorld`. Het langste pad in het spel is 144 tekens,
dus normale mappen zijn ruim voldoende.

### Linux
```
cd ~/Downloads/RailWorld
sh railworld-installeren.sh
```
Je hebt `unzip` of `python3` nodig om uit te pakken (Ubuntu/Debian: `sudo apt install unzip`).

### Zonder script (handmatig)
- macOS / Linux:
  ```
  cat RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part?? > RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip
  shasum -a 256 -c RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.sha256     # Linux: sha256sum -c …
  unzip -q RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip
  ```
- Windows (opdrachtprompt):
  ```
  copy /b RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part00+RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip.part01 RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip
  certutil -hashfile RAILWORLD-EUROPE-10.0.0-rc.1-FULL.zip SHA256
  ```
  Vergelijk de uitvoer van certutil met de waarde in het `.sha256`-bestand en pak het ZIP daarna uit met de Verkenner.

## Stap 3: spelen
Open de map `RAILWORLD-EUROPE-10.0.0-rc.1` en start:
- **macOS:** `start-macos.command` (de eerste keer ook via rechtsklik → Open, tenzij het installatiescript de quarantaine
  al verwijderde);
- **Windows:** `start-windows.bat`;
- **Linux:** `./start-linux.sh`.

De browser opent http://localhost:8080/. Laat het terminalvenster open zolang je speelt. Stoppen doe je met Ctrl-C of door
het venster te sluiten. Is poort 8080 al in gebruik, start dan met een andere poort (macOS/Linux: `./start-macos.command 8090`)
of met `node server.mjs 8090`, en open die poort.

Het titelscherm, het laadscherm en het tabblad tonen **10.0.0-rc.1**. Zie je een andere versie of de melding "Gemengde
versies", herlaad dan volledig (Ctrl/Cmd+Shift+R) of wis de sitegegevens van localhost. Een oudere versie in de cache van
de browser kan anders blijven hangen.

## Testen op een telefoon of tablet in je eigen netwerk
Standaard luistert de server alleen op de eigen computer (127.0.0.1). Voor een test met je iPhone of Android-toestel in
hetzelfde wifi-netwerk:
```
HOST=0.0.0.0 node server.mjs 8080          # macOS / Linux, in de map van het spel
```
Windows (opdrachtprompt, in de map van het spel):
```
set HOST=0.0.0.0
node server.mjs 8080
```
Open daarna op de telefoon `http://<IP-adres-van-de-computer>:8080/`. Het IP-adres vind je zo:
- macOS: Systeeminstellingen → Wifi → Details;
- Windows: `ipconfig`.

Sta inkomende verbindingen voor Node toe als de firewall erom vraagt.

Let op:
- Via gewoon `http://` naar een IP-adres is de pagina geen "beveiligde context". Browsers schakelen **WebGPU** en de
  **offline-cache (service worker)** dan uit. Je test zo dus **WebGL2** en zonder offline-pakketten. Voor WebGPU op de
  telefoon is `https://` nodig.
- Doe dit alleen in je eigen thuisnetwerk en stop de server daarna. Zet `HOST=0.0.0.0` niet op een publiek bereikbare
  machine.

## Terug naar 9.8
10.0.0-rc.1 staat in een eigen map en verandert niets aan een bestaande 9.8-installatie. Je kunt beide naast elkaar
bewaren. Speel je ze om beurten op dezelfde poort, wis dan de sitegegevens of gebruik een andere poort, zodat de browser
geen bestanden van de andere versie uit de cache haalt. Opgeslagen spellen staan in de browser (per adres en poort).
De server-installatie (Docker, `deploy/`) heeft eigen update- en rollbackscripts: zie `docs/DEPLOYMENT-94.md`. De
productieserver is voor 10.0 nog niet bijgewerkt.

## Problemen
| melding | oplossing |
|---|---|
| "SHA-256 klopt NIET" | Een deel is onvolledig gedownload. Download dat deel opnieuw en start het script opnieuw. |
| "ontbreekt waarschijnlijk nog een deel" | Download alle `.partNN`-bestanden uit de release. |
| "te weinig vrije schijfruimte" (Windows) | Maak ongeveer 8 GB vrij of gebruik een andere schijf. |
| "Node.js niet gevonden" | Installeer Node.js LTS (https://nodejs.org) en start opnieuw. |
| Zwart beeld of "WebGPU niet beschikbaar" | Kies in Instellingen → Renderer → Grafische engine **WebGL2**. De game valt meestal ook vanzelf terug. |

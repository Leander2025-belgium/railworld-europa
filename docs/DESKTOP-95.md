# 9.5: desktopapp, Build Factory en Download Center

## Desktopapp (`platform/desktop/`)
Electron 44 (Chromium) met dezelfde game als de webversie.

- **Inloggen en licentie:** gebeuren in de app tegen jouw server (2FA werkt).
  - Het sessietoken staat alleen in het hoofdproces; de renderer ziet het niet.
  - `/api` loopt via een proxy in het hoofdproces.
- **Betaalde inhoud:**
  - Routes en pakketten worden per bestand van de server gehaald (`/play/…`). De server controleert de rechten van je licentie.
  - Bestanden worden lokaal bewaard met een SHA-256-controle.
  - Zonder recht antwoordt de server 401/403 en wordt niets opgeslagen.
- **Offline licentie (Ed25519):**
  - De server ondertekent een licentie die standaard 14 dagen geldig is (`OFFLINE_LICENSE_DAYS`).
  - De app controleert die met de **publieke** sleutel. Die sleutel wordt bij de eerste aanmelding vastgepind en kan daarna niet stil vervangen worden.
  - De privésleutel staat alleen op de server. De Build Factory controleert dat geen enkel bestand in het installatiepakket een privésleutel bevat.
  - Offline kun je alleen spelen wat al eerder gedownload is.
- **Cloud saves:** gebruiken dezelfde API als de webversie.
- **Updates:**
  - Na het inloggen vraagt de app `/api/update/check` op. Is er een nieuwere gepubliceerde versie en geeft je licentie recht op downloads, dan vraagt de app "Nu bijwerken / Later".
  - De download wordt met SHA-256 gecontroleerd. Daarna:
    - Windows: het installatieprogramma start;
    - AppImage: het bestand wordt vervangen en de app herstart;
    - DEB: het pakket wordt in Downloads gezet, met het `apt`-commando erbij.
  - Een niet-ondertekend bestand wordt in het venster vermeld.
- **Starttest:**
  - `--smoke-test --smoke-out=<map> [--standalone]` start de app, controleert de inlogpoort, de WebGL2-context en de licentieweigering voor betaalde routes, en sluit dan af.
  - `--software-gl` of `RW_SOFTWARE_GL=1` gebruikt SwiftShader. Dat is voor machines zonder GPU-stuurprogramma.

### Installatiepakketten
| Platform | Bestand | Installatie |
|---|---|---|
| Windows 10/11 64-bit | `RailWorld-Europe-Setup-<versie>.exe` (NSIS) | wizard; installatiemap kiezen; snelkoppelingen in het Startmenu en op het bureaublad; verwijderen via Instellingen → Apps |
| Linux x86_64 | `RailWorld-Europe-<versie>-x86_64.AppImage` | geen installatie nodig: `chmod +x` en starten |
| Debian/Ubuntu | `RailWorld-Europe-<versie>-amd64.deb` | `sudo apt install ./…deb`; verwijderen met `sudo apt purge railworld-europe` |
| macOS, iOS, Android | – | alleen de webversie in de browser (geen native build) |

**Codesignering ontbreekt.** Er is geen certificaat ingesteld, dus:
- Windows toont SmartScreen "Onbekende uitgever";
- de AppImage en de DEB zijn niet met GPG ondertekend.

De integriteit is wel te controleren via de SHA-256 op de downloadpagina en in `SHA256SUMS.txt`.

## Build Factory (`.github/workflows/build-factory.yml`)
**Starten:**
- Actions → "Build Factory" → Run workflow, met `server` = de publieke URL van je server.
- Zolang de workflow niet op `main` staat, kan het ook door `platform/desktop/build-request.txt` te wijzigen en te pushen. De URL komt dan uit de repositoryvariabele `RW_SERVER`.
- Zonder URL wordt het een **TESTBUILD** (`https://example.invalid`). Die is niet bedoeld om te verspreiden.

**Wat de workflow doet:**
1. **tests:** de unittests van de game en het platform.
2. **windows** (windows-latest):
   - bouwt de EXE en installeert ze stil;
   - start de geïnstalleerde app twee keer (standalone en met server);
   - verwijdert de app en controleert dat de map en de snelkoppeling in het Startmenu weg zijn.
3. **linux** (ubuntu-latest):
   - bouwt de AppImage en de DEB en start de AppImage;
   - installeert de DEB, start die en verwijdert hem met `purge`;
   - controleert dat `/opt/RailWorld Europe` en het `.desktop`-bestand weg zijn.
4. **dev-zip** (optioneel): de ontwikkelings-ZIP.
5. **manifest:** `SHA256SUMS.txt` plus `manifest.json` (versie, bestandsgroottes, SHA-256, commit, of het een testbuild is, codesignering: geen).

De installers worden alleen als **Actions-artefact** (7 dagen bewaard) bewaard en **niet** als publieke Release. Publiceren gebeurt via het Download Center op je eigen server (zie hieronder).

**Wat er in het installatiepakket zit:** alleen de basisgame.
- `tools/desktop/stage-game.mjs` laat alle betaalde pakketten (landen en treinen uit `data/packs/manifest.json`) weg. Bij de laatste build waren dat 1066 bestanden, 1617 MB; die haalt de app na het inloggen van de server.
- **Let op, de repository is publiek.** Daardoor kan elke ingelogde GitHub-gebruiker de Actions-artefacten downloaden. De broncode en alle routedata staan bovendien al in de publieke repository. Zie `docs/SECURITY-AUDIT-95.md` voor het voorstel om dat te migreren.

**Echt uitgevoerd (december 2026):**
- run 1: de Windows-installatie en beide starttests slaagden; het verwijderen faalde op de naam van de uninstaller (opgelost);
- run 2: tests, Windows en Linux allemaal geslaagd.

Dat waren echte Windows Server- en Ubuntu-runners van GitHub. Ze hebben geen GPU: de starttests draaien met SwiftShader.

## Download Center (server)
**Opslag:** `/srv/railworld/downloads`, met een releasemap per versie. Uploads die nog bezig zijn staan in `.uploads/` (rechten 700).

**Control Center → Downloads (alleen beheerders):**
- **Uploaden:** hervatbaar, in stukken van 32 MB. De SHA-256 wordt op de server berekend en vergeleken met de opgegeven waarde.
- **Release-acties:** versies, kanalen, publiceren en intrekken (met een reden).
- **Statistieken:** downloads in totaal en de laatste 7 dagen; vrije schijfruimte.
- **Instellingen:**
  - bandbreedte per download (KB/s, 0 = onbeperkt);
  - maximum gelijktijdige downloads (standaard 12) en per gebruiker (standaard 2);
  - geldigheid van een link (2–60 minuten, standaard 15);
  - minimale vrije schijfruimte voor uploads (standaard 5 GB).

**Spelers:**
- De downloadpagina (NL/EN/FR/DE) herkent het besturingssysteem en toont de echte grootte, SHA-256, versie, systeemvereisten en changelog **van de gepubliceerde releases**. Zolang er niets gepubliceerd is, staat er "nog geen download beschikbaar" en geen verzonnen link.
- Een link vraagt een account met het recht `downloads:desktop` (licenties Standard, Premium, Beta en Developer).
- **Een link:**
  - is een HMAC-ondertekende, tijdelijke URL;
  - nginx levert het bestand via `X-Accel-Redirect`, met Range-ondersteuning zodat je een download kunt hervatten;
  - een vervalste of verlopen link geeft 403;
  - bij overbelasting antwoordt de server 503 met `Retry-After`.

### Een release publiceren (stappen)
1. Start de Build Factory met jouw server-URL en download het artefact `railworld-desktop-<versie>` uit de workflowrun.
2. Ga naar Control Center → Downloads → Nieuwe release:
   - kies platform en versie;
   - upload de EXE, AppImage en DEB;
   - vergelijk de SHA-256 met `SHA256SUMS.txt`.
3. Klik op **Publiceren**. Vanaf dan zien spelers met het juiste recht de download.

## Beveiliging: wat wel en niet kan
Zie `docs/SECURITY-AUDIT-95.md`.

**Wat de server afdwingt:**
- rechten per bestand en per download;
- tijdelijke links;
- ondertekende offline licenties;
- geen privésleutel in de client.

**Wat niet kan:** kopiëren of piraterij volledig onmogelijk maken. Wie een geldige licentie heeft, kan gedownloade bestanden bewaren of doorgeven. De maatregelen maken misbruik moeilijker en traceerbaar, meer niet.

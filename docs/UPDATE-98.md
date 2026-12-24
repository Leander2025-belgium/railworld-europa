# Server bijwerken naar 9.8 – Realism & Immersion (Wheaterflow)

> **Nog niet uitvoeren.** Eerst 9.8 zelf testen op echte hardware (MacBook M4, HP ProBook), zie "Testen op je eigen toestellen".
> Deze instructies zijn alleen in de sandbox in de ontwikkelcontainer uitgevoerd, niet op Wheaterflow.

## Wat verandert er op de server
9.8 wijzigt vooral de **game**: client, modellen, texturen, geluiden en routegegevens. De **API** (`platform-server/`) heeft
ten opzichte van 9.7.1 alleen een nieuw versienummer: `/api/status` meldt `"version":"9.8.0"`.

**Niets nieuws op de server:**
- geen databasemigratie (de laatste blijft `007_admin_alerts.sql`);
- geen nieuwe instellingen in `.env`;
- geen nieuwe containers of poorten;
- geen wijziging aan `docker-compose.yml` of de nginx-configuratie.

**Wel nieuw:**
- het script `scripts/route-data-update.sh` voor latere routegegevens (zie onder);
- de game is groter (ca. 2,9 GB uitgepakt, 2,2 GB als ZIP). `update.sh` controleert vooraf of er minstens 3 GiB vrij is.

**Wat niet verandert:**
- accounts, licenties, bestellingen, betalingen en cloud saves;
- downloads, configuratie en de ondertekeningssleutel (`config/license_signing_key.pem`);
- de mailwachtrij en de multiplayerinstellingen (multiplayer blijft **uit**).
- Andere diensten op de server (Caddy, Cloudflare, Tailscale, OVFlow, CameraFlow, …) worden niet aangeraakt.

## 1. Vooraf (op Wheaterflow)
```bash
sudo /srv/railworld/scripts/status.sh                       # alles 'healthy'? welke release is actief?
sudo /srv/railworld/scripts/backup.sh                       # extra databaseback-up (update.sh maakt er ook zelf één)
sudo /srv/railworld/scripts/rollback.sh --list              # noteer de huidige release-id (= je herstelpunt)
df -h /srv/railworld                                        # minstens 3 GiB vrij
```

## 2. Update naar 9.8
**Manier A – met git** (zoals bij eerdere updates):
```bash
cd ~/railworld-europa
git fetch origin && git checkout 0c7ec84d15c5              # vaste 9.8-commit op main (er zijn nog geen tags)
sudo ./deploy/scripts/update.sh                            # databasedump → nieuwe release → gezondheidscontrole; bij een fout automatisch terug
```

**Manier B – met het volledige ZIP:**
Het ZIP staat als concept-release op GitHub (Releases, alleen zichtbaar als je aangemeld bent met schrijfrechten). Het is groter
dan de GitHub-limiet van 2 GiB per bestand en staat daarom in delen (`.part00`, `.part01`). Samengevoegd is het exact hetzelfde ZIP.
```bash
cat RAILWORLD-EUROPE-9.8-FULL.zip.part?? > RAILWORLD-EUROPE-9.8-FULL.zip
sha256sum -c RAILWORLD-EUROPE-9.8-FULL.zip.sha256          # moet "OK" geven
unzip -q RAILWORLD-EUROPE-9.8-FULL.zip -d /tmp/rw98
cd /tmp/rw98/RAILWORLD-EUROPE-9.8 && sha256sum -c --quiet MANIFEST-SHA256.txt
sudo ./deploy/scripts/update.sh --source /tmp/rw98/RAILWORLD-EUROPE-9.8
```

## 3. Controle na de update
```bash
sudo /srv/railworld/scripts/status.sh                      # alles 'healthy'
curl -s http://127.0.0.1:8095/api/status | head -c 80      # "version":"9.8.0"
```
Daarna in de browser:
- aanmelden;
- je licentie zien;
- een cloud save laden;
- de rit Oostende–Brussel met de M7 starten.

Spelers krijgen 9.8 bij hun volgende bezoek:
- HTML, JavaScript en het pakketmanifest worden met `no-cache` geserveerd;
- gecachte wereldpakketten worden bijgewerkt waar de SHA-256 veranderd is.

## 4. Terug naar 9.7.1 (of de versie van vóór de update)
```bash
sudo /srv/railworld/scripts/rollback.sh --list
sudo /srv/railworld/scripts/rollback.sh <release-id van vóór de update>
```
Er is geen migratie, dus de database blijft zoals ze is. De 9.7.1-release blijft staan zolang er minder dan 3 nieuwere releases zijn
(`update.sh --keep`, standaard 3).

**Is die release al opgeruimd?** Dan staat 9.7.1 volledig klaar als herstelversie:
- commit `c3cdf43` (branch `continuous-journey-971`);
- de concept-release met `RAILWORLD-EUROPE-9.7.1-FULL.zip`.

```bash
cd ~/railworld-europa && git fetch origin && git checkout c3cdf43330ec && sudo ./deploy/scripts/update.sh
```

## 5. Later: de resterende OSM-routes zonder volledige release
In 9.8 hebben 98 van de 178 routebestanden OSM-kilometerpalen en -wissels. De rest kon niet worden opgehaald omdat de openbare
Overpass-servers op 22-12-2026 in storing waren. Je kunt ze later bijwerken zonder nieuwe versie van de game:

1. **Importeren (GitHub Actions, nooit op `main`):**
   - maak een databranch vanaf de tag: `git checkout -b routedata-98 0c7ec84d15c5 && git push -u origin routedata-98`;
   - voeg op die branch een regel toe aan `tools/osm/import-request.txt` en push; de workflow "Infra: OSM trackside import" haalt de ontbrekende routes op en commit per 10 routes.
2. **Pakket maken:** Actions → "Routegegevens: pakket" → branch `routedata-98`, basis `0c7ec84d15c5` (de 9.8-commit). Het resultaat is een workflow-artefact
   `RAILWORLD-EUROPE-9.8.0-ROUTEDATA-<datum>.zip` met `.sha256`. Het pakket:
   - bevat alleen `data/routes/<id>.json` en `data/packs/manifest.json`, met `ROUTEDATA.json` (lijst met SHA-256) en `SHA256SUMS`;
   - wordt **geweigerd** als er sinds die basis iets anders dan routegegevens veranderd is. Code, modellen of servercode = volledige release.
3. **Op de server installeren:**
   ```bash
   unzip -q RAILWORLD-EUROPE-9.8.0-ROUTEDATA-<datum>.zip -d /tmp/rd
   sudo /srv/railworld/scripts/route-data-update.sh --package /tmp/rd/RAILWORLD-EUROPE-9.8.0-ROUTEDATA-<datum> --dry-run   # alleen controleren
   sudo /srv/railworld/scripts/route-data-update.sh --package /tmp/rd/RAILWORLD-EUROPE-9.8.0-ROUTEDATA-<datum>
   ```
   Wat het script doet:
   - het controleert de SHA-256 en de toegestane paden, en of de actieve versie `9.8.0` is;
   - het maakt een nieuwe release als harde-linkkopie (weinig extra schijfruimte) en vervangt alleen die bestanden;
   - het herstart `api` en `web` en doet een gezondheidscontrole; bij een fout gaat het automatisch terug;
   - het raakt de database, `.env`, sleutels, downloads en saves niet aan.

   Terugdraaien: `sudo /srv/railworld/scripts/rollback.sh <vorige release-id>` (het script toont de id).
   Elke routegegevens-update is een eigen release. Ze telt mee voor `update.sh --keep` (standaard 3). Na een volgende volledige
   update kan een oudere release dus sneller opgeruimd worden; 9.7.1 blijft via commit `c3cdf43` (branch `continuous-journey-971`) altijd herstelbaar.
4. **Lokaal (uitgepakt ZIP op Mac of pc):**
   ```bash
   node tools/routedata/routedata.mjs apply <uitgepakte pakketmap>
   ```
   Uitvoeren in de spelmap. Er wordt eerst een back-up gemaakt in `backups/routedata-…`. Terug met:
   ```bash
   node tools/routedata/routedata.mjs rollback <back-upmap>
   ```

## 6. Testen op je eigen toestellen (vóór de serverupdate)
Op de MacBook M4 en de HP ProBook:
1. ZIP uitpakken en starten:
   - macOS: rechtsklik op `start-macos.command` → Open, zie `INSTALL-macOS.md`;
   - Windows of Linux: `node server.mjs 8080`.
2. Open http://localhost:8080/.
3. Kies in Instellingen → Renderer → Grafische engine eerst **WebGPU**, daarna **WebGL2**. Rijd telkens:
   - Oostende–Brussel met de **M7**, overdag en 's nachts;
   - Brugge met de **AM08**;
   - Köln–Frankfurt met de **ICE 3neo**.
4. Let op:
   - beeldvloeiendheid (F3 toont het diagnosevenster met FPS);
   - cabineverlichting 's nachts;
   - verre gebouwen 's nachts (in WebGPU/SwiftShader soms te licht);
   - stations Oostende, Brugge, Brussel-Zuid, Köln Hbf en Frankfurt Hbf.

Meld wat je ziet. Alles wat in de ontwikkelomgeving gemeten is, kwam uit softwarerendering, niet van een echte GPU.

## Getest in de Docker-sandbox (ontwikkelcontainer, 2026-12-22)
Twee reeksen:
- `docs/tests-9.8/sandbox-graphics/`: update → rollback → update, telkens rc=0, met identieke snapshots.
- `docs/tests-9.8/routedata/`:
  - `update.sh` naar de definitieve code;
  - een testpakket met één gewijzigde route (alleen in de sandbox, nooit gecommit);
  - `route-data-update.sh` → `rollback.sh` → `route-data-update.sh` → `rollback.sh`, alle rc=0;
  - de geserveerde route en het pakketmanifest wisselen telkens correct tussen de oude en nieuwe SHA-256;
  - accounts, licenties, bestellingen, cloud saves, downloads, mailwachtrij, MP-instellingen en ondertekeningssleutel zijn in elke stap identiek;
  - de basisrelease bleef byte-voor-byte ongewijzigd (harde links);
  - geweigerd (rc=1, niets gewijzigd): een pakket voor 9.7.1 en een pakket met één gewijzigd bestand.

`update.sh` ruimde in de sandbox bij deze update de oudste release op (`--keep 3`).
Niet getest: de echte Wheaterflow-server.

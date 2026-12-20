# Server bijwerken naar 9.7 – The Living Railway (Wheaterflow)

9.7 wijzigt de **game** (client, wereldpakketmanifest) én de **API** (`platform-server/`, versie 9.7.0: Mail 2.0, Control Center 4.0, Store 4.0).

**Nieuw op de server:**
- migratie `006_mail_outbox.sql`: één nieuwe tabel `mail_outbox` (wachtrij voor e-mail met herpogingen);
- migratie `007_admin_alerts.sql` (P3): één nieuwe tabel `admin_alerts` (storingsmeldingen voor het Control Center);
- beide additief: bestaande tabellen en gegevens worden niet gewijzigd;
- in het Control Center de tab "E-mail", en op de tab "Server" de kaarten Meldingen, Multiplayer en Softwareversies;
- in de winkel: PDF-bestelbevestiging (geen factuur) en een boekhoudexport (CSV).

**Optionele instellingen** (in `/srv/railworld/.env`; zonder deze regels gelden de standaardwaarden):
| Variabele | Standaard | Betekenis |
|---|---|---|
| `ALERT_DISK_PCT` | 90 | melding als een schijf voor meer dan dit percentage vol is |
| `ALERT_DISK_FREE_GB` | 5 | melding als er minder vrije ruimte is (GB) |
| `ALERT_BACKUP_MAX_HOURS` | 30 | melding als de laatste geslaagde back-up ouder is |
| `ALERT_MAIL_FAILED` | 1 | melding vanaf zoveel definitief mislukte mails in 24 uur |
| `ALERT_INTERVAL_MIN` | 5 | hoe vaak de controle loopt (minuten) |
| `MP_STATUS_URL` | (leeg) | wordt door `scripts/multiplayer.sh` gezet; leeg = de kaart toont "niet ingesteld" |

Meldingen worden één keer per storing gemaild naar beheerders met een bevestigd e-mailadres, alleen als SMTP ingesteld is.
**Multiplayer blijft uit.** `update.sh` zet de bestanden klaar, maar bouwt of start niets, en `/mp` geeft 404. Activeren gaat in twee aparte stappen: zie `docs/MULTIPLAYER-97.md`.

**Wat je niet hoeft te doen:**
- Je hoeft niet opnieuw te installeren.
- Accounts, licenties, bestellingen, instellingen, saves, sleutels en back-ups blijven zoals ze zijn.
- Andere diensten op de server worden niet aangeraakt.
- Je hoeft geen nieuwe instellingen in te vullen.
  De bestaande SMTP-configuratie (indien ingesteld) wordt gewoon gebruikt; zonder SMTP blijft mail uit, zoals voorheen.

## Commando's (op Wheaterflow, na de merge naar `main`)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull
sudo ./deploy/scripts/update.sh                        # eerst een databasedump, daarna een nieuwe release + migraties 006/007, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # "version":"9.7.0"
```

## Terugdraaien naar 9.6.2
```bash
sudo /srv/railworld/scripts/rollback.sh
```
- De tabellen `mail_outbox` en `admin_alerts` blijven dan bestaan; 9.6.2 gebruikt ze niet. Er gaat niets verloren.
- Opnieuw bijwerken naar 9.7 slaat migraties 006 en 007 over (al toegepast).
- Zonder release-id kiest `rollback.sh` de release die in de lijst (op datum) vóór de actieve staat.
  Na één update is dat de vorige versie. Bekijk bij twijfel eerst `rollback.sh --list` en geef de release-id mee.

## Na de update
- In het hoofdmenu staat "9.7 · The Living Railway".
- Control Center → E-mail: status, laatste fout met uitleg, recente berichten (gemaskeerde adressen).
  - "Testbericht naar mijn adres" stuurt alleen naar het adres van de ingelogde beheerder.
  - Er gaan geen testmails naar spelers.
- De winkel blijft in dezelfde toestand; echte verkoop wordt niet geactiveerd.

## Getest na P3 (Docker-sandbox in de ontwikkelomgeving, 2026-12-20)
Zelfde sandbox `/srv/railworld` (niet Wheaterflow). Snapshot = hash per tabel (17 tabellen), `.env` zonder `RELEASE_ID`, configuratiebestanden en de lijst toegepaste migraties.

1. `rollback.sh 20261219-151041` → 9.6.2 actief (rc=0). Migraties 001–006 (006 bleef van de P0-test).
2. `update.sh` → 9.7 (`579eac3`): release `20261220-044102`, migratie 007 toegepast.
   Alle tabelhashes, `.env` en configuratie identiek; het enige verschil in de snapshot is de extra migratie 007.
   **Gevonden fout:** het script gaf rc=1 terwijl de update geslaagd was.
   Oorzaak: in de opruimlus voor oude releases gaf de laatste vergelijking "onwaar" (de oudste release was de vorige release), en door `set -e` stopte het script vóór `exit 0`.
   Hersteld in `deploy/scripts/update.sh` (de lus kan het resultaat niet meer beïnvloeden).
3. `rollback.sh` (zonder id) → `20261219-191639` (de release die op datum vóór de actieve stond), rc=0. Snapshot identiek.
4. `update.sh` → release `20261220-044157`, rc=0, migratie 007 niet opnieuw uitgevoerd. Snapshot identiek.
5. Hertest van de fout: `rollback.sh 20261219-191639`, daarna `update.sh` met het herstelde script.
   Dit is precies het geval waarin de oudste release de vorige is. Resultaat: rc=0, release `20261220-044442`.
6. Na afloop:
   - `/api/status`: versie 9.7.0, alle componenten `true`;
   - `/api/admin/alerts` zonder login: 401;
   - `admin_alerts` leeg; geen fouten in het API-logboek.
   - Byte-identiek aan de werkkopie: `monitor.mjs`, `pdf.mjs`, `routes/admin.mjs`, `routes/store.mjs` (ook in de draaiende API-container), `mpClient.js`, `index.html`, `manifest.json`, `admin/index.html`.

## Getest na P0 (Docker-sandbox in de ontwikkelomgeving, 2026-12-19)
Dit is de sandbox `/srv/railworld` in de ontwikkelcontainer (PostgreSQL 16, API en nginx in Docker),
**niet** de echte Wheaterflow-server. Er is geen belastingstest op productie gedaan.

1. **Uitgangstoestand:** 9.6.2 (release `20261219-151041`), migraties 001–005, API 9.5.0.
2. **Hashes vooraf:**
   - per tabel (17 tabellen);
   - `.env` (zonder `RELEASE_ID`), de ondertekeningssleutel en de configuratiebestanden.
3. **`update.sh` → 9.7** (`28f8769`): rc=0, release `20261219-191545`. Migratie 006 toegepast, `mail_outbox` leeg.
   Alle 17 tabelhashes, `.env`, sleutel en configuratie zijn identiek.
4. **`rollback.sh` → 9.6.2:** rc=0, release `20261219-151041` weer actief. Alles identiek; `mail_outbox` blijft (additief).
5. **Opnieuw `update.sh` → 9.7:** rc=0, release `20261219-191639`. Migratie 006 niet opnieuw uitgevoerd. Alles identiek.
6. **Na afloop:**
   - `/api/status`: versie 9.7.0, alle componenten `true`; geen fouten in het API-logboek.
   - De geïnstalleerde bestanden zijn byte-identiek aan de commit. Gecontroleerd:
     `index.html`, `ledger.js`, `headlightBeam.js`, `cloud.js`, `data/packs/manifest.json` en `platform-server/src/mail.mjs`.
   - Zonder login: de startpagina is publiek (200), code onder `/play/src/` geeft 401, zoals voorheen.
   - De winkel blijft gesloten (`shop.enabled=false`).

Niet getest in de sandbox: inloggen en een echte SMTP-verzending (er is geen SMTP-server ingesteld).
De mailwachtrij zelf is getest in `platform-server/test/mail97.test.mjs` met het testtransport.

## SMTP instellen (e-mail voor verificatie, wachtwoordherstel, bestellingen en storingsmeldingen)
De SMTP-gegevens komen alleen uit `/srv/railworld/.env` (rechten 600). Ze staan nooit in de repository, en het Control Center kan ze niet wijzigen.
Gebruik de gegevens van je eigen mailprovider; er zijn geen gegevens ingevuld of verzonnen.
```bash
sudo nano /srv/railworld/.env
#   MAIL_TRANSPORT=smtp
#   SMTP_HOST=<smtp-server van je provider>
#   SMTP_PORT=587            # 587 = STARTTLS (SMTP_SECURE=false); 465 = TLS vanaf de start (SMTP_SECURE=true)
#   SMTP_SECURE=false
#   SMTP_USER=<gebruikersnaam>
#   SMTP_PASS=<wachtwoord of app-wachtwoord>
#   MAIL_FROM=RailWorld Europe <no-reply@<jouw-domein>>
sudo docker compose -p railworld --project-directory /srv/railworld -f /srv/railworld/docker-compose.yml --env-file /srv/railworld/.env up -d api
sudo /srv/railworld/scripts/status.sh
```
**Daarna controleren:** Control Center → E-mail.
- Transport moet "smtp" tonen.
- Klik op "Testbericht naar mijn adres". Dat gaat alleen naar je eigen beheerdersadres.
- Bij een fout toont de pagina de oorzaak (auth, DNS, time-out, TLS …) zonder het wachtwoord.
- Mislukte berichten worden automatisch opnieuw geprobeerd en kunnen ook met "Nu opnieuw" verstuurd worden.

**Tip voor de bezorgbaarheid** (bij je DNS-beheer, niet op de server): SPF, DKIM en DMARC voor het afzenderdomein, volgens de instructies van je mailprovider.

## Nieuwe Windows- en Linux-installatiebestanden publiceren (9.7.0)
De installers worden gebouwd door GitHub Actions. Ze worden **niet** als publieke GitHub-release gepubliceerd, maar alleen via het Download Center van je server met licentiecontrole.
1. **Bouwen:** GitHub → Actions → "Build Factory" → Run workflow (branch `main`).
   - `server` = de publieke https-URL van je RailWorld-site.
   - `zip` = uit (geen publieke volledige ZIP).
   - De workflow test de installers echt: installeren, starten, verwijderen; Windows, en Linux voor AppImage en DEB.
2. **Downloaden:** open de geslaagde run (7 dagen beschikbaar) en download de artefacten:
   - `windows`: `RailWorld-Europe-9.7.0-Setup-x64.exe`;
   - `linux`: de AppImage en de `.deb` (versie 9.7.0);
   - `checksums-and-manifest`: `SHA256SUMS` en `manifest.json`.
   Controleer:
   - `manifest.json` toont versie `9.7.0` en de commit van `main`;
   - de samenvatting van de run meldt **geen** "TESTBUILD" en alle starttests met ✅;
   - codesignering staat niet ingesteld, dus Windows toont "Onbekende uitgever".
3. **Uploaden:** Control Center → Downloads → Nieuwe release → versie `9.7.0`.
   - Upload per platform het bestand.
   - De server berekent de SHA-256; vergelijk die met `SHA256SUMS`.
4. **Publiceren:** klik op Publiceren. Spelers met het recht `downloads:desktop` zien de nieuwe versie op de downloadpagina.
   De vorige versie kun je daarna intrekken (met een reden).

**Let op:** zolang de repository publiek is, kan elke ingelogde GitHub-gebruiker de artefacten van een run downloaden.
Het installatiepakket bevat alleen de basisgame; betaalde pakketten komen na het inloggen van de server. Zie `docs/DESKTOP-95.md`.

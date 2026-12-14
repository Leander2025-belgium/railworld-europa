# RailWorld Europe 9.4 – installatie op de Wheaterflow-server (Ubuntu)

RailWorld draait volledig geïsoleerd in `/srv/railworld` als eigen Docker Compose-project (`railworld`) met eigen
containers, eigen netwerk en eigen volumes. De scripts **stoppen, herstarten of herconfigureren geen andere diensten**
(Wheaterflow, OVFlow, BookNest, CameraFlow, cloudflared) en wijzigen de Cloudflare-configuratie niet.

| Container | Rol | Poort op de host |
|---|---|---|
| `railworld-web-1` (nginx) | website + game (`/play/`, elk bestand via licentiecontrole) + downloads | `127.0.0.1:8094` (`WEB_PORT`) |
| `railworld-api-1` (Node) | accounts, licenties, cloud saves, beheer, Live API Hub | `127.0.0.1:8095` (`API_PORT`) |
| `railworld-db-1` (PostgreSQL 16) | gegevens | geen (alleen intern netwerk) |
| `railworld-backup-1` | dagelijkse databaseback-up | geen |

Alles is instelbaar in `/srv/railworld/.env` (poorten, adres, domein, limieten). Er staan geen vaste IP-adressen in.
Healthchecks, `restart: unless-stopped`, geheugen- en CPU-limieten per container en logrotatie staan in
`deploy/docker-compose.yml`.

## Vereisten
- Ubuntu 22.04/24.04 met Docker Engine en de Compose-plugin (`docker compose version`).
- ±3 GB vrije schijfruimte voor de game + releases, plus ruimte voor back-ups.
- Vrije poorten 8094 en 8095 op 127.0.0.1 (de preflight controleert dit; kies anders `--web-port`/`--api-port`).

## Exacte commando's
```bash
# 1. code ophalen (map naar keuze; de installatie zelf komt in /srv/railworld)
cd ~ && git clone https://github.com/Leander2025-belgium/railworld-europa.git && cd railworld-europa
git checkout main          # na de merge van 9.4; daarvoor: git checkout online-platform-94

# 2. alleen controleren – verandert NIETS (Docker, poorten, schijf, geheugen, cloudflared, bestaande containers)
sudo ./deploy/scripts/install.sh --preflight

# 3a. installeren met SMTP (wachtwoord wordt verborgen gevraagd, of zet SMTP_PASS=... ervoor)
sudo ./deploy/scripts/install.sh --public-url https://<jouw-domein> \
     --smtp-host <smtp-server> --smtp-port 587 --smtp-user <gebruiker> --mail-from 'RailWorld <no-reply@<jouw-domein>>'

# 3b. of tijdelijk zonder SMTP (mails komen als bestand in /srv/railworld/mail-outbox)
sudo ./deploy/scripts/install.sh --public-url https://<jouw-domein> --mail-outbox

# status
sudo /srv/railworld/scripts/status.sh
```
`install.sh` maakt `/srv/railworld/.env` (rechten 600) met willekeurig gegenereerde geheimen (databasewachtwoord,
`APP_SECRET`, eenmalige `FIRST_ADMIN_TOKEN`) en een Ed25519-sleutelpaar voor offline licenties in
`/srv/railworld/config/` (privésleutel 600, alleen leesbaar in de API-container). Een bestaande `.env` wordt nooit
overschreven.

## Eerste beheerder
1. Open `https://<jouw-domein>/account/#setup` (of vóór de tunnel: `ssh -L 8094:127.0.0.1:8094 <server>` en dan
   `http://localhost:8094/account/#setup`) en vul de installatiecode in die `install.sh` toonde.
2. Log in en schakel tweestapsverificatie in – zonder 2FA weigert het Control Center elke beheeractie.
3. Maak `FIRST_ADMIN_TOKEN=` leeg in `/srv/railworld/.env` en herstart: `sudo /srv/railworld/scripts/update.sh --restart`.

## Cloudflare Tunnel (handmatig – de scripts wijzigen niets)
Cloudflare Zero Trust → Networks → Tunnels → jouw bestaande tunnel → *Public Hostname* → *Add*:
- Subdomein/domein: naar keuze (bijv. `railworld.<domein>`)
- Service: `HTTP`, URL: `localhost:8094`

Draait `cloudflared` zelf als Docker-container (niet met `network_mode: host`), dan bereikt `localhost` de host niet.
Gebruik dan `host.docker.internal:8094` (met `extra_hosts: ["host.docker.internal:host-gateway"]` in díe container) of
zet `BIND_ADDR` op het adres van de Docker-bridge. Zet daarna `PUBLIC_URL=https://<domein>` in `.env` en herstart.
Laat in Cloudflare de cache voor `/play/*`, `/api/*` en `/dl/*` op de standaard staan (headers respecteren), zonder
"Cache Everything"-regel: deze paden sturen `Cache-Control: private` (gamebestanden `private, no-cache` of
`private, max-age=86400`, downloads `private, no-store`, API-fouten `no-store`) en worden dus nooit gedeeld gecachet.

## Bijwerken, terugdraaien, back-ups
```bash
cd ~/railworld-europa && git pull
sudo ./deploy/scripts/update.sh            # databasedump vooraf, nieuwe release, healthcheck; faalt die → automatisch terug
sudo /srv/railworld/scripts/rollback.sh    # vorige release + optioneel de database van vóór de update
sudo /srv/railworld/scripts/backup.sh      # handmatige back-up (daarnaast dagelijks om BACKUP_HOUR, UTC)
sudo /srv/railworld/scripts/restore.sh <dump> --test   # terugzetten in een wegwerpcontainer (controle, raakt niets)
```
Details: `docs/BACKUP-94.md`. Elke release staat in `/srv/railworld/releases/<id>`; `current` wijst naar de actieve.

### Bijwerken naar 9.4.1 (winkel met bankoverschrijving)
Dezelfde update als hierboven. Het script maakt eerst een databasedump en voert daarna migratie `003_store_bank_transfer.sql` uit.
- Accounts, licenties, cloud saves, `.env` (alleen `RELEASE_ID` wordt bijgewerkt) en `config/license_signing_key.pem` blijven ongewijzigd.
- De winkel staat daarna **gesloten**.
- Instellen in Control Center → Winkel: eerst de bankgegevens (eigenaar, 2FA-code), dan openen in testmodus. Zie `docs/STORE-941.md`.
- Echte verkoop pas na de checklist en met `PAYMENTS_ALLOW_LIVE=yes-i-have-checked-all-commercial-licenses` in `/srv/railworld/.env`, gevolgd door `sudo /srv/railworld/scripts/update.sh --restart`.

## Verhuizen naar een andere server
Stop (`docker compose -p railworld down`), kopieer `/srv/railworld` (inclusief `.env`, `config/`, `backups/`) of
maak een back-up en zet die terug na `install.sh` op de nieuwe server. Poorten en domein staan alleen in `.env`.

## Wat de scripts nooit doen
Geen andere containers, netwerken, volumes of systemd-diensten wijzigen; geen firewallregels; geen Cloudflare-configuratie;
geen `docker system prune`; geen onbeveiligde Docker-socket in een container (ook niet voor het Control Center: dat
leest alleen statusbestanden die `monitor.sh` als root op de host schrijft).

## Wat ik nodig heb van de eigenaar
- het domein/subdomein voor `PUBLIC_URL`;
- SMTP-gegevens (server, poort, gebruiker, afzender) – het wachtwoord voer je zelf in bij de installatie;
- de documentatie van de Wheaterflow- en OVFlow-API (endpoints, authenticatie), zie `docs/API-94.md`.

Getest: alleen in de ontwikkel-sandbox (zie `docs/tests-9.4/server-deploy.md`), **niet** op de echte Wheaterflow-server.

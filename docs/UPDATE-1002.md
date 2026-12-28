# Server bijwerken: 10.0.1 → 10.0.2 Module Graph Hotfix (Wheaterflow)

Deze stappen zijn volledig uitgevoerd op de lokale Docker-testinstallatie in de ontwikkelcontainer, met dezelfde scripts en
dezelfde mappenstructuur (`/srv/railworld`). Daar stond een HTTP/2-voorkant voor, zoals Cloudflare. Ze zijn **niet**
uitgevoerd op Wheaterflow. Resultaten staan in `docs/STARTUP-10.0.2.md`.

## Wat verandert er op de server

- **De game:** `index.html` met het nieuwe opstartscript, `src/modules.json` en de API-versie. `/api/status` meldt
  `"version":"10.0.2"`.
- **De nginx-configuratie van RailWorld** (`/srv/railworld/config/nginx.conf`, in de eigen container `web`). Er komen
  precies twee regels bij:
  - `limit_conn_zone $rw_client_ip zone=rw_play:10m;`
  - in `location ^~ /play/`: `limit_conn rw_play 1024; limit_conn_status 429;`

  `update.sh` installeert deze configuratie automatisch, zoals bij elke release. `rollback.sh` zet de vorige terug.

  Website, account, winkel en API houden de bestaande limiet van 64 gelijktijdige verbindingen per IP, en `/api/` houdt
  zijn verzoeklimiet. De licentiecontrole (`auth_request`) blijft voor elk gamebestand gelden.

**Niet aangeraakt:**
- de database: geen migratie, de laatste blijft `007_admin_alerts.sql`;
- `docker-compose.yml`, poorten en containers;
- `.env`: alleen de regel `RELEASE_ID=` wordt aangepast, zoals bij elke update;
- accounts, licenties, bestellingen, cloud saves, save-versies en instellingen;
- de ondertekeningssleutel en de downloads;
- de multiplayerinstelling;
- Caddy, Cloudflare, Tailscale, OVFlow, CameraFlow, BookNest, Stayora, AI-diensten en andere containers.

## 0. Oorzaak bevestigen op Wheaterflow (alleen lezen, verandert niets)

Open eerst de game één keer in Safari, zodat de fout optreedt. Voer daarna uit:

```bash
cd /srv/railworld
sudo docker compose --env-file .env -f docker-compose.yml logs --since 2h web 2>&1 | grep -c 'limiting connections by zone "rw_conn"'
sudo docker compose --env-file .env -f docker-compose.yml logs --since 2h web 2>&1 | grep 'limiting connections' | tail -3
```

Een getal groter dan 0 bevestigt dat nginx bestanden van de game weigerde omdat er per IP te veel tegelijk werden opgevraagd.
Dat is precies de oorzaak die 10.0.2 oplost. Stuur me de uitvoer, ook als het 0 is.

## 1. Vooraf

```bash
sudo /srv/railworld/scripts/status.sh            # alles 'healthy'? welke release is actief?
sudo /srv/railworld/scripts/backup.sh            # extra databaseback-up (update.sh maakt er ook zelf één)
sudo /srv/railworld/scripts/rollback.sh --list   # noteer de huidige release-id (10.0.1) = je herstelpunt
df -h /srv/railworld                             # minstens 3 GiB vrij
```

## 2. Update naar 10.0.2

**Manier A – met git** (de bestaande clone):

```bash
cd ~/railworld-europa                            # of waar je clone van railworld-europa staat
git status --short                               # moet leeg zijn
git fetch origin hotfix-10.0.2
git checkout --detach origin/hotfix-10.0.2
grep '"version"' package.json                    # moet "version": "10.0.2" tonen
grep -n 'rw_play' deploy/nginx/railworld.conf    # moet 2 regels tonen (zone + /play/-limiet)
sudo ./deploy/scripts/update.sh                  # databasedump → nieuwe release → nginx-config → gezondheidscontrole; bij een fout automatisch terug
```

**Manier B – met het volledige ZIP** uit de conceptrelease van 10.0.2. Die is alleen zichtbaar voor wie op GitHub is
aangemeld met schrijfrechten. Het ZIP staat in delen.

```bash
cat RAILWORLD-EUROPE-10.0.2-FULL.zip.part?? > RAILWORLD-EUROPE-10.0.2-FULL.zip
sha256sum -c RAILWORLD-EUROPE-10.0.2-FULL.zip.sha256      # moet "OK" geven
unzip -q RAILWORLD-EUROPE-10.0.2-FULL.zip -d /tmp/rw1002
cd /tmp/rw1002/RAILWORLD-EUROPE-10.0.2 && sha256sum -c --quiet MANIFEST-SHA256.txt
sudo ./deploy/scripts/update.sh --source /tmp/rw1002/RAILWORLD-EUROPE-10.0.2
```

## 3. Controle na de update

```bash
sudo /srv/railworld/scripts/status.sh                                     # alles 'healthy'
curl -s http://127.0.0.1:8095/api/status | head -c 80                     # "version":"10.0.2"
sudo grep -c rw_play /srv/railworld/config/nginx.conf                     # 2
sudo docker exec railworld-web-1 nginx -t                                 # syntax is ok / test is successful
```

Daarna in Safari:

1. Open `…/play/`. Je hoeft de Safari-cache niet te wissen.
2. Het menu verschijnt, met **10.0.2** linksboven. Controleer dat de menuknoppen reageren.
3. Controleer dat nginx niets meer weigerde. Na de update moet hier 0 staan:
   ```bash
   sudo docker compose --env-file .env -f docker-compose.yml logs --since 10m web 2>&1 | grep -c 'limiting connections'
   ```

Start de game nog steeds niet:
- open de game met `?diag` achter het adres;
- kies "Bestanden controleren" en daarna "Kopiëren";
- stuur me die tekst.

De diagnose noemt nu het exacte bestand, de HTTP-status, het MIME-type, de importketen vanaf `src/main.js` en, als Safari ze
doorgeeft, het foutbericht, de regel en de stacktrace.

Test ook de geïnstalleerde webapp (Dock/Beginscherm). Die heeft een eigen cookie- en cacheopslag. Meld je daar zo nodig één
keer opnieuw aan.

## 4. Terug naar 10.0.1

```bash
sudo /srv/railworld/scripts/rollback.sh --list
sudo /srv/railworld/scripts/rollback.sh <release-id van 10.0.1>
```

Dit zet ook de vorige nginx-configuratie terug, met de oude limiet en dus de oude fout. Er is geen migratie: de database blijft
zoals ze is.

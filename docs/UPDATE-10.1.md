# Server bijwerken: 10.0.2 → 10.1.0 Connected Realism (Wheaterflow)

Deze stappen zijn uitgevoerd op de lokale Docker-testinstallatie in de ontwikkelcontainer (zelfde scripts, zelfde map
`/srv/railworld`, PostgreSQL 16, nginx, web 8094, API 8095, met een HTTPS/HTTP/2-voorkant zoals Cloudflare). Ze zijn **niet**
uitgevoerd op Wheaterflow. De resultaten van die test staan onderaan en in `docs/tests-10.1/sandbox/upgrade-1002-101/`.

## Wat verandert er op de server
- **Alleen de game**: nieuwe gamebestanden, wereldpakketten, treinen, routes en de versie. `/api/status` meldt `"version":"10.1.0"`.
- `.env`: alleen de regel `RELEASE_ID=` wordt aangepast, zoals bij elke update.

**Niet aangeraakt** (gecontroleerd met `git diff hotfix-10.0.2..connected-realism-101`: geen wijziging in
`platform-server/migrations`, `platform-server/src`, `deploy/` en `docker-compose.yml`):
- de database: geen migratie, de laatste blijft `007_admin_alerts.sql`;
- de nginx-configuratie (de `/play/`-limiet van 10.0.2 blijft: `rw_play 1024`);
- `docker-compose.yml`, poorten, containers;
- accounts, licenties, bestellingen, cloud saves, save-versies, instellingen, ondertekeningssleutel, downloads;
- de multiplayerinstelling (blijft uit) en de winkel (echte bestellingen blijven uit);
- Caddy, Cloudflare, Tailscale, OVFlow, CameraFlow, BookNest, Stayora, AI-diensten en andere containers.

## 1. Vooraf
```bash
sudo /srv/railworld/scripts/status.sh            # alles 'healthy'? actieve release = 10.0.2
sudo /srv/railworld/scripts/backup.sh            # extra databaseback-up (update.sh maakt er ook zelf één)
sudo /srv/railworld/scripts/rollback.sh --list   # noteer de release-id van 10.0.2 = je herstelpunt
df -h /srv/railworld                             # minstens 4 GiB vrij
curl -s http://127.0.0.1:8095/api/status | head -c 80   # "version":"10.0.2"
```

## 2. Update naar 10.1.0

**Manier A – met git** (de bestaande clone):
```bash
cd ~/railworld-europa                            # of waar je clone van railworld-europa staat
git status --short                               # moet leeg zijn
git fetch origin connected-realism-101
git checkout --detach origin/connected-realism-101
grep '"version"' package.json                    # "version": "10.1.0"
grep -c 'rw_play' deploy/nginx/railworld.conf    # 2 (de limiet van 10.0.2 blijft)
sudo ./deploy/scripts/update.sh                  # databasedump → nieuwe release → gezondheidscontrole; bij een fout automatisch terug
```

**Manier B – met het volledige ZIP** uit de conceptrelease "RailWorld Europe 10.1 — Connected Realism" (alleen zichtbaar voor
wie op GitHub aangemeld is met schrijfrechten; het ZIP staat in delen):
```bash
cat RAILWORLD-EUROPE-10.1.0-FULL.zip.part?? > RAILWORLD-EUROPE-10.1.0-FULL.zip
sha256sum -c RAILWORLD-EUROPE-10.1.0-FULL.zip.sha256      # "OK"
unzip -q RAILWORLD-EUROPE-10.1.0-FULL.zip -d /tmp/rw101
cd /tmp/rw101/RAILWORLD-EUROPE-10.1.0 && sha256sum -c --quiet MANIFEST-SHA256.txt
sudo ./deploy/scripts/update.sh --source /tmp/rw101/RAILWORLD-EUROPE-10.1.0
```

## 3. Controle na de update
```bash
sudo /srv/railworld/scripts/status.sh                                     # alles 'healthy'
curl -s http://127.0.0.1:8095/api/status | head -c 80                     # "version":"10.1.0"
sudo grep -c rw_play /srv/railworld/config/nginx.conf                     # 2
sudo docker exec railworld-web-1 nginx -t                                 # syntax is ok
cd /srv/railworld && sudo docker compose --env-file .env -f docker-compose.yml logs --since 10m web 2>&1 | grep -c 'limiting connections'   # 0
```
In de browser: open `…/play/` (cache wissen is niet nodig; de service worker migreert zelf). Linksboven staat **10.1.0**;
je account, licentie, instellingen en opgeslagen ritten zijn er nog. Start iets mis: open `…/play/?diag`, kies
"Bestanden controleren" → "Kopiëren" en stuur me die tekst.

## 4. Terug naar 10.0.2
```bash
sudo /srv/railworld/scripts/rollback.sh --list
sudo /srv/railworld/scripts/rollback.sh <release-id van 10.0.2>
```
Er is geen migratie, dus de database blijft zoals ze is. Daarna opnieuw naar 10.1: stap 2 nogmaals.

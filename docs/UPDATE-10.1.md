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
git checkout --detach a837a546c7c9fb28f1c2c65a9c42aa6035026196   # exact de code van conceptrelease v10.1.0-full-20261229-2125
# (een conceptrelease krijgt pas een git-tag wanneer je ze publiceert; daarom de commit en niet de tag)
grep '"version"' package.json                    # "version": "10.1.0"
grep -c 'rw_play' deploy/nginx/railworld.conf    # 2 (de limiet van 10.0.2 blijft)
sudo ./deploy/scripts/update.sh                  # databasedump → nieuwe release → gezondheidscontrole; bij een fout automatisch terug
```

**Manier B – met het volledige ZIP** uit de conceptrelease `v10.1.0-full-20261229-2125` ("RAILWORLD EUROPE 10.1.0 — FULL (2026-12-29)"; alleen
zichtbaar voor wie op GitHub aangemeld is met schrijfrechten). Download de bestanden `RAILWORLD-EUROPE-10.1.0-FULL.zip.part00`,
`RAILWORLD-EUROPE-10.1.0-FULL.zip.part01` en `RAILWORLD-EUROPE-10.1.0-FULL.zip.sha256` naar één map, bijvoorbeeld via de
releasepagina in de browser. Verwachte SHA-256 van het samengevoegde ZIP:
`985309c231ddd0a0bbb48bd2b12513ff6805e58053831223323d419e3098b73d`.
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

## 5. Zo is deze update getest (sandbox, niet je server)
Docker-sandbox met dezelfde opbouw als productie (`/srv/railworld`, Docker Compose, PostgreSQL 16, nginx op 8094, API op 8095),
daarvoor een HTTPS-proxy met **HTTP/2** (zelfondertekend certificaat), een bestaand testaccount met licentie, Cloud Save-ritten
en bestaande browserprofielen (instellingen, pakketcache `rw-packs-v2`) uit 10.0.2. Resultaten:
`docs/tests-10.1/sandbox-upgrade-1002-101/`.

| Stap | Resultaat |
|---|---|
| `update.sh` 10.0.2 → 10.1.0 | rc 0; API meldt `10.1.0` |
| Database vóór/na (gebruikers, licenties, saves, saveversies, instellingen, bestellingen, laatste migratie) | identiek: 102 / 102 / 102 / 973 / 11 / 40 / `007_admin_alerts.sql` |
| nginx-configuratie, `docker-compose.yml` | ongewijzigd (lege diff, md5 gelijk); in `.env` verandert alleen `RELEASE_ID` |
| HTTP/2-burst na update (inloggen, 229 codebestanden tegelijk, WebKit/Chromium/Firefox, normaal en `?safe`) | geslaagd, 229 × HTTP 200 |
| Bestaande browserprofielen na update (`webupdate101`) | WebKit en Firefox geslaagd: niets verloren, pakketcache behouden, alle 20 menuknoppen werken, `sw.js?v=10.1.0`. Chromium: alles in orde behalve de service worker — Chromium weigert elke service worker bij het zelfondertekende testcertificaat (zelfde als bij 10.0.1 en 10.0.2; met een geldig certificaat via Cloudflare speelt dat niet) |
| `rollback.sh` → 10.0.2 | rc 0; API `10.0.2`; HTTP/2-burst geslaagd (226 bestanden) |
| Opnieuw `update.sh` → 10.1.0 | rc 0; HTTP/2-burst geslaagd |

Opmerkingen:
- Het aantal saveversies steeg tijdens de tests van 973 naar 975: de tests slaan zelf twee ritten op in de cloud.
- De burst-test van 10.1 vóór de update gaf 3 × 404 op 10.0.2: die test vraagt ook de drie nieuwe codebestanden van 10.1
  (`autoQuality.js`, `gpuOnly.js`, `shadowProxy.js`) op, die in 10.0.2 niet bestaan. Alle zes browserstarts waren in orde.
- Niet getest: Cloudflare zelf, je echte certificaat en je echte gegevens. Daarom eerst de back-up in stap 1.

# Server bijwerken: 10.0.0-rc.2 → 10.0.1 Startup & Stability Hotfix (Wheaterflow)

Deze stappen zijn volledig uitgevoerd op de lokale Docker-testinstallatie in de ontwikkelcontainer, met dezelfde scripts en
dezelfde mappenstructuur (`/srv/railworld`). Ze zijn **niet** uitgevoerd op Wheaterflow. Resultaten staan in
`docs/STARTUP-10.0.1.md` §3.

## Wat verandert er op de server

**Alleen de game** (`index.html`, `sw.js`, `src/`, taalbestanden) en het versienummer van de API: `/api/status` meldt
`"version":"10.0.1"`.

**Niet aangeraakt:**
- de database: geen migratie, de laatste blijft `007_admin_alerts.sql`;
- `docker-compose.yml`, de nginx-configuratie, poorten en containers;
- `.env`: `update.sh` past alleen de regel `RELEASE_ID=` aan, zoals bij elke update;
- accounts, licenties, bestellingen, cloud saves en save-versies;
- downloads en de ondertekeningssleutel (`config/license_signing_key.pem`);
- de multiplayerinstelling: blijft zoals ze is;
- andere diensten op de server (Caddy, Cloudflare, Tailscale, OVFlow, CameraFlow, …).

**Bij de spelers:**
- de browser haalt bij het volgende bezoek de nieuwe `index.html` op en registreert de service worker `sw.js?v=10.0.1`;
- gedownloade wereldpakketten gaan veilig van cache `rw-packs-v1` naar `rw-packs-v2`, zonder ze opnieuw te downloaden;
- saves en instellingen in de browser blijven staan.

## 1. Vooraf (op Wheaterflow)

```bash
sudo /srv/railworld/scripts/status.sh            # alles 'healthy'? welke release is actief?
sudo /srv/railworld/scripts/backup.sh            # extra databaseback-up (update.sh maakt er ook zelf één)
sudo /srv/railworld/scripts/rollback.sh --list   # noteer de huidige release-id = je herstelpunt
df -h /srv/railworld                             # minstens 3 GiB vrij
```

## 2. Update naar 10.0.1

**Manier A – met git** (de bestaande clone; alleen de wijzigingen worden opgehaald):

```bash
cd ~/railworld-europa                            # of waar je clone van railworld-europa staat
git status --short                               # moet leeg zijn (geen lokale wijzigingen)
git fetch origin hotfix-10.0.1
git checkout --detach origin/hotfix-10.0.1
grep '"version"' package.json                    # moet "version": "10.0.1" tonen
sudo ./deploy/scripts/update.sh                  # databasedump → nieuwe release → gezondheidscontrole; bij een fout automatisch terug
```

**Manier B – met het volledige ZIP** uit de conceptrelease van 10.0.1. Die is alleen zichtbaar voor wie op GitHub is
aangemeld met schrijfrechten. Het ZIP is groter dan 2 GiB en staat daarom in delen.

```bash
cat RAILWORLD-EUROPE-10.0.1-FULL.zip.part?? > RAILWORLD-EUROPE-10.0.1-FULL.zip
sha256sum -c RAILWORLD-EUROPE-10.0.1-FULL.zip.sha256      # moet "OK" geven
unzip -q RAILWORLD-EUROPE-10.0.1-FULL.zip -d /tmp/rw1001
cd /tmp/rw1001/RAILWORLD-EUROPE-10.0.1 && sha256sum -c --quiet MANIFEST-SHA256.txt
sudo ./deploy/scripts/update.sh --source /tmp/rw1001/RAILWORLD-EUROPE-10.0.1
```

## 3. Controle na de update

```bash
sudo /srv/railworld/scripts/status.sh                    # alles 'healthy'
curl -s http://127.0.0.1:8095/api/status | head -c 80    # "version":"10.0.1"
```

Daarna in de browser, ook in Safari:

1. Open de game. Linksboven in het menu staat **10.0.1**.
2. Controleer dat alle menuknoppen tekst hebben en reageren.
3. Meld je aan, bekijk je licentie en laad een cloud save.

Klopt er iets niet:
- open de game met `?diag` achter het adres (of druk Cmd+Shift+D);
- kies "Bestanden controleren" en daarna "Kopiëren";
- stuur me die tekst.

Staat in Safari nog de oude versie, laad de pagina dan één keer opnieuw. De nieuwe service worker neemt het daarna over.

## 4. Terug naar RC2

```bash
sudo /srv/railworld/scripts/rollback.sh --list
sudo /srv/railworld/scripts/rollback.sh <release-id van vóór de update>
```

Er is geen migratie, dus de database blijft zoals ze is.

In de browser blijft de cache `rw-packs-v2` bestaan; RC2 gebruikt `rw-packs-v1` en downloadt pakketten dan zo nodig opnieuw. Er
gaan geen saves verloren.

RC2 blijft ook beschikbaar als:
- commit `f6d57fa`;
- de conceptrelease `v10.0.0-rc.2-full-20261227-1449`.

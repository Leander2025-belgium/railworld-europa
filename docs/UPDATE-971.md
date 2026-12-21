# Server bijwerken naar 9.7.1 – Continuous Journey & Stability (Wheaterflow)

9.7.1 wijzigt vooral de **game** (client en wereldgegevens). De **API** (`platform-server/`) is functioneel ongewijzigd:
- alleen het versienummer gaat van 9.7.0 naar 9.7.1 (`/api/status` meldt `"version":"9.7.1"`);
- het versienummer komt nu uit `platform-server/package.json` in plaats van uit een vaste tekst.

**Niets nieuws op de server:**
- geen databasemigratie;
- geen nieuwe instellingen in `.env`;
- geen nieuwe containers of poorten.

De multiplayerserver blijft 9.7.0-alpha en blijft **uit**. Ze kreeg in 9.7.1 alleen extra tests; de servercode is niet gewijzigd.
De client verbindt nu wel zelf opnieuw bij een "stille" verbinding (waakhond, zie CHANGELOG).

**Wat je niet hoeft te doen:**
- Je hoeft niet opnieuw te installeren.
- Accounts, licenties, bestellingen, betalingen, saves, downloads, configuratie, sleutels, de mailwachtrij en de multiplayerinstellingen blijven zoals ze zijn.
  Dat is in de sandbox nagemeten; zie hieronder.
- Andere diensten op de server (Caddy, Cloudflare, Tailscale, OVFlow, …) worden niet aangeraakt.

## Commando's (op Wheaterflow, pas na de merge naar `main`)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull
sudo ./deploy/scripts/update.sh                        # eerst een databasedump, daarna een nieuwe release, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 60  # "version":"9.7.1"
```
Na de update laden spelers de nieuwe versie bij het volgende bezoek:
- HTML, JavaScript, CSS, vertalingen en het pakketmanifest worden met `Cache-Control: no-cache` geserveerd;
- de service worker gebruikt een gecachet bestand alleen als de SHA-256 overeenkomt met het manifest;
- ziet de pagina toch een andere versie dan de geladen code, dan herlaadt ze één keer en toont daarna een melding (geen mengvorm van 9.7 en 9.7.1).

## Terugdraaien naar 9.7.0
```bash
sudo /srv/railworld/scripts/rollback.sh --list          # releases bekijken
sudo /srv/railworld/scripts/rollback.sh <release-id>    # de 9.7.0-release die vóór de update actief was
```
- Er is geen migratie, dus terugdraaien laat de database ongemoeid.
- Een snelle opslag (slot "quick", F5) staat in 9.7.0 niet in het laadmenu (9.7.0 kent dat slot niet), maar wordt niet gewist.
- Niet getest: een 9.7.1-save van een samengestelde rit (meerdere delen) laden in 9.7.0.
- `update.sh` bewaart de laatste 3 releases (`--keep`, standaard 3). Na de eerste update naar 9.7.1 staat de 9.7.0-release er nog;
  na meerdere latere updates wordt de oudste verwijderd (in de sandbox gebeurde dat bij de vierde update). De databasedump van elke update blijft bewaard.

## Getest in de Docker-sandbox (ontwikkelomgeving, 2026-12-20)
Dit is de sandbox `/srv/railworld` in de ontwikkelcontainer (PostgreSQL 16, API en nginx in Docker), niet Wheaterflow.

Snapshot per stap:
- hash per tabel (17 tabellen, waaronder users, licenses, saves, orders, order_payments, downloads);
- `.env` zonder `RELEASE_ID`, de configuratiebestanden en de ondertekeningssleutel (hash);
- lijst van toegepaste migraties;
- mailwachtrij (tabel en map);
- downloadmap en de `MP_*`-instellingen (`MP_ENABLED=0`).

| Stap | Resultaat | Actieve release | `/api/status` | Snapshot t.o.v. vóór |
|---|---|---|---|---|
| vóór | 9.7.0 actief | `20261220-143026` | 9.7.0 | — |
| `update.sh` | rc=0 | `20261220-225100` | 9.7.1 | identiek |
| `rollback.sh 20261220-143026` | rc=0 | `20261220-143026` | 9.7.0 | identiek |
| `update.sh` | rc=0 | `20261220-225157` | 9.7.1 | identiek |
| `update.sh` met de definitieve 9.7.1-code (2026-12-21) | rc=0 | `20261221-001251` | 9.7.1 | identiek |

De snapshots en statusantwoorden staan in `docs/tests-9.7.1/sandbox/`.

Niet getest: een echte SMTP-verzending (in de sandbox is geen SMTP ingesteld) en de echte server.

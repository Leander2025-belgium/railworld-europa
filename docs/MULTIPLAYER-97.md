# Multiplayer-alpha op je eigen server (9.7)

**Standaard staat multiplayer UIT.** Een update naar 9.7 zet de bestanden klaar (`/srv/railworld/multiplayer`), maar bouwt of start niets.
De route `/mp` op de website antwoordt met 404 (`multiplayer_off`). Er is geen capaciteitsclaim: alleen een lokale belastingstest
(zie `PERFORMANCE.md`). Elke speler berekent het overige treinverkeer zelf; alleen de sessietrein wordt gedeeld.

## Hoe het in elkaar zit
- Dienst `multiplayer` in `docker-compose.yml`, alleen met het profiel `multiplayer`.
- Afscherming van de container: alleen-lezen, `cap_drop: ALL`, geheugenlimiet 256 MB (`MP_MEM_LIMIT`).
- Poort alleen op `127.0.0.1:${MP_PORT:-8096}` van de server, nooit op een openbaar adres.
- Publiek gaat het uitsluitend via de bestaande RailWorld-nginx: `wss://<jouw-domein>/mp`.
  Je hoeft Cloudflare, Caddy of Tailscale dus niet te wijzigen; de bestaande tunnel naar poort 8094 draagt WebSockets.
- Wat de server zelf controleert:
  - origin (`MP_ALLOWED_ORIGINS`), limiet per IP (het echte IP via `X-Real-IP` van de eigen nginx), berichtlimieten en rollen;
  - `/health` toont alleen totalen.
- Het Control Center (Server → Multiplayer) toont de status zodra de server draait.
- Beheer: `sudo /srv/railworld/scripts/multiplayer.sh status|start|stop|restart|public on|off`.

## Activeren (in twee stappen)
**1. Alleen intern starten (niet publiek)**
```bash
sudo nano /srv/railworld/.env                 # voeg toe: MP_ALLOWED_ORIGINS=https://<jouw-domein>   (exact zoals spelers de site openen)
sudo /srv/railworld/scripts/multiplayer.sh start
sudo /srv/railworld/scripts/multiplayer.sh status   # container healthy, health-JSON zichtbaar, publiek (/mp): uit
```
De server is nu alleen op de server zelf bereikbaar (`127.0.0.1:8096`). Wil je hem eerst zelf testen, gebruik dan een SSH-tunnel vanaf je pc:
```bash
ssh -L 8096:127.0.0.1:8096 <jij>@<server>
```
Open daarna de game lokaal (http://localhost) en kies 👥 Multiplayer → server `ws://localhost:8096/mp`.
Een andere origin wordt geweigerd. Voor deze test zet je tijdelijk ook `http://localhost:<poort>` in `MP_ALLOWED_ORIGINS` (kommagescheiden) en voer je `restart` uit.

**2. Publiek openzetten (pas wanneer jij dat wilt)**
```bash
sudo /srv/railworld/scripts/multiplayer.sh public on    # weigert als MP_ALLOWED_ORIGINS niet met https:// begint of de server niet draait
```
Spelers openen de game op `https://<jouw-domein>/play/` → 👥 Multiplayer. Het serveradres staat dan standaard op `wss://<jouw-domein>/mp`.

**Terug dichtzetten:**
- `sudo /srv/railworld/scripts/multiplayer.sh public off`: geen nieuwe verbindingen meer; lopende sessies lopen nog door.
- `sudo /srv/railworld/scripts/multiplayer.sh stop`: stopt de server en zet ook `/mp` dicht.

## Updates en rollback
- `update.sh` laat multiplayer uit, tenzij `MP_ENABLED=1`. In dat geval bouwt en herstart het de server voor de nieuwe release; de keuze publiek aan/uit blijft behouden.
- Voor een rollback naar 9.6.2: eerst `multiplayer.sh stop`. 9.6.2 kent deze dienst niet.

## Instellingen (`/srv/railworld/.env`)
| Variabele | Standaard | Betekenis |
|---|---|---|
| `MP_ALLOWED_ORIGINS` | – | verplicht voor publiek gebruik, bv. `https://<jouw-domein>` |
| `MP_PORT` | 8096 | poort op 127.0.0.1 van de server (wijzig als 8096 al bezet is; `start` controleert dat) |
| `MP_MAX_SESSIONS` | 50 | maximaal aantal gelijktijdige sessies |
| `MP_MEM_LIMIT` / `MP_CPUS` | 256m / 1.0 | grenzen van de container |
| `MP_ENABLED`, `MP_STATUS_URL` | – | worden door `multiplayer.sh` zelf gezet |

## Getest (sandbox in de ontwikkelcontainer, 2026-12-20; niet op Wheaterflow)
**Update:** met multiplayer uit liet de update `/mp` op 404 staan. Alle 17 tabelhashes bleven identiek.

**`multiplayer.sh`:**
- `public on` werd geweigerd zolang de server niet draaide of er geen https-origin ingesteld was, met een duidelijke melding.
- `start`: container healthy; de API leest `/health` via `MP_STATUS_URL`.

**`public on`, getest met een echte WebSocket via nginx op poort 8094:**
- vreemde origin → 403;
- juiste origin → sessie aangemaakt (`welcome`).

**`public off`:** weer 404. Het script wacht tot nginx de nieuwe toestand echt toepast; zonder dat wachten liep de test één stap achter.

**Tweede update met `MP_ENABLED=1`:** multiplayer automatisch opnieuw gebouwd en gestart, `/mp` bleef dicht.

**`stop`:** `/mp` dicht, `MP_ENABLED=0`, API gezond.

**Fout gevonden en opgelost:** een bind mount van één bestand zag een vervangen nginx-bestand niet. De route staat daarom in een gemounte map (`config/mp/mp.conf`).

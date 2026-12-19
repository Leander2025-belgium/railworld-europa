# Server bijwerken naar 9.6.2 – The Details Update (Wheaterflow)

9.6.2 wijzigt alleen de **game**: de client, de vertalingen (`data/i18n/`) en het pakketmanifest.

**Ongewijzigd ten opzichte van 9.6.1:**
- de API (`platform-server/`);
- de database en de migraties;
- `deploy/`.

**Wat je niet hoeft te doen:**
- Je hoeft niet opnieuw te installeren.
- Accounts, licenties, bestellingen, instellingen, databases, saves, sleutels en back-ups blijven zoals ze zijn.
- Andere diensten op de server worden niet aangeraakt.

## Commando's (op Wheaterflow)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull
sudo ./deploy/scripts/update.sh                        # eerst een databasedump, daarna een nieuwe release, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # de API-versie blijft "9.5.0": de server is niet gewijzigd
```
Terugdraaien naar 9.6.1: `sudo /srv/railworld/scripts/rollback.sh`.

## Na de update
- In het hoofdmenu staat "9.6.2 · The Details Update".
- De winkel blijft in dezelfde toestand; echte verkoop wordt niet geactiveerd.
- Er zijn geen nieuwe migraties.
- Recente ritten en favorieten staan lokaal in de browser van de speler (`localStorage`). Op de server wordt niets toegevoegd.

## Getest (Docker-sandbox, 2026-12-19)
De sandbox gebruikt dezelfde scripts als hierboven. Installatiemap `/srv/railworld`; PostgreSQL 16, de API en nginx draaien in Docker. Dit is de sandbox in de ontwikkelomgeving, niet de echte Wheaterflow-server.

1. **Uitgangstoestand:** de sandbox stond op 9.6.1 (release `20261215-133015`), met:
   - 102 accounts, 101 licenties, 100 licentiecodes;
   - 40 bestellingen met 20 betalingen, 11 instellingen;
   - 101 cloud saves met 955 versies, 107 apparaten en 1 download.
2. **Hashes vooraf:** per tabel (17 tabellen), plus `.env` (zonder `RELEASE_ID`), de ondertekeningssleutel, `nginx.conf` en het offsite-wachtwoordbestand.
3. **`update.sh` → 9.6.2** (`72157b8`): geslaagd, met release `20261219-150938`.
4. **`rollback.sh` → 9.6.1:** release `20261215-133015` is weer actief. Alle 17 tabelhashes, de sleutel en de configuratie zijn identiek.
5. **Opnieuw `update.sh` → 9.6.2:** release `20261219-151041`. Opnieuw is alles identiek.
6. **Na afloop:**
   - De geïnstalleerde gamebestanden zijn byte-identiek aan de commit. Gecontroleerd: `godrays.js`, `banking.js`, `recent.js`, `index.html`, `data/packs/manifest.json` en `data/i18n/nl.json`.
   - `index.html` toont "9.6.2".
   - Zonder login geven code, data en assets onder `/play/` een 401. Alleen de startpagina is publiek, zoals voorheen.
   - De winkel blijft gesloten (`shop.enabled=false`).
   - Inloggen geeft 200. `GET /api/saves/main` geeft versie 2 met de juiste inhoud, en de versiegeschiedenis is aanwezig.
   - `/api/status` geeft voor alle componenten `true`. De API-versie blijft `9.5.0`.

De hashes zijn vergeleken tussen momentopnamen zonder tussentijdse login, want een login wijzigt `users.last_login` en voegt een apparaatrecord toe. De inlogcontrole is pas aan het einde uitgevoerd.

De game zelf is getest zoals beschreven in `TESTS.md`, sectie 9.6.2.

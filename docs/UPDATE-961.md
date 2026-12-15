# Server bijwerken naar 9.6.1 – Intelligent Driving System (Wheaterflow)

9.6.1 wijzigt alleen de **game**: client, routegegevens van Berlin–Hannover en het pakketmanifest. De API (`platform-server/`), de database, de migraties en `deploy/` zijn **ongewijzigd** ten opzichte van 9.6 EA.

Je hoeft niet opnieuw te installeren. Accounts, licenties, bestellingen, instellingen, databases, saves, sleutels en back-ups blijven zoals ze zijn. Andere diensten op de server worden niet aangeraakt.

## Commando's (op Wheaterflow)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull
sudo ./deploy/scripts/update.sh                        # eerst een databasedump, daarna een nieuwe release, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # de API-versie blijft "9.5.0": de server is niet gewijzigd
```
Terugdraaien naar 9.6 EA: `sudo /srv/railworld/scripts/rollback.sh`.

## Na de update
- In het hoofdmenu staat "9.6.1 · Intelligent Driving System".
- De winkel blijft in dezelfde toestand; echte verkoop wordt niet geactiveerd.
- Er zijn geen nieuwe migraties.

## Getest (Docker-sandbox, 2026-12-15)
De sandbox gebruikt dezelfde scripts. Installatiemap `/srv/railworld`; PostgreSQL 16, de API en nginx draaien in Docker.
1. **Uitgangstoestand:** de sandbox stond op 9.6 EA (`e4e5d31`, `main` vóór deze merge), met:
   - 102 accounts, 101 licenties, 100 licentiecodes;
   - 40 bestellingen met 20 betalingen, 11 instellingen;
   - 101 cloud saves met 955 versies, 104–105 apparaten en 1 download.
2. **Hashes vooraf:** per tabel (17 tabellen), plus `.env` (zonder `RELEASE_ID`), de ondertekeningssleutel, `nginx.conf` en het offsite-wachtwoordbestand.
3. **`update.sh` → 9.6.1** (`4dd2372`): geslaagd.
   - De geïnstalleerde gamebestanden zijn identiek aan de commit: `driver.js`, `authority.js`, `interlocking.js`, `berlin-hannover.json`, `manifest.json`.
   - De gamebestanden blijven alleen bereikbaar na inloggen (licentiebeveiliging ongewijzigd).
4. **`rollback.sh` → 9.6 EA:** alle 17 tabelhashes, de sleutel en de configuratie identiek. De game is terug op 9.6 EA.
5. **Opnieuw `update.sh` → 9.6.1:** opnieuw alles identiek.
6. **Na afloop:**
   - de winkel blijft gesloten (`shop.enabled=false`);
   - inloggen geeft 200, `GET /api/saves/main` geeft versie 2 met de juiste inhoud, en de versiegeschiedenis is aanwezig;
   - `/api/status` geeft alle componenten `true`. De API-versie blijft `9.5.0`.

Een eigen inlogcontrole wijzigt `users.last_login` en voegt een apparaatrecord toe. Daarom zijn de hashes vergeleken tussen momentopnamen zonder tussentijdse login.

De game zelf is getest zoals beschreven in `TESTS.md` (sectie 9.6.1).

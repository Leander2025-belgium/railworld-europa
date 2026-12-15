# Server bijwerken naar 9.6 Early Access (Wheaterflow)

9.6 wijzigt alleen de **game** (client, assets, routegegevens). De API (`platform-server/`), de database, de migraties en `deploy/` zijn **ongewijzigd** ten opzichte van 9.5.

Je hoeft niet opnieuw te installeren. Accounts, licenties, bestellingen, instellingen, databases, saves, sleutels en back-ups blijven zoals ze zijn. Andere diensten op de server worden niet aangeraakt.

## Commando's (op Wheaterflow)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull       
sudo ./deploy/scripts/update.sh                        # dezelfde update-infrastructuur als 9.5: eerst een databasedump, daarna een nieuwe release, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # de API-versie blijft "9.5.0": de server is niet gewijzigd
```
Terugdraaien: `sudo /srv/railworld/scripts/rollback.sh`.

## Na de update
- In het hoofdmenu staat "9.6 EA – Beyond Reality · Early Access".
- De winkel blijft in dezelfde toestand; echte verkoop wordt niet geactiveerd.
- Er zijn geen nieuwe migraties.

## Getest (Docker-sandbox, 2026-12-15)
Deze update is in een sandbox gedraaid met precies dezelfde scripts. De sandbox had `/srv/railworld` als installatiemap, met PostgreSQL 16, de API en nginx in Docker.
1. Eerst stond de sandbox op 9.5 (`e1936c5`, zoals `main` vóór deze merge). Die bevatte 102 accounts, 101 licenties, 100 licentiecodes, 40 bestellingen met 20 geregistreerde betalingen, 11 instellingen, 101 cloud saves met 955 versies, apparaten en downloads.
2. Een nieuw account deed een echte registratie met e-mailverificatie en zette een cloud save via de API (versie 2).
3. Voor de update is per tabel een hash gemaakt (17 tabellen), plus hashes van `.env`, de ondertekeningssleutel, `nginx.conf` en het offsite-wachtwoordbestand.
4. `update.sh` → 9.6 EA: geslaagd. De databasedump is vooraf gemaakt.
5. Daarna waren alle tabelhashes identiek: accounts, licenties, codes, bestellingen, betalingen, instellingen, saves, versies, apparaten en producten. De sleutel en configuratie waren ook identiek. In `.env` wijzigt alleen `RELEASE_ID`.
6. De winkel bleef gesloten (`shop.enabled=false`). Inloggen gaf 200, `GET /api/saves/main` gaf versie 2 met de juiste inhoud, en de versiegeschiedenis was aanwezig.
7. `rollback.sh` → 9.5 bracht alle hashes terug naar identiek. Een tweede `update.sh` → 9.6 gaf opnieuw alles identiek.
8. `/api/status` gaf alle componenten `true`. De API-versie blijft `9.5.0`, want de server is niet gewijzigd.

De game zelf is getest zoals beschreven in `TESTS.md` (sectie 9.6 Early Access).

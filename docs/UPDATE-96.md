# Server bijwerken naar 9.6 (Wheaterflow)

9.6 wijzigt alleen de **game** (client, assets, routegegevens). De API (`platform-server/`), de database, de migraties en `deploy/` zijn **ongewijzigd** ten opzichte van 9.5.

Je hoeft niet opnieuw te installeren. Accounts, licenties, bestellingen, instellingen, databases, saves, sleutels en back-ups blijven zoals ze zijn. Andere diensten op de server worden niet aangeraakt.

## Commando's (op Wheaterflow)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull       # pas na de merge van 9.6 in main
sudo ./deploy/scripts/update.sh                        # dezelfde update-infrastructuur als 9.5: eerst een databasedump, daarna een nieuwe release, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # de API-versie blijft "9.5.0": de server is niet gewijzigd
```
Testen vóór de merge kan met `git checkout beyond-reality-96 && git pull` in plaats van `main`.

Terugdraaien: `sudo /srv/railworld/scripts/rollback.sh`.

## Na de update
- In het hoofdmenu staat "9.6 Beyond Reality".
- De winkel blijft in dezelfde toestand; echte verkoop wordt niet geactiveerd.
- Er zijn geen nieuwe migraties.

## Getest
- `update.sh` is voor 9.6 **niet** opnieuw in de Docker-sandbox gedraaid. De server- en deploycode is ongewijzigd sinds de geteste 9.5-update (zie `docs/UPDATE-95.md`).
- De game zelf is getest zoals beschreven in `TESTS.md` (sectie 9.6).

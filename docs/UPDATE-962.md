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

## Getest (Docker-sandbox)
Zie `TESTS.md`, sectie 9.6.2 → "Sandbox-update en rollback".

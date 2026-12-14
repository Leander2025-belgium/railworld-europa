# RailWorld Europe 9.4 – back-up en herstel

## Automatisch
- Container `railworld-backup-1`: elke dag om `BACKUP_HOUR` (UTC, standaard 3) een `pg_dump` (custom-formaat,
  gecomprimeerd) naar `/srv/railworld/backups/railworld-<datum>.dump`, rechten 600. Dumps ouder dan `BACKUP_KEEP_DAYS`
  (standaard 14) worden verwijderd. Status voor het Control Center: `logs/status/backup.json`.
- `update.sh` maakt vóór elke update een extra dump; mislukt de update, dan worden release én database teruggezet.

## Handmatig
```bash
sudo /srv/railworld/scripts/backup.sh             # dump + controle met pg_restore -l
sudo /srv/railworld/scripts/backup.sh --offsite   # idem + versleutelde kopie naar aparte opslag
```

## Versleutelde kopie naar aparte opslag (aanbevolen)
`OFFSITE_TARGET` in `.env`: een map (USB-schijf, NAS-koppeling, bijv. `/mnt/backup/railworld`) of `rclone:<remote>:<pad>`.
`backup-offsite.sh` versleutelt de nieuwste dump én `.env` + de licentie-ondertekeningssleutel met AES-256-CBC
(PBKDF2, 200 000 iteraties, salt) en schrijft er een `sha256`-controlebestand bij. Het wachtwoord staat in
`OFFSITE_PASSPHRASE_FILE` (wordt bij de eerste keer aangemaakt, rechten 400). **Bewaar een kopie van dat wachtwoordbestand
buiten de server** – zonder dat bestand is de kopie onbruikbaar; met dat bestand kan iedereen ze lezen.

## Herstellen
```bash
sudo /srv/railworld/scripts/restore.sh /srv/railworld/backups/<bestand>.dump --test   # proef: tijdelijke container zonder netwerk
sudo /srv/railworld/scripts/restore.sh /srv/railworld/backups/<bestand>.dump          # echt: eerst veiligheidsdump, API even gestopt
sudo /srv/railworld/scripts/restore.sh /pad/railworld-db-<ts>.dump.enc --test         # versleutelde kopie (wachtwoordbestand nodig)
```
De proef zet de dump terug in een wegwerpcontainer en telt de tabellen en rijen van accounts, licenties en saves; de
live database wordt niet aangeraakt. Doe die proef geregeld (bijv. maandelijks).

## Getest (sandbox, 2026-12-14)
| Test | Resultaat |
|---|---|
| `backup.sh` + `restore.sh --test` | 29 tabellen, accounts/licenties/saves aanwezig |
| offsite-kopie → `sha256sum -c` → `restore.sh <.enc> --test` | OK |
| echte `restore.sh` op de live (sandbox-)database | 3 → 2 accounts, zoals in de dump; API daarna gezond |
| update met opzettelijk kapotte release | automatisch terug naar vorige release + database |

Niet getest: herstel op de echte Wheaterflow-server en rclone naar een echte externe opslag.

## Wat niet in de databaseback-up zit
De game- en websitebestanden (staan in Git en in `releases/`), de mail-outbox en de logboeken. Geüploade downloads in
`assets/downloads` neem je zelf mee bij een verhuizing (of gebruik R2).

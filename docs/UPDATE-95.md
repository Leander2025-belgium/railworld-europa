# Server bijwerken naar 9.5 (Wheaterflow)

De update gebruikt de bestaande update-infrastructuur uit 9.4. Je hoeft niet opnieuw te installeren. Accounts, wachtwoorden, 2FA, licenties, bestellingen, bank- en winkelinstellingen, cloud saves, beheerders, ondertekeningssleutels en back-ups blijven behouden. Andere diensten op de server (Wheaterflow, OVFlow, CameraFlow, Stayora, …) raakt de update niet aan: alleen de containers `railworld-*` worden opnieuw gemaakt.

## Wat de update doet
1. Hij maakt een **databasedump** in `/srv/railworld/backups/pre-update-<oud>-<nieuw>.dump`.
2. Hij zet een **nieuwe release** klaar in `/srv/railworld/releases/<id>` (de game, de API, de website en de deploybestanden).
3. **Downloadmap.** `/srv/railworld/assets/downloads` verhuist naar `/srv/railworld/downloads`:
   - de bestanden worden verplaatst met `mv -n`, dus er wordt niets overschreven;
   - op de oude plek komt een symlink, zodat een rollback naar 9.4.x blijft werken;
   - rechten: uid 1000; `.uploads` krijgt 700.
4. Hij bouwt de API-image en start de containers opnieuw.
5. **Migraties.** Bij de start past de API migratie **004** (Download Center) en **005** (Store 3.0: herinneringen) toe. Beide voegen alleen tabellen en kolommen toe; er wordt niets verwijderd.
6. **Gezondheidscontrole.** Mislukt die, dan zet de update automatisch de vorige release en de databasedump terug.

## Commando's (op Wheaterflow)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull       # na de merge van 9.5 in main
sudo ./deploy/scripts/update.sh
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # verwacht "version":"9.5.0"
```
Testen vóór de merge (branch `ultimate-95`) kan met `git checkout ultimate-95 && git pull` in plaats van `main`.

Terugdraaien als je na een geslaagde update toch terug wilt:
```bash
sudo /srv/railworld/scripts/rollback.sh                # vorige release, optioneel ook de database van vóór de update
```

## Na de update
- **Winkel:** de winkel blijft in dezelfde toestand (na 9.4.1 standaard dicht). Echte verkoop wordt niet automatisch geactiveerd.
- **Betaaltermijn** (Control Center → Winkel → "Betaaltermijn"):
  - standaard: één herinnering na 7 dagen;
  - een onbetaalde overschrijving wordt 7 dagen na de betaaltermijn automatisch geannuleerd;
  - aanpassen of uitzetten kan in dezelfde kaart. Een betaling bevestigen kan alleen een beheerder.
- **Downloads** (Control Center → Downloads):
  - je ziet er de vrije schijfruimte en of de map beschrijfbaar is;
  - upload de installers die de Build Factory heeft gemaakt (zie `docs/DESKTOP-95.md`), controleer de SHA-256 en publiceer.
  - Spelers krijgen alleen een tijdelijke link (standaard 15 minuten) als hun licentie `downloads:desktop` bevat.
- **Nginx in de container** is bijgewerkt:
  - uploadlocatie tot 33 MB per stuk;
  - `limit_conn` op beschermde downloads: 3 per IP, 40 in totaal.
  - Je eigen Tailscale Funnel op poort 10000 → 8094 hoeft niet te veranderen.

## Getest
In de sandbox (Docker Compose, dezelfde scripts, 101 accounts, 101 licenties, 100 saves) – **niet** op Wheaterflow zelf:
- **Eerste poging:** `npm ci` faalde, omdat de sandbox achter een proxy zit en `RW_BUILD_PROXY`/`RW_BUILD_CA` niet waren meegegeven. De update draaide **automatisch terug**: 9.4.1 draaide weer en de gegevens-hashes waren identiek.
- **Tweede poging** (met proxyvariabelen, die op Wheaterflow niet nodig zijn): geslaagd.
  - 004 en 005 toegepast; accounts, licenties, saves, bestellingen en instellingen identiek (hashes vergeleken).
  - De ondertekeningssleutel is ongewijzigd; `/api/status` meldt 9.5.0 en de winkel bleef dicht.
  - Oude download `rooktest.bin` verplaatst; via een tijdelijke link: 200, SHA-256 gelijk, Range 206, vervalste link 403.
- **Derde update** (dezelfde sandbox, nu inclusief 005):
  - back-up `pre-update-…dump` gemaakt, 005 toegepast;
  - accounts, licenties, saves, bestellingen en alle bestaande instellingen zijn identiek (hashes);
  - de enige nieuwe instelling is `store_terms` (standaard `{"reminderDays":[7],"autoCancel":true,"graceDays":7}`);
  - kolommen `reminders_sent` en `last_reminder_at` toegevoegd;
  - winkel nog steeds dicht, sleutel ongewijzigd, `/api/status` 9.5.0.

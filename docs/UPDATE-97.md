# Server bijwerken naar 9.7 – The Living Railway (Wheaterflow)

9.7 wijzigt de **game** (client, wereldpakketmanifest) én de **API** (`platform-server/`, versie 9.7.0: Mail 2.0).

**Nieuw op de server:**
- migratie `006_mail_outbox.sql`: één nieuwe tabel `mail_outbox` (wachtrij voor e-mail met herpogingen);
- additief: bestaande tabellen en gegevens worden niet gewijzigd;
- in het Control Center de tab "E-mail".

**Wat je niet hoeft te doen:**
- Je hoeft niet opnieuw te installeren.
- Accounts, licenties, bestellingen, instellingen, saves, sleutels en back-ups blijven zoals ze zijn.
- Andere diensten op de server worden niet aangeraakt.
- Je hoeft geen nieuwe instellingen in te vullen.
  De bestaande SMTP-configuratie (indien ingesteld) wordt gewoon gebruikt; zonder SMTP blijft mail uit, zoals voorheen.

## Commando's (op Wheaterflow, na de merge naar `main`)
```bash
cd ~/railworld-europa
git fetch origin && git checkout main && git pull
sudo ./deploy/scripts/update.sh                        # eerst een databasedump, daarna een nieuwe release + migratie 006, automatische rollback bij een fout
sudo /srv/railworld/scripts/status.sh                  # alles 'healthy'?
curl -s http://127.0.0.1:8095/api/status | head -c 120 # "version":"9.7.0"
```

## Terugdraaien naar 9.6.2
```bash
sudo /srv/railworld/scripts/rollback.sh
```
- De tabel `mail_outbox` blijft dan bestaan; 9.6.2 gebruikt hem niet. Er gaat niets verloren.
- Opnieuw bijwerken naar 9.7 slaat migratie 006 over (al toegepast).

## Na de update
- In het hoofdmenu staat "9.7 · The Living Railway".
- Control Center → E-mail: status, laatste fout met uitleg, recente berichten (gemaskeerde adressen).
  - "Testbericht naar mijn adres" stuurt alleen naar het adres van de ingelogde beheerder.
  - Er gaan geen testmails naar spelers.
- De winkel blijft in dezelfde toestand; echte verkoop wordt niet geactiveerd.

## Getest (Docker-sandbox in de ontwikkelomgeving, 2026-12-19)
Dit is de sandbox `/srv/railworld` in de ontwikkelcontainer (PostgreSQL 16, API en nginx in Docker),
**niet** de echte Wheaterflow-server. Er is geen belastingstest op productie gedaan.

1. **Uitgangstoestand:** 9.6.2 (release `20261219-151041`), migraties 001–005, API 9.5.0.
2. **Hashes vooraf:**
   - per tabel (17 tabellen);
   - `.env` (zonder `RELEASE_ID`), de ondertekeningssleutel en de configuratiebestanden.
3. **`update.sh` → 9.7** (`28f8769`): rc=0, release `20261219-191545`. Migratie 006 toegepast, `mail_outbox` leeg.
   Alle 17 tabelhashes, `.env`, sleutel en configuratie zijn identiek.
4. **`rollback.sh` → 9.6.2:** rc=0, release `20261219-151041` weer actief. Alles identiek; `mail_outbox` blijft (additief).
5. **Opnieuw `update.sh` → 9.7:** rc=0, release `20261219-191639`. Migratie 006 niet opnieuw uitgevoerd. Alles identiek.
6. **Na afloop:**
   - `/api/status`: versie 9.7.0, alle componenten `true`; geen fouten in het API-logboek.
   - De geïnstalleerde bestanden zijn byte-identiek aan de commit. Gecontroleerd:
     `index.html`, `ledger.js`, `headlightBeam.js`, `cloud.js`, `data/packs/manifest.json` en `platform-server/src/mail.mjs`.
   - Zonder login: de startpagina is publiek (200), code onder `/play/src/` geeft 401, zoals voorheen.
   - De winkel blijft gesloten (`shop.enabled=false`).

Niet getest in de sandbox: inloggen en een echte SMTP-verzending (er is geen SMTP-server ingesteld).
De mailwachtrij zelf is getest in `platform-server/test/mail97.test.mjs` met het testtransport.

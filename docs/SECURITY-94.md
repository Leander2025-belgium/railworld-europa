# RailWorld Europe 9.4 – beveiliging en dreigingsmodel

## Wat beschermd wordt
| Waarde | Waar | Bescherming |
|---|---|---|
| Accounts (e-mail, wachtwoordhash, 2FA-geheim, herstelcodes) | PostgreSQL (alleen intern Docker-netwerk) | Argon2id (19 MiB, t=2), TOTP-geheim versleuteld met `APP_SECRET` (AES-GCM), herstelcodes alleen als hash |
| Sessies | tabel `sessions` + cookie | cookie bevat alleen een willekeurig token (32 bytes); in de DB staat enkel de SHA-256. `HttpOnly`, `SameSite=Lax`, `Secure` in productie |
| Licenties en codes | DB | codes alleen als hash opgeslagen; alle controles op de server |
| Offline-licentiesleutel (Ed25519, privé) | `/srv/railworld/config/license_signing_key.pem` (600) | nooit in de game, de website, de repository of een back-up-export; de client krijgt alleen de publieke sleutel |
| Cloud saves | DB | elke query filtert op `user_id` van de sessie; nooit over accounts heen |
| Gamebestanden en downloads | `/srv/railworld/game`, `assets/downloads` | per verzoek autorisatie (nginx `auth_request` → API), tijdelijke downloadlinks (HMAC, verlopen), `Cache-Control: private` |
| Geheimen | `/srv/railworld/.env` (600) | gegenereerd door `install.sh`; nooit in Git; `.gitignore` sluit `.env`, sleutels en dumps uit |

## Maatregelen per aanvalstype
- **Wachtwoorden raden**: snelheidslimieten per IP (nginx 30 r/s + API per route), accountvergrendeling na herhaalde
  mislukte pogingen (oplopend tot 8× de basisduur), login-geschiedenis zichtbaar voor de gebruiker en de beheerder.
- **Sessiediefstal**: HttpOnly-cookie (niet leesbaar voor scripts), sessies per apparaat intrekbaar, "overal uitloggen",
  wachtwoordwijziging trekt andere sessies in.
- **CSRF**: elke muterende aanvraag vereist de header `X-CSRF-Token` die bij de sessie hoort (constant-time vergelijking),
  plus `SameSite=Lax`.
- **XSS**: strikte Content-Security-Policy per pad (geen externe scripts), alle gebruikersinvoer wordt als tekst
  gerenderd (geen `innerHTML` met gebruikersdata in de account- en beheerpagina's), `X-Content-Type-Options: nosniff`.
- **SQL-injectie**: uitsluitend geparametriseerde queries (`$1, $2 …`); geen string-samenvoeging met invoer.
- **Clickjacking**: `X-Frame-Options: DENY` op website en beheer.
- **IDOR**: elke resource wordt opgehaald met `WHERE id = $1 AND user_id = $2`; beheerroutes vereisen rol + 2FA.
- **Beheer**: rollen `owner`/`admin`/`support` (alleen de eigenaar wijzigt rollen); beheeracties alleen met actieve 2FA in de sessie; alle beheeracties in het
  auditlog. Het Control Center heeft **geen** toegang tot de Docker-socket en geen root-rechten: serverstatus komt uit
  JSON-bestanden die `monitor.sh` (cron, root op de host) schrijft; de API kan die alleen lezen.
- **Denial of service**: limieten op bodygrootte, gelijktijdige verzoeken en verbindingen per IP; resource-limieten per
  container zodat de andere diensten op de server niet uitgehongerd worden.
- **Ontwikkelmodus**: `RW_DEV_MODE` werkt alleen als `NODE_ENV` niet `production` is en luistert dan alleen op 127.0.0.1;
  `RATE_LIMIT_ROUTE_SCALE` (versoepelde limieten voor tests) wordt in productie genegeerd.
- **Betalingen**: standaard testmodus. Live betalingen zijn geblokkeerd tenzij de eigenaar expliciet
  `PAYMENTS_ALLOW_LIVE=yes-i-have-checked-all-commercial-licenses` zet; webhooks worden gecontroleerd
  (Stripe-handtekening, Mollie: betaling opnieuw opgevraagd bij Mollie).
- **Vertrouwen van het client-IP**: nginx neemt `CF-Connecting-IP` over. Dat is alleen veilig zolang de webpoort op
  `127.0.0.1` gebonden is (standaard `BIND_ADDR`), zodat alleen de lokale cloudflared verbindt. Zet `BIND_ADDR` niet op
  een publiek adres zonder firewall.

## Wat **niet** te beschermen valt (eerlijk)
- **Browsercode is nooit volledig te beschermen.** Wie een geldige licentie heeft, krijgt de JavaScript-, data- en
  modelbestanden in de browser en kan die uit de cache of het netwerkverkeer kopiëren. De server voorkomt alleen dat
  mensen **zonder** (passende) licentie de bestanden ophalen, en houdt bij wie wat downloadt. Er is geen DRM.
- **Een publieke GitHub-release is geen beveiligde betaalde download.** De volledige ZIP op GitHub Releases is publiek;
  wie die heeft, speelt lokaal zonder account (standalone-modus). Betaalde of beschermde distributie kan alleen via de
  eigen server (tijdelijke links na licentiecontrole). Zolang de repository en de releases publiek zijn, is de game
  feitelijk gratis te verkrijgen.
- Offline licenties (desktop) zijn ondertekend en aan een apparaat-ID gebonden, maar een aangepaste client kan de
  controle overslaan. Ze dienen om eerlijke gebruikers offline te laten spelen, niet als kopieerbeveiliging.

## Back-ups en herstel
Dagelijkse `pg_dump` (rechten 600, umask 077), optioneel versleutelde kopie naar aparte opslag (AES-256-CBC met
PBKDF2, 200 000 iteraties) met SHA-256-controlebestand. Herstel is getest in de sandbox: `restore.sh --test` in een
wegwerpcontainer zonder netwerk en een echte restore. Zie `docs/BACKUP-94.md`.

## Wat nooit naar GitHub gaat
Gebruikersgegevens, wachtwoorden, tokens, `.env`, privésleutels, databasedumps, mail-outbox en de belastingstest-pool.
`.gitignore` sluit deze patronen uit; de rooktests gebruiken alleen `@example.test`-adressen.

## Beveiligingsproblemen melden
Via het supportformulier op de website (soort "melding"/report) of rechtstreeks aan de eigenaar. Geen bug bounty.

## Getest
Zie `docs/tests-9.4/`: 22 API-tests (o.a. CSRF, IDOR tussen accounts, limieten, licentiecontrole per bestand,
cachevalidatie na inwisselen), de rooktest via nginx (11 stappen) en de servertests. Geen externe pentest.

# Beveiliging — RailWorld Europe (10.0.0-rc.1; secties per versie)

## 10.0.0-rc.1
Aan het beveiligingsmodel van het platform veranderde in 10.0 niets.
- Er zijn geen nieuwe server-endpoints, geen nieuwe geheimen en geen wijzigingen aan accounts, licenties of betalingen.
- Echte betalingen en bestellingen blijven uit tot de eigenaar ze opent.
- Multiplayer blijft standaard uit (`MP_ENABLED=0`).
- De private ondertekeningssleutel zit niet in de client of de ZIP: gecontroleerd met een zoekactie op private sleutels en
  `.env`-bestanden in het uitgepakte ZIP en met de e2e-controle `platform-server/test/e2e-desktop95.mjs`.
- Nieuw zijn alleen de lokale installatiescripts (`tools/release/`). Die lezen en schrijven uitsluitend in hun eigen map,
  doen geen netwerkverzoeken en wijzigen geen systeeminstellingen. Op macOS halen ze alleen de quarantainemarkering van de
  uitgepakte map. Op Windows gebruiken ze `-ExecutionPolicy Bypass`, alleen voor die ene uitvoering.

## 9.7

Uitgebreide beveiligingsdocumentatie van het platform: `docs/SECURITY-94.md` en `docs/SECURITY-AUDIT-95.md`.
Dit bestand somt op wat 9.7 aan de beveiliging verandert.

## Mail 2.0 (platformserver)
- **Geen geheimen in de repository.** SMTP-gegevens komen alleen uit `/srv/railworld/.env` (of `SMTP_PASS_FILE`); het Control Center toont alleen de status en verstuurt een testbericht naar de beheerder zelf.
  Er zijn geen SMTP-gegevens verzonnen of ingesteld.
- **Testmail alleen naar de beheerder zelf.** `POST /api/admin/mail/test` stuurt uitsluitend naar het e-mailadres van de
  ingelogde beheerder, schrijft een auditregel en geeft alleen het gemaskeerde adres terug.
  Er zijn geen mails naar spelers verstuurd.
- **Minimale bewaring in de wachtrij (`mail_outbox`):**
  - de inhoud (met eventuele reset- of verificatielinks) wordt gewist zodra een bericht verzonden of verlopen is;
    een definitief mislukt bericht houdt zijn inhoud alleen tot zijn vervaltijd (zodat "Nu opnieuw" kan)
  - het adres wordt dan gemaskeerd (lokaal deel: `j***@domein.be`);
  - reset-links vervallen na 1 uur en worden daarna niet meer verzonden;
  - afgehandelde rijen ouder dan 30 dagen worden opgeruimd.
- **Foutdiagnose zonder geheimen.** Foutmeldingen tonen een oorzaak (auth, DNS, time-out, TLS …) en een Nederlandse uitleg,
  nooit het wachtwoord of de volledige verbindingsstring (getest in `mail97.test.mjs`).
- `MAIL_TEST_FAIL` (gesimuleerde storing) werkt alleen buiten productie.

## Game-client
- Het reizigersregister en het koplampprofiel zijn lokale berekeningen; ze versturen niets.
- Cloud Save synchroniseert nu ook recente en favoriete ritten (alleen route-ID's, geen persoonsgegevens).

## P3 – multiplayer-alpha, Control Center 4.0, Store 4.0
- **Multiplayerserver** (alleen lokaal/sandbox, niet gedeployed):
  - herkomstcontrole (`Origin`) en snelheidslimieten per verbinding;
  - rollen worden door de server afgedwongen (alleen de machinist stuurt treinstatus);
  - hervat-tokens zijn willekeurig en per speler;
  - `/health` geeft alleen totalen, nooit sessiecodes of spelersnamen.
- **Control Center-meldingen** lezen alleen: schijfgebruik via `statfs`, het back-upstatusbestand, HTTP-gezondheidsadressen uit de configuratie en de mailwachtrij.
  - Geen Docker-socket, geen shell, geen herstart van diensten.
  - Adressen worden zonder gebruikersnaam, wachtwoord of querystring getoond.
  - `GET` vereist de rol support; controleren en bevestigen vereisen admin en worden in het auditlog vastgelegd.
- **PDF-bestelbevestiging:** spelers krijgen alleen hun eigen bestelling (anders 404); de beheerversie vereist support.
- **Boekhoudexport (CSV)** alleen voor admin, met een auditregel. Cellen die met `=`, `+`, `-` of `@` beginnen, worden geneutraliseerd tegen formule-injectie.
  Er wordt geen btw berekend en er worden geen facturen gemaakt.

## Ongewijzigd en gerespecteerd
- De private ondertekeningssleutel zit niet in de client.
- Echte betalingen en echte bestellingen blijven uitgeschakeld tot de eigenaar ze expliciet opent.
- De productieserver, andere diensten, Docker-containers en Cloudflare/Caddy/Tailscale-configuraties zijn niet aangeraakt.
- Er is geen publieke volledige ZIP gepubliceerd.

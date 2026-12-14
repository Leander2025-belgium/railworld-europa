# RailWorld Store 9.4.1 – bankoverschrijving

## Hoe het werkt
1. De speler (ingelogd, e-mailadres bevestigd) kiest een editie (Demo, Standard, Premium) en vinkt de verkoopvoorwaarden aan. Bij een betaalde editie vinkt hij ook "onmiddellijke levering / verlies herroepingsrecht" aan. Beide worden bij de bestelling bewaard.
2. De server maakt een bestelling `RW-JJJJ-NNNNNN` met status **Wacht op betaling** en een unieke Belgische gestructureerde mededeling (`+++xxx/xxxx/xxxxx+++`, 10 willekeurige cijfers + mod-97-controlegetal).
   - De bestelling krijgt een momentopname van het exacte bedrag, begunstigde, IBAN, BIC, betaaltermijn en verkopergegevens. Latere wijzigingen van prijs of bankgegevens veranderen een lopende bestelling niet.
   - De instructies staan op het scherm, in **Account → Mijn bestellingen** en in een e-mail.
3. De demo (prijs 0) wordt meteen geactiveerd, één keer per account.
4. De eigenaar ziet de betaling op de eigen bankrekening. Een beheerder (rol admin of eigenaar) opent **Control Center → Winkel → Openstaande bestellingen** en vult het ontvangen bedrag en de mededeling van het rekeninguittreksel in.
   - Het bedrag moet exact kloppen. Een afwijkende of ontbrekende mededeling kan alleen met "handmatig gekoppeld" plus een toelichting.
   - Eén databanktransactie registreert de betaling (`order_payments`) → **Betaling ontvangen** → licentie toegekend → **Licentie geactiveerd**.
   - Daarna volgen: betalingsbevestiging `RWB-…`, e-mail (als SMTP werkt) en auditlog (`admin.store.payment_confirmed`, `admin.store.license_activated`, `admin.store.confirmation_sent`).
   - De speler heeft meteen toegang tot de gekochte inhoud; er is geen code nodig.
5. Andere statussen: **Geannuleerd** (door de speler zolang niet betaald, of door een beheerder; heropenen kan zolang er geen betaling is) en **Terugbetaald**. Bij Terugbetaald stort de eigenaar zelf terug via de bank en registreert dat in het Control Center; de licentie wordt dan ingetrokken, of de verlenging wordt teruggedraaid.

## Beveiliging
- **Spelers kunnen niets bevestigen.** Een speler kan een betaling nooit als ontvangen markeren: alle bevestig-, activeer- en terugbetaalroutes vereisen de rol admin/owner met 2FA. Support mag alleen kijken.
- **Geen eigen bestellingen bevestigen.** Een beheerder kan zijn eigen bestelling niet bevestigen; alleen de eigenaar mag dat (nodig om de testmodus te testen).
- **Een betalingsbewijs is geen betaling.** Er is bewust geen upload; alleen de ontvangst op de rekening telt.
- **Geen dubbele verwerking:**
  - de statusovergang gebeurt met een voorwaardelijke `UPDATE … WHERE status='awaiting_payment'`;
  - `order_payments` heeft een unieke index op (bestelling, soort), zodat de databank zelf een tweede betaling of terugbetaling weigert;
  - getest met 8 gelijktijdige bevestigingen: precies één betaling, één licentie en één auditregel.
- **Bankgegevens en openen van de winkel:** alleen de eigenaar, met een verse 2FA-code. Elke wijziging van de bankgegevens wordt gelogd (oud → nieuw) en alle eigenaars krijgen een e-mail. Er staan geen bankgegevens in de code of in de migratie.
- **De winkel is na de update gesloten.** Migratie 003 zet `shop` op dicht. De algemene instellingenroute kan de winkel niet meer openen.
  - **Testmodus:** alleen beheerders zien de winkel en kunnen bestellen. Bestellingen zijn gemarkeerd als TEST en tellen niet mee in de echte omzet.
  - **Echte verkoop** kan pas als alles tegelijk in orde is:
    - `PAYMENTS_ALLOW_LIVE=yes-i-have-checked-all-commercial-licenses` staat in `/srv/railworld/.env`, gevolgd door `update.sh --restart` (dezelfde poort als voor online betalingen; de overschrijving omzeilt die niet);
    - de bankgegevens zijn ingesteld;
    - de verkopergegevens zijn volledig;
    - de checklist hieronder is volledig afgevinkt.
- **Databronnen bij echte verkoop:** de API-hub weigert elke live bron zonder commerciële toestemming (HTTP 503, `commercialBlocked`).
  - Standaard toegestaan: OVapi GTFS statisch (CC0) en gtfs.de (CC BY 4.0), en Open-Meteo alleen met `RW_OPENMETEO_KEY` (betaald abonnement).
  - Geblokkeerd tot de eigenaar toestemming vastlegt: iRail, OVapi realtime, WeatherFlow, OVFlow en Wheaterflow.

## Commerciële checklist (Control Center → Winkel)
| Rubriek | Punt |
|---|---|
| Assets en broncode | 3D-modellen, texturen, geluiden: alleen CC0 / CC BY (met naamsvermelding) / MIT / Apache (`assets/LICENSES.md`) |
| Assets en broncode | ODbL-naamsvermelding voor OpenStreetMap/Overture; afgeleide data onder ODbL bij aparte verspreiding |
| Assets en broncode | licentie eigen broncode; three.js en serverpakketten (MIT/ISC) nageleefd |
| Externe API's | commercieel gebruik per live bron toegestaan, anders automatisch uit |
| Externe API's | geen logo's of suggestie van goedkeuring door vervoerders |
| Consumentenrechten | verkoopvoorwaarden (prijs incl. btw, levering, garantie, klachten, geschillen) |
| Consumentenrechten | herroepingsrecht digitale inhoud: toestemming onmiddellijke levering (wordt per bestelling bewaard) |
| Privacy | privacyverklaring: bestellingen, betaalgegevens, bewaartermijn boekhouding, rechtsgrond |
| Belasting | btw-regime, btw-vermelding, facturen/boekhouding, OSS bij EU-consumenten |
| Ondernemingsgegevens | ondernemingsnummer, adres, contact-e-mail |
| Ondernemingsgegevens | bankrekening op naam van de verkoper |

Het afvinken is de verklaring van de eigenaar. De software controleert alleen dat alles is afgevinkt; dit is geen juridisch advies. De winkel maakt **geen facturen** en doet geen boekhouding of btw-aangifte. De CSV-export (`;`-gescheiden, met bescherming tegen CSV-injectie) is bedoeld voor de boekhouding.

## API (nieuw)
- **Speler:**
  - `GET /api/shop/products`
  - `POST /api/shop/orders` `{productId, consent:{terms, immediate}, discountCode?}`
  - `GET /api/shop/orders`
  - `GET /api/shop/orders/:id`
  - `POST /api/shop/orders/:id/cancel`
- **Beheer** (2FA verplicht):
  - `GET /api/admin/store`
  - `PUT /api/admin/store/bank|seller|checklist|sources` (eigenaar; bank met `code`)
  - `POST /api/admin/store/open` (eigenaar + `code`)
  - `POST /api/admin/store/close`
  - `GET|PUT /api/admin/products`
  - `GET /api/admin/store/orders`
  - `POST /api/admin/store/orders/:id/confirm|activate|cancel|reopen|refund`
  - `GET /api/admin/store/revenue`
  - `GET /api/admin/store/orders.csv`

## Tests
- `platform-server/test/store.test.mjs`: rechten per rol, 2FA-stap, IBAN/OGM, bestelvelden, bevestigen, dubbele en gelijktijdige bevestiging, annuleren/heropenen/terugbetalen, omzet, CSV, producten en sluiten.
- `store-live.test.mjs`: live alleen als alles in orde is, demo één keer, blokkeren van databronnen.
- `migrate.test.mjs`: 9.4-database met accounts, licenties, saves en oude bestellingen → 003, gegevens behouden, idempotent, aangepaste producten blijven ongemoeid.
- Schermafbeeldingen van de doorlopen flow: `docs/tests-9.4.1/`.

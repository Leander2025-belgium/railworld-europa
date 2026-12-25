# RailWorld Europe 9.4 – licenties

Alle licentiecontroles gebeuren op de server. De game vraagt alleen "wat mag ik?" (`GET /api/licenses/check`) om de
interface aan te passen (vergrendelde routes en treinen tonen); de echte grens ligt bij nginx/API: elk gamebestand onder
`/play/` wordt per aanvraag gecontroleerd (`auth_request` → `/api/internal/authz`).

## Types (standaardwaarden, aanpasbaar in het Control Center → Licentietypes)
| Type | Rechten | Apparaten | Duur | Cloud-saveslots |
|---|---|---|---|---|
| Demo | Oostende–Brussel, Brugge–Knokke; NMBS M7, AM96, HLE 18 | 2 | 14 dagen | 1 |
| Beta | alle routes en treinen, bètafuncties, desktopdownload | 3 | 90 dagen | 5 |
| Standard | Benelux, Duitsland, Frankrijk; alle treinen; desktopdownload | 3 | onbeperkt | 5 |
| Premium | alles + premiumfuncties | 5 | onbeperkt | 20 |
| Developer | alles + bèta + ontwikkelfuncties | 10 | onbeperkt | 50 |
| Custom | vrij samen te stellen per licentie | 3 | – | 5 |

Rechten (entitlements): `play`, `route:<id>`, `pack:<landcode>` of `pack:*`, `train:<map>` of `train:*`, `beta`,
`premium`, `dev`, `downloads:desktop`. Een route is toegestaan als `route:<id>` of het wereldpakket van één van haar landen
(`pack:BE` …) in de licentie zit. Het spel spiegelt deze regel alleen voor de weergave (`src/platform/license.js`).
`dev` schakelt in productie **geen** ontwikkelmodus van de server in (die bestaat daar niet).

## Gratis licenties uitdelen (zonder betalingen)
Control Center → Codes → type kiezen (bijv. Standard of Premium), aantal, optioneel looptijd/vervaldatum/max. gebruik →
*Aanmaken*. De codes worden één keer getoond (in de database staat alleen een hash). Spelers wisselen ze in op de website
(Account → Licentie) of in de game (scherm "Geen licentie"). Een beheerder kan ook rechtstreeks een licentie aan een
account geven (Gebruikers → account → Licentie toekennen).

Beheeracties per licentie: verlengen, permanent maken, upgraden (ander type), intrekken en herstellen, activaties
bekijken. De apparaatlimiet hoort bij het licentietype (Control Center → Licentietypes). Codes kunnen per stuk of per batch ingetrokken worden. Alles komt in het auditlog.

## Apparaten
Elke client meldt een willekeurig apparaat-ID (browser: lokaal bewaard; desktop: bij het inloggen). Boven de limiet
weigert de server met `device_limit`; de speler verwijdert op de accountpagina (Apparaten) een oud apparaat, waarmee
diens activaties vrijkomen (ongedaan te maken met *Herstellen*).

## Offline licentie (alleen desktop)
`POST /api/licenses/offline` (met een desktopsessie) geeft een token `rwl1.<payload>.<handtekening>`: Ed25519, gebonden
aan het apparaat-ID, geldig `OFFLINE_LICENSE_DAYS` (standaard 14) en nooit langer dan de licentie zelf. De desktopclient
controleert met de publieke sleutel (`GET /api/licenses/public-key`). De **privésleutel blijft op de server** in
`/srv/railworld/config/license_signing_key.pem`; hij zit niet in de game, de ZIP, de website of de repository.
Browsers krijgen geen offline licentie; zij hebben een offline-respijt van 7 dagen (begrensd door de vervaldatum) na
de laatste geslaagde online controle.

## Tijdelijke downloadlinks
Desktopdownloads (`downloads:desktop`) lopen via `POST /api/downloads/link` → `/dl/<token>` (HMAC-ondertekend, kort
geldig, aan het account gekoppeld). nginx levert het bestand via `X-Accel-Redirect` met `Cache-Control: private, no-store`,
inclusief hervatten (Range). Optioneel staan grote bestanden in een private Cloudflare R2-bucket (`ASSET_STORAGE=r2`):
dan wordt een kortlevende ondertekende R2-URL gegeven; de bucket zelf is nooit publiek.

## Eerlijke grenzen
- Wat in de browser draait, kan iemand met een geldige licentie kopiëren. De server beschermt tegen toegang zonder
  licentie, niet tegen kopiëren door licentiehouders. Zie `docs/SECURITY-94.md`.
- **Een publieke GitHub-release is geen beveiligde betaalde download.** De volledige ZIP op GitHub is vrij te downloaden
  en speelt lokaal zonder account. Verkoop via de eigen server heeft pas zin als die publieke ZIP er niet meer is.
- Echte betalingen staan uit (testmodus). Ze worden pas geactiveerd na uitdrukkelijke toestemming van de eigenaar én
  controle van de commerciële licenties van alle gebruikte assets, API's en gegevensbronnen (zie `LICENSES.md`).

## Checklist commercieel gebruik (vóór live betalingen)

Stand op 14-12-2026. Bron per onderdeel: `LICENSES.md` en `assets/LICENSES.md`.

| Onderdeel | Licentie | Commercieel? | Actie |
|---|---|---|---|
| Eigen code, eigen modellen en texturen | eigen werk / CC0 | ja | Kies een projectlicentie (nu nog niet vastgelegd). |
| 38 externe GLB-assets | CC0, CC BY 4.0, MIT | ja | Naamsvermelding behouden (staat in `assets/LICENSES.md`). |
| three.js, serverpakketten | MIT / ISC / MIT-0 | ja | — |
| OSM- en Overture-data (spoor, steden, landgebruik) | ODbL 1.0 / CDLA-Permissive-2.0 | ja, met attributie en share-alike voor de afgeleide data | Attributie in het spel blijft staan. Wie de data apart verspreidt: onder ODbL. |
| Hoogtedata (AWS Terrain Tiles) | attributie per bron | ja, met attributie | — |
| **Open-Meteo** (live weer) | CC BY 4.0; gratis API **niet-commercieel** | **nee**, niet met de gratis API | Betaald abonnement nemen, of live weer uitzetten voor betalende gebruikers. |
| **iRail** (België) | geen expliciete licentie | **onzeker** | Schriftelijk bevestigen bij iRail/NMBS. **10.0:** afgeleide dienstregelingen offline meegeleverd (16 BE-routes + reisplanner): vóór verkoop bevestigen. |
| **OVapi realtime** (Nederland) | niet vermeld in de feed | **onzeker** | Bevestigen bij OVapi/NDOV Loket. |
| OVapi GTFS statisch | CC0 | ja | — |
| gtfs.de (DELFI e.V.), statisch DE (10.0) | CC BY 4.0 volgens gtfs.de; geen licentiebestand in de feed | **te bevestigen** | Naamsvermelding verplicht; bevestigen vóór verkoop. |
| gtfs.de (Duitsland) | CC BY 4.0 | ja, met attributie | Licentietekst nog eens zelf nalezen. |
| **OVFlow / Wheaterflow** | jouw eigen projecten | jij beslist | Controleer de licenties van de bronnen die zij gebruiken. |
| Merken (treintypen, vervoerders) | — | beschrijvend gebruik | Geen logo's gebruiken. Geen suggestie van goedkeuring. |

Zolang de rijen met **nee** of **onzeker** niet zijn afgehandeld, blijven live betalingen uit (`PAYMENTS_ALLOW_LIVE` niet op `yes-i-have-checked-all-commercial-licenses` zetten).
Gratis licenties uitdelen (codes via het Control Center) kan wel.

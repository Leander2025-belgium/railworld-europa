# RailWorld Europe 9.4 – API-overzicht

Eén Node-proces (`platform-server/`) achter nginx. Alle antwoorden zijn JSON. Fouten: `{ "error": "<code>", "message": "…" }`
met een passende HTTP-status. Muterende aanvragen met een browsersessie vereisen de header `X-CSRF-Token` (die je krijgt
bij inloggen en uit `GET /api/auth/session`). Desktopclients gebruiken `Authorization: Bearer <token>` (geen CSRF nodig).

## Publiek
| Methode en pad | Doel |
|---|---|
| `GET /api/health` | gezondheid (DB bereikbaar) |
| `GET /api/status` | publieke status (website-statuspagina) |
| `GET /api/config` | publieke instellingen (registratie open, onderhoud, testbetalingen) |
| `GET /api/news`, `/api/announcements`, `/api/versions` | nieuws, meldingen, versies/changelog |
| `GET /api/shop/products` | producten (alleen testbetalingen) |
| `GET /api/licenses/public-key` | publieke Ed25519-sleutel voor offline licenties |

## Account
`POST /api/auth/register`, `/verify`, `/resend-verification`, `/login` (`kind: 'desktop'` voor een token), `/mfa`
(tweede stap), `/logout`, `/forgot`, `/reset`; `GET /api/auth/session`.
`GET|PATCH /api/me`; `GET|PUT /api/me/avatar`; `POST /api/me/password`; `POST /api/me/mfa/setup|enable|disable`;
`POST /api/me/recovery-codes`; `GET /api/me/sessions`, `POST /api/me/sessions/revoke-others`; `GET /api/me/devices`,
`DELETE /api/me/devices/:id`, `POST /api/me/devices/:id/restore`; `GET /api/me/logins` (login-geschiedenis);
`GET /api/me/export` (alle eigen gegevens als JSON); `POST /api/me/delete` (verwijdering, met wachtwoord).

## Licenties, content en downloads
| Methode en pad | Doel |
|---|---|
| `GET /api/licenses` | eigen licenties |
| `GET /api/licenses/check` | effectieve rechten voor dit apparaat (de game gebruikt dit) |
| `POST /api/licenses/redeem` | code inwisselen |
| `POST /api/licenses/offline` | ondertekende offline licentie (alleen desktopsessie) |
| `GET /api/internal/authz` | alleen voor nginx `auth_request` (per gamebestand); van buitenaf geblokkeerd |
| `GET /api/assets/manifest` | wereldpakketten met `allowed` per pakket |
| `GET /api/assets/bundle/:route?train=` | bestanden voor één route + trein (Asset Streaming 2.0) |
| `GET /api/downloads`, `POST /api/downloads/link` → `GET /dl/:token` | desktopdownloads via tijdelijke link |

## Cloud saves
`GET /api/saves`; `GET|PUT /api/saves/:slot` (`baseVersion` voor conflictdetectie → 409 met de servergegevens; `force`
om bewust te overschrijven); `GET /api/saves/:slot/versions`; `POST /api/saves/:slot/restore-point`;
`POST /api/saves/:slot/restore`. Elke query filtert op het account van de sessie.

## Overig
`GET /api/stats/me`, `POST /api/stats/play`; `GET|POST /api/support/tickets`, `GET /api/support/tickets/:id`,
`POST /api/support/tickets/:id/reply`; `GET|POST /api/shop/orders`, `GET /api/shop/orders/:id`;
`POST /api/payments/test/:id/complete` (alleen testmodus); `POST /api/payments/webhook/mollie|stripe`.
`POST /api/setup/first-admin` (eenmalig, met `FIRST_ADMIN_TOKEN`).

## Beheer (rol support/admin/owner + actieve 2FA)
`/api/admin/dashboard`, `/users` (+ `:id`, `delete`, `reset-mfa`, `revoke-sessions`, `unlock`, `verify-email`),
`/licenses` (+ `:id/activations`, `:id/revoke|restore|extend|permanent|upgrade`), `/license-types/:id`, `/codes`
(+ `:id/revoke`, `revoke-batch`), `/orders` (+ `:id/refund`, test), `/products/:id`, `/discounts/:code`, `/tickets`
(+ `:id`, `:id/reply`), `/news`, `/announcements`, `/versions`, `/content/:kind/:id`, `/settings/:key`, `/audit`,
`/server` (statusbestanden van `monitor.sh`), `/logs/:name` (alleen eigen logbestanden, laatste regels).

## Live API Hub (`/api/v1/*`)
De 9.1–9.3 Live API Hub draait in hetzelfde proces (`LIVE_HUB=1`) onder `/api/v1/` (o.a. `/api/v1/sources`,
`/board`, `/vehicles`, `/weather`). Bronnen en licenties: `docs/LIVE.md`. Een externe storing blokkeert de game nooit:
de hub cachet, de client valt terug op de gesimuleerde dienstregeling en het eigen weer.

### Wheaterflow en OVFlow (eigen projecten van de eigenaar)
Adapters bestaan (`server/hub/providers/ownProjects.mjs`, getest met een nep-API), maar **de echte endpoints ontbreken**.
Er worden geen endpoints verzonnen. Configuratie in `/srv/railworld/.env`:
```
WHEATERFLOW_URL=http://host.docker.internal:<poort>/<pad>    RW_WHEATERFLOW_TOKEN=…
OVFLOW_URL=http://host.docker.internal:<poort>/<pad>         RW_OVFLOW_TOKEN=…
# of per veld/pad: RW_WHEATERFLOW_CONFIG / RW_OVFLOW_CONFIG (zie docs/OWN-APIS.md)
```
`host.docker.internal` wijst vanuit de API-container naar de server zelf (voor diensten op dezelfde machine).

**Nodig van de eigenaar:** voor Wheaterflow de URL van het weer-endpoint (parameters, voorbeeldantwoord, eenheden,
authenticatie); voor OVFlow de endpoints voor vertrekken per station en voertuigposities (stations-ID's: UIC of eigen,
tijdformaat, positietype GPS/geschat, authenticatie).

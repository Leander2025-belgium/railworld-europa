# RailWorld multiplayer-alpha (9.7)

Op je eigen server: standaard **uit**. Inschakelen gaat in twee stappen (intern, daarna publiek) met `scripts/multiplayer.sh`; zie `docs/MULTIPLAYER-97.md`.

Autoritatieve WebSocket-sessieserver voor de multiplayer-alpha. **Niet publiek draaien zonder uitdrukkelijke toestemming
van de eigenaar.** Er is geen publieke server en er is geen spelerscapaciteit geclaimd: de belastingstest
(`tools/loadtest.mjs`) liep alleen lokaal in de ontwikkelcontainer, met server en bots in hetzelfde proces.

## Starten (lokaal)
```
cd multiplayer-server && npm ci && npm start          # luistert op 127.0.0.1:8096, pad /mp, health op /health
```
In de game: hoofdmenu → 👥 Multiplayer (alpha) → server-URL `ws://localhost:8096/mp`.

## Omgevingsvariabelen
| variabele | standaard | betekenis |
|---|---|---|
| `MP_PORT` | 8096 | poort |
| `MP_HOST` | 127.0.0.1 | luisteradres (standaard alleen lokaal) |
| `MP_ALLOWED_ORIGINS` | – (alleen http(s)://localhost en 127.0.0.1) | kommagescheiden lijst toegelaten origins |
| `MP_MAX_SESSIONS` | 50 | maximaal aantal sessies |
| `MP_TRAINS` | `../data/trains.json` | treinen (vmax voor de snelheidscontrole) |
| `MP_TRUST_PROXY` | – | `1` = achter de eigen nginx: limiet per IP op het echte client-IP (`X-Real-IP`). Zonder deze instelling wordt de header genegeerd |

## Wat de server bewaakt
- Rollen: 1 machinist, 1 treindienstleider, 2 conducteurs, maximaal 8 spelers; de host start pas als iedereen klaar is.
- Alleen de machinist stuurt de trein (snelheid ≤ vmax, geen sprongen); deuren alleen open bij stilstand; vertreksein
  alleen door de conducteur met gesloten deuren; rijwegen alleen door de treindienstleider.
- Snelheidslimiet voor spelerposities, berichtlimieten (token bucket), chatfilter, max. 4 KB per bericht, alleen tekst-JSON,
  aanmeldtijd 10 s, per-IP-limiet, origincontrole, hervattingssleutel (alleen in sessionStorage van dat tabblad, timing-safe vergeleken).
- Verbinding weg: plaats blijft 120 s bewaard; host gaat over naar een andere speler; lege sessies worden opgeruimd.
- `/health` geeft alleen totalen (geen sessiecodes, geen namen). Het Control Center leest dit via `MP_STATUS_URL`.

## Tests
`npm test` (sessielogica + echte WebSocket-tests), `node tools/loadtest.mjs <sessies> <seconden>` (lokale meting, geen capaciteitsclaim).

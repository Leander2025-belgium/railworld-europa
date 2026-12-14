# RailWorld Europe 9.4 – Control Center 2.0 (beheer)

Adres: `https://<domein>/admin/`. Toegang alleen voor accounts met rol `support`, `admin` of `owner`, **met actieve
tweestapsverificatie** in de huidige sessie. Zonder 2FA weigert de API elke beheeraanvraag (403), ook als de pagina laadt.
Alle beheeracties komen in het auditlog (wie, wat, wanneer, IP-prefix).

| Onderdeel | Wat je er doet | Rol |
|---|---|---|
| Dashboard | accounts, actieve spelers (15 min / 24 u), actieve licenties per type, open tickets, serverstatus in één oogopslag | support |
| Gebruikers | zoeken, details (licenties, apparaten, sessies, logins), e-mail bevestigen, ontgrendelen, sessies intrekken, 2FA resetten, blokkeren, verwijderen; rollen wijzigen (alleen eigenaar) | support/admin |
| Licenties | licentie toekennen, verlengen, permanent maken, upgraden, intrekken/herstellen, activaties per apparaat | admin |
| Licentietypes | rechten, apparaatlimiet, standaardduur, saveslots, actief/inactief | admin |
| Codes | codes aanmaken (type, aantal, looptijd, max. gebruik, batchnaam), intrekken per code of batch; codes worden maar één keer getoond | admin |
| Betalingen | **testmodus**: producten, kortingscodes, bestellingen, test-terugbetaling. Live betalingen zijn geblokkeerd zonder expliciete toestemming van de eigenaar | admin |
| Support | tickets lezen en beantwoorden, status wijzigen | support |
| Game | nieuws, meldingen in de game, versies/changelog, content, onderhoudsmodus, registratie open/dicht | admin |
| Server | status van de RailWorld-containers, schijf, geheugen, laatste back-up, logboeken (laatste regels) | admin |
| Audit | auditlog doorzoeken | admin |

## Winkel (9.4.1)
Tabblad **Winkel**: status en ontbrekende voorwaarden, openen/sluiten, openstaande bestellingen bevestigen, alle bestellingen, omzet, CSV-export, edities. Alleen voor de eigenaar: bankgegevens, verkopergegevens, checklist en databronnen. Support mag alleen lezen. Uitleg in `docs/STORE-941.md`.

## Hoe de serverstatus veilig binnenkomt
Het Control Center heeft **geen** toegang tot de Docker-socket en draait niet als root. `monitor.sh` (cron, elke 5 min,
op de host) schrijft JSON-statusbestanden naar `/srv/railworld/logs/status/`; de API-container leest die map alleen
(read-only koppeling). Herstarten, bijwerken en terugzetten gebeurt bewust **niet** vanuit de webinterface maar met de
scripts op de server (`update.sh`, `rollback.sh`, `restore.sh`).

## Eerste beheerder en 2FA
Zie `docs/DEPLOYMENT-94.md` → *Eerste beheerder*. Herstelcodes voor 2FA worden één keer getoond; bewaar ze offline.
Verliest een beheerder 2FA én de herstelcodes, dan kan een andere beheerder (of de eigenaar) 2FA resetten.

## Getest
Schermafbeeldingen van alle onderdelen in de sandbox (`docs/screenshots-9.4/`), API-tests voor rol- en 2FA-controle,
rooktest via nginx. Niet getest met meerdere gelijktijdige beheerders.

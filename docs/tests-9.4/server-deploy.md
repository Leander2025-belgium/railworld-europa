# 9.4 – servertests (Docker Compose-installatie)

Uitgevoerd op 2026-12-14 in de ontwikkel-sandbox (Linux-container, Docker 29 + Compose 5.7, **niet** op de echte Wheaterflow-server).
Bouwen van de API-image ging in de sandbox via een HTTPS-proxy (`RW_BUILD_PROXY`/`RW_BUILD_CA`); op een gewone server is dat niet nodig.

| Test | Resultaat |
|---|---|
| `install.sh --preflight` (verandert niets) | 0 fouten, 1 waarschuwing (geen cloudflared in de sandbox) |
| `install.sh` zonder SMTP | stopt vóór het starten van containers met uitleg (API weigert productie zonder e-mail) |
| `install.sh --yes --no-cron --mail-outbox` | 4 containers gezond (db, api, web, backup) |
| Rooktest via nginx `test/deploy-smoke.mjs` (11 stappen) | 11/11 OK – beheerder + verplichte 2FA, codes, registratie + mailverificatie, geen licentie → 403, inwisselen → 200 + `Cache-Control: private`, desktop-token + offline licentie (handtekening gecontroleerd), download via tijdelijke link (X-Accel, sha256, Range 206, vervalste link 403), cloud save-conflict 409, audit, anoniem 401 / interne paden 404 |
| Gevonden en opgelost | rechtencache bleef na inwisselen 30 s oud (nu per gebruiker ongeldig gemaakt + regressietest); hub kon `src/live/wmo.js` niet vinden in de image; nginx-headers werden niet geërfd (CSP/Cache-Control ontbraken op /play/) |
| `update.sh` (2×) | DB-dump vooraf, nieuwe release actief, gezond |
| `update.sh` met opzettelijk kapotte release | automatisch teruggedraaid naar vorige release + database teruggezet; site bleef werken |
| `rollback.sh` en weer vooruit | OK |
| `backup.sh` + `restore.sh --test` (tijdelijke container zonder netwerk) | 29 tabellen, accounts/licenties/saves aanwezig |
| `backup-offsite.sh` (AES-256-CBC, PBKDF2 200 000) → `sha256sum -c` → `restore.sh <.enc> --test` | OK |
| Echte `restore.sh` (live DB) | 3 → 2 accounts zoals in de dump; API daarna gezond |
| API-proces gestopt (SIGTERM) | Docker herstart automatisch, gezond na ±1 s |
| Database-container herstart | API weer gezond na ±2 s zonder eigen herstart |
| `monitor.sh` / `status.sh` | statusbestanden voor Control Center geschreven; geheugengebruik binnen limieten |

Niet getest: echte Cloudflare Tunnel, echte SMTP-server, de Wheaterflow-server zelf (andere diensten naast RailWorld), belasting op de echte server.

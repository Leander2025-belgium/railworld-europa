# 9.4 – belastingstest platform (lokaal, sandbox)

**Waar:** de Docker Compose-installatie in de ontwikkel-sandbox (4 vCPU, 16 GB RAM, Linux-container). De belastingsgenerator draaide op **dezelfde** machine en deelde de CPU.
**Niet** uitgevoerd op de echte Wheaterflow-server: de opdracht verbiedt zware belasting daar zonder toestemming.

**Script:** `platform-server/test/loadtest.mjs` (eerst `prepare 100`, daarna `run 1,5,10,25,50,100 20`). Instructies staan in het script.

**Belasting per VU (virtuele gebruiker):** een gesloten lus **zonder pauze**:
1. sessie opvragen;
2. licentiecontrole;
3. 4 beschermde `/play/`-bestanden;
4. bij elke 5e ronde een cloud save (`PUT /api/saves/1`).

Elke VU heeft een eigen account, Standard-licentie en IP.

Een echte speler doet veel minder: enkele verzoeken bij het starten, daarna een save om de paar minuten en het downloaden van pakketten. **1 VU is dus niet gelijk aan 1 speler.** Uit deze cijfers volgt geen spelercapaciteit. Die wordt pas vermeld na een meting op de echte server.

## Resultaten na de fix (20 s per niveau, `loadtest-after-fix.json`)

| VU's | verzoeken/s | foutpercentage | p50 ms | p95 ms | p99 ms | statuscodes |
|---|---|---|---|---|---|---|
| 1 | 263 | 27,6 % | 2,3 | 10,8 | 13,4 | 200 / 429 / 503 (*) |
| 5 | 558 | 17,3 % | 5,6 | 20,0 | 28,4 | 200 / 429 / 503 (*) |
| 10 | 612 | 3,6 % | 9,5 | 39,9 | 53,8 | 200 / 429 |
| 25 | 617 | 0,5 % | 29,5 | 83,7 | 108 | 200 / 429 |
| 50 | 635 | 0,01 % | 68,5 | 148 | 196 | 200 |
| 100 | 629 | **0 %** | 132 | 276 | 466 | 200 |

(*) **Gewenst gedrag.** Eén VU zonder pauze vuurt meer dan 250 verzoeken/s af vanaf één IP. Daarop grijpen de per-IP-limieten in:
- nginx: 30 r/s, burst 120;
- API: 20 r/s;
- save: 0,5/s, burst 20.

Met meer VU's verdeelt dezelfde doorvoer zich over meer IP's, waardoor er minder limieten worden geraakt.

nginx gaf bij een limiet eerst 503 terug. Dat is aangepast naar `limit_req_status 429`, en een controlerun met 1 VU gaf daarna alleen nog 200/429. De client (`fetchBytes`) probeert 429 opnieuw.

**Geheugen** (docker stats tijdens de run):
- API ≤ 37 MiB van 512 MiB;
- DB ≤ 48 MiB van 512 MiB;
- web ≤ 7 MiB van 128 MiB.

De doorvoer bleef rond **≈ 630 verzoeken/s**, beperkt door één Node-proces plus een generator op dezelfde 4 vCPU.

## Gevonden en opgelost (`loadtest-before-fix.json`)

- **Bij 100 VU's: 98 × HTTP 500, p99 5 s** (`timeout exceeded when trying to connect`).
- **Oorzaak:** `PUT /api/saves/:slot` voor een nieuw slot vroeg *binnen* een open transactie de licentierechten op via de pool. Dat is een tweede verbinding. Toen 50 nieuwe gebruikers tegelijk hun eerste save schreven, hield elke transactie een verbinding vast en wachtte ze op een tweede uit een volle pool (`DB_POOL_MAX=10`). Het gevolg was een deadlock tot de time-out.
- **Fix:** het slotlimiet wordt nu bepaald vóór de transactie.
- **Na de fix:** 100 VU's, 0 fouten, p99 466 ms. De andere transacties zijn op hetzelfde patroon nagekeken: geen.

## Nog niet getest
- De echte server, met de andere diensten (Wheaterflow, OVFlow, BookNest, CameraFlow) ernaast.
- Via Cloudflare Tunnel.
- Grote pakketdownloads onder belasting (alleen kleine `/play/`-bestanden).
- Duurtest langer dan 20 s per niveau.

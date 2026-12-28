# 10.0.2 – Module Graph Hotfix: oorzaak, onderzoek en testresultaten

## 1. Melding

Op de echte server (achter Cloudflare) start 10.0.1 niet in Safari 27.3.1 op macOS.

Diagnose van de eigenaar:
- `Stage: code · 58 % · Ready: false · codeVersion: null`
- `Code files: 203 · Eerste resourcefout na 144 ms · Failed resource: …/play/src/main.js`

Afzonderlijk opgevraagd gaven alle gecontroleerde bestanden HTTP 200 met het juiste MIME-type.

## 2. Oorzaak (gereproduceerd)

| Stap | Wat er gebeurt |
|---|---|
| 1 | `index.html` laadt `src/main.js` als module. De browser haalt de volledige statische modulegraaf op voordat er code draait: **226 bestanden** (plus 20 dynamische imports later). |
| 2 | Via Cloudflare praat Safari **HTTP/2**. Alle 226 verzoeken gaan tegelijk over één verbinding; Cloudflare stuurt ze tegelijk door naar de server. |
| 3 | `deploy/nginx/railworld.conf` had op serverniveau `limit_conn rw_conn 64`, per client-IP (`CF-Connecting-IP`). Dat geldt ook voor `/play/`. |
| 4 | Verzoek 65 en verder krijgen **HTTP 503** (HTML-foutpagina). Eén mislukte module = de hele graaf mislukt = het `error`-event van `src/main.js`. |
| 5 | Safari geeft in Resource Timing geen HTTP-status door. De diagnose van 10.0.1 zag dus alleen "main.js mislukt", na 144 ms. |
| 6 | Bestanden afzonderlijk opvragen (de 9-bestandencontrole, `curl`) blijft onder de limiet en geeft dus altijd 200. |

**Waarom de tests dit niet vonden:**
- Lokale tests en de update-test van 10.0.1 liepen via HTTP/1.1. Browsers openen daar hooguit 6 verbindingen per host, dus de
  limiet van 64 werd nooit bereikt.
- Playwright-WebKit gedroeg zich hetzelfde: niet het verschil tussen WebKit en Safari, maar tussen HTTP/1.1 en HTTP/2.

**Meting (lokale testinstallatie met 10.0.1, één sessie, gelijktijdige verzoeken):**

| Test | Resultaat |
|---|---|
| HTTP/1.1, onbeperkt aantal verbindingen, 226 bestanden | 64 × 200, **162 × 503** (`text/html`) |
| HTTP/1.1, 60 bestanden | 60 × 200 |
| HTTP/2-voorkant (zoals Cloudflare), alle 226 statische modules (`h2burst1002`) | 69–73 × 200, **153–157 × 503** |
| Playwright-WebKit 26.6 via HTTP/2, noodmodus `?safe` | **`Stage code · 58 % · src/main.js`**, zoals in productie |
| Playwright-WebKit 26.6 via HTTP/2, normaal | start (de 503's raakten bij die run dynamische imports), maar 503's in het netwerk |
| Na rollback van 10.0.2 naar 10.0.1, WebKit normaal en `?safe` | beide **`Stage code · src/main.js`** |

Chromium en Firefox startten soms toch, omdat ze verzoeken anders verdelen. WebKit/Safari vraagt de graaf het snelst
tegelijk op.

## 3. Oplossing

In `deploy/nginx/railworld.conf` krijgt `location ^~ /play/` een eigen verbindingsteller:

```nginx
limit_conn_zone $rw_client_ip zone=rw_play:10m;
…
location ^~ /play/ {
    auth_request /_authz;
    limit_conn rw_play 1024; limit_conn_status 429;
```

- `limit_conn` op locatieniveau vervangt binnen `/play/` de algemene limiet. Website, account, winkel en API houden 64; `/api/`
  houdt `limit_req`.
- Elk gamebestand blijft via `auth_request` gecontroleerd op een geldige licentiesessie. Er gaat dus geen beveiliging uit.
- De waarde 1024 is ruim 4× de volledige graaf (246), zodat ook twee tabbladen of een webapp naast Safari passen. Ze blijft een
  per-IP-bovengrens tegen misbruik.
- `update.sh` installeert de configuratie (`activate_release`) en `rollback.sh` zet de vorige terug. Beide zijn getest (§5).

Er is geen extra herlaadpoging of alleen een nieuwe foutmelding toegevoegd: de oorzaak zelf is weggenomen.

## 4. Onderzoek van de volledige modulegraaf (16 punten)

Grondslag: alle 246 modules vanuit `src/main.js`, recursief statisch en dynamisch. Twee onafhankelijke analyses (de
TypeScript-parser en het nieuwe `tools/boot/modules.mjs`) geven dezelfde graaf. Sleutelfouten zijn als mutatietest ingebracht en
gevonden.

| # | Punt | Resultaat |
|---|---|---|
| 1 | Ontbrekende onderliggende modules | Geen. 226 statisch + 20 dynamisch, alle bestanden aanwezig. |
| 2 | Onjuiste relatieve/absolute paden | Geen. Er zijn geen absolute paden (`/src/…` zou onder `/play/` breken); alle relatieve paden lossen op. |
| 3 | `/play/`-subpad | Geen probleem in de code: alles is relatief of loopt via de importmap. In productie geeft `/play/` met HTTP/2 wel het verschil, door de nginx-limiet van `/play/`. |
| 4 | Import Maps / bare specifiers | Alleen `three`, `three/webgpu`, `three/tsl` en `three/addons/…`, alle in de importmap. Geen andere bare specifiers. |
| 5 | Syntax die Safari niet ondersteunt | Geen syntaxfouten (TypeScript-parser over alle 246). Geen import attributes, `using`, decorators, RegExp-`v`-vlag, `Array.fromAsync`, `Promise.try`, iterator-helpers of `RegExp.escape`. `Float16Array` staat alleen in three.js, achter een `typeof`-controle. De `union(…)`-treffers zijn methoden van `Box3`, geen Set-methoden. |
| 6 | Named exports | Alle geïmporteerde namen bestaan (inclusief multi-declaratoren en re-exports). |
| 7 | Hoofdletters/kleine letters | Geen verschillen (exacte namen in de mappen gecontroleerd; macOS is ongevoelig voor hoofdletters, Linux niet). |
| 8 | Circulaire afhankelijkheden | 9 cycli (bv. `i18n → settings → perf98 → i18n`). Toegestaan in ESM en zonder gebruik vóór initialisatie (geen TDZ-fout in de drie engines). Niet de oorzaak. |
| 9 | Top-level await | Geen. |
| 10 | Content Security Policy | `script-src 'self' 'unsafe-inline'`, geen `eval` nodig. Identiek in de test; geen CSP-schendingen in de browserlogs. |
| 11 | CORS | Alles same-origin. Module-scripts sturen cookies mee (`same-origin`), dus `auth_request` werkt. |
| 12 | Compressie / beschadigde responses | gzip door nginx; inhoud gecontroleerd met de SHA-manifest van de release. De 503's waren geen beschadiging maar weigeringen. |
| 13 | HTTP 200 met HTML | Geen 200 met HTML. **Wel 503 met HTML**: dat was de fout. De nieuwe diagnose markeert "HTML in plaats van JavaScript". |
| 14 | Lokaal vs. echte reverse proxy | **Het verschil:** HTTP/2 via Cloudflare (honderden gelijktijdige verzoeken per IP) tegenover HTTP/1.1 lokaal (≤ 6). De test bevat nu een HTTP/2-voorkant. |
| 15 | Playwright-WebKit vs. echte Safari | Zelfde gedrag zodra het protocol gelijk is; met HTTP/2 reproduceert WebKit de fout. Echte Safari 27 is niet beschikbaar in deze omgeving. |
| 16 | Geïnstalleerde macOS-webapp vs. Safari | Eigen cookie- en cacheopslag (andere licentiesessie), maar dezelfde netwerkstapel en dus dezelfde fout. Na de update ook de webapp openen. |

**Noodmodus:** de statische graaf bevat geen WebGPU-code. `three.webgpu`, `three.tsl`, `rendererGPU` en `physSkyGPU` worden
alleen dynamisch geladen. Met `?safe` laadde geen enkel WebGPU-bestand, in alle drie de engines (gemeten met Resource Timing,
`webgpuLoaded: []`). De noodmodus faalde in 10.0.1 dus om dezelfde reden: de limiet, niet WebGPU.

## 5. Testresultaten 10.0.2 (lokale testinstallatie, `docs/tests-10.0.2/`)

| Test | Resultaat |
|---|---|
| `npm test` | 748/748, waaronder het nieuwe `tests/boot1002.test.mjs` (5 tests) |
| `tests/e2e/menu101.cjs` (Chromium, WebKit 26.6, Firefox) | **30/30**, met nieuwe controles: exact bestand, status en importketen bij 404 en MIME-fout; syntaxfout met bericht, bestand en regel (`menu1002.json`) |
| Echte update 10.0.1 → 10.0.2 met `update.sh` | rc 0. DB gelijk: 102 users, 102 licenties, 102 saves, 970 save-versies, 11 settings, 40 bestellingen, migratie `007`. `docker-compose.yml` ongewijzigd; `.env` alleen `RELEASE_ID`; `nginx.conf` precies de 2 regels (`nginx_config.diff`) |
| `h2burst1002` vóór (10.0.1) | server 72/226 × 200, 154 × 503; WebKit normaal en `?safe` **MISLUKT** |
| `h2burst1002` na (10.0.2) | server **226/226 × 200**; WebKit, Chromium en Firefox, normaal en `?safe`: menu klaar, 21 knoppen met tekst en handler, 0 HTTP-fouten, 0 WebGPU-bestanden in `?safe` → **H2BURST OK** |
| `webupdate101` (bestaande profielen 10.0.1 → 10.0.2, via HTTP/2) | WebKit en Firefox PASS: geen verloren instellingen of saves, pakketcache behouden, alle knoppen werken, `sw.js?v=10.0.2`. Chromium: alles in orde behalve de service worker, die Chromium weigert met het zelfondertekende testcertificaat (zelfde als bij 10.0.1) |
| Rollback 10.0.2 → 10.0.1 | rc 0, `rw_play` weg, fout terug (WebKit `Stage code · src/main.js`) |
| Opnieuw 10.0.2 | rc 0, server 226/226, WebKit normaal en `?safe` OK. Save-versies 970 → 973: cloud saves van de testgebruiker tijdens de browsertests |

## 6. Niet getest

- **Geen echte Safari 27.3.1 en geen echte Mac.** Getest is Playwright-WebKit 26.6 op Linux.
- **Niet tegen de echte Wheaterflow-server of Cloudflare.** De productieserver is niet aangeraakt. Cloudflare is nagebootst met
  een eigen HTTP/2-voorkant die alle verzoeken tegelijk doorstuurt.
- Of de productie-nginx de verzoeken echt weigerde, bevestig je met het leescommando in `docs/UPDATE-1002.md` §0. Die logregel
  is gecontroleerd met hetzelfde nginx-image.

# Hoofdmenu en opstartmotor – 10.0.1 Startup & Stability Hotfix (op 10.0.0-rc.2)

Melding van de eigenaar (10.0.0-RC.2, Safari, online versie):

- menuknoppen zonder tekst;
- een lege rode hoofdknop;
- knoppen die niet reageren;
- het hoofdmenu laadt niet volledig.

Dit document beschrijft wat onderzocht is, wat gevonden en aangepast is, en wat **niet** getest kon worden.

## 1. Oorzaak

### Waarom alle symptomen tegelijk optreden

Tot en met RC2 kwam elke menutekst alleen uit JavaScript:

- in `index.html` waren 47 elementen met `data-i18n` leeg;
- de tekst werd pas ingevuld door `applyI18n()` in `src/main.js`.

Ook elke klikactie werd pas in `src/main.js` gekoppeld, na het laden van de taal, de gegevens en het 3D-showroom.

`src/main.js` importeert statisch de hele engine: three.js, de wereld, de fysica, de UI, enzovoort. Elke fout in één van deze
stappen gaf dus tegelijk lege knoppen, een lege rode hoofdknop ("Nieuwe rit") en knoppen zonder actie:

- één module die niet laadt (netwerkfout, verkeerde MIME, verouderde cache, syntaxis die de browser niet kent);
- een uitzondering in `init()`;
- een WebGL-context die niet aangemaakt kan worden in het showroom.

Er was geen foutmelding en geen nieuwe poging.

### Wat aangetoond is

Lokaal is RC2 getest in WebKit met een echte HTTP-server. Eén module (`src/ui/companyui.js`) geeft HTTP 404
(`docs/tests-10.0.1/rc2_symptoom.json`, `rc2_webkit_module_404.png`):

- 12 van de 20 menuknoppen hebben geen tekst, ook de rode hoofdknop "Nieuwe rit";
- geen enkele knop heeft een actie;
- er is geen foutmelding en geen nieuwe poging.

Dat is precies de gemelde situatie. Elke module die niet laadt, leidt tot hetzelfde beeld, want alle modules hangen statisch
aan `main.js`.

In dezelfde test met een taalbestand dat HTTP 500 geeft, start RC2 wel: de knoppen hebben tekst en een actie.

In de lokale webinstallatie (§3) start RC2 niet volledig in Firefox zonder WebGL:
- `THREE.WebGLRenderer: Error creating WebGL context` in het showroom;
- de knoppen hebben dan wel tekst en een actie;
- maar het opstarten stopt halverwege: geen Cloud Save en geen service worker.

### Wat niet aangetoond is

De echte oorzaak in de Safari van de eigenaar is hier **niet** gereproduceerd:

- in Playwright-WebKit 26.6 (Linux) start RC2 normaal, lokaal én via de webinstallatie met HTTPS en inloggen;
- er was geen echte Safari en geen Mac beschikbaar.

Mogelijke oorzaken, geen ervan bewezen:

- Safari ouder dan 16.4 (geen import maps);
- een WebGL- of WebGPU-fout op die Mac;
- een module die via de proxy of cache faalt;
- een verouderde service-worker-cache.

De nieuwe opstartmotor vangt al deze gevallen af. Als het probleem in Safari nog optreedt, toont de opstartmotor nu de exacte
oorzaak. Vraag aan de eigenaar:

1. Open de game met `?diag` achter het adres (of druk Cmd+Shift+D).
2. Kies "Bestanden controleren" en daarna "Kopiëren".
3. Stuur de tekst door.

## 2. Wat aangepast is

**Statische teksten.**
- Alle menuknoppen en alle `data-i18n`-elementen in `index.html` hebben een Nederlandse tekst in de HTML zelf.
- Zonder JavaScript of zonder taalbestand staat er dus altijd leesbare tekst.
- `applyI18n` overschrijft een tekst niet meer met de ruwe sleutel (bv. `menu.new`) als een vertaling ontbreekt.

**Opstartmotor (`src/boot/boot.inline.js`).**
- Klassiek script, inline in `index.html`, ES5-syntaxis: werkt ook in oude browsers.
- Staat bewust inline: op `/play/` vereist elk ander bestand een licentie.
- Laadscherm met echte voortgang:
  - geladen codebestanden (PerformanceObserver);
  - de stappen taal, gegevens, menu en Cloud Save.
- Vier talen (NL/FR/DE/EN).
- Controleert of de browser import maps kent. Zo niet: duidelijke melding "browser te oud" met een knop "Toch proberen".
- Foutmelding met fase, foutbericht en de bestanden die niet laadden, plus vier knoppen:
  - Opnieuw proberen;
  - Noodmodus;
  - Service worker herstellen en herladen;
  - Diagnose.
- Automatisch opnieuw proberen bij tijdelijke fouten (netwerk, HTTP 5xx/429, time-out):
  - pogingen na 1,5 s en na 4 s;
  - de tweede poging verwijdert eerst de service worker.
- Bewaking:
  - fout als er 30 s geen voortgang is;
  - fout als het opstarten in totaal langer dan 180 s duurt.
- Een klik op een menuknop vóór het menu klaar is, geeft altijd een zichtbare reactie: het laadscherm.
- Diagnosescherm zonder gamecode. Bereikbaar via:
  - `?diag` of Ctrl/Cmd+Shift+D;
  - de link in het laadscherm;
  - de foutmelding;
  - de inlogpoort.
  
  Het toont browser, functies (WebGL2, WebGPU, import maps), service worker, caches, opslag, opstartstappen en fouten.
  "Bestanden controleren" toont per kernbestand de HTTP-status en het MIME-type, met een waarschuwing bij een verkeerd type.

**Hoofdmenu en 3D-engine apart.**
- Het 3D-showroom is optioneel. Als WebGL faalt of de noodmodus aan staat, verdwijnt het showroom en werkt het menu gewoon.
- Een knopactie die een fout geeft, toont een melding in plaats van stil te falen.

**Noodmodus** (`?safe`, of via Diagnose; `?nosafe` zet hem uit):
- WebGL2 in plaats van WebGPU;
- geen showroom;
- geen service worker;
- een zichtbare banner.

**Gegevens.** De routegegevens worden bij een tijdelijke fout tot 3 keer geladen.

**Cloud Save.**
- Wordt nu binnengehaald vóór het menu klaar is (maximaal 10 s), achter het laadscherm.
- Is er een nieuwere cloudstand, dan herlaadt de pagina vóór de speler kan klikken.
- Tot nu gebeurde dat herladen soms net nadat het menu zichtbaar was, waardoor een klik verloren ging. Dit is gevonden in de
  update-test (§3).

**Cache en service worker.**
- Registratie als `sw.js?v=<versie>` met `updateViaCache: 'none'`: elke nieuwe versie krijgt een nieuwe service worker.
- De wereldpakketcache gaat van `rw-packs-v1` naar `rw-packs-v2`:
  - eerst kopiëren en controleren;
  - pas daarna de oude cache wissen, en alleen als niets ontbreekt;
  - onder een Web Lock.
- Saves, instellingen, accounts en licenties (localStorage, IndexedDB, cookies) worden niet aangeraakt.

## 3. Tests van 10.0.1

Alles draait in de ontwikkelcontainer, met Playwright-browsers op Linux:

- Chromium 158;
- WebKit 26.6 (de engine van Safari);
- Firefox 155.

Dit is **geen echte Safari op een Mac** en geen echte GPU (SwiftShader-softwarerendering). Afwijkingen van de headless
browsers:
- headless WebKit heeft geen WebGPU;
- headless Firefox heeft geen WebGL.

| Test | Resultaat |
|---|---|
| `npm test` (RC2-suite + `tests/boot101.test.mjs`) | 743/743, ook in GitHub CI (`Tests`) |
| `tests/e2e/menu101.cjs`: 9 scenario's × 3 browsers | 27/27 (`docs/tests-10.0.1/menu101_hotfix.json`) |
| RC2-symptoom ter vergelijking (WebKit, één module 404) | 12/20 knoppen zonder tekst, 0/20 met actie, geen melding (`rc2_symptoom.json`) |
| Routes starten en rijden (`tests/e2e/qa100.cjs`, 6 routes) | WebGL2 6/6, WebGPU 6/6: 0 JS-fouten, geen zwart beeld (`qa_webgl2.json`, `qa_webgpu.json`) |
| Update RC2 → 10.0.1 met `deploy/scripts/update.sh` op de testinstallatie | geslaagd (`update_rc2_naar_1001.log`) |
| Gegevens vóór en na de update: users, licenses, saves, save_versions, settings, orders, migratie | identiek: 102/102/102/967/11/40, `007_admin_alerts.sql` (`update_rc2_naar_1001_db.txt`) |
| Serverconfiguratie | `nginx.conf` en `docker-compose.yml` ongewijzigd; in `.env` alleen `RELEASE_ID=` (zoals bij elke update) |
| Terugdraaien naar RC2 en weer vooruit (`rollback.sh`) | beide geslaagd; API meldt telkens de juiste versie, gegevens intact |
| Browsers met bestaande RC2-caches, daarna dezelfde profielen op 10.0.1 (`tests/e2e/webupdate101.cjs`) | zie de tabel hieronder |

**Browsers vóór en na de update** (`webupdate_voor.json`, `webupdate_na.json`):

| Browser | Voor (RC2) | Na (10.0.1): menu, 20 knoppen echt geklikt | Saves | Cache v1→v2 | Nieuwe service worker |
|---|---|---|---|---|---|
| WebKit 26.6 | menu werkt | 20/20 reageren, alle teksten aanwezig | niets verloren | overgezet | `sw.js?v=10.0.1` |
| Firefox 155 | **start niet volledig** (WebGL-fout in het showroom) | 20/20, alle teksten aanwezig | niets verloren | overgezet | `sw.js?v=10.0.1` |
| Chromium 158 | menu werkt | 20/20, alle teksten aanwezig | niets verloren | overgezet | **geen**, zie hieronder |

- **Chromium:** de enige mislukte controle. Chromium weigert elke service worker bij het zelfondertekende testcertificaat
  (`SecurityError: An SSL certificate error occurred when fetching the script`), ook bij RC2. Dit is geen gamefout. Het
  service-worker-updatepad in Chromium is lokaal over `http://localhost` getest (menu101 s7/s8). Met een echt certificaat geldt
  deze beperking niet, maar dat is hier niet getest.
- **Cloud Save-conflict:** in elke browser verscheen één keer het venster "op een ander apparaat is een nieuwere stand
  opgeslagen". Dat is correct gedrag: drie browsers gebruiken hetzelfde testaccount. De test kiest "Deze stand houden".
- **Account en licentie:** bleven behouden: "al ingelogd" na de update, licentie Premium.
- **Testdatabase:** de apparaatactiveringen van het testaccount zijn vóór de test gewist (apparaatlimiet 3).

## 4. Niet getest

- Echte Safari (macOS of iOS).
- Echte GPU's en WebGPU in Safari.
- De productieserver: niet gewijzigd en niet bezocht.

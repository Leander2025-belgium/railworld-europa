# Hoofdmenu en opstartmotor 10.1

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
(`docs/tests-10.1/menu/rc2_symptoom.json`, `rc2_webkit_module_404.png`):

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

## 3. Tests

Alle tests draaien in de ontwikkelcontainer. Het zijn Playwright-browsers op Linux:

- Chromium 158;
- WebKit 26.6 (de engine van Safari);
- Firefox 155.

Dit is **geen echte Safari op een Mac** en geen echte GPU.

Afwijkingen van de headless browsers:
- headless WebKit heeft geen WebGPU;
- headless Firefox heeft geen WebGL.

**Regressietests (`npm test`): `tests/boot101.test.mjs`.**
- Elke menuknop heeft een statische tekst.
- Er is geen leeg `data-i18n`-element.
- Het opstartscript staat inline en bevat geen moderne syntaxis.
- De vier talen zijn compleet.
- Stappen, fouten en knopacties worden gemeld.
- Cloud Save wordt vóór "menu klaar" binnengehaald.
- De service worker is versiegebonden en de cachemigratie is veilig.

**Browsertest lokaal: `tests/e2e/menu101.cjs`.** 9 scenario's, uitgevoerd in de 3 browsers, met een echte HTTP-server met
foutinjectie:

| Scenario | Wat er gebeurt |
|---|---|
| s1 | Alle 20 knoppen: tekst aanwezig, actie gekoppeld, echt geklikt, met een zichtbare reactie |
| s2 | Taalbestand geeft HTTP 500 |
| s3 | `main.js` geeft eenmaal 503; het automatisch opnieuw proberen wordt gecontroleerd |
| s4 | Een module geeft blijvend 404: foutmelding, knoppen reageren, diagnose opent |
| s5 | Verkeerd MIME-type |
| s6 | Geen WebGL |
| s7 | Noodmodus |
| s8 | Oude cache v1 met saves wordt overgezet zonder verlies |
| s9 | Diagnose toont de HTTP-fout |

- Resultaat: 27/27 (`docs/tests-10.1/menu/menu101_lokaal.json`).
- Een zichtbaar menu telt alleen als geslaagd als elke knop een tekst heeft, een actie heeft en na een echte klik zichtbaar
  reageert. Een foutmelding van de actie telt als "geen reactie".

**Update van een webinstallatie met bestaande browsercaches: `tests/e2e/webupdate101.cjs`.**

De opstelling is de lokale Docker-testinstallatie in de container (niet de productieserver):
- nginx met licentiecontrole (`auth_request`), API en PostgreSQL;
- daarvoor een lokale HTTPS-proxy;
- inloggen met een testaccount.

Verloop:
1. Fase *voor*: RC2 openen in een blijvend browserprofiel en inloggen. Er wordt een save-merker gezet en een
   wereldpakketitem in `rw-packs-v1`.
2. De installatie wordt bijgewerkt naar 10.1.
3. Fase *na*: hetzelfde profiel opnieuw openen. Gecontroleerd wordt:
   - de nieuwe service worker is actief;
   - de cache is overgezet;
   - geen enkele save-sleutel is verloren;
   - alle 20 knoppen zijn echt geklikt.

Resultaat (`docs/tests-10.1/menu/webupdate101_voor.json`, `webupdate101_na.json`):

| Browser | Voor (RC2) | Na (10.1): menu, 20 knoppen echt geklikt | Saves | Cache v1→v2 | Nieuwe service worker |
|---|---|---|---|---|---|
| WebKit 26.6 | menu werkt | 20/20 reageren, alle teksten aanwezig | niets verloren | overgezet | `sw.js?v=10.1.0` |
| Firefox 155 | **start niet volledig** (WebGL-fout in het showroom) | 20/20, alle teksten aanwezig | niets verloren | overgezet | `sw.js?v=10.1.0` |
| Chromium 158 | menu werkt | 20/20, alle teksten aanwezig | niets verloren | overgezet | **geen**, zie hieronder |

- **Chromium:** de enige mislukte controle. Chromium weigert elke service worker bij het zelfondertekende testcertificaat
  (`SecurityError: An SSL certificate error occurred when fetching the script`), ook bij RC2. Dit is geen gamefout. Het
  service-worker-updatepad in Chromium is lokaal over `http://localhost` getest (menu101 s7/s8). Met een echt certificaat
  geldt deze beperking niet, maar dat is hier niet getest.
- **Cloud Save-conflict:** in elke browser verscheen één keer het venster "op een ander apparaat is een nieuwere stand
  opgeslagen". Dat is correct gedrag: drie browsers gebruiken hetzelfde testaccount. De test kiest "Deze stand houden"; de
  andere stand blijft als versie op de server.

Twee fouten in de testscripts zelf zijn onderweg verbeterd. De criteria zijn niet versoepeld:
- de waarschuwing "rit niet opgeslagen" bij het verlaten van een rit wordt nu bevestigd;
- het Cloud Save-conflictvenster wordt behandeld.

Account, licentie en instellingen bleven behouden: dezelfde sessie, "al ingelogd" na de update, licentie Premium.
In de testdatabase zijn de apparaatactiveringen van het testaccount tussen de runs gewist (apparaatlimiet 3).

## 4. Niet getest

- Echte Safari (macOS of iOS).
- Echte GPU's en WebGPU in Safari.
- De productieserver: niet gewijzigd en niet bezocht.

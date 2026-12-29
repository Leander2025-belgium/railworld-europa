# RailWorld Europe 10.1 — prestaties en geheugen (doelen F1.3)

**Belangrijk:** alle cijfers hieronder zijn gemeten met **softwarematige rendering (SwiftShader, headless Chromium)** in de
cloudcontainer van de ontwikkelomgeving. Dat is **geen** hardwarebenchmark. Tekenaanroepen, driehoeken en procesgeheugen (PSS)
zijn wel betrouwbaar vergelijkbaar tussen RC2 en 10.1, omdat ze niet van de GPU-snelheid afhangen. FPS en frametijd zeggen op
SwiftShader niets over echte hardware en worden daarom **niet** als prestatieresultaat gerapporteerd. Metingen op echte
hardware: zie `docs/HARDWARE-BENCH-10.1.md` (procedure + automatisch rapport `tools/bench/report101.mjs`); die zijn nog niet
uitgevoerd, omdat er in deze omgeving geen echte GPU is.

## Meetmethode
- `tests/e2e/stationload100.cjs` met `DET=1` (deterministische scène: vaste tijd, weer, verkeer en camerahoudingen), profiel `high`
  of `ultra`, renderer `webgl2` of `webgpu`. Scène: Oostende – Brugge, startstation en 30 vaste camerahoudingen.
- `tests/e2e/procmem.cjs`: PSS per procestype (renderer, GPU-proces, browser, overige) elke seconde, met tijdreeks.
  "Piek" = hoogste som over alle processen; "eind" = som na het laden en de camerarondgang.
- RC2 = draft-release `v10.0.0-rc.2` (commit f6d57fa), in een aparte werkboom met dezelfde meetscripts.
- Afwijking tussen herhaalde runs: ongeveer ±100 MB PSS en ±30 tekenaanroepen (RC2 is drie keer gemeten: 2512–2542 tekenaanroepen,
  2865–2877 MB piek).

## Resultaten

### WebGL2, profiel High
| | Tekenaanroepen | Driehoeken | PSS piek | PSS eind |
|---|---|---|---|---|
| RC2 (3 runs) | 2512–2542 | 6,05–6,16 M | 2865–2877 MB | 2819–2833 MB |
| 10.1 (2 runs, eindcode) | 2116–2126 | 5,73–5,75 M | 2621–2721 MB | 2427–2431 MB |
| Verschil | **−16 %** | −6 % | **−5 tot −9 %** | **−14 %** |

### WebGPU, profiel High
| | Tekenaanroepen | Driehoeken | PSS piek | PSS eind |
|---|---|---|---|---|
| RC2 | 1352 | 3,40 M | 2934 MB | 2934 MB |
| 10.1 | 1196 | 3,02 M | 2616 MB | 2545 MB |
| Verschil | **−11,5 %** | −11 % | **−10,8 %** | **−13 %** |

### WebGL2, profiel Ultra
| | Tekenaanroepen | Driehoeken | PSS piek | PSS eind |
|---|---|---|---|---|
| RC2 | 5861 | 14,9 M | 4589 MB | 4460 MB |
| 10.1 | 2461–2498 | 7,0 M | 4064–4389 MB | 3654–4175 MB |
| Verschil | **−58 %** | −53 % | **−4 tot −11 %** | −6 tot −18 % |

(De eerste 10.1-ultrameting was vóór het vrijgeven van CPU-kopieën; de tweede met de eindcode.)

## Doelen F1.3 — eerlijk overzicht
| Doel | Resultaat | Gehaald? |
|---|---|---|
| ≥ 15 % minder renderbelasting | WebGL2 High −16 % tekenaanroepen, Ultra −58 %; WebGPU High −11,5 % | **Gedeeltelijk**: WebGL2 ja, WebGPU nee (−11,5 %) |
| ≥ 15 % minder piekgeheugen | −5 tot −11 % piek; eindgeheugen −13 tot −14 % (High) | **Nee** |
| < 5 % heapgroei over 4 uur | WebGL2 −3,3 %, WebGPU +1,5 % (mediaan eerste → laatste uur, 240 min, 0 fouten) | **Ja**, beide renderers (SwiftShader) |
| Automatische kwaliteit op basis van frametijd | `src/core/autoQuality.js` (resolutie eerst, daarna kwaliteitstrap, met hysterese), getest in `tests/stability101.test.mjs` | Ja (logica); niet gevalideerd op echte hardware |

### Waarom het piekgeheugen het doel niet haalt
De piek valt tijdens het eerste laden (ongeveer 11–24 s na de start), niet tijdens het rijden. Op dat moment staan nog niet
geüploade geometrie en tijdelijke buffers tegelijk in het geheugen (JS-heap ~340 MB, ArrayBuffers ~550 MB, rendererproces
~1,6–1,7 GB). Na de upload geeft 10.1 de CPU-kopieën vrij (statische geometrie, KTX2-mipmaps), wat het **eind**geheugen met 14 %
verlaagt, maar de piek ligt vóór die upload. Een lagere piek vraagt om geometrie meteen bij het aanmaken naar de GPU te sturen;
three.js r187 heeft daar geen publieke API voor. Een eigen uploadpad omzeilt de renderer-interne buffercache en zou de
stabiliteit in beide renderers kunnen breken. Dat is in 10.1 bewust niet gedaan.

## Wat er in 10.1 veranderd is
- **Schaduwproxy's** (`src/rendering/shadowProxy.js`): stad, station, spoor en landschap werpen schaduw met vereenvoudigde
  blokken in plaats van de volledige geometrie. Dat geeft minder tekenaanroepen in de schaduwpass: `rt2048` 501 → 230–297.
- **Stationsborden in de batch**: minder losse meshes.
- **CPU-kopieën vrijgeven na upload** (`src/rendering/gpuOnly.js`): statische geometrie van landschap, spoor en OSM-objecten, plus
  KTX2-mipmaps van gescande texturen. Stationsgeometrie houdt haar CPU-kopie, omdat de camera er botsingsstralen op werpt.
  Rendererproces in rust: ~1150–1300 MB, tegen ~1480 MB ervoor.
- **Compacte normalen** (Int8, genormaliseerd) voor statische batches.
- **GTAO** hergebruikt de dieptebuffer.
- Textuurgeheugen (meting `mp`): 306 → 229 texturen, 173 → 122 MB.

## Visuele controle
Vergelijkingsbeelden RC2 ↔ 10.1 met identieke scènes (`tests/e2e/compare98.cjs`):
- WebGPU: ≤ 1,2 % pixelverschil.
- WebGL2: kopbeeld 0,07 %, drone 0,85 %, luchtbeeld 0,16 %.

Een eerdere luchtopname toonde ~7 % verschil (ontbrekende stadsgebouwen). De oorzaak was het tijdstip van het streamen onder
CPU-belasting: de meting liep tegelijk met een andere browser. Zonder gelijktijdige belasting is het verschil 0,16 % en staan
de gebouwen er.

## Vieruurstest
`tests/e2e/soak4h_rc2.cjs`, één run per renderer. De RC2-criteria (1.10) zijn ongewijzigd. Het 10.1-doel "heapgroei < 5 %" wordt
apart gerapporteerd (`res.target101`). Ritten Paris – Lyon – Montpellier met autopiloot en tijdversnelling ×8.

**WebGL2** (code 79b9746, ritgegevens: `docs/tests-10.1/soak/soak4h_webgl2.jsonl`)
- 239 minuutmetingen en 2 starts. De run is bij minuut 242 afgebroken door een herstart van de testcontainer, net voor het
  wegschrijven van de samenvatting. De samenvatting is daarna met dezelfde formules uit het script berekend uit de metingen.
- JS-heap: mediaan eerste uur 385 MB, laatste uur 379 MB (−1,6 %), maximum 776 MB.
- Geometrieën 1624 → 1610, texturen 271 → 268.
- RC2-criteria (≤ +10 %) geslaagd. 10.1-doel (< 5 % heapgroei) gehaald.
- **Niet bewezen:** "geen JS-fouten". De foutenlijst stond alleen in het geheugen van het afgebroken proces.

**WebGPU: eerste run ongeldig** (`docs/tests-10.1/soak/soak4h_webgpu_canvas_ongeldig.jsonl`)
- Het script startte WebGPU zonder `?gpuOffscreen`. In headless SwiftShader tekent WebGPU dan niets op het canvas:
  - 140 minuten lang 0 draw calls;
  - de wereldgeometrie werd nooit geüpload (203 geometrieën tegenover ±1000–1450 bij echte rendering);
  - 21 tegenover 70–127 pipelines.
- Vanaf start 7 liep de heap op tot 2–4 GB. Een eerdere run (andere code) crashte op dezelfde manier na 152 minuten.
- Controle met een aparte meting (zelfde rit, offscreen, elke 8 minuten een herstart): over de eerste 20 minuten en 2 herstarts
  bleef de heap tussen 430 en 570 MB, bij 900–1700 draw calls.
- Het script gebruikt voor WebGPU nu `?gpuOffscreen`, zoals qa100 en alle andere WebGPU-tests. De criteria zijn ongewijzigd.
- De vieruurstest is daarna voor beide renderers opnieuw gedaan: zie "Eindmeting" hieronder.
- Of de heapgroei in canvasmodus ook op een echte GPU optreedt, is niet te bepalen zonder echte hardware.

### Eindmeting (beide renderers tegelijk, 240 minuten, 28–29 december 2026)
Code de9b74f (10.1 met alle geheugen- en renderwijzigingen; de latere commits wijzigen interieurs, het lopen door de trein en
reisdata, niet het streamen of renderen van de wereld). Paris – Lyon – Montpellier, autopiloot, herstart na elke rit. Ruwe
metingen per minuut: `docs/tests-10.1/soak/soak4h_{webgl2,webgpu}_eind.jsonl`; samenvatting van het script (`*_eind.json`) en
van `tools/soak/eval.mjs` (`*_eind_eval.json`).

| | WebGL2 | WebGPU (`?gpuOffscreen`) |
|---|---|---|
| Duur, metingen | 240 min, 240 | 240 min, 240 |
| Ritten (starts) | 2 | 9 |
| JS-heap mediaan eerste → laatste uur | 392 → 379 MB (**−3,3 %**) | 616 → 625 MB (**+1,5 %**) |
| JS-heap maximum | 472 MB | 846 MB |
| Geometrieën max eerste → laatste uur | 1619 → 1582 | 2071 → 2024 |
| Texturen max eerste → laatste uur | 271 → 267 | 384 → 374 |
| Oude werelden in het geheugen | 0 bij alle metingen | 0 bij alle metingen |
| JavaScript-fouten | 0 | 0 |
| RC2-criteria (≤ +10 %, volledige duur, geen fouten) | geslaagd | geslaagd |
| 10.1-doel heapgroei < 5 % | gehaald | gehaald |

(`eval.mjs` rekent het laatste uur als de laatste 60 metingen en geeft voor WebGPU 616 → 606 MB, −1,6 %; het script zelf +1,5 %.)

**Plaats op de route telt.** Geometrieën en texturen pieken telkens bij Lyon Part-Dieu (430 km, grote stad) en dalen na een
herstart. WebGL2 rijdt onder SwiftShader veel trager dan WebGPU (2 tegenover 9 ritten), waardoor "eerste uur" en "laatste uur"
op een andere plek op de route kunnen liggen. Daarom is er een aanvullende vergelijking op dezelfde routepositie (± 2 km) tegenover
de eerste rit (`tools/soak/posmatch.mjs`, `*_eind_posmatch.json`; vervangt de criteria niet):
- WebGL2, rit 2: heap +2,4 %, geometrieën −1,3 %, texturen −1,3 %.
- WebGPU, ritten 2–9: heap −6,2 tot +3,9 %, geometrieën −2,9 tot +4,6 %, texturen −4,4 tot +8,6 %, zonder stijgende lijn
  over de ritten.

Geen lek gevonden. Dit is softwarerendering in een container: het zegt niets over FPS of VRAM op echte hardware.


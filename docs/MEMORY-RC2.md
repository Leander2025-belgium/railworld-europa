# Memory Engine 2.0 (10.0.0-rc.2)

## Eindmeting op de definitieve code (commit 2518505, 27 december 2026)

Zelfde scenario als hieronder (`seamcross100`, reisplan Oostende → Liège-Guillemins (218 km), grens Brussel-Zuid). JS-heap in MB, SwiftShader, geen hardware.

| Renderer | Versie | Na laden | Piek | Gemiddeld | Einde |
|---|---|---|---|---|---|
| WebGL2 | RC1 | 1319 | 2338 | 1143 | 1036 |
| WebGL2 | RC2 eind | 542 | **1256** (−46 %) | **699** (−39 %) | 654 |
| WebGPU | RC1 | 1417 | 2774 | 1496 | 1182 |
| WebGPU | RC2 eind | 440 | **1679** (−39 %) | **913** (−39 %) | 790 |

**Vieruurstest (WebGL2, Paris–Montpellier, 240 minuten echte tijd):** JS-heap mediaan eerste uur 465 MB, laatste uur 501 MB (+7,7 %;
grens +10 %), maximum 655 MB. GPU-bronnen: geometrieën max 1699 (eerste uur) → 1653 (laatste uur), texturen 290 → 289. 0 oude
werelden in het geheugen (`oldAlive` = 0 bij alle 240 metingen), 0 fouten. Een lichte heapstijging blijft: binnen de grens, maar niet nul;
zie de lijst voor 10.1.

**Nieuwe rit in dezelfde pagina (`restart_rc2`, 4 ritten):** vorige Game telkens vrijgegeven, geen extra resize-luisteraars, heap na
rit 2/3/4: 535/547/560 MB (+4,7 %, grens +10 %).

**Per route (`qa100`, 180 routes, 20 s na het laden):** WebGL2 mediaan 252 MB, max 578 MB; WebGPU mediaan 327 MB, max 747 MB.

GPU-geheugen in bytes kan een browser niet geven; alleen aantallen geometrieën en texturen. Procesgeheugen alleen in de desktopapp.
Ruwe data: `docs/tests-rc2/eind/`.

## Gemeten: RC1 → RC2 (JS-heap, `tests/e2e/seamcross100.cjs`)

Zelfde scenario voor beide versies: reisplan Oostende → Liège-Guillemins (218 km; correctie 29-12-2026, eerder stond hier ten onrechte Oostende–Frankfurt), vrije camera met 300 km/h speltijd over de grens Brussel-Zuid, profiel medium.
Waarden in MB, gemeten met `performance.memory` (Chromium) na het laden en tijdens de rit. SwiftShader, geen hardware.

| Renderer | Versie | Na laden | Piek | Gemiddeld | Einde |
|---|---|---|---|---|---|
| WebGL2 | RC1 | 1319 | 2338 | 1143 | 1036 |
| WebGL2 | RC2 | 547 | 1329 | 705 | 672 |
| WebGPU | RC1 | 1417 | 2774 | 1496 | 1182 |
| WebGPU | RC2 | 485 | 1809 | 984 | 931 |

Verschil: **WebGL2 piek −43 %, gemiddeld −38 %; WebGPU piek −35 %, gemiddeld −34 %**. Het doel (piek −30 %, gemiddeld −20 %) is in
beide renderers gehaald. Alle vier de runs slaagden voor de overige seamcross-controles. Ruwe data: `docs/tests-rc2/seamcross100_*.json`.

## Profielen (Instellingen → Geheugen)

| Profiel | Steden slapen vanaf | Wakker binnen | Hoogtecache (cellen) | JS-heapbudget |
|---|---|---|---|---|
| 4 GB | 3,5 km | 2,5 km | 150 000 | 700 MB |
| 8 GB | 5 km | 3,5 km | 250 000 | 1200 MB |
| 16 GB | 8 km | 5,5 km | 400 000 | 2000 MB |
| 32 GB | 15 km | 11 km | 600 000 | 3000 MB |
| 64 GB | nooit | — | 600 000 | 3500 MB |
| Automatisch | kiest op basis van het systeemgeheugen (desktopapp: echt totaal; browser: `navigator.deviceMemory`, door browsers afgerond en begrensd op 8) | | | |

Boven het budget verhoogt de geheugenbewaking de druk (0..2): steden vroeger in slaap, caches kleiner, en bij niveau 2 een
kwaliteitstrap lager. Elke ingreep wordt in de diagnose gelogd.

## Diagnose: drie soorten geheugen apart

| Soort | Bron | Wat wel / niet |
|---|---|---|
| JavaScript-heap | `performance.memory` | MB gebruikt/totaal/limiet; niet in Firefox/Safari (dan "—") |
| GPU | `renderer.info` (three.js) | **aantallen** geometrieën en texturen; geen bytes (geen browser geeft GPU-geheugen in bytes) |
| Proces | Electron `app.getAppMetrics()` | **alleen in de desktopapp**: MB per procestype (Browser, Tab, GPU, Utility); in de browser "—" |

Niets wordt geschat of verzonnen: wat niet meetbaar is, blijft leeg. Test: `tests/memproc_rc2.test.mjs`.

## Geheugenlek bij een nieuwe rit zonder herladen (gevonden en opgelost in RC2)

**Gevonden door de duurtest.** In de tweede poging van de 4-uurstest begon de rit na het einde opnieuw in dezelfde pagina (minuut 149).
De JS-heap sprong daarbij van ±575 naar ±1000 MB en zakte niet meer terug. Hetzelfde gebeurt in het spel bij elke nieuwe rit
zonder herladen: overstap of keren aan het eindstation, een job starten vanuit de RailPhone, of een save laden.

**Gemeten** (`leakprobe`, Oostende–Brussel, heap na garbage collection, SwiftShader):

| | menu | rit 1 | rit 2 | rit 3 | rit 4 | rit 5 |
|---|---|---|---|---|---|---|
| vóór de fix (met `dispose()`) | 25 | 426 | 749 | 992 | — | — |
| vóór de fix (zonder `dispose()`) | 24 | 432 | 745 | 997 | — | — |
| na de fix (met `dispose()`) | 33 | 458 | 530 | 541 | 552 | 540 |
| na de fix (zonder `dispose()`, zoals de RailPhone-job) | 24 | 419 | 526 | 539 | 540 | — |

Rit 2 ligt hoger dan rit 1 door caches die één keer opwarmen (modellen, texturen, gedeelde geometrie); daarna blijft de heap vlak.

**Oorzaken** (gevonden met heap-snapshots en het retainerpad naar het oude `Game`-object, één voor één opgelost en opnieuw gemeten):

1. twee `resize`-luisteraars per rit (renderer en HUD-panelen) bleven op `window` hangen;
2. de geheugenbewaking (`MemoryGuard`, sinds 9.8) hield via een closure de eerste rit vast;
3. abonnementen op de globale event-bus (`traffic…`) in reizigers- en treinreizigerslogica werden nooit opgezegd;
4. de functierij van de toetsbalk bewaarde de callback van de eerste rit;
5. de globale lijst van de floating origin (`anchored`) hield **alle** verankerde objecten van elke vorige wereld vast: de grootste
   post (±380 MB ArrayBuffers in de snapshot);
6. bovendien ruimde `App.start` een nog lopende rit niet op (RailPhone-job).

Daarna is het oude `Game`-object na garbage collection weg (WeakRef leeg) en zijn er geen extra luisteraars meer. Tests:
`tests/restart_rc2.test.mjs` (in `npm test`) en `tests/e2e/restart_rc2.cjs` (4 ritten in één pagina: oude ritten vrij, geen extra
luisteraars, heap na rit N ≤ 1,10 × rit 2, geen fouten). Resultaat: **geslaagd**, heap 416 / 529 / 541 / 538 MB
(`docs/tests-rc2/restart_rc2.json`). Het lek bestond al in RC1 en 9.8 (zelfde code), het is dus geen RC2-regressie.

## Duurtest 4 uur (`tests/e2e/soak4h_rc2.cjs`)

Echte rit in echte tijd: TGV Duplex Paris – Lyon – Montpellier, autopiloot, verkeer aan, profiel medium, tijdversnelling ×8 (na de
eindbestemming begint de rit opnieuw). Elke minuut, na garbage collection: JS-heap, geometrieën, texturen, draw calls, chunks.
Criteria: mediaan van het laatste uur ≤ 1,10 × mediaan van het eerste uur (minuut 10–60), geometrieën en texturen idem, volle duur,
geen JS-fouten. Resultaat: zie `docs/tests-rc2/soak4h_webgl2.json` en `docs/TESTS-RC2.md`.

| Poging | Code | Resultaat |
|---|---|---|
| 1 | vóór de lekfix | gestopt na 31 min: de testcontainer herstartte (niet de game). Tot dan heap 478–548 MB, geen fouten |
| 2 | vóór de lekfix | **niet geslaagd**: heap mediaan eerste uur 466 MB, laatste uur 895 MB (max 1068 MB) door het lek hierboven bij de herstart op minuut 149; geometrieën (1692 → 1514) en texturen (290 → 287) groeiden **niet**; 0 JS-fouten. Ruwe data: `docs/tests-rc2/soak4h_webgl2_poging2_lek.json(l)` |
| 3 | met de lekfix (63c39f5) | zie hieronder |

Waarneming poging 2: de TGV stond van minuut 142 tot 147 stil op km 430,4 (Lyon Part-Dieu) waardoor de test na 5 minuten stilstand
een herstart deed. Of dat een normale halteertijd was of een vastloper, is in poging 2 niet vastgelegd; poging 3 logt daarom per minuut
ook toestand, resterende halteertijd, halte en speeltijd.

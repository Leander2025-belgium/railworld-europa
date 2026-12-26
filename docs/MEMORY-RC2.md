# Memory Engine 2.0 (10.0.0-rc.2)

## Gemeten: RC1 → RC2 (JS-heap, `tests/e2e/seamcross100.cjs`)

Zelfde scenario voor beide versies: Oostende–Frankfurt, vrije camera met 300 km/h speltijd over de grens Brussel-Zuid, profiel medium.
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

## Duurtest 4 uur (`tests/e2e/soak4h_rc2.cjs`)

Echte rit in echte tijd: TGV Duplex Paris – Lyon – Montpellier, autopiloot, verkeer aan, profiel medium, tijdversnelling ×8 (na de
eindbestemming begint de rit opnieuw). Elke minuut, na garbage collection: JS-heap, geometrieën, texturen, draw calls, chunks.
Criteria: mediaan van het laatste uur ≤ 1,10 × mediaan van het eerste uur (minuut 10–60), geometrieën en texturen idem, volle duur,
geen JS-fouten. Resultaat: zie `docs/tests-rc2/soak4h_webgl2.json` en `docs/TESTS-RC2.md`.

Opmerking: een eerste poging stopte na 31 minuten doordat de testcontainer herstartte (niet door de game). Tot dan: heap 478–548 MB,
gemeten topsnelheid 284 km/h, geen fouten. De test is daarna volledig opnieuw gestart.

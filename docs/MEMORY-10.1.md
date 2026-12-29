# RailWorld Europe 10.1 — geheugen

Alle metingen zijn gedaan in de cloudcontainer van de ontwikkelomgeving: Chromium met **SwiftShader (softwarerendering)**. Er is geen
echte GPU gebruikt; dit is geen hardwarebenchmark. Er zijn drie soorten metingen:
- de JavaScript-heap (`performance.memory`, alleen Chromium);
- het aantal GPU-bronnen (geometrieën, texturen);
- het procesgeheugen (PSS, alleen in `docs/PERFORMANCE-10.1.md`).

Een browser geeft geen GPU-geheugen in bytes.

Vergelijkingsbasis: **10.0.2** (in productie). De weergave- en geheugencode van 10.0.2 is die van 10.0.0-rc.2. Ten opzichte van RC2
wijzigden in 10.0.2 alleen `backend.js` (3 regels) en `packs.js`. De RC2-eindmetingen (`docs/MEMORY-RC2.md`) gelden daarom als
10.0.2-referentie, behalve waar hieronder een nieuwe A/B-meting op de 10.0.2-code staat.

## Samenvatting

| Meting | 10.0.2 (RC2-code) | 10.1 | Verschil | Bron |
|---|---|---|---|---|
| Vieruurstest WebGL2: heap mediaan eerste → laatste uur | 465 → 501 MB (+7,7 %) | 392 → 379 MB (−3,3 %) | geen groei meer; niveau −16 tot −24 % | `docs/tests-rc2/eind/soak4h_webgl2_eind.json`, `docs/tests-10.1/soak/soak4h_webgl2_eind.json` |
| Vieruurstest WebGL2: heap maximum | 655 MB | 472 MB | −28 % | idem |
| Vieruurstest WebGPU | niet gemeten in RC2 (alleen WebGL2) | 616 → 625 MB (+1,5 %), max 846 MB | — | `docs/tests-10.1/soak/soak4h_webgpu_eind.json` |
| Nieuwe rit in dezelfde pagina (4 ritten, na GC, WebGL2) | 474 / 535 / 547 / 560 MB | 328 / 347 / 374 / 355 MB | −31 tot −37 % | `docs/tests-rc2/eind/restart_eind.json`, `docs/tests-10.1/eind/restart_webgl2.json` |
| Nieuwe rit, WebGPU (4 ritten, na GC) | niet gemeten | 454 / 447 / 450 / 450 MB | stabiel | `docs/tests-10.1/eind/restart_webgpu.json` |
| Seamless-overgang (`seamcross100`) | zie A/B hieronder | zie A/B hieronder | — | `docs/tests-10.1/memab/` |

**Doelen uit de opdracht:**
- **< 5 % heapgroei over 4 uur:** gehaald in beide renderers (WebGL2 −3,3 %, WebGPU +1,5 %).
- **Geen lekken:**
  - 0 oude werelden in het geheugen bij alle metingen van beide vieruurstests;
  - geometrieën en texturen aan het einde lager dan aan het begin;
  - bij `restart` werd de vorige Game telkens vrijgegeven, zonder extra luisteraars.

  Dat bewijst dat er geen lek is in deze scenario's, niet in elk scenario.
- **≥ 15 % minder piekgeheugen:**
  - procesgeheugen (PSS, `PERFORMANCE-10.1`): **niet** gehaald (−5 tot −11 %);
  - JS-heap: zie de A/B-meting.

## Langere rit met routewissel (`mem971`, eindvalidatie)

Code 7bd9c92 (eindvalidatie), Köln–Frankfurt met wissel van traject. Controles: overdracht vrijgegeven, traject gewisseld, geometrie,
texturen en heap stabiel, geen fouten. Alle controles geslaagd.

| Renderer | Duur | Oppervlak | Heap voor → na | Geometrieën | Texturen |
|---|---|---|---|---|---|
| WebGL2 | 12 min | 48,3 km² | 171 → 391 MB | 753 → 639 | 121 → 103 |
| WebGPU | 6 min | 33,6 km² | 263 → 469 MB | 545 → 507 | 123 → 96 |

"Voor" is direct na het laden, "na" is na het rijden met de wereld rondom geladen. De stijging is de geladen omgeving. Het aantal
GPU-bronnen daalt na de wissel: de vorige omgeving wordt vrijgegeven.

## Seamless-overgang: A/B 10.0.2 tegen 10.1 (`seamcross100`)

[MEMAB]

## Wat niet gemeten kon worden
- GPU-geheugen in bytes (geen browser-API).
- Echte GPU's (geen hardware in de ontwikkelomgeving). Met de procedure in `docs/HARDWARE-TEST-10.1.md` kan dit op echte toestellen
  gemeten worden.
- Firefox en Safari geven geen JS-heap; de geheugentests draaien daarom in Chromium.

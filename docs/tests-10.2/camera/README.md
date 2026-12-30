# 10.2 Camera Engine – alle camerastandpunten (SwiftShader, geen hardwareclaim)

Script: `tests/e2e/freeze102.cjs` met `PHASES=cams`, nu per rol alle standpunten uit `src/main.js` (machinist: 9, reiziger: 10)
en per standpunt p50/p95/max van *wissel → volgend beeld* en het aantal nieuw aangemaakte pijplijnen (WebGPU).
Oostende–Brussel, NMBS M7, profiel Low, 180–200 wissels (60 % één per beeld, 20 % elke 16 ms, 20 % salvo's van 5).

| | 10.1 | 10.2 tussenstand | **10.2 nu** |
|---|---|---|---|
| WebGPU machinist, max | 832 ms | 274 ms | **82 ms** (`cams_webgpu_driver.json`) |
| WebGPU machinist, p95 | 29 ms | 68 ms | **52 ms** |
| WebGPU reiziger, max | – | – | **246 ms**; derde persoon 42 ms (`cams_webgpu_passenger.json`) |
| WebGL2 machinist, max / p95 | 1589 ms / – | 1649 / 1285 ms | 1420 / 1229 ms (`cams_webgl2_driver.json`) |

## Wat veranderd is

1. **Voorverwarmen na het eerste beeld** (`src/gameplay/game.js`). Gelijktijdig met het eerste beeld kostte het onder WebGPU
   11–15 s extra laadtijd (zie `docs/tests-10.2/load/RESULTS.md`); daarna loopt het op de achtergrond tijdens de eerste seconden rit.
2. **Derdepersoonsavatar vooraf** (verborgen) voor rollen die kunnen lopen: de eerste wissel naar derde persoon maakte onder
   WebGPU 20 nieuwe pijplijnen (346 ms); nu 0 (42 ms).
3. Vaste lichtpool (zie `docs/tests-10.2/freeze/README.md`): geen hercompilatie bij het verbergen van de cabinelichten.

## WebGL2 onder SwiftShader

Er worden bij de wissels **geen** nieuwe shaderprogramma's gemaakt (`newPipelines` 0, programma-aantal constant). Eén beeld duurt
hier mediaan 283 ms (softwarerendering); *wissel → beeld* is daardoor 2 beelden (p50 570 ms) en de uitschieters 4–5 beelden.
Dat is de rendersnelheid van de CPU, geen hapering van de camerawissel. Op een echte GPU hoort dit in de buurt van 1–2 beeldtijden te
liggen; **niet gemeten** – gebruik de benchmark (die meet 'camerawissels' per standpunt) op het echte toestel.

## Lichtpool goedkoper?

De pool houdt per type maximaal 6 punt- en 6 spotlichten (alleen zoveel als ooit tegelijk zichtbaar waren). Elk poollicht wordt
in de shader berekend, ook met intensiteit 0. Een kleinere pool (of lichten weghalen buiten de cabine) verandert het aantal of de ids
van de lichten en veroorzaakt precies de hercompilatie die de pool voorkomt (gemeten in 10.2-tussenstand: 2,5–3,2 s). Er is daarom
gekozen voor het behoud van de pool; de kosten zijn beperkt tot het werkelijk bereikte maximum per rit.

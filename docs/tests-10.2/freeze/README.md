# 10.2 Freeze Prevention — metingen (SwiftShader, geen hardwareclaim)

Zelfde machine, zelfde scripts (`tests/e2e/freeze102.cjs`, `tests/e2e/camprobe102.cjs`), WebGL2, profiel Low, Oostende–Brussel NMBS M7.

## Gevonden en opgelost

1. **Eerste camerawissel cabine → buiten: 3–4 s hapering** (10.1: 3589 ms, waarvan 3173 ms in `render`).
   Oorzaak (gemeten met de programmasleutels van three.js): bij het verbergen van de cabine vallen 3 puntlichten en 1 spotlicht
   weg → de shader van élk belicht materiaal (35 programma's) wordt opnieuw gecompileerd. Oplossing: `src/rendering/stableLights.js`
   houdt het aantal lichten per type constant met onzichtbare plaatsvervangers (intensiteit 0). Na de fix: 1034 ms (render 607 ms),
   nog 3 nieuwe programma's (materiaalvarianten die alleen buiten bestaan). Zie `camprobe_voor_stabiele_lichten.json` en `camprobe_na_stabiele_lichten.json`.
2. **Objecten buiten het beeld van de startcamera** werden pas bij de eerste wissel naar de GPU gestuurd (10.1: geometrieën 672 → 1780
   tijdens de wissels). `prewarmAll` rendert onder het laadscherm alles één keer in een klein onzichtbaar beeld: start nu met ~1730 geometrieën op de GPU.
3. **WebGL-contextverlies gaf in 10.1 een onvolledige wereld** (gebouwen, perron, ballast en AA weg; zie de twee 10.1-schermafbeeldingen).
   10.2 herbouwt de rit vanuit een momentopname op een nieuwe canvas (tijd en positie blijven): `10.2_webgl2_na_contextverlies_herbouwd.png`.
   WebGPU-apparaatverlies: idem, met WebGL2.
4. **Waakhond** (`src/core/watchdog.js`): haperingen met de laatste speleractie, lus herstarten bij een blokkade, rit herstellen als er 20 s geen beeld komt.

## 500 camerawissels (+ RailPhone, cabine verlaten, profielen, verbergen, draaien, offline, contextverlies)
`freeze_10.1_webgl2.json` en `freeze_10.2-tussenstand1_webgl2.json` (vóór fix 1): in beide versies geen crash, geen blokkade, geen paginafouten.
De definitieve 10.2-meting (beide renderers) volgt in de eindvalidatie.

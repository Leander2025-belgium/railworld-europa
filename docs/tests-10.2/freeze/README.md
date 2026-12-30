# 10.2 Freeze Prevention — metingen (SwiftShader, geen hardwareclaim)

Zelfde machine, zelfde scripts (`tests/e2e/freeze102.cjs`, `tests/e2e/camprobe102.cjs`), WebGL2, profiel Low, Oostende–Brussel NMBS M7.

## Gevonden en opgelost

1. **Eerste camerawissel cabine → buiten: 3–4 s hapering** (10.1: 3589 ms, waarvan 3173 ms in `render`).
   Oorzaak (gemeten met de programmasleutels van three.js): bij het verbergen van de cabine vallen 3 puntlichten en 1 spotlicht
   weg → de shader van élk belicht materiaal (35 programma's) wordt opnieuw gecompileerd. Oplossing: `src/rendering/stableLights.js`
   houdt het aantal lichten per type constant met onzichtbare plaatsvervangers (intensiteit 0). Na de fix: 1034 ms (render 607 ms),
   nog 3 nieuwe programma's (materiaalvarianten die alleen buiten bestaan). Zie `camprobe_voor_stabiele_lichten.json` en `camprobe_na_stabiele_lichten.json`.
2. **Objecten buiten het beeld van de startcamera** werden pas bij de eerste wissel naar de GPU gestuurd (10.1: geometrieën 672 → 1780
   tijdens de wissels). Eerste aanpak (alles één keer onzichtbaar renderen) kostte te veel geheugen (+94 % geometrieën onder WebGPU) en is
   vervangen: `prewarmAll` compileert onder het laadscherm alle shaders zonder de wereld te wijzigen – WebGL2 via `compile()` van de
   echte scène, WebGPU via één vervanger met mini-geometrie (3 hoekpunten) per shadercombinatie – en laadt alleen texturen binnen
   400 m in tijdsblokjes. Geometrie gaat pas bij het eerste echte beeld naar de GPU.
3. **WebGL-contextverlies gaf in 10.1 een onvolledige wereld** (gebouwen, perron, ballast en AA weg; zie de twee 10.1-schermafbeeldingen).
   10.2 herbouwt de rit vanuit een momentopname op een nieuwe canvas (tijd en positie blijven): `10.2_webgl2_na_contextverlies_herbouwd.png`.
   WebGPU-apparaatverlies: idem, met WebGL2.
4. **Waakhond** (`src/core/watchdog.js`): haperingen met de laatste speleractie, lus herstarten bij een blokkade, rit herstellen als er 20 s geen beeld komt.

5. **WebGPU: haperingen van 2,5–3,2 s bij camerawissels, ondanks stabiele lichttelling** (eerste 10.2-tussenstand; 10.1: max 0,7–0,8 s).
   Oorzaak (gemeten met `tests/e2e/keyprobe102.cjs`): three.js r187 bouwt onder WebGPU de lichtsleutel van elk materiaal uit de
   **ids** van de zichtbare lichten (`LightsNode.customCacheKey`), niet uit het aantal per type zoals WebGL. De plaatsvervangers uit
   punt 1 hadden andere ids dan de cabinelichten → 86 nieuwe node-toestanden en 51–54 nieuwe pijplijnen bij de eerste wissels
   (`sleutels_voor_lichtpool.json`, `cams_10.2_webgpu_voor_lichtpool.json`).
   Oplossing: vaste lichtpool (`stableLights.js`): de renderer ziet altijd dezelfde lichtobjecten; die nemen elk beeld wereldpositie,
   kleur, intensiteit, bereik en spotinstellingen over van de echte lichten (die op een laag staan die geen camera ziet).
   Na de fix: 0 nieuwe node-toestanden bij wissels (`sleutels_na_lichtpool.json`). Beeld onveranderd: nachtelijke cabine met
   cabinelamp aan, gemiddeld pixelverschil 0,78 (WebGL2, lopende klok/displays) en 0,09 (WebGPU)
   (`nacht_cabinelamp_*_boven_voor_onder_na_lichtpool.jpg`).
6. **WebGPU-apparaatverlies werd in de test nooit echt nagebootst**: three.js negeert `device.lost` met reden `destroyed` (de app
   vernietigde het zelf). De test roept nu na `device.destroy()` de verliesafhandeling aan zoals three dat bij een echt verlies
   (reden `unknown`) doet. 10.1: geen herstel (`recovered: null`, kapot apparaat blijft in gebruik); 10.2: rit herbouwd, loopt verder
   (`10.2_webgpu_apparaatverlies_boven_voor_onder_na_herbouw.png`, opname via `renderer.capture()`).

## 500 camerawissels + alle fasen (Oostende–Brussel, M7, profiel Low, SwiftShader)

| | 10.1 WebGPU | 10.2 WebGPU | 10.2 WebGL2 |
|---|---|---|---|
| wissel → beeld, max | 832 ms (eerdere runs 702, 744) | **274 ms** | 1649 ms (10.1: 1589) |
| wissel → beeld, p95 | 29 ms | 68 ms | 1285 ms |
| profiel wisselen, max beeld | 2545 ms | 2296 ms | 5470 ms (10.1: 5789) |
| RailPhone, cabine verlaten, draaien, offline | max 78–265 ms | max 79–149 ms | max 1320–1354 ms |
| apparaat-/contextverlies | geen herstel | herbouwd, loopt | herbouwd, loopt |
| paginafouten | 0 | 0 | 0 |

- WebGL2 onder SwiftShader draait op ~3 beelden/s (mediaan ~300 ms per beeld): absolute tijden zeggen daar weinig.
- p95 per wissel onder WebGPU is hoger dan 10.1 (68 vs 29 ms): de lichtpool blijft ook in buitenbeelden actief (lichten met
  intensiteit 0 worden nog berekend), wat onder SwiftShader (CPU) relatief veel kost. Bewuste ruil tegen haperingen van seconden.
- 'verborgen tabblad' telt 9–10 'haperingen' in beide versies: dat is de bedoelde pauze (er wordt niets getekend terwijl het
  tabblad 1,5 s verborgen is) en geen bevriezing; de drempel (4× mediaan) ligt bij 10.2 lager omdat de beelden sneller zijn.
- Bestanden: `freeze_10.1_webgpu.json`, `freeze_10.2_webgpu.json`, `freeze_10.2_webgl2.json` (10.1 WebGL2: `freeze_10.1_webgl2.json`).

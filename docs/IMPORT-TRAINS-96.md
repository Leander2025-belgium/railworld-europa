# Treinmodellen importeren (9.6): Blender, GLB, glTF en OBJ

Met `tools/assets/import_train.mjs` neem je een extern of zelfgemaakt treinmodel op als speelbaar rijtuigmodel. Het resultaat heeft dezelfde vorm als de eigen modellen: LOD0, LOD1 en LOD2 plus de metadata. `src/trains/glbTrains.js` laadt het daarom zonder codewijziging. PBR-kaarten (albedo, normal en metallic-roughness) blijven behouden.

## Eenmalig

```bash
cd tools/assets && npm install
```

## Vanuit Blender

1. Modelleer één rijtuig per bestand, met de lengte langs de rijrichting.
2. Geef ruiten een materiaal met `glass`, `glas`, `window` of `ruit` in de naam. Zo krijgen ze het spelglas: verlichting 's nachts en doorkijk naar het interieur.
3. Exporteer naar **glTF 2.0 (.glb)** met "+Y Up" ingeschakeld (standaard), of naar **OBJ** met materialen (.mtl).

## Importeren

```bash
node tools/assets/import_train.mjs model.glb --train nmbs_am96 --car core \
  --license CC0-1.0 --author "Naam maker" --source "https://… of: eigen model, 2026" \
  [--up z] [--forward +x|-x|+z|-z] [--length 19.4] [--own-wheels] [--lod1 0.35] [--lod2 0.1] [--dry-run]
```

**Licentie.** Alleen `CC0-1.0`, `CC-BY-4.0`, `CC-BY-3.0`, `MIT` en `eigen-model` worden aanvaard. NC, ND, SA en een onbekende licentie worden geweigerd. Maker en bron zijn verplicht. Elke import komt in `assets/trains/imported.json` (licentieregister met sha256 van bron en resultaat) en in `assets/trains/manifest.json`.

**Oriëntatie.**
- `--up z` is voor exports met z omhoog.
- `--forward` is de as waarlangs de neus wijst (na de up-correctie).

**Schaal.** Het model wordt geschaald op de rijtuiglengte uit `data/trains.json` (`carLengths`), of op `--length`. Het wordt gecentreerd en het laagste punt komt op de spoorstaaf (y = 0).

**LOD's.** Bij het simplificeren gebruikt het programma meshoptimizer:

| LOD | Driehoeken | Gebruikt vanaf |
|---|---|---|
| LOD1 | 35 % | 70 m |
| LOD2 | 10 % | 220 m |

**Wielen.** `--own-wheels` zet een leeg wielstel, zodat het spel geen extra wielstellen tekent als het model eigen wielen heeft.

`tools/trainmodels/build.mjs` overschrijft geïmporteerde modellen niet.

## Beperkingen (eerlijk)

- Lampposities, deuren en ramen voor het interieur worden niet automatisch afgeleid. Een geïmporteerde stuurstand heeft dus geen koplampen. De deuren gaan niet open als ze niet als apart `DOOR`-knooppunt meegeleverd worden, en dat wordt nog niet ondersteund.
- Geanimeerde onderdelen (pantograaf, deuren) uit het model worden niet aangestuurd. De spelpantograaf blijft procedureel.
- Er zijn in 9.6 **geen externe treinmodellen** meegeleverd: er was geen bron met een gecontroleerde commerciële licentie. Het programma is getest met een procedureel OBJ-testmodel (`tests/import96.test.mjs`).

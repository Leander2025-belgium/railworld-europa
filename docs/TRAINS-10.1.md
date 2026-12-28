# RailWorld Europe 10.1 — treinen (fase 2): eerlijke stand

**Kort:** fase 2 (Train Experience: nieuwe modellen, interieurs, cabines, animaties, materialen, Sound 4.0) is in 10.1
**grotendeels niet uitgevoerd**. 10.1 heeft vooral tijd besteed aan stabiliteit en geheugen (fase 1) en aan Connected Europe
(fase 3). Hieronder staat wat wel gedaan is, wat geprobeerd en verworpen is, en wat openstaat. Niets op deze lijst is als klaar
gemarkeerd zonder dat het in het spel zit.

## Wel gedaan
- **Eurostar over HS1 en de Kanaaltunnel**: e320 (Class 374) heeft AWS/TPWS en toelating in GB gekregen; e320 en e300 zijn
  toegelaten op london-lille; Class 395 (alleen HS1) bewust niet door de tunnel (`tests/connected101.test.mjs`).
- **Treincontrole voor alle 197 treinen** (`tests/trains101.test.mjs`, in `npm test`):
  - elke trein heeft een cabinetype (ice 24, loco 70, emu 99, steam 1, tgv 3);
  - elk reizigersrijtuig heeft een doorloopbaar interieur (uitgezonderd motorwagens zonder reizigers en de tender);
  - elk reizigersrijtuig heeft deuren, met één bekende uitzondering (zie hieronder).

## Gevonden en nog open
- **FLIRT-tussenrijtuig zonder deuren** (`flrm`; treinen `flirt`, `ns_flirt`, `mav_flirt`, `keolis_flirt_dd`, `rhb_allegra`,
  `pkp_ed160`, `sob_traverso`, `sbb_rabe523`). Het eindrijtuig heeft één deur per zijde, het tussenrijtuig geen. De
  deurposities zijn niet aangepast, omdat er tijdens 10.1 geen referentie beschikbaar was: de Wikimedia Commons-API gaf
  "429 Too Many Requests" en "search too busy". Deuren op een gok plaatsen zou de trein verzinnen. Aanpak: een referentiefoto
  van de zijkant per FLIRT-variant, dan `doors` voor `flrm` in `src/trains/builder.js` en het GLB-model opnieuw bouwen.
- **25 van de 197 treinen hebben nog geen Blender-model (GLB)** en gebruiken het procedurele model: `ice2`, `nightjet`, `re146`,
  `lint`, `br430`, `br474`, `br490`, `br01`, `br103`, `br218`, `ns_slt`, `dsb_vectron`, `obb_talent`, `rhb_allegra`, `rhb_ge44`,
  `rhb_glacier`, `tgv_pos`, `ns_flirt`, `keolis_flirt_dd`, `db_br218_ic`, `db_br4110`, `sob_traverso`, `obb_1216`, `mav_kiss`,
  `db_br245`.

## Geprobeerd en verworpen
- **NS SLT als Blender-model** (`node tools/blender/build98.mjs ns_slt`). Het resultaat had geen ramen en een vlakke kop. De
  pipeline neemt de raamindeling over van een vorig GLB-model van hetzelfde rijtuig, en de SLT had er geen. De kopvorm
  `sb423` wordt in `train98.py` niet ondersteund. Het model is niet opgenomen: het procedurele model (met ramen en kop) is beter.
  Voor nieuwe modellen moet `build98.mjs` de raamindeling uit de procedurele definitie (`win`, `winInsetF`, `doors`) afleiden,
  en moet `train98.py` de ontbrekende kopvormen krijgen.

## Niet gedaan (met reden)
- **Sound 4.0 / nieuwe treinspecifieke opnames**: geen nieuwe opnames met een licentie die commercieel gebruik toelaat zonder
  share-alike. Bestaande geluiden zijn ongewijzigd.
- **Nieuwe interieurs, stuurcabines, animaties en materialen voor de modellen uit RC2+** (HLE 13, HLE 19, FLIRT,
  goederenwagens): niet gebouwd. Deze treinen gebruiken de bestaande procedurele interieurs en cabines (`loco` / `emu`).

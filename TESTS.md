# Testoverzicht

Alle resultaten hieronder zijn echt uitgevoerd in de ontwikkelomgeving (Linux-container, Node 22, Chromium + SwiftShader software-rendering). Er is **niet** getest op echte GPU's, Windows/macOS of mobiele toestellen.

## Unit-/integratietests (`npm test`)
`node --import ./tests/three-loader.mjs --test tests/core.test.mjs` → **20/20 geslaagd**.
Dekt o.a.: route-opbouw en hellingen, infrastructuur (17 stations, seinen, secties), rijwegen/vergrendeling, PZB/LZB/SIFA-logica, treinfysica (remweg, noodrem ≥ bedrijfsrem), dienstregeling, en een verkeerssimulatie van 3 uur zonder botsingen of STS-passages (0 SPAD's, 0 overlappingen).

## End-to-end rooktests (`npm run test:e2e`, Playwright)
| Scenario | Resultaat |
|---|---|
| Menu met 3D-showroom | rendert, geen JS-fouten |
| Machinist ICE 4 Lüneburg → Uelzen | HUD, seinen, LZB, vertrek bij groen; geen JS-fouten |
| Treindienstleider | schema met bezetting en conflictvoorspelling; geen JS-fouten |
| Conducteur RE (Hamburg Hbf) | speler in rijtuig, stoelen, NPC's, interactie-prompt; geen JS-fouten |
| Passagier Uelzen (voorplein) | Hundertwasser-station zichtbaar, lopen in stationsruimte; geen JS-fouten |

Draw calls gemeten onder SwiftShader (profiel "low"): ca. 250–620 per frame. Framerates onder SwiftShader zijn **niet representatief** voor echte hardware en worden daarom niet vermeld.

## Niet getest
- Prestaties op echte GPU's, profielen "high"/"ultra".
- Gamepad, touch/mobiel, geluid (alleen gestart, niet beluisterd).
- Volledige ritten van begin tot eind door een menselijke speler.

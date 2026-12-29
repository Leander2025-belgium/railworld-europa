# RailWorld Europe 10.1 — treinen (Train Experience 7.0): eerlijke stand

**Kort:** Train Experience 7.0 is in 10.1 **gedeeltelijk** uitgevoerd. De prioriteitstreinen zijn met een functiematrix
gecontroleerd (`tools/trains/matrix101.mjs`, resultaat in `docs/trains-101-matrix.md`); de gevonden gaten in interieurs,
stroomafnemers en cabinepanelen zijn gedicht en met tests en schermafbeeldingen in het echte spel gecontroleerd. Nieuwe
Blender-modellen, nieuwe opnames (Sound 4.0) en nieuwe animaties zijn **niet** gemaakt. Niets hieronder is als klaar gemarkeerd
zonder dat het in het spel zit.

## Train Experience 7.0 – gedaan in deze fase
| Onderdeel | Voor | Na | Bewijs |
|---|---|---|---|
| 1e klas M6/HLE 18/HLE 19, VIRM, ICNG, AM08, AM96, FLIRT | alleen 2e klas | 1e klas 2+1 met tapijt en klassenbord (dubbeldeks: bovendek-helft; enkeldeks: helft weg van toilet/cabine, met glazen scheidingswand) | `docs/screenshots-10.1/te7/03_*, 05_*–09_*` |
| Toiletten M6/HLE, VIRM, TGV Duplex | geen (M6, VIRM) | toilet in het portaal op de portaalvloer, op een plaats zonder buitendeur, 1 m vrij achter trap en doorgang | `tests/te7_101.test.mjs`, walk92 |
| TGV Duplex | 115 zitplaatsen (enkeldeks 1e klas, 4 per 2e-klasrijtuig: portaal 6,6 m van een M6) | 258: korte portalen (3 m, Jakobsdraaistellen), dubbeldeks 1e klas (`dosto1`) en 2e klas | `00_*–02_*` |
| Stroomafnemers ICE 3 / ICE 3neo | 0 | 2 (transformatorrijtuigen 2 en 7, `pantoCars` in `data/trains.json`) | matrix |
| ICE 4-cabine | geen zijpanelen | ETCS, GSM-R, PZB/LZB | matrix |
| **Cabine innemen in stuurstandrijtuigen M6 en VIRM** (fout van vóór 10.1) | onmogelijk: einde gemeten tot het rijtuigeinde i.p.v. de cabinewand; VIRM-start lag ín de cabine | werkt; M7, ICNG, AM08 blijven werken | `docs/tests-10.1/te7/walk92_*.json` (+ `_voor-fix`) |

Aanwezigheid van 1e klas en toiletten volgt de echte treinen; **de exacte plaats in het rijtuig en het aantal zetels zijn
schematisch** (geen plattegrond van de fabrikant gebruikt).

Functionele test in de echte game (`tests/e2e/te7shots101.cjs`, WebGL2, SwiftShader = software-rendering, geen hardwarebeeld):
15 interieurbeelden van 13 treinen, alle met zitplaatsen, klasse en toilet zoals verwacht, geen zwart beeld, geen JS-fouten.
Doorloop- en cabinewisseltest (`tests/e2e/walk92.cjs`): M6, VIRM, M7, ICNG, AM08 en TGV Duplex geslaagd.

## Nog open in Train Experience 7.0
- **Stroomafnemers van ICE 4, ICNG, VIRM, AM08, AM96, e320/e300 en FLIRT**: niet geplaatst. De dakpositie per rijtuig verschilt
  per type en er was geen referentie beschikbaar (Wikimedia Commons gaf opnieuw "429 Too Many Requests"). Niet gegokt.
  Poging 29-12 met andere technische bronnen dan Commons: een zoekopdracht vond primaire bronnen voor de ICE 4 (DB-Einsatzmerkblätter
  `DB-412_12-13T_01-2024-data.pdf` en `DB-412_7T_01-2024-data.pdf` op www1.deutschebahn.com, Siemens-datasheet op
  assets.new.siemens.com). Beide hosts zijn **niet bereikbaar** vanuit de bouwomgeving (netwerkbeleid; DNS-fout), dus niet gelezen.
  De zoekresultaten zelf vermelden de wagenpositie van de stroomafnemers niet. Voor ICNG, VIRM, AM08, AM96, e320/e300 en FLIRT is
  niets nieuws gevonden. Om dit af te ronden zijn nodig: toegang tot www1.deutschebahn.com en assets.new.siemens.com, of
  fabrikantdocumentatie die de eigenaar aanlevert. Status: **niet opgelost**, niet gegokt.
- Nieuwe Blender-modellen, nieuwe animaties (draaistellen/vering/koppelingen bestaan procedureel), nieuwe materialen.
- **Sound 4.0**: het geluid blijft synthese per omvormerfamilie (`src/audio/soundEngine3.js`), geen nieuwe opnames.
- Treinspecifieke stoelindelingen volgens fabrikantplattegrond (nu: schematische indeling per interieurtype).

## Eerder in 10.1 gedaan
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
- **Nieuwe stuurcabines, animaties en materialen voor de modellen uit RC2+** (HLE 13, HLE 19, FLIRT, goederenwagens): niet
  gebouwd. Deze treinen gebruiken de bestaande procedurele cabines (`loco` / `emu`); de interieurs kregen in 10.1 wel 1e klas en
  toiletten waar ze ontbraken (zie boven).
- **Plafondverlichting benedendek dubbeldeksrijtuigen (TGV Duplex, M6/Dosto, VIRM, KISS, …)** — opgelost op 29-12: het benedendek
  had met de Blender-interieurkit geen plafond en geen lichtlijnen (je zag de donkere onderkant van de bovenvloer). Nu een vlak plafond
  met twee lichtlijnen, open boven de trappen. Gemeten met `tests/e2e/te7shots101.cjs` (nieuw criterium `ceilLit`: helderheid van het
  plafond boven het gangpad > 80/255): TGV Duplex vóór 37,1 (faalt), na 174,6 (WebGPU) – M6 187,7, M7 182,6 (M7 heeft een eigen
  interieur en was niet getroffen). Software-rendering (SwiftShader).

## Vergelijking met 10.0.2 (productie)
Dezelfde camerapositie in 10.0.2 en 10.1, 15 beelden: zie `docs/VERGELIJKING-10.1.md`, sectie "10.0.2 (productie) ↔ 10.1".

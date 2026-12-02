# RailWorld Europe 4.0

Spoorwegsimulator in de browser (Three.js, geen build-stap), met spoorgeometrie uit **OpenStreetMap** (via Overture Maps) en **echte hoogtedata** (AWS Terrain Tiles / Terrarium). Versie 4.0 voegt echt landgebruik, echte gebouwvoetafdrukken, wegen en water uit OSM toe, plus een nieuwe vegetatie-engine, een nieuwe stuurcabine en nationale spoorinfrastructuur (zie `CHANGELOG.md`; wat ontbreekt staat in `LIMITATIONS.md`). Opvolger van *Treinsimulator Deutschland 2.0*. Alle v2-modi blijven bestaan: machinist, reiziger, conducteur, treindienstleider, carrière, tutorial en collectie.

## Snel starten
| Systeem | Opdracht |
|---|---|
| Windows | `start-windows.bat` dubbelklikken |
| macOS | `start-macos.command` dubbelklikken (de eerste keer: rechtsklik → Open) |
| Linux | `./start-linux.sh` |
| Elk systeem | `node server.mjs 8080` → http://localhost:8080/ |
| Docker | `docker compose up --build` → http://localhost:8080/ (zie de opmerking in LIMITATIONS) |

- Vereist Node.js 18+. Zonder Node valt het script terug op Python 3, maar dan zonder Control Center.
- Browser: recente Chrome, Edge, Firefox of Safari met WebGL2.
- **Windows in detail:** installeer Node.js LTS (nodejs.org), pak de zip uit ("Alles uitpakken"), dubbelklik `start-windows.bat` en laat het zwarte venster open. Bij SmartScreen: "Meer informatie → Toch uitvoeren"; bij de firewall: toestaan. Is poort 8080 bezet, gebruik dan `node server.mjs 8081`.
- **macOS in detail:** installeer Node.js LTS, pak de zip uit, en rechtsklik op `start-macos.command` → Open. Lukt dat niet, voer dan in Terminal uit: `cd` naar de map en daarna `node server.mjs`.
- **Trage computer?** Instellingen → Grafisch profiel Low of Medium.
- **Control Center:** http://localhost:8080/control. Toont CPU, RAM, opslag, datagroottes, de status per land/regio en taken voor route-generatie.

## Inhoud (gemeten, niet geschat)
**8 speelbare routes, samen 1.007,8 km**, gegenereerd uit het OSM-spoornet:

| Route | Landen | km | Stations | Tunnels | Bruggen | Hoogte | Beveiliging |
|---|---|---|---|---|---|---|---|
| Hamburg – Lüneburg – Uelzen – Celle – Hannover | DE | 179,7 | 16 | 0 | 22 | −1 tot 118 m | PZB/LZB |
| Oostende – Brugge – Gent – Brussel | BE | 112,0 | 9 | 1 | 6 | −1 tot 68 m | TBL1+ |
| Brussel – Leuven – Luik – Aken – Keulen | BE→DE | 232,2 | 43 | 12 | 29 | 14 tot 286 m | TBL1+ → PZB |
| Antwerpen – Roosendaal – Dordrecht – Rotterdam | BE→NL | 94,5 | 18 | 3 | 3 | −3 tot 27 m | TBL1+ → ATB-EG |
| Luxembourg – Ettelbruck – Clervaux – Troisvierges | LU | 70,0 | 18 | 15 | 10 | 198 tot 433 m | ETCS (vereenvoudigd) |
| København – Roskilde – Storebælt – Odense | DK | 166,6 | 15 | 5 | 8 | −8 tot 60 m | ATC (vereenvoudigd) |
| Garmisch-Partenkirchen – Mittenwald – Seefeld – Innsbruck | DE→AT | 61,0 | 15 | 11 | 16 | 571 tot 1185 m | PZB |
| Albulabahn Chur – St. Moritz (meterspoor) | CH | 91,8 | 24 | 28 | 23 | 559 tot 1854 m | ZSI 127 (vereenvoudigd) |

**Geïmporteerd maar nog niet speelbaar:** het volledige OSM-spoornet van DE, BE, NL, LU, FR, CH, AT en DK. Dit is zichtbaar op de Europakaart in het spel.
- 276.180 graafranden.
- 14.271 stations en haltes.
- Kilometers per land: DE 81.589 · FR 62.159 · AT 12.140 · CH 10.435 · BE 8.935 · NL 7.368 · DK 4.862 · LU 729. Dit zijn afzonderlijke sporen inclusief emplacementen, geen lijnkilometers.
- FR heeft nog geen speelbare route.

**53 treintypes:** de 30 uit v2 plus 23 nieuwe.
- NMBS: M6, M7, I11, AM08, AM96, AM80 en Lineas HLE 13.
- NS: ICNG, VIRM, ICM, SNG, SLT.
- CFL: KISS, Coradia.
- DSB: IC3, IR4, Vectron.
- ÖBB: Railjet, Cityjet, Talent 3.
- RhB: Allegra, Ge 4/4 III, Glacier Express.

**5 talen:** NL, DE, EN, FR, DA.

Zie `FEATURES.md` (wat precies werkt), `LIMITATIONS.md` (wat ontbreekt) en `TESTS.md` (testresultaten).

## Bediening (machinist)
- W/S: tractie · A/D: rem · spatie: noodrem.
- Q: bevestigen. Afhankelijk van het land is dat PZB Wachsam, TBL1+-bevestiging of de ATB-bel.
- R: vrijgeven · F: SIFA · T: deuren · C: camera · N: smartphone · Esc: menu.

## Data opnieuw opbouwen (optioneel, internet nodig)
```sh
pip install pyarrow fsspec aiohttp requests
python3 tools/import/overture_rail.py --out raw_rail.ndjson          # ~380.000 segmenten, ~3-4 min
python3 tools/import/overture_stations.py --out raw_stations.ndjson --borders borders.json
python3 tools/import/build_network.py --raw raw_rail.ndjson --stations raw_stations.ndjson --borders borders.json --out data/world
node tools/routegen/routegen.mjs [route-id ...]   # specs in tools/routegen/routes.json; DEM-tegels worden gecachet in tools/cache/dem
node tools/routegen/mapdata.mjs                   # data voor de Europakaart
node tools/trains/add_v3_trains.mjs               # treindatabase v3
# 4.0: landgebruik, gebouwen, wegen en water langs de routes
python3 tools/import/overture_corridor.py --routes oostende-brussel,albula # schrijft data/world/corridor/ (±210 MB, niet meegeleverd)
node tools/import/landcover_raster.mjs [route-id ...]      # schrijft data/world/lc/<id>.lc.gz + .feat.gz (meegeleverd)
```

Een nieuwe route toevoegen:
1. Voeg een spec toe aan `tools/routegen/routes.json`. Geef daarin op:
   - `via`-stations (namen uit `data/world/stations.json`);
   - `classes`;
   - `maxGrade`;
   - `sections` (snelheden);
   - `landmarks` (namen van tunnels en bruggen).
2. Draai `routegen`.

De route verschijnt daarna automatisch in het spel en op de kaart.

## Tests
- `npm test`: 56 Node-tests (fysica, beveiliging, interlocking, dienstregeling, routes, netwerkgraaf, server, landgebruik/OSM, boomsoorten, nationale ATP, weer).
- `sh tests/e2e/compare.sh <map>`: maakt de 12 voor/na-opnames vanuit vaste camerastandpunten (`docs/screenshots/v3` en `docs/screenshots/v4`).
- `node tests/e2e/smoke.cjs '<scenario-json>' <map>`: end-to-end test met Playwright, inclusief screenshots.

## Bronnen en licenties
Zie `LICENSES.md`.
- © OpenStreetMap-bijdragers (ODbL), via Overture Maps.
- Hoogtedata: AWS Terrain Tiles (Mapzen/Terrarium; bronnen o.a. SRTM en EU-DEM).
- Three.js (MIT).

# RailWorld Europe 5.0

Spoorwegsimulator in de browser (Three.js, geen build-stap), met spoorgeometrie uit **OpenStreetMap** (via Overture Maps) en **echte hoogtedata** (AWS Terrain Tiles / Terrarium). Versie 5.0 ("Next Generation Reality", eerste fase) voegt een assetpipeline met 38 licentiegecontroleerde 3D-modellen, 7 nieuwe treintypes, twee nieuwe cabines (TGV en NMBS M7), stationsgebouwen en -pleinen, 11 nieuwe routes (o.a. Paris Nord – Lille-Europe), doorreizen zonder menu en drie nieuwe grafische profielen toe. Versie 4.0 voegde echt landgebruik, echte gebouwvoetafdrukken, wegen en water uit OSM toe, plus een nieuwe vegetatie-engine, een nieuwe stuurcabine en nationale spoorinfrastructuur (zie `CHANGELOG.md`; wat ontbreekt staat in `LIMITATIONS.md`). Opvolger van *Treinsimulator Deutschland 2.0*. Alle v2-modi blijven bestaan: machinist, reiziger, conducteur, treindienstleider, carrière, tutorial en collectie.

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
**19 speelbare routes, samen 2.407,9 km** (v4: 8 routes, 1.007,8 km), gegenereerd uit het OSM-spoornet:

| Route | Landen | km | Stations | Tunnels | Bruggen | Hoogte | Beveiliging |
|---|---|---|---|---|---|---|---|
| Hamburg – Lüneburg – Uelzen – Celle – Hannover | DE | 179,7 | 16 | 0 | 22 | -1 tot 118 m | PZB/LZB |
| Oostende – Brugge – Gent – Brussel | BE | 112,0 | 9 | 1 | 6 | -1 tot 68 m | TBL1+ |
| Brussel – Leuven – Luik – Aken – Keulen | BE→DE | 232,2 | 43 | 12 | 29 | 14 tot 286 m | TBL1+ / ETCS / PZB |
| Antwerpen – Roosendaal – Dordrecht – Rotterdam | BE→NL | 94,5 | 18 | 3 | 3 | -3 tot 27 m | TBL1+ / ATB-EG |
| Luxembourg – Ettelbruck – Clervaux – Troisvierges | LU | 70,0 | 18 | 15 | 10 | 198 tot 433 m | ETCS L1 / Memor II+ |
| København – Roskilde – Storebælt – Odense | DK | 166,6 | 15 | 5 | 8 | -8 tot 60 m | ATC / ETCS |
| Garmisch-Partenkirchen – Mittenwald – Seefeld – Innsbruck | DE→AT | 61,0 | 15 | 11 | 16 | 571 tot 1185 m | PZB |
| Albulabahn: Chur – Thusis – Filisur – Bergün – Preda – St. Moritz | CH | 91,8 | 24 | 28 | 23 | 559 tot 1854 m | ZSI 127 |
| Paris Nord – LGV Nord – TGV Haute-Picardie – Lille-Europe | FR | 222,7 | 6 | 2 | 14 | 19 tot 144 m | TVM 430 / KVB |
| Köln – Siegburg/Bonn – Montabaur – Frankfurt Flughafen – Frankfurt (Main) Hbf | DE | 179,2 | 10 | 26 | 26 | 43 tot 393 m | LZB/ETCS / PZB |
| Brussel-Zuid – Brussel-Centraal – Brussel-Noord – Mechelen – Antwerpen-Centraal | BE | 50,4 | 15 | 2 | 7 | 3 tot 29 m | TBL1+ / ETCS |
| Gent-Sint-Pieters – Kortrijk – Moeskroen – Lille-Flandres | BE→FR | 71,7 | 11 | 0 | 10 | 4 tot 44 m | TBL1+ / KVB |
| Brugge – Knokke | BE | 20,9 | 4 | 1 | 3 | 0 tot 10 m | TBL1+ |
| Brugge – Blankenberge | BE | 22,7 | 3 | 0 | 3 | 0 tot 10 m | TBL1+ |
| Hamburg – Neumünster – Rendsburg – Flensburg – Padborg – Odense | DE→DK | 359,9 | 32 | 0 | 19 | 0 tot 62 m | PZB / ATC |
| Luxembourg – Thionville – Metz | LU→FR | 61,8 | 10 | 1 | 7 | 150 tot 296 m | ETCS / KVB |
| Brussel-Luxemburg – Namen – Ciney – Libramont – Aarlen – Luxembourg | BE→LU | 220,8 | 35 | 6 | 10 | 60 tot 487 m | TBL1+ / ETCS |
| Rotterdam Centraal – Den Haag HS – Leiden Centraal – Schiphol – Amsterdam Centraal | NL | 84,8 | 16 | 6 | 22 | -7 tot 8 m | ATB-EG |
| München Hbf – Weilheim – Murnau – Garmisch-Partenkirchen | DE | 105,2 | 18 | 1 | 13 | 518 tot 841 m | PZB |

**Doorreizen (5.0):** op 14 overstapstations verschijnt in de HUD de knop *Overstappen*. Daarmee rijd je verder op een aansluitende route zonder via het hoofdmenu te gaan. Aaneengesloten keten: Oostende → Brussel-Zuid → (via Leuven en Luik) Keulen → Frankfurt. Frankfurt → Alpen bestaat (nog) niet; zie `LIMITATIONS.md`.

**Geïmporteerd maar nog niet speelbaar:** het volledige OSM-spoornet van DE, BE, NL, LU, FR, CH, AT en DK. Dit is zichtbaar op de Europakaart in het spel.
- 276.180 graafranden.
- 14.271 stations en haltes.
- Kilometers per land: DE 81.589 · FR 62.159 · AT 12.140 · CH 10.435 · BE 8.935 · NL 7.368 · DK 4.862 · LU 729. Dit zijn afzonderlijke sporen inclusief emplacementen, geen lijnkilometers.
- FR is speelbaar via Paris Nord – Lille-Europe (LGV Nord), Lille-Flandres en Metz.

**60 treintypes:** de 30 uit v2, 23 uit v3 en 7 nieuwe in 5.0 (TGV Duplex, TGV POS, Ouigo, Eurostar e320, NMBS HLE18 + M7, SBB Re 460 + IC2000, SNCF BB 26000). Elke trein krijgt per route een compatibiliteitscontrole (spanning, spoorwijdte, beveiliging); de *sandbox*-optie heft die op.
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

## 3D-assets opnieuw ophalen (optioneel, internet nodig)
```sh
cd tools/assets && npm install      # glTF-Transform, meshoptimizer, sharp
node fetch_assets.mjs               # of: node fetch_assets.mjs bench fox  (alleen deze ids)
```
Het script controleert per asset de licentie aan de bron (alleen CC0, CC-BY 4.0 en MIT worden aanvaard), downloadt, optimaliseert (WebP-texturen, kwantisatie, LOD1 met meshoptimizer) en schrijft `assets/models/`, `assets/manifest.json` (met SHA-256) en `assets/LICENSES.md`. Bronnen staan in `tools/assets/sources.json`. Assets waarvan de licentie niet bevestigd wordt, komen niet in het manifest en worden gemeld.

## Grafische profielen
Batterijbesparing (FPS-limiet 30, minder assets) · Zeer laag (geen assets) · Low · Medium · High · Ultra · Cinematic · Fotorealistisch (grotere zichtafstand) · Custom.

## Tests
- `npm test`: 81 Node-tests (o.a. compatibiliteit, alle 60 treinen zonder NaN, assetmanifest + SHA-256 + licenties, overstapgraaf, nieuwe routes, profielen, en de v3/v4-tests voor fysica, beveiliging, interlocking, dienstregeling, routes, netwerkgraaf, server, landgebruik/OSM, boomsoorten, nationale ATP en weer).
- `node tests/e2e/compare_versions.cjs <spelmap> <uitmap> <label>`: maakt de 20 v4/v5-opnames vanuit identieke standpunten (`docs/screenshots-5.0/`).
- `node tests/e2e/transfer.cjs`: doorreizen Oostende → Brussel-Zuid → Keulen zonder menu.
- `sh tests/e2e/compare.sh <map>`: maakt de 12 voor/na-opnames vanuit vaste camerastandpunten (`docs/screenshots/v3` en `docs/screenshots/v4`).
- `node tests/e2e/smoke.cjs '<scenario-json>' <map>`: end-to-end test met Playwright, inclusief screenshots.

## Bronnen en licenties
Zie `LICENSES.md`.
- © OpenStreetMap-bijdragers (ODbL), via Overture Maps.
- Hoogtedata: AWS Terrain Tiles (Mapzen/Terrarium; bronnen o.a. SRTM en EU-DEM).
- Three.js (MIT), incl. GLTFLoader.
- 3D-modellen: Khronos glTF Sample Assets, Kenney Starter Kits, kayquer (CC0/CC-BY 4.0/MIT), zie `assets/LICENSES.md`.

# PROGRESS — RailWorld Europe 9.6 "Beyond Reality" (branch `beyond-reality-96`)

Hervatbaar voortgangsrapport per fase. Alles hieronder is gemeten of in de echte game getest. Wat alleen voorbereid is,
staat expliciet als **niet af**.

Er is geen publieke volledige ZIP gepubliceerd. Releases en de zichtbaarheid van de repository zijn niet gewijzigd.

## Fase A — treinen, cabines, interieurs, graphics, geluid

### Afgerond en getest

**M7-vlaggenschip** (`tests/e2e/m7_96.cjs`, beelden en JSON in `docs/tests-9.6/m7/`)
- PBR-interieur met gescande CC0-materialen: stof, linoleum, leder.
- Doorkijkglas: van buiten zie je het interieur.
- Bagagerekken, afvalbakjes, stopcontacten, kapstokken, plinten en plafondnaden.
- De trap naar het bovendek is beloopbaar.
- Getest in WebGL2 en in WebGPU, en vergeleken met 9.5.

**Cab 6.0** (`tests/e2e/cab96.cjs`, `docs/tests-9.6/cabine/`)
- Statusscherm in de taal van het land: NL voor BE/NL, FR voor FR/LU, anders DE.
- Storingsdiagnose uit de echte simulatietoestand: noodrem, geen spanning, pantograaf neer, tractie met open deuren, geen rijrichting, lage hoofdleiding bij gelost remhendel, slippen.
- GSM-R-cabineradio:
  - de trein staat geregistreerd onder zijn treinnummer;
  - een klikbare belknop roept de seinpost op;
  - de seinpost antwoordt op basis van het echte rode sein of de echte vertraging;
  - automatische melding na 120 s voor een gesloten sein, en melding van een noodremming.
- De klikbare 3D-hendels en -knoppen bestonden al sinds 9.2.
- Getest op M7, ICE en TGV.

**Treinmodellen importeren** (`tools/assets/import_train.mjs`, `docs/IMPORT-TRAINS-96.md`, `tests/import96.test.mjs`)
- Formaten: GLB, glTF of OBJ+MTL.
- Maakt LOD0, LOD1 en LOD2, en corrigeert schaal, oriëntatie en positie op de rail.
- Licentiecontrole: alleen CC0, CC BY, MIT of een eigen model, met maker en bron verplicht.

**Real Sound** (`assets/audio/`, `LICENSES.md`, `tests/e2e/sound96.cjs`)
- 10 echte opnames van Wikimedia Commons: CC0, PD en CC BY 4.0, zonder share-alike.
- Opgehaald via GitHub Actions; de licentie is per bestand gecontroleerd met de MediaWiki-API.
- Geknipt en genormaliseerd, en in de browser gedecodeerd.

### Nog niet af
- **Synthetische geluiden:** hoorns, opstarten, compressor, rem- en flenspiepen, wind en tunnel blijven synthetisch, want er waren alleen SA-bronnen of geen geschikte bronnen.
- **Nieuwe unieke treinmodellen uit externe bronnen:** geen, want er is geen gelicentieerde bron beschikbaar. Een livery telt niet als model.

## Fase B — landschap, stations, verkeer

### Afgerond en getest
**Landscape 4.0-QA: zwevende objecten** (`tests/e2e/floating96.cjs`, `docs/tests-9.6/landschap/`)
- Gemeten op 4 punten van Oostende–Brussel met een verticale straal per object naar het zichtbare terreinmesh.

| | 9.5 | 9.6 |
|---|---|---|
| Bomen zwevend > 0,3 m | 0 van 9118 | 0 van 9118 |
| Straatlantaarns zwevend | 139 van 3196, tot 2,47 m | 1 van 3196, 0,35 m |

- Oorzaak: in stadsgebied ligt het terreinmesh 2,2 m lager (`cityDip`), en buiten de eigen chunk werd zonder die verlaging gerekend.
- Oplossing: dezelfde verlaging toepassen, en de hoogte uit het buur-chunkmesh halen.

**Referentietraject Oostende–Brugge:** dezelfde camerastandpunten in 9.5 en 9.6 (`tests/e2e/ref96.cjs`, `docs/tests-9.6/referentie/`). Er zijn 4 punten (Oostende, polder km 6, Jabbeke km 12,5, binnenkomst Brugge), elk met een achtervolg- en een cabinebeeld. De vergelijkingsbladen heten `vergelijk_*.jpg`.
- **Eerlijke uitkomst:** het landschap is in 9.5 en 9.6 visueel vrijwel gelijk. De 9.6-wijzigingen zitten in het M7-interieur en -glas, de cabine, de straatlantaarns en de loopbaan, niet in terrein of begroeiing.

### Vastgesteld, nog niet verbeterd
- In de polder rond km 6 is het gras vlak en uniform en is er weinig begroeiing.
- Bij Brugge ligt een donkere onverharde weg als egale strook.
- Op het eerste meetpunt bij Oostende (s = 120 m) zie je vooral water en dijk.
- Zie de referentiebeelden.

## Fase C — Career, Company, Life, RailPhone, Studio

### Afgerond en getest
**Career 2.0** (`tests/e2e/career96.cjs`, `docs/tests-9.6/carriere/`)
- De placeholder-app "Jobs" in de RailPhone is vervangen door de echte loopbaan: rang, XP-voortgang, opdrachten van vandaag (aannemen start de dienst) en de laatste ritten.
- Ritloon en opdrachtbonus komen als virtueel spelgeld op de RailPhone-rekening. Er is geen echt geld.

## Fase D — prestaties, mobiel, downloads, builds, website, Control Center, beveiliging
- **Mobiel:** iPhone, Pixel en iPad (emulatie), apart in WebGL2 en WebGPU. Alles geslaagd (`docs/tests-9.6/mobiel/`).
- **RailPhone:** Instellingen toont de echte account- en cloudstatus.
- **Niet gedaan:** Download Center, Build Factory, website en Control Center zijn ongewijzigd. Zie LIMITATIONS.md §28–32.

## Speed Engine 5.1 (OSM-import)
- `speed-osm-import.yml` importeert OSM-`maxspeed` per batch van 10 routes en commit na elke batch. De bron is © OpenStreetMap-bijdragers (ODbL).
- Overpass reageert traag en geeft soms 502. De run is hervatbaar met `--skip-done`.

## Hervatten
1. `git fetch origin beyond-reality-96 && git merge FETCH_HEAD`: de workflows pushen naar dezelfde branch.
2. Geluid:
   - bekijk `assets-src/commons-audio/sources.json`;
   - start de workflow opnieuw zolang er bestanden op `pending` staan;
   - converteer daarna met ffmpeg naar flac;
   - importeer met `tools/audio/import_sounds.py`.
3. Speed: start `speed-osm-import.yml` opnieuw tot `RESTEREND 0`, en daarna `docs/speed/compare-9.4-9.6-osm.md`.
4. Tests:
   - `npm test`;
   - de e2e-tests met `NODE_PATH=/opt/node22/lib/node_modules node tests/e2e/<x>.cjs <uitmap>`.

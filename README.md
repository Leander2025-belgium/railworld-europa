# Treinsimulator Deutschland 2.0

Browsergebaseerde Duitse spoorwegsimulator (Three.js, WebGL2) met het traject **Hamburg Hbf – Hamburg-Harburg – Winsen – Lüneburg – Uelzen – Celle – Hannover Hbf** op ware schaal (≈175 km), 16 stations/haltes, het rangeerterrein Maschen, 30 treintypes en vier speelmodi.

## Starten

Browsers laden ES-modules en JSON niet vanaf `file://`, dus de game draait via een kleine lokale webserver. Alles staat lokaal; er is geen internet nodig.

| Systeem | Starten |
|---|---|
| Windows | dubbelklik `start-windows.bat` |
| macOS | dubbelklik `start-macos.command` (eerste keer: rechtsklik → Open) |
| Linux | `./start-linux.sh` |
| Handmatig | `node server.mjs 8080` of `python3 -m http.server 8080`, open dan http://localhost:8080/ |

Vereist: Node.js 18+ **of** Python 3, en een recente browser met WebGL2 (Chrome, Edge, Firefox of Safari 16+).

## Speelmodi
* **Machinist**: interactieve 3D-cabine (hendels slepen, knoppen klikken) of toetsenbord/gamepad. Werkende PZB 90, LZB, SIFA en AFB, en Ks-seinen met voorseinen, Zs 3 en Zs 1. Verder Lf 6/Lf 7-borden, deurvrijgave aan de perronzijde en een rijrapport.
  * Drie moeilijkheden: *beginner* (assistentie en autopilot), *gevorderd* en *expert* (koude start, volledige bediening).
* **Passagier / vrije wereld**: je begint op het stationsplein en loopt het station in. Je kunt:
  * tickets kopen (automaat of smartphone) en vertrekborden lezen;
  * zelf in- en uitstappen, door alle rijtuigen lopen, gaan zitten, het toilet of de Bordbistro bezoeken en overstappen.
* **Conducteur**: kaartcontrole bij AI-reizigers, deuren sluiten, vertrekopdracht (Zp 9), omroepen, reizigers helpen, deurstoringen verhelpen en incidenten melden.
* **Treindienstleider**: schematisch spoorbeeld met live bezetting. Je kunt rijwegen en perrons toewijzen (ook voor inhalingen), seinen vasthouden, Zs 1 geven, stations op handbediening zetten, en je ziet een conflictvoorspelling en vertragingen.
* **Carrière**: zeven rangen van leerling tot instructeur, met een theorie-examen, praktijkexamens, XP, virtueel salaris, statistieken en rijrapporten.
* **Tutorial**: begeleide eerste rit met de S-Bahn (pantograaf, hoofdschakelaar, richting, deuren, SIFA).

## Bediening (machinist)
`W/S` tractie · `A/D` rem · `X` hendel 0 · `Spatie` noodrem · `Q` PZB Wachsam · `R` PZB Frei · `B` Befehl · `F` SIFA · `T` deuren · `[`/`]` deurvrijgave links/rechts · `P` pantograaf · `O` hoofdschakelaar · `V` richting · `L` lichten · `I` ruitenwissers · `K` AFB · `PgUp/PgDn` AFB-snelheid · `H` hoorn · `C` camera · `Z` tijdversnelling · `N` smartphone · `F1` hulp · `F3` diagnose · `F5` opslaan · `Esc` menu.

Gamepad: linkerstick = hendel, triggers = rem, A = hoorn, B = noodrem, X = deuren, Y = PZB, LB = Frei, RB = SIFA.

Op mobiel verschijnen schermknoppen of een virtuele joystick.

## Structuur
Zie `docs/ARCHITECTURE.md`. Content staat in `data/`:
* route: `data/routes/`
* treinen: `data/trains.json`
* dienstregeling: `data/timetables/`
* carrière: `data/career.json`
* vertalingen: `data/i18n/`

## Tests
* `npm test`: 20 Node-tests (fysica, PZB/LZB/SIFA, interlocking, 2 uur verkeerssimulatie, opslag, weer).
* `node tests/e2e/smoke.cjs '<scenario-json>'`: Playwright-rooktest per modus (vereist Playwright).

Zie verder:
* `TESTS.md`
* `LIMITATIONS.md`
* `FEATURES.md`
* `CHANGELOG.md`
* `LICENSES.md`

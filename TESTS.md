# Testoverzicht – RailWorld Europe 4.0

Alle resultaten hieronder zijn echt uitgevoerd in de ontwikkelomgeving: een Linux-container met Node 22 en Chromium met SwiftShader (software-rendering). Er is **niet** getest op echte GPU's, Windows, macOS of mobiele toestellen.

## 4.0 – uitgevoerd op 2 december 2026
### `npm test` – 56/56 geslaagd (24,4 s)
De 42 tests uit v3 slagen allemaal nog. Daarnaast zijn er **14 nieuwe tests** in `tests/v4.test.mjs`:
* **Landgebruik per route (8 tests):** het raster bestaat en dekt meer dan 97 % van de monsterpunten op 150 m en 400 m links en rechts van het tracé.
* **Polder Oostende–Brugge:** meer dan 35 % akker of weide, meer dan 1 % water en meer dan 2 % woongebied.
* **Water in het terrein:** in watercellen ligt het terrein meer dan 1 m lager dan zonder landgebruik, en de kleuren zijn eindig.
* **OSM-objecten Oostende–Brussel:** meer dan 50.000 gebouwen, meer dan 5.000 wegen en meer dan 1.000 waterlopen in de tegels, met geldige polygonen.
* **Boomsoorten:** alle 9 soorten bestaan; populier is zuilvormig, spar kegelvormig en wilg geknot.
* **Beveiliging per land:** BE TBL1+, NL ATB-EG, DE PZB; DK en CH niet PZB.
* **Open-Meteo:** de WMO-weercodes worden juist vertaald naar het weertype van het spel.

### End-to-end (Playwright + Chromium/SwiftShader)
| Scenario | Resultaat |
|---|---|
| Machinist op alle 8 routes met de standaardtrein, profiel Low | alle 8 starten in 4,2–6,3 s, **geen JS-fouten**. Draw calls bij de start: 520–854. |
| ICE 4 op de Albula (meterspoor, andere spoorwijdte) | start in 4,7 s, geen JS-fouten |
| 12 vaste vergelijkingsbeelden (`tests/e2e/compare.sh docs/screenshots/v4`) | alle 12 gemaakt, geen JS-fouten |

### Bugs die tijdens de 4.0-tests zijn gevonden en opgelost
* **Te lichte start van een nachtrit.** De omgevingsbelichting werd alleen om de 8 s vernieuwd en startte met de waarden van overdag. Ze wordt nu meteen vernieuwd als de zonnestand verandert.
* **Ongeldige maten in het ICE-interieur.** Een geometrie met NaN-waarden gaf een consolefout. Zulke geometrie wordt nu overgeslagen (`Batch.build`). De onderliggende ontbrekende parameter is nog niet gevonden.
* **Start zonder treinkeuze faalde.** Via het menu gebeurt dat nooit. Nu wordt de standaardtrein van de route gekozen.
* **Spoorterrein uit OSM was te zien als een grote grijze vlakte.** Het wordt nu getoond als een begroeid talud.
* **Afstandsbomen werden kaal.** Opgelost met alfa-mipcompensatie.
* **De ruitenwisser parkeerde diagonaal.**
* **De bovenleidingdraad stapelde zich op over chunks heen.**

## v3 – Unit- en integratietests (`npm test`) – 42/42 geslaagd
* `tests/core.test.mjs` (20 tests, sinds v2, bijgewerkt naar de OSM-geometrie):
  * Hamburg–Hannover heeft 16 stations plus Maschen en 22 OSM-bruggen; de maximale helling is 1,29 %.
  * Fysica, PZB, LZB en SIFA, interlocking en dienstregeling.
  * 2 uur verkeer met 0 roodseinpassages en 0 overlappingen.
* `tests/world.test.mjs` (18 tests):
  * Route-index: 8 routes in 7 landen.
  * Exacte geometrie en hellingen (Albula < 4,6 %, normaalspoor < 4,2 %).
  * Albula: Thusis ±40 m, Preda 1700–1850 m, Albulatunnel > 5 km, Landwasserviadukt aanwezig, meterspoor.
  * Brussel–Keulen: landsgrens BE→DE.
  * Netwerkgraaf: routering Luxembourg → Ettelbruck over het echte OSM-net (26–40 km).
  * Beveiliging: TBL1+, ATB-EG, ETCS/ATC.
  * **Verkeer: 1 uur simulatie per nieuwe route, telkens 0 roodseinpassages en 0 overlappingen.** Aankomsten per route bij de laatste run: Oostende–Brussel 39, Antwerpen–Rotterdam 82, Luxemburg 37, København–Odense 70, Garmisch–Innsbruck 31, Albula 73. Brussel–Keulen slaagt ook.
* `tests/server.test.mjs` (4 tests):
  * Spel en Control Center worden geserveerd, met gzip.
  * Pad-traversal en de DEM-cache zijn geblokkeerd.
  * Status bevat echte waarden voor CPU, RAM en data.
  * Importtaken alleen vanaf localhost en alleen voor bekende routes.

### Bugs die deze tests vonden en die zijn opgelost
1. **Spoornummers op gegenereerde stations.** Die waren in beide richtingen "1". Een tegentrein maakte daardoor het spoor "bezet" en het inrijsein viel vlak voor de trein op rood. Nu krijgen sporen richting +1 oneven en richting −1 even nummers.
2. **AI-remplanning.** Die negeerde de afdalende helling en de beladen massa, waardoor treinen te laat stopten bij korte stationsafstanden (Chur–Chur West, Aachen).
3. **Zware goederentreinen op de Ronheide-helling bij Aken (~3 %).** Een trein van 1381 t bleef staan en rolde terug. Nu:
   * kort `fitForRoute` goederentreinen in tot wat de loc kan trekken;
   * heeft de AI een terugrolbeveiliging.

## End-to-end tests (Playwright, `tests/e2e/smoke.cjs`)
| Scenario | Resultaat |
|---|---|
| Machinist op alle 8 routes met de standaardtrein (ICE 4, M6, ICE 3, VIRM, CFL KISS, IC3, Talent 2, Allegra) | start in 3,7–4,4 s, geen JS-fouten |
| Machinist I11 Brussel-Zuid | HUD toont TBL1+-lampen, melding "Beveiliging: TBL1+", geen JS-fouten |
| Machinist goederentrein BR 185 Brussel-Zuid, passagier Uelzen, treindienstleider Roosendaal | geen JS-fouten |
| Europakaart → klik op Chur | route Albula geladen, startstation Chur, trein RhB Allegra gekozen, geen JS-fouten |
| `world-preview.html`: Albulatunnel (binnen en portaal), Landwasser | tunnelbuis, verlichting en portaal renderen, geen JS-fouten |

Draw calls bij de start (profiel "low") liggen tussen 266 en 1390 per frame; Brussel–Keulen is de hoogste. Framerates onder SwiftShader zijn **niet representatief** en worden niet vermeld.

## Niet getest
* Docker-image bouwen en starten (de daemon is niet beschikbaar in de bouwomgeving).
* De server op een echte netwerkpoort (alleen de handler is getest).
* Echte GPU's, gamepad, touch en geluid.
* Een volledige rit van begin tot eind door een speler.

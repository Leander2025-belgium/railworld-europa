# Testoverzicht – RailWorld Europe 3.0

Alle resultaten hieronder zijn echt uitgevoerd in de ontwikkelomgeving: een Linux-container met Node 22 en Chromium met SwiftShader (software-rendering). Er is **niet** getest op echte GPU's, Windows, macOS of mobiele toestellen.

## Unit- en integratietests (`npm test`) – 42/42 geslaagd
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

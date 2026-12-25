# Premium Belgium 10.0 – betreedbare stationshallen

Branch `next-generation-100`. Alle beelden en metingen: SwiftShader (software-GPU) in de e2e-omgeving, geen echte hardware.

## Probleem tot en met 9.8
De landmarkgebouwen van **Gent-Sint-Pieters**, **Brussel-Zuid** en **Brugge** waren alleen een buitenkant (volle dozen).
Het pleinvloer liep onder het gebouw door, dus de speler liep dwars door muren; de trap uit de onderdoorgang kwam binnen
in een dichte doos uit. In Gent lag het terrein bovendien tot 1,3 m boven het loopniveau binnen de gebouwvoetafdruk
(de vlakke stationszone eindigde op ~66 m van de sporen; het gebouw reikt tot 83 m). Brussel-Zuid had achter de glazen pui
een *geschilderde* hal (textuur), geen ruimte.

## Wat er nu is (`src/stations/hall100.js`)
- Binnenwanden, plafond, natuursteenvloer (eigen canvastextuur, 0,6 m-tegels, wereldgeschaalde UV's), lambrisering.
- Muren zijn botsblokken; doorgangen: drie deuren aan de pleinzijde, middendeur + trapgat aan de spoorzijde.
- Trapgat voor de bestaande onderdoorgang met leuningen (botsblok); vloer en onderlaag zijn rond het gat uitgespaard.
- **Loketten**: balie met glazen afscheiding, 6 loketten met scherm en stoel, afgesloten personeelsruimte, interactie `ticket` per loket.
- 4 kaartautomaten, groot vertrekbord (bestaand bordsysteem, live dienstregeling), borden *Sporen* / *Uitgang* / *Info* / *WC*
  (Brussel-Zuid tweetalig NL/FR), infobalie, wc-blok (interactie `wc`).
- **Wachtzaal** met glazen afscheiding en banken; **winkels** (bestaande betreedbare `shop()`) aan de pleingevel.
- Lichtpanelen in raster; knopen `hall`, `counters`, `machines`, `waitroom`, `boardSpot` voor looproutes en reizigers.
- Indeling vermijdt automatisch het trapgat en de middendeur; Gent: hoektoren in de hal als botsblok, loketten ernaast.
- Gebouwen: `realHall`-optie – sokkel en banden van Gent als rand i.p.v. volle plaat; Brussel-Zuid zonder geschilderde achterwand.
- Terrein: eenzijdige vlakke strook onder gebouw + plein (`hall` in `terrainStations` → `corridorHalf`).

Afmetingen van de hallen zijn een eigen, geloofwaardige indeling binnen de bestaande gebouwmaten
(Gent 130×20 m, Brussel-Zuid hal 76×34 m binnen het 220 m-gebouw, Brugge 110×18 m) – **geen** bouwtekeningen of
referentiefoto's gebruikt (Commons-API gaf 429; er zijn geen andere legale bronnen geraadpleegd).

## Verificatie (echt uitgevoerd)
- `npm test`: 639/639 geslaagd. De bereikbaarheidstest `8.1 bereikbaarheid brussel-zuid` faalde eerst echt
  (hal te smal → trap afgesloten; daarna loketzone over het trapgat); de indeling is aangepast, de test niet.
- Bereikbaarheid vanaf het plein (grid-pathfinding, `tools/stationcheck.mjs`): hal, loketten, automaten, wachtzaal,
  bord, trap, onderdoorgang en alle perrons bereikbaar in Gent (6/6 perrons gelopen), Brugge (4/4) en Brussel-Zuid.
- Raycasts vanuit de hal: geen terrein of gebouwdelen meer binnen de ruimte.
- `tests/e2e/station40.cjs` (WebGPU): Gent geslaagd. Brugge en Brussel-Zuid falen op het **avondbeeld** (te donker) –
  identiek zonder deze wijziging (gecontroleerd met `git stash`), dus bestaand probleem, niet opgelost.
- Deterministische benchmark Gent (high, WebGL2): 2534 calls / 6,09 M driehoeken (voor de hallen 2463 / 6,10 M;
  9.8: 4452 / 14,20 M). Winst t.o.v. 9.8 blijft −43 % calls / −57 % driehoeken.
- Beeld: `docs/screenshots-10.0/stationshallen.png`.

## Beperkingen (eerlijk)
- Hallen zijn ruim en vanuit het midden nog vrij leeg; geen kolommen, geen historische plafonddecoratie (Gent),
  geen roltrappen/liften in de hal zelf (die zitten alleen bij de perrons/onderdoorgang).
- Glas van de buitengevel is van binnen ondoorzichtig (bestaand materiaal); geen uitzicht op het plein.
- Hallichten zijn altijd aan; geen aparte dag/nacht- of weersafhankelijke regeling binnen de hal.
- Oostende had al een betreedbare concourse (ongewijzigd). Antwerpen-Centraal/Leuven e.a. vallen buiten deze stap.
- Avondbeeld Brugge/Brussel-Zuid te donker (bestaand, zie boven).

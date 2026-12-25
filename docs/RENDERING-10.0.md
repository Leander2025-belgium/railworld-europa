# RailWorld Europe 10.0 — Rendering

Alle beelden en metingen hieronder: headless Chromium met SwiftShader (software-GPU). Dat geeft echte beelden en echte
aantallen draw calls/driehoeken, maar **geen** uitspraak over FPS op echte hardware.

## Nachthemel (`src/rendering/nightSky.js`)
- Maan op de astronomische positie voor datum en speltijd (vereenvoudigde ephemeris, nauwkeurigheid ~1°), met de echte fase
  (verlicht vanuit de richting van de zon, schaduwgrens volgt vanzelf). Getest tegen de maanfasen van 2026
  (volle maan 3 jan en 1 mei, nieuwe maan 18 jan, eerste kwartier 26 jan).
- Schijnbare diameter 0,52° (9.8: overbelichte vlek van ~2°). Maria, aardschijn bij een smalle sikkel, lichte halo.
- Sterren (twee lagen) en de Melkweg in equatoriale coördinaten, draaiend met de sterrentijd rond de hemelpool
  (poolhoogte = breedtegraad).
- Maanlicht in de scène: fase × hoogte; 's nachts komen de schaduwen van de maan, niet van een gespiegelde zon.
- WebGL2 (GLSL) en WebGPU (WGSL) gebruiken dezelfde formules.

## Schaduwen (`src/rendering/shadows.js`)
- Het schaduwvak schuift 50 % van zijn breedte vooruit in de kijkrichting (meer schaduw vóór de trein, minder erachter) en
  wordt op het texelraster van de schaduwkaart vastgezet: geen flikkerende schaduwranden tijdens het rijden.
- WebGL2-fout opgelost: bladeren gebruikten in de schaduwpass de alfatest op grove mipmaps, waardoor boomkruinen bijna geen
  schaduw wierpen (ook in 9.8). Eigen dieptemateriaal met dezelfde wind en alfacorrectie. In WebGPU was er geen zichtbaar verschil.

### Onderzoek cascaded shadow maps (CSM) voor Ultra
Gemeten kost van de huidige (enkele) schaduwpass in de stationsscène Gent-Sint-Pieters (deterministische stand, WebGL2):

| profiel | kaart | bereik | draw calls met / zonder schaduw | aandeel schaduwpass |
|---|---|---|---|---|
| medium | 1024 | ±80 m | 2090 / 1784 | 306 calls (15 %) |
| high | 2048 | ±120 m | 2424 / 2033 | 391 calls (16 %) |
| ultra | 4096 | ±160 m | 5903 / 4657 | 1246 calls (21 %) |

- Elke extra cascade is een extra schaduwpass met eigen frustum-culling. Bij 3 cascades op Ultra (bijv. 40 / 160 / 600 m)
  schatten we +600 tot +1200 draw calls, afhankelijk van hoeveel objecten in de verre cascade vallen.
- three.js r187 heeft hiervoor `CSMShadowNode` (alleen WebGPU) en de oudere `CSM`-addon (alleen WebGL, werkt via
  `onBeforeCompile` en botst met onze eigen shaderaanpassingen voor wind, natheid en mist). Twee aparte implementaties zouden
  de gelijkheid tussen de renderers breken.
- **Besluit:** CSM is in 10.0 nog niet ingebouwd. Lagere profielen zijn niet zwaarder geworden. Als vervolgstap is een
  Ultra-only verre cascade (lage resolutie, alleen grote objecten: gebouwen, bruggen, overkappingen) het meest kansrijk.

## Volumetrische mist (`src/rendering/atmosphere.js`, `fogVariation`)
De bestaande hoogtemist (analytisch geïntegreerd langs de kijkstraal) is uitgebreid met:
- **mistbanken**: de dichtheid varieert in de ruimte (ruisveld in wereldcoördinaten, schaal ~900 m), drijft met de wind mee;
- **grondmist**: een dunne, dichte laag (schaalhoogte 25 m) op spoorhoogte: stralingsmist rond zonsopgang bij weinig wind en
  hoge vochtigheid, en bij mistig weer. Wind boven ~9 m/s laat ze verdwijnen.
- Het zicht (`visibility`) uit het weermodel blijft de bovengrens. Zonnestrooiing in de mist (warme gloed naar de zon toe)
  bestond al en werkt ook in de banken.
- Zelfde formule in WebGL2 (ShaderChunk) en WebGPU (TSL `heightFogNode`). Geen extra draw calls of passes.

## Lichtbalans
- Bij heldere hemel en hoge zon: hemellicht −38 %, omgevingskaart (IBL) −30 %, zon +12 %. Doel: verhouding schaduw/zon
  dichter bij ~1:5, zoals bij echt helder weer. Bij bewolking blijft het diffuse licht ongewijzigd.
- Gemeten effect (zelfde camerastanden, middag): contrast (standaardafwijking luminantie) +1 tot +5 %, gemiddelde helderheid
  gelijk of iets hoger. Het effect is bescheiden.

## Lichtstralen en wolken
- Lichtstralen (godrays, screen-space vanaf de zon) en dynamische wolken met weersovergangen (geleidelijke overgangen,
  naderend onweer, lokale buien en mistbanken langs de route) bestonden al sinds 9.x en zijn behouden.
- **Niet gedaan:** echte volumetrische lichtbundels door stationsoverkappingen (raymarching in de schaduwkaart). Dat vraagt
  een extra volledige-schermpass; nog niet gemeten op echte hardware.

## Vergelijking WebGL2 ↔ WebGPU (volledig rapport)

Opname: `tests/e2e/compare98.cjs`, profiel *high*, `CLEAN=1`, 11 identieke standpunten per renderer (cabine, chase,
stationsperron, luchtbeeld, interieur, avond en nacht), SwiftShader in headless Chromium (software; **geen
hardwaremeting**). Beeld: [`docs/screenshots-10.0/webgl2_vs_webgpu.png`](screenshots-10.0/webgl2_vs_webgpu.png)
(links WebGL2, rechts WebGPU). Twee extra standpunten (Parijs–Lille, zijzicht Gent) zijn niet gehaald: de
WebGPU-opname liep tegen de tijdslimiet van 50 min.

| standpunt | gem. absoluut verschil (0–255) | helderheid WebGL2 / WebGPU |
|---|---|---|
| Oostende cabine 11 u | 10,1 | 106 / 112 |
| Oostende chase | 13,2 | 148 / 153 |
| Oostende luchtbeeld | 25,1 | 131 / 153 |
| Oostende perron | 15,0 | 115 / 121 |
| M7 interieur bovendek | 20,3 | 154 / 155 |
| Gent-Sint-Pieters perron 17:30 | 18,2 | 94 / 110 |
| Gent-Sint-Pieters luchtbeeld | 27,1 | 117 / 126 |
| Luik-Guillemins perron (ICE) | 24,1 | 109 / 132 |
| Brussel–Keulen chase, regen | 18,4 | 146 / 163 |
| Oostende cabine, nacht | 9,7 | 27 / 20 |
| Brugge perron, nacht | 4,8 | 13 / 9 |

Bevindingen:
- **Belichting, lucht, mist, schaduwen, nachthemel en materialen komen overeen**: zelfde zonrichting, schaduwvormen,
  wolken, hoogtemist en ochtendmistbanken (die laatste apart getest). Lampen, borden en displays zijn gelijk.
- **WebGPU is overdag 4–20 % lichter**, 's nachts iets donkerder. Vermoedelijke oorzaak (niet bevestigd): tone mapping en
  omgevingsbelichting lopen bij WebGPU via de node-pijplijn (TSL) en verschillen daar licht. Zichtbaar, beide ogen
  plausibel. Nog niet gelijkgetrokken.
- **Grootste verschillen (luchtbeelden Oostende/Gent, Luik)** zijn geen renderverschil maar laadtijd: in SwiftShader
  haalt WebGL2 ~0,7 fps tegenover ~25 fps voor WebGPU (offscreen). Het bouwen van stadstegels is per frame begrensd; na
  90 s had WebGL2 19 van 88 stadstegels, WebGPU alle 88 na 45 s (`cityprobe`, Gent). Op echte hardware geldt die
  verhouding niet. Gevolg voor de test: WebGL2-luchtbeelden tonen minder stad.
- **Koplampverblinding (cabine nacht)**: bij WebGL2 groter/witter dan bij WebGPU. Vermoedelijk verschil in de bloom-pass; niet onderzocht.
- **Reizigers in het interieur** verschillen per opname (willekeurige bezetting), niet door de renderer.
- Geen ontbrekende objecten, zwarte materialen of shaderfouten in WebGPU.

Conclusie: functioneel gelijkwaardig. Openstaand: helderheid/exposure gelijktrekken, bloom gelijktrekken, en een
herhaling op echte hardware (macOS/Windows), die hier niet beschikbaar is.

## Perronkappen Gent-Sint-Pieters en Brussel-Zuid (Premium Belgium, eerste stap)
De golvende kap van Gent-Sint-Pieters was één gladde plaat; nu dakhuid in twee helften met glazen middenstrook,
dwarsribben om de 3 m, randbalken en middenligger die de golf volgen en V-schoren op elke kolom. Brussel-Zuid: dwarsliggers,
randgoten en langsligger onder de vlakke kap. Beide: lichtlijnen links en rechts (om de 10 m) i.p.v. één lamp per 20 m.
Deterministische benchmark Gent (high, WebGL2): 2463 calls / 6,10 M driehoeken (was 2428–2432 / 5,88–5,90 M):
+1,3 % calls, +3,5 % driehoeken; de winst t.o.v. 9.8 blijft −44 % / −56 %.

## Nog niet gedaan / beperkingen
- Geen CSM (zie boven): voorbij 120 m (high) / 160 m (ultra) rond de camera zijn er geen zonneschaduwen.
- Geen volumetrische wolken met eigen schaduw op de grond buiten de bestaande wolkenschaduwtextuur.
- Alle metingen in software-rendering; geen hardwaremetingen (MacBook Air, HP ProBook) beschikbaar.

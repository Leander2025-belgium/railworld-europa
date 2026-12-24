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

## Nog niet gedaan / beperkingen
- Geen CSM (zie boven): voorbij 120 m (high) / 160 m (ultra) rond de camera zijn er geen zonneschaduwen.
- Geen volumetrische wolken met eigen schaduw op de grond buiten de bestaande wolkenschaduwtextuur.
- Alle metingen in software-rendering; geen hardwaremetingen (MacBook Air, HP ProBook) beschikbaar.

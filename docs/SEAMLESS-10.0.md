# RailWorld Europe 10.0 — Seamless World Engine

## Wat het doet
Bij een doorgaande dienst die over meerdere routes loopt (Continuous Journey, bv. ICE Köln → Frankfurt → München)
wordt het volgende deel **tijdens de rit op de achtergrond** opgebouwd, op een verborgen tweede canvas met een eigen
renderer en wereld. Zodra het volgende deel klaar is en de overgang plaatsvindt (bij de halte aan het einde van het deel),
wordt de actuele toestand overgedragen en het canvas gewisseld, **zonder laadscherm en zonder terug naar het menu**.

Overgedragen: trein en treinnummer, bestemming, fysica-/energietoestand, kilometerteller, reizigers (incl. bestemmingen),
rapport, vertraging (ook als die na het voorbereiden nog veranderde), speeltijd (loopt niet terug: het verkeer van het
nieuwe deel wordt meegestapt), weer (type, natheid, sneeuwdek, rijp, bladfilm), instellingen en beveiligingssystemen
(opnieuw geïnstalleerd voor de nieuwe route, zoals bij de gewone overgang).

- Moment van voorbereiden: zodra de (vertraagde) aankomst aan het einde van het deel binnen 420 s speeltijd ligt
  (`src/gameplay/seamless.js`), zodat er niet de hele rit een tweede wereld in het geheugen staat.
- Nooit meer dan één achtergrondwereld. Mislukt het voorbereiden, dan valt de overgang terug op de bestaande route met
  laadscherm (9.7.1 Continuous Journey 2.0). Is het voorbereiden nog bezig bij de overgang, dan wordt kort gewacht
  (melding, geen laadscherm).
- Uitschakelen: `settings.seamless = false`.
- Alleen in de machinistenmodus (andere modi gebruiken de bestaande overgang).

## Gemeten (SwiftShader, headless — geen hardwaremeting)
`tests/e2e/seamless100.cjs`, ICE Köln–Frankfurt–München, profiel laag, WebGL2:
- voorbereiden op de achtergrond: ca. 32–40 s, terwijl de rit doorliep en bleef renderen;
- de wissel zelf: 25–72 ms; 0 aanroepen van het laadscherm, laadscherm nooit zichtbaar, één canvas na de wissel;
- toestand gelijk (km, energie, reizigers, rapport, vertraging, speeltijd, weer).

## Beperkingen (eerlijk)
- Dit is een **naadloze wissel tussen routes**, geen doorlopende wereld: de wereld van het volgende deel begint op het
  vertrekstation van dat deel. De wissel gebeurt bij de halte waar het deel eindigt (zoals bij de bestaande overgang),
  niet al rijdend op volle snelheid over een routegrens.
- Tijdens het voorbereiden draaien twee renderers tegelijk: op zwakke toestellen kan dat even frames kosten en meer
  geheugen vragen. Op echte hardware (MacBook Air, HP ProBook) is dit nog niet gemeten.
- Routes zonder doorgaande dienst (los kiezen in het menu) gebruiken nog steeds een laadscherm.

## Seamless World 2.0 (10.0, vervolg)

### Eén gedeelde renderer
De achtergrondwereld krijgt een eigen scène, camera, lucht en postprocessing, maar gebruikt **dezelfde WebGL2/WebGPU-renderer
en hetzelfde canvas** als de lopende rit (`createRenderer(…, shared)`, `Renderer({ shared: true })`). Er is dus geen tweede
GPU-context meer: shaderprogramma's en geüploade texturen worden gedeeld. Bij de wissel:
- worden alleen de GPU-bronnen van de oude scène vrijgegeven die de nieuwe scène niet gebruikt (`src/rendering/sceneFree.js`);
- geeft de oude wrapper alleen zijn eigen render targets, omgevingskaart en schaduwkaart vrij (`disposeOwn`);
- blijft het canvas hetzelfde (geen wissel van canvas of invoer meer).
Vóór de wissel compileert de nieuwe wereld haar shaders en uploadt ze haar texturen (`prewarm`, `compileAsync`), zodat het
eerste frame na de wissel geen volledige compilatie meer moet doen. Uitschakelen: `settings.seamlessShared = false` (oude
modus met tweede canvas), `settings.seamlessPrewarm = false`.

Gemeten (`tests/e2e/seamless100.cjs`, ICE Köln–Frankfurt–München, profiel laag, WebGL2, SwiftShader; geen hardwaremeting):

| | gedeeld (10.0 v2) | tweede canvas (10.0 v1) |
|---|---|---|
| voorbereiden op de achtergrond | 34 s (waarvan 2,2 s prewarm) | 31 s |
| wissel zelf | 61 ms | 70 ms |
| langste frame na de wissel | 2,2 s | 6,1 s |
| GPU-contexten tijdens het voorbereiden | 1 | 2 |
| vrijgegeven oude GPU-objecten | 722 in 30 ms | (hele context weggegooid) |
| JS-heap vóór / tijdens / na (MB) | 275 / 637 / 679 | 247 / 582 / 616 |

- Het langste frame na de wissel is in SwiftShader nog steeds 2,2 s (normale frames ~0,5 s): het eerste beeld van een nieuwe
  wereld blijft duur. Op echte hardware niet gemeten.
- De JS-heap was 4 s na de wissel nog niet gedaald: de oude wereld wordt pas bij de volgende garbage collection vrijgegeven.

### Routegrenzen op volle snelheid
Binnen een deel van een doorgaande reis zijn de routes al sinds 9.7.1 samengevoegd tot één doorlopend tracé en één wereld
(`continental.composeJourney`, overgangen gecontroleerd op sprong en knik). Daar is een routegrens geen overgang meer.
Een wissel tussen werelden gebeurt alleen bij de halte waar de trein in werkelijkheid keert (kopstation) of waar de tracés
niet naadloos aansluiten.

`tests/e2e/seamcross100.cjs`: Oostende–Brussel + Brussel–Köln (grens in Brussel-Zuid), vrije camera langs het spoor van 4 km
vóór tot 4 km na de grens met 300 km/h speltijd. Resultaat (WebGL2, SwiftShader): 1122 frames, wereld rond de camera in elk
frame geladen, geen sprong in positie of hoogte, geen laadscherm.
- **Kanttekening:** door de trage softwareframes (~256 ms) en de begrenzing tot 0,1 s per frame ging de camera in echte tijd
  ongeveer 120 km/h. Het laden op de achtergrond loopt in echte tijd, dus op echte hardware bij echte 300 km/h is dit
  strenger en nog niet gemeten.
- JS-heap tijdens deze test: 1,5 GB bij de start, maximaal 2,2 GB (passagiersmodus met verkeer op een samengestelde reis
  van 200+ km). Dat is hoog voor toestellen met 8 GB; het aantal chunks bleef beperkt (12).

### Nog niet gedaan
- Een wissel tussen werelden terwijl de trein rijdt (zonder halte). Dat is nodig voor grenzen die niet in één tracé
  samengevoegd kunnen worden (bijv. andere spoorwijdte) en vraagt een ander startpunt voor de nieuwe wereld.
- Geheugenmeting op echte hardware tijdens ritten van meerdere uren.

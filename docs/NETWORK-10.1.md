# RailWorld Europe 10.1 — netwerk (Connected Europe 7.0)

Uitgangspunt: **geen verzonnen spoorlijnen, haltes of dienstregelingen.** Routes volgen de echte spoorgraaf (OpenStreetMap via
Overture Maps, ODbL). Doorgaande reizen worden samengesteld en gecontroleerd door `tools/routegen/journeys.mjs`: hetzelfde
station in beide routes (UIC/Wikidata), geen sprong (< 25 m), geen kopmaken (< 100°) en geen knik (< 20° over 60 m).
Reizen die een controle niet halen, worden geweigerd en niet weggewerkt. Details per route: `docs/CONNECTED-EUROPE-10.1.md`,
volledige dekking: `docs/NETWORK-101-COVERAGE.md`.

## Omvang (geteld uit `data/routes/index.json`, `data/routes/journeys.json`, `data/trains.json`)
| | 10.0.2 | 10.1 |
|---|---|---|
| Speelbare routes | 180 | **185** |
| Routelengte | 27 131 km | 27 768 km |
| Routehaltes (som over routes) | 3 402 | 3 436 (3 093 unieke namen) |
| Landen | 15 | 15 |
| Doorgaande reizen (één trein, geen overstap) | 15 | **30** |
| Treinmodellen | 197 | 197 |

Het doel van ≥ 200 kwaliteitsroutes is **niet** gehaald (185). Er zijn geen routes toegevoegd die de controles niet halen.

## Prioriteitsverbindingen uit de opdracht
| Verbinding | Status in 10.1 | Hoe |
|---|---|---|
| Brussel – Lille – Calais – Kanaaltunnel – London | **volledig, doorgaand** | `reis:brussel-london` / `reis:london-brussel` (e320/e300) |
| Paris – London | **volledig, doorgaand** | `reis:paris-london` / `reis:london-paris` |
| Amsterdam – Brussel – London | **volledig, doorgaand** | `reis:amsterdam-london` / `reis:london-amsterdam` (596 km) |
| Amsterdam – Arnhem – Oberhausen | **volledig, doorgaand** | `reis:amsterdam-koeln` (RC2) |
| Den Haag – Rotterdam | gedeeltelijk | route `leiden-rotterdam` (Den Haag HS – Delft – Rotterdam); Den Haag Centraal alleen via `denhaag-gouda` (zie CONNECTED-EUROPE §Den Haag) |
| Frankfurt – Basel | gedeeltelijk: speelbaar met overstap | `frankfurt-mannheim` + `mannheim-karlsruhe` + `karlsruhe-basel`; als één trein geweigerd: knik van 160° bij Mannheim Hbf in de routedata |
| Zürich – Milano | gedeeltelijk: speelbaar met overstap | `zuerich-arth-goldau` + `gotthard-basis`; als één trein geweigerd: knik van 21° bij Arth-Goldau (grens 20°) |
| Hamburg – Berlin – München | gedeeltelijk: speelbaar met overstap | `hamburg-berlin`, `berlin-leipzig`, … ; `berlin-dresden` geweigerd (145° bij Leipzig Hbf, kopmaken) |
| Strasbourg – Offenburg | ontbrekend | geen passend regionaal treinmodel (RS4); TGV/ICE rijden er niet |
| Paris – Barcelona | gedeeltelijk | `reis:perpignan-barcelona` doorgaand; Montpellier – Sète niet routeerbaar in het uittreksel |
| Berlin – Warszawa | ontbrekend | Oderbrug Frankfurt (Oder) – Rzepin niet routeerbaar in het uittreksel |
| München – Wien – Budapest | **volledig, doorgaand (nieuw in deze fase)** | `reis:muenchen-budapest` / `reis:budapest-muenchen`, Railjet, 706 km, 94 stations; Wien Hbf zonder kopmaken (knik 6,7° / 4,7°) |

## Kanaaltunnel (route `london-lille`)
Speelbaar: Franse zijde (LGV Nord, Calais-Fréthun), onderzeese tunnelbuis uit echte Overture-segmenten, Britse zijde, HS1,
St Pancras. 160 km/h in de tunnel (Eurotunnel), TVM 430 / KVB, AWS/TPWS in GB; e320 (Class 374) en e300 toegelaten, Class 395
bewust niet door de tunnel. Tunnelverlichting via de tunnelzones van de route. De dienstregeling is een gegenereerd patroon
naar het echte aanbod, geen officiële dienstregeling.

## Lange reizen per treintype
| Treintype | Doorgaande reizen in 10.1 | Getest als rit over de routegrens (seamdrive) |
|---|---|---|
| Eurostar (e320/e300) | London–Paris, London–Brussel, Amsterdam–London, Paris–Brussel (beide richtingen) | ja, WebGL2 en WebGPU |
| TGV (Duplex, POS) | Paris–Marseille, Paris–Montpellier, Paris–Strasbourg, Paris–Karlsruhe, Perpignan–Barcelona | ja (Paris–Karlsruhe, Perpignan–Barcelona) |
| ICE (3, 3neo/406) | Oostende–Frankfurt, Oostende–Köln, Frankfurt–München, Frankfurt–Hannover, Berlin–Amersfoort, Amsterdam–Köln | via de vieruurstest en eerdere RC2-ritten |
| Railjet | München–Wien, München–Wien–Budapest (beide richtingen) | ja, Salzburg en Wien, WebGL2 en WebGPU (nieuw) |
| EuroCity | Berlin–Praha | niet apart in 10.1 |
| Nightjet | **geen** | het treinmodel bestaat, maar de echte Nightjet-lijnen (bv. Zürich–Hamburg, Wien–Hamburg, München–Roma) zitten niet volledig in het netwerk; er is geen Nightjet-dienst op een bestaande reis verzonnen |

Railjet-ritten (`docs/tests-10.1/seamless-nieuw/seamdrive_railjet_*.json`): autopiloot met echte fysica en beveiliging rijdt met
105–116 km/h op de grens af (lijnsnelheid in de aanloop 140–160 km/h), remt naar 57 km/h voor de stationszone van 60 km/h en rijdt
zonder stop over Salzburg Hbf en Wien Hbf; dezelfde trein en pagina, geen laadscherm, geen sprong (grootste positiestap tussen twee metingen 131–245 m
bij tijdversnelling ×6; grens van het script 500 m).

## Seamless bij snelheid
Alle **47 interne routegrenzen** van de 30 doorgaande reizen liggen in een station; de snelheidsdata van het spel geeft daar
**60 km/h** (stationszone). Voor de 43 grenzen van de 28 eerdere reizen is dat per grens gemeten, met 70–300 km/h binnen ± 3 km
(`docs/tests-10.1/seamless-nieuw/seamlimits101.json`, `tests/e2e/seamlimits101.cjs`); voor de 4 grenzen van de nieuwe
Railjet-reizen (Salzburg Hbf, Wien Hbf, beide richtingen) in de seamdrive-rit hieronder (`lineLimitAtBorderKmh` 60). Een overgang op 80/120/160/200/250/300 km/h is dus op **geen enkele** grens toegelaten door de
lijn en is niet getest; snelheden zijn niet verhoogd om dat te kunnen testen. Getest is: een rijdende trein (autopiloot,
echte fysica en beveiliging) die met lijnsnelheid (tot 296 km/h) naar de grens rijdt en er zonder stop over rijdt
(`tests/e2e/seamdrive_rc2.cjs`): geen laadscherm, geen sprong, dezelfde trein en pagina, snelheid niet teruggezet.
Om echte overgangen op hoge snelheid mogelijk te maken, moeten routegrenzen buiten stations kunnen liggen (ROADMAP E6).

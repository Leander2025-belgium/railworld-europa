# Speed Engine 5.0 (RailWorld Europe 9.5)

## Probleem in 9.4
De baanvaksnelheid kwam uit een grove snelheid per stationsvak (`speedProfile`, benaderd) plus een boogsnelheid uit de OSM-geometrie.
Twee fouten maakten het rijden onrealistisch:
- een losse knik in de geometrie gaf een schijnbaar krappe boog;
- de boogformule rekende met ongeveer 160 mm, wat te streng is.

Gemeten over 175 routes (26.822 km) gaf dat 246 snelheidswisselingen per 100 km, 61.201 zones korter dan 1 km en 55 % van de afstand onder de baanvaksnelheid.

## Wat 9.5 doet (`src/world/speedEngine.js`)
1. **Nominale snelheid per 25 m**, op volgorde van voorrang:
   - zones uit de Route Speed Editor (bron `editor`, betrouwbaarheid hoog);
   - echte OpenStreetMap-`maxspeed` (bron `osm`, hoog);
   - het oude stationsvak (`profile`, laag).
2. **Boogstraal**: bepaald uit de koersverandering over 60 m én 180 m; daarna geldt de boogsnelheid V = √(R·(h+I)/11,8) met h+I = 250 mm (HSL 280 mm).
3. **Stations en eindpunten**: stationsvakken krijgen een geschatte beperking (`station`, geschat). Op eindpunten geldt 40 km/h; in kopstations (Hbf) maximaal 60 km/h.
4. **Samenvoegen**: bij het samenvoegen wordt altijd de lagere snelheid gehouden.
   - Balanced: bogen binnen 800 m worden één zone. Een korte versnelling tussen twee beperkingen (korter dan 1 km) verdwijnt. Kleine boogbeperkingen (≤ 10 km/h onder de baanvaksnelheid, korter dan 500 m) vervallen.
   - Realistisch: bogen binnen 400 m worden samengevoegd, de minimumlengte is 300 m en elke boogbeperking blijft gelden.
5. **Elke zone** `{s0, s1, kmh, src, conf, why}` heeft een bron, een betrouwbaarheid en een leesbare reden. Je ziet die in de HUD en in de editor.

## Modi (Instellingen → Rijden)
| modus | gedrag |
|---|---|
| Realistisch | alle boogbeperkingen tellen, kortere zones (min. 300 m); nooit sneller dan Balanced (getest) |
| Balanced (standaard) | zones samengevoegd, geen korte pieken |
| Free Drive | geen afgedwongen limieten. Beveiliging (ATP) en ontsporingsrisico zijn apart in te stellen; je krijgt een waarschuwing "ontsporingsrisico" bij te hoge boogsnelheid |

## HUD
De HUD toont de huidige zone met bron en reden, de volgende zone en een routeprofiel van minstens 20 km vooruit.

## Route Speed Editor (`tools/speed-editor/index.html`)
De editor werkt via de gewone webserver van het spel (`/tools/speed-editor/`).
- Je kiest een route en ziet een grafiek met de nominale snelheid, de boogsnelheid, de zones per bron en de stations.
- Eigen zones zijn toe te voegen met km-bereik, km/h en reden; je kunt ze ook verwijderen.
- Wijzigingen worden opgeslagen in `localStorage` (`rw.speedOverrides.<route>`). Het spel gebruikt ze meteen.
- Export en import gaan als JSON. Een geëxporteerd bestand kan als `speedOverrides` in de routedata worden opgenomen.

## OSM-import
Overpass is vanuit de ontwikkelcontainer niet bereikbaar. Overture bevat voor spoor geen maxspeed (gemeten: 0 van 14.136 segmenten). Daarom draait de import in GitHub Actions: workflow **"Speed: OSM maxspeed import"** (`.github/workflows/speed-osm-import.yml`).

De workflow:
- doet één Overpass-verzoek per route;
- houdt alleen wegen die de routegeometrie volgen (`zonesFromWays` verwerpt kruisende lijnen);
- schrijft `speedZones` plus `speedZonesSource` (ODbL, © OpenStreetMap-bijdragers) in de route-JSON;
- maakt `docs/speed/stats-9.5-osm.json`, `docs/speed/compare-9.4-9.5-osm.md` en `docs/speed/osm-import-report.json`.

Opnieuw uitvoeren gaat via Actions → "Speed: OSM maxspeed import" → Run workflow.

## Vergelijking (gemeten, `tools/speed/profile-stats.mjs` + `tools/speed/compare.mjs`)
Zonder OSM-import (`docs/speed/compare-9.4-9.5-approx.md`):

| | 9.4 | 9.5 |
|---|---:|---:|
| wisselingen | 66.016 (246,1/100 km) | 9.606 (35,8/100 km) |
| zones < 1 km | 61.201 | 4.078 |
| afstand onder baanvaksnelheid | 55,2 % | 24,7 % |
| ideale rijtijd alle routes | 13.386 min | 10.616 min |

De cijfers met OSM-import staan in `docs/speed/compare-9.4-9.5-osm.md` zodra de workflow is gedraaid.

## Beperkingen (eerlijk)
- Waar OSM geen `maxspeed` heeft, blijft de snelheid een benadering (bron `profile`/`station`, betrouwbaarheid laag of geschat). De HUD toont dat.
- OSM-`maxspeed` is de lijnsnelheid volgens vrijwilligers. Het is geen officiële infrastructuurdatabank (zoals RINF), en tijdelijke snelheidsbeperkingen staan er niet in.
- Verkanting is niet per boog bekend; er wordt met één vaste waarde gerekend.

## Tests
`tests/speed95.test.mjs` (9 tests, onderdeel van `npm test`).

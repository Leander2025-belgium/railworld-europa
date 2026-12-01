# Werkelijk geïmplementeerde functionaliteit

| Onderdeel | Status | Waar |
|---|---|---|
| Modulaire architectuur, data-gedreven content | ✅ | `src/*`, `data/*` |
| Offline spelen (lokale three.js, startscripts) | ✅ | `vendor/`, `start-*`, `server.mjs` |
| Route Hamburg–Hannover op ware schaal (175 km), hoogteprofiel, bogen, bruggen | ✅ benaderd tracé | `world/routeCore.js` |
| Chunk-streaming, Web Worker voor terrein, floating origin, ver-terrein | ✅ | `world/world.js`, `terrainWorker.js`, `origin.js` |
| PBR-materialen (procedureel), HDR/ACES, PMREM-omgevingsreflecties, schaduwen, MSAA, bloom, GTAO, kleurcorrectie | ✅ per profiel | `rendering/*` |
| Grafische profielen Low/Medium/High/Ultra/Cinematic/Custom | ✅ | `core/settings.js` |
| Spoor, wissels, zijsporen, bovenleiding, kabelgoten, geluidsschermen, km-borden | ✅ | `railway/trackMesh.js` |
| Ks-seinen, voorseinen, Zs 3, Zs 1, Lf 6/7, PZB-magneten | ✅ | idem + `signalling/` |
| Interlocking: blokken, rijwegen, spoorbezetting, conflictvrij | ✅ | `signalling/interlocking.js` |
| PZB 90, LZB, SIFA, AFB | ✅ (vereenvoudigd) | `signalling/protection.js`, `gameplay/driver.js` |
| ETCS, H/V-, Sh-seinen | ❌ | — |
| 16 stations/haltes, unieke gebouwen, beloopbaar, winkels, automaten, borden, liften | ✅ | `stations/stations.js` |
| 30 treinen, 17 vormfamilies, details, pantografen, deuren | ✅ procedureel | `trains/builder.js`, `shapes.js`, `view.js` |
| Interieurs: 1e/2e klas, restaurant, bistro, dubbeldeks, toiletten, fiets/rolstoel, slaap/lig | ✅ | `trains/interior.js` |
| Interactieve cabine met instrumenten, wissers, zonneklep, stoel, licht | ✅ | `trains/cab.js` |
| Treinfysica (massa, vermogen, trekkracht, Davis, helling, boog, adhesie, slip, P/G/ep, ED, recuperatie, Mg, energie, comfort) | ✅ | `physics/trainPhysics.js` |
| Stoomketel (druk, water, kolen, temperatuur, injector, stoker) | ✅ | idem |
| Autonoom verkeer met dienstregeling, inhalen, haltes, deuren, rode seinen, vertraging | ✅ | `traffic/*` |
| Verstoringen (defect, seinstoring, werk, La, uitval, weer) | ✅ | `traffic/events.js` |
| AI-reizigers (stations + seated in treinen), instancing | ✅ | `passengers/*` |
| Passagiersmodus: lopen, botsingen, trappen, in/uit/overstappen, zitten, tickets, controle | ✅ | `gameplay/passenger.js`, `passengers/player.js` |
| Smartphone: planner (met overstap), tickets, live, vertrek, kaart | ✅ | `ui/ui.js` |
| Conducteurmodus | ✅ | `gameplay/passenger.js` |
| Treindienstleidermodus (2D-spoorbeeld) | ✅ | `ui/dispatcher.js` |
| Weer (9 types, dynamisch), seizoenen, regen/sneeuw, bliksem, wissers, natheid, sneeuwlaag | ✅ | `weather/weather.js` |
| Geluid (synthetisch, 3D/HRTF, Doppler, omroep met spraaksynthese) | ✅ synthetisch | `audio/audio.js` |
| Carrière, examens, XP, salaris, statistieken, rapporten | ✅ | `ui/ui.js`, `main.js`, `data/career.json` |
| Camera's: cabine, achtervolg, buiten, drone, spoor, perron, cinematisch, vrij, foto, te voet, zitplaats | ✅ | `gameplay/game.js` |
| Opslag: auto + 3 slots, migratie | ✅ | `save/save.js` |
| NL/DE/EN/FR | ✅ (cabinelabels NL) | `data/i18n/` |
| Gamepad + touch | ✅ (niet op echt toestel getest) | `core/input.js`, `ui/ui.js` |
| Diagnosescherm | ✅ | F3 |
| Multiplayer | voorbereid, niet speelbaar | `net/protocol.js` |
| WebGPU | ❌ | — |

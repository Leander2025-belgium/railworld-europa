# Werkelijk geïmplementeerde functionaliteit

| Onderdeel | Status | Waar |
|---|---|---|
| 9.0 deel 2: 175 speelbare routes, 26.151 km, 3.009 unieke stations, 15 landen | ✅ gemeten met `tools/coverage.mjs` | `tools/routegen/routes.json`, `data/routes/`, `WORLD_COVERAGE.md` |
| 9.0 deel 2: spoorweggrafen GB, IT, ES, SE, PL, CZ, HU (Overture/OSM) | ✅ | `data/world/network/`, `data/world/stations.json` |
| 9.0 deel 2: koppelroutes (Øresund, Lillebælt, Brenner, Tauern, Gotthard, Basel, Oude Lijn) | ✅ hoofdnet 139 routes / 12 landen | `tools/routegen/routes90b.py` |
| 9.0 deel 2: volledig verbonden Europees net | ⚠ 15 netwerkdelen | `docs/network_components.json` |
| 9.0 deel 2: 16 treintypes voor de nieuwe landen (varianten op bestaande vormfamilies) | ✅ als variant, ❌ niet als unieke 3D-vorm | `tools/trains90.mjs`, `assets/trains/` |
| 9.0 deel 2: compatibiliteit stroom/beveiliging GB, IT, ES, SE, PL, CZ, HU | ✅ | `src/core/compat.js` |
| 9.0 deel 2: routegen lus/Z-opruiming, hoekafronding, tussenpunten, voorrang hoofdstations | ✅ | `tools/routegen/routegen.mjs` |
| 9.0 deel 2: dekkings- en componentenanalyse | ✅ | `tools/coverage.mjs` |
| 9.0 deel 2: streaming bij 316 km/h (SwiftShader-meting) | ✅ | `tests/e2e/speed90.cjs`, `PERFORMANCE.md` |
| 9.0 deel 2: doorlopende reis over meerdere routes zonder hoofdmenu | ✅ | `tests/e2e/xfer90.cjs` |
| 9.0 deel 2: echte GTFS-dienstregelingen, gelicentieerde audio, route-/stationseditors | ❌ | zie LIMITATIONS |
| 9.0 28 nieuwe echte routes (deel 1; toen 70 in totaal, 8 landen) | ✅ | `tools/routegen/routes.json` (`v90`), `data/routes/` |
| 9.0 Landgebruik en gebouwen (OSM/Overture) voor alle nieuwe routes | ✅ | `data/world/lc/` |
| 9.0 Auto-exposure (oogaanpassing) | ✅ | `src/rendering/eyeAdapt.js` |
| 9.0 Profielen Battery Saver … Extreme Reality | ✅ | `src/core/settings.js` |
| 9.0 Geen rendering in een verborgen tabblad | ✅ | `src/main.js` |
| 9.0 Motregen, hagel, rijp/vorst (met adhesie) | ✅ | `src/weather/weather.js` |
| 9.0 Live weer geografisch tijdens de reis (optioneel, offline-terugval) | ✅ | `src/gameplay/game.js` |
| 9.0 Navigatie naar perron, winkel, automaat of uitgang | ✅ | `src/gameplay/assist.js` |
| 9.0 Derdepersoonscamera (eenvoudige avatar) | ✅ | `src/gameplay/game.js`, `src/passengers/player.js` |
| 9.0 Wereldpakketten (downloadbeheer, SHA-256, offline) | ✅ | `src/world/packs.js`, `sw.js`, `tools/worldpacks/` |
| 9.0 Control Center: live prestaties, dekking en datakwaliteit | ✅ | `tools/control/index.html` |
| 9.0 WebGPU-renderer | ❌ niet gebouwd | (WebGL2) |
| 9.0 150 treintypes / 60 cabines | ✅ 156 kopvormen (196 treinen), 185 cabines | `tools/trainmodels/uniq.mjs`, `src/trains/cabVariants.js` |
| 9.0 100 handgebouwde stations | ⚠ 150 parametrische reconstructies, niet maatvast | `src/stations/landmarks*.js` |
| 8.0 Grand Station (galerij, roltrappen, lift, winkels) | ✅ | `src/stations/concourse.js`, `src/stations/vertical.js` |
| 8.0 Winkels met openingsuren en portemonnee | ✅ | `src/gameplay/shops.js` |
| 8.0 Slapen in de nachttrein, nieuwe interieurs | ✅ | `src/gameplay/passenger.js`, `src/trains/interior.js` |
| 8.0 Cabinevarianten (9) | ✅ | `src/trains/cabVariants.js` |
| 8.0 Livreien op GLB | ✅ | `src/trains/glbTrains.js` |
| 8.0 Alpen (rots, sneeuw-, boomgrens) | ✅ | `src/world/terrainCore.js` |
| 8.0 Reisplanner | ✅ | `src/gameplay/planner.js` |
| 8.0 Fotomodus (DOF, brandpunt, camerapad, hoge resolutie) | ✅ | `src/ui/photo.js` |
| 8.0 Museum-showroom | ✅ | `src/ui/museum.js` |
| 8.0 Loopbaan-opdrachten | ✅ | `src/gameplay/contracts.js` |
| 8.0 10.000 km / 70 routes | ❌ (42 routes, ≈ 5.034 km) | `data/routes` |
| Modulaire architectuur, data-gedreven content | ✅ | `src/*`, `data/*` |
| Offline spelen (lokale three.js, startscripts) | ✅ | `vendor/`, `start-*`, `server.mjs` |
| **v3:** 8 routes (1.007,8 km) met OSM-tracé, DEM-hoogtes (Terrarium z12), echte tunnel- en brugposities | ✅ | `data/routes/`, `tools/routegen/` |
| **v3:** importpijplijn Overture/OSM → netwerkgraaf 8 landen (276.180 randen, 14.271 stations), landsgrenzen | ✅ | `tools/import/`, `data/world/` |
| **v3:** randgebaseerde routering met afbuighoek-beperking (geen keren op wissels), multi-kandidaat-stations | ✅ | `world/network.js` |
| **v3:** tunnelbuizen, portalen, tunnelverlichting en -verduistering, geen masten/bomen in tunnels | ✅ | `world/structures.js`, `gameplay/game.js` |
| **v3:** bruggen: stenen boog / stalen vakwerk / betonligger met pijlers tot het maaiveld | ✅ procedureel type | `world/structures.js` |
| **v3:** grensovergangen BE→DE, BE→NL, DE→AT met wissel van beveiligingssysteem + melding | ✅ | `routeCore.countryAt`, `gameplay/driver.js` |
| **v3:** TBL1+, ATB-EG (+Vv), ETCS-, ATC-, ZSI 127-remcurve, ZUB/Signum (sein) | ✅ vereenvoudigd | `signalling/protection.js` |
| **v3:** 23 nieuwe treinen (BE/NL/LU/DK/AT/CH), meterspoor-treinen met smalle wielstellen | ✅ procedureel, gedeelde vormfamilies | `data/trains.json`, `tools/trains/` |
| **v3:** routekeuze in nieuwe-ritscherm, Europakaart (pannen/zoomen, echt net, status per land, klik = start) | ✅ | `ui/ui.js`, `data/world/map.json` |
| **v3:** Deens (5e taal) | ✅ | `data/i18n/da.json` |
| **v3:** lokale wereldserver + Control Center (CPU/RAM/opslag, regio's, importtaken), gzip, Docker | ✅ (Docker-image niet gebouwd in testomgeving) | `server.mjs`, `tools/control/`, `Dockerfile` |
| **v3:** worker-watchdog: time-outs, retry met backoff, herstart, terugval naar hoofdthread | ✅ | `world/world.js` |
| Route Hamburg–Hannover (v2-benadering) | vervangen door OSM-tracé; oude versie in `legacy/` | — |
| Chunk-streaming, Web Worker voor terrein, floating origin, ver-terrein | ✅ | `world/world.js`, `terrainWorker.js`, `origin.js` |
| PBR-materialen (procedureel), HDR/ACES, PMREM-omgevingsreflecties, schaduwen, MSAA, bloom, GTAO, kleurcorrectie | ✅ per profiel | `rendering/*` |
| Grafische profielen Low/Medium/High/Ultra/Cinematic/Custom | ✅ | `core/settings.js` |
| Spoor, wissels, zijsporen, bovenleiding, kabelgoten, geluidsschermen, km-borden | ✅ | `railway/trackMesh.js` |
| Ks-seinen, voorseinen, Zs 3, Zs 1, Lf 6/7, PZB-magneten | ✅ | idem + `signalling/` |
| Interlocking: blokken, rijwegen, spoorbezetting, conflictvrij | ✅ | `signalling/interlocking.js` |
| PZB 90, LZB, SIFA, AFB | ✅ (vereenvoudigd) | `signalling/protection.js`, `gameplay/driver.js` |
| ETCS-DMI, Balise-telegrammen, H/V-, Sh-seinen, landspecifieke seinbeelden | ❌ (alle routes gebruiken Ks-seinen) | — |
| 16 stations/haltes, unieke gebouwen, beloopbaar, winkels, automaten, borden, liften | ✅ | `stations/stations.js` |
| 60 treinen (5.0), 17 vormfamilies, details, pantografen, deuren | ✅ procedureel | `trains/builder.js`, `shapes.js`, `view.js` |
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
| NL/DE/EN/FR/DA | ✅ (cabinelabels NL; treinbeschrijvingen NL) | `data/i18n/` |
| Gamepad + touch | ✅ (niet op echt toestel getest) | `core/input.js`, `ui/ui.js` |
| Diagnosescherm | ✅ | F3 |
| Multiplayer | voorbereid, niet speelbaar | `net/protocol.js` |
| WebGPU | ❌ | — |

## Nieuw in 9.7.1 – Continuous Journey & Stability (branch `continuous-journey-971`)
| Onderdeel | Status | Waar |
|---|---|---|
| Doorgaande dienst over echte overstapstations, kopstations splitsen in delen, onbereikbaar eerlijk gemeld | ✅ unit `cj971` + e2e `cj971` | `src/gameplay/through.js` |
| Overgang met dezelfde trein (fysica, energie, km, rapport, reizigers, vertraging), save/load midden in de rit | ✅ unit + e2e `cj971` | `App.handover()`, `through.js` |
| Destination Intelligence: één bron voor eindbestemming/speelbaar deel/overgang | ✅ unit | `src/gameplay/serviceInfo.js` |
| Dynamische ETA vanaf de huidige plek (beperkingen, tractie, helling, halteertijd) | ✅ unit (≥ 75 % binnen 20 % van AI) | `src/gameplay/eta.js` |
| PZB-uitleg met live waarden (1000/500 Hz, Zugart, toegestane snelheid, afstand) | ✅ unit + schermbeelden (`971_pzb_*.png`) | `restrInfo` |
| Geometry 4.0-detector + kwaliteitsscore per route in het lokale Control Center | ✅ 175 routes | `src/world/geometry.js`, `tools/geometry971.mjs` |
| Speed 6.1: OSM-maxspeed op 6 corridors, audit zonder automatische wijzigingen | ✅ `validate-osm` 32/32, 0 SPAD | `tools/speed/` |
| Bovenleiding 4.0: rechte rijdraad tussen steunpunten, zigzag, draagkabel met hangers | ✅ unit | `src/railway/ocs.js` |
| Geen stationsgebouw aan een tunnelmond | ✅ unit | `portalFreeX` in `stations.js` |
| Tunnels: nooduitgangen (500 m), vluchtwegborden (50 m), kabelgoten, oriëntatieverlichting; bruggen: randbalk/borstwering, kabelgoot | ✅ unit + beelden | `src/world/structures.js` |
| HUD 7.1: vier niveaus, verplaatsbare panelen, indeling per apparaattype, geen afgeknipt paneel | ✅ unit + e2e `hud971` | `src/ui/hudLayout.js` |
| Pauzemenu: snelle opslag met controle na teruglezen, lokale en cloudstatus | ✅ e2e `hud971` | `src/ui/ui.js` |
| Versie 9.7.1 uit één bron, SHA-controle in de service worker | ✅ unit | `tools/version-sync.mjs` |
| Zittende reizigers altijd op een gemodelleerde stoel (M7 beide dekken) | ✅ unit | `src/passengers/trainPax.js` |
| Multiplayer: waakhond voor stille verbindingen, hervatten met dezelfde speler | ✅ server-tests (lokaal) | `src/net/mpClient.js` |
| WebGPU-geheugenlek bij verwijderde chunks gedicht | ✅ e2e `mem971` | `src/rendering/release.js` |
| Contactschaduw onder rijtuigen | ✅ beelden | `src/trains/view.js` |
| Nieuwe cabines (ICE 3neo/ICE 3/M7/AM08/HLE 18), nieuwe geluidsopnames | ❌ niet gedaan | — |

## Nieuw in 9.7 – The Living Railway Revolution (branch `living-railway-97`, P0, P1 en P2)
| Onderdeel | Status | Waar |
|---|---|---|
| Persistent reizigersregister: herkomst, bestemming, overstap, klasse, leeftijd, bagage, ticket, uiterlijk | ✅ unit + e2e `living97` | `src/passengers/ledger.js` |
| Zitplaats per wagen (eigen klasse eerst), staan als 2e klasse vol is, comfortwaarde | ✅ unit + e2e | `ledger.js`, `trainPax.js` |
| Uitstappen alleen aan de bestemming; uitstappers staan vóór de halte bij de deur | ✅ e2e `living97` | `ledger.js`, `trainPax.js` |
| Overstappers lopen naar het perron van hun aansluiting | ✅ e2e (Brugge) | `crowd.js` |
| Treinmassa en halteertijd volgen de werkelijke bezetting | ✅ unit + e2e | `ledger.js`, `traffic.js` |
| Reizigers in de wagens ook in machinistmodus | ✅ e2e | `trainPax.js` |
| Koplampen: fysisch bundelprofiel + realistische lichtsterkte (minder verblinding) | ✅ unit + beeldvergelijking | `src/rendering/headlightBeam.js` |
| Mail 2.0: wachtrij, herpogingen, vervaltijd, foutdiagnose, Control Center-tab | ✅ platformtests | `platform-server/src/mail.mjs`, migratie 006 |
| Cloud Save: recente en favoriete ritten mee gesynchroniseerd | ✅ unit | `src/save/cloud.js` |
| P1: CIE-bewolkte lucht (sneeuw), natte materialen, wolkenschaduwen, treinvervuiling | ✅ unit + beeldvergelijking | `src/weather/surfaceFx.js`, `src/rendering/grime.js` |
| P1: doorkijk M7 (interieur zichtbaar door de ramen, WebGL2 + WebGPU) | ✅ unit + e2e-probe | `src/trains/seePaint.js` |
| P1: zittende reizigers in echte zithouding | ✅ beeld | `src/passengers/people.js` |
| P1: akkers (maïs, tarwe, bieten) per perceel en seizoen | ✅ unit + beeld | `src/world/crops.js` |
| P1: vertrekblokkades uitgelegd in de cabine | ✅ unit | `src/gameplay/departure.js` |
| P1: dienstregeling per dagtype (gesimuleerd patroon) + ingekorte ritten met bestemmingswijziging | ✅ unit + 175 routes | `src/traffic/timetable.js`, `events.js` |
| P1: sectorborden + uitgangsbewegwijzering per land | ✅ unit + beeld | `src/stations/details50.js` |
| P1: ruimteakoestiek (synthetisch model) + lijst geluidsbronnen | ✅ unit | `src/audio/acoustics.js`, `catalog.js` |
| P1: lokale buien, naderend onweer, smeltende sneeuw, mistbanken, bladfilm | ✅ unit | `src/weather/weather5.js` |
| P1: nieuwe treinmodellen (M6, AM08, AM96, HLE 18/21 …), nieuwe referentiestations, hagen/bermen/dieren | ❌ niet gebouwd | zie `LIMITATIONS.md` |
| P2 Loopbaan 4.0 (rollen, werkgevers, bevoegdheden, rooster, loon, beoordeling) | ✅ | `src/gameplay/career4.js`, `src/ui/career4ui.js` |
| P2 Spoorwegmaatschappij (spelgeld) | ✅ spelmodel | `src/gameplay/company.js`, `src/ui/companyui.js` |
| P2 Life Simulation + RailPhone-apps | ✅ | `src/gameplay/life.js`, `src/ui/lifeui.js`, `src/ui/railphone.js` |
| P2 Tram/metro Gent, Antwerpen, Brussel, Luik (OSM) + planner | ✅ lijnen echt, ⚠ frequenties benaderd, ❌ bussen | `data/world/transit/`, `src/city/kusttram.js`, `src/gameplay/transitPlan.js`, `src/ui/transitui.js` |
| P2 Studio: weer, verstoringen, eigen diensten, eigen dienstregeling, validatie, voorvertoning, undo/redo | ✅ | `src/gameplay/studio.js`, `src/ui/studioui.js` |
| P2 Studio: route-/station-/wissel-editor, treinconfigurator | ❌ | zie `LIMITATIONS.md` |
| P3 Multiplayer-alpha (lobby, rollen, sessietrein, deuren, vertrek, rijwegen, chat, hervatten) | ✅ lokaal getest | `multiplayer-server/`, `src/net/`, `src/ui/mpui.js` |
| P3 Publieke multiplayerserver, matchmaking, vrienden, spraak | ❌ | bewust niet publiek |
| P3 Control Center 4.0: storingsmeldingen, multiplayerstatus, softwareversies | ✅ | `platform-server/src/monitor.mjs`, `routes/admin.mjs` |
| P3 Store 4.0: PDF-bestelbevestiging, boekhoudjournaal | ✅ (geen btw-berekening, verkoop uit) | `platform-server/src/pdf.mjs`, `routes/store.mjs` |
| P3 Website 4.0: Routes, Treinen, Handleiding | ✅ | `website-src/build.mjs` |
| P3 Wheaterflow/OVFlow echte koppeling | ⏳ wacht op API-documentatie | `server/hub/providers/ownProjects.mjs` |

## Nieuw in 9.6.2 – The Details Update

| Onderdeel | Status | Waar |
|---|---|---|
| Treindisplays front/zijkant/binnen (bestemming, nummer, volgende halte, via, vertraging, eindpunt, afgeschaft), LED-lopende tekst, dag/nacht, stijlen BE/NL/DE/FR | ✅ e2e `displays962` | `src/trains/displays.js`, `view.js` |
| Displaytekst "nieuwe bestemming" | ⚠ alleen als een rit `destPlanned` heeft; geen gebeurtenis zet dit nu | `displays.js` |
| Halborden vertrek/aankomst en perronborden per land (via, vertraging, afgeschaft, spoorwijziging, binnenkomend, instappen) | ✅ e2e `displays962` | `src/stations/boards.js`, `stations.js`, `concourse.js` |
| Omroepwachtrij (prioriteit, geen overlap of herhaling), kanalen station/trein/cabine, teksten NL/FR/DE/EN, vertrekomroep | ✅ unit + e2e `qol962` | `src/audio/announcer.js`, `audio.js`, `game.js`, `passenger.js`, `announce.js` |
| Kop-/sluitlichten volgens rijrichting, dim-/grootlicht, bundel in mist, natte rails, binnenverlichting in tunnels | ✅ e2e `light962` | `view.js`, `game.js` |
| Nachtcabine: dimbare instrumenten, verlichte knoppen, leeslamp, gloed, ruitreflectie | ✅ e2e `light962` | `cab.js`, `driver.js` |
| Door System 6.0: deurtypes, waarschuwing, knoppen, individuele en selectieve deuren, tractieblokkering, fluitje | ✅ e2e `doors962` | `src/trains/doors.js`, `traffic.js`, `view.js`, `game.js` |
| Boarding 2.0: bij de deuren wachten, eerst uitstappen, conducteur op het perron | ✅ e2e `doors962` | `src/passengers/crowd.js` |
| Zitplaats zoeken / blijven staan in de trein | ❌ | — |
| Sound 5.0: tunnelecho, kust (Oostende), vogels, voetstappen, AI-geluid van de dichtstbijzijnde treinen | ✅ unit (synthetisch) | `src/audio/audio.js`, `ambience.js` |
| Tunnel 3.0: geleidelijke oogadaptatie zonder flits | ✅ unit | `src/world/tunnelLight.js` |
| Regen, ruitenwissers, natte perrons, camera-instellingen | ✅ bestaand (9.x), niet gedupliceerd | `src/weather/`, `settings.js` |
| QoL: recente ritten, favorieten, verlaatbevestiging, HUD-grootte, autosave 5 min, handleiding per trein | ✅ e2e `qol962` + unit | `src/ui/recent.js`, `manual.js`, `ui.js`, `main.js` |
| Recente ritten/favorieten met accountsynchronisatie | ❌ lokaal (localStorage) | — |
| Laadscherm met ritgegevens, hoofdmenu 9.6.2 | ✅ e2e `qol962` | `index.html`, `ui.js` |
| Bugfixes: warmStart-SPAD's, Brussel–Keulen (dubbeltractie), Bern–Lausanne (remcurve), taal Oostende, meldingen in 5 talen | ✅ regressie 175 routes | `traffic.js`, `banking.js`, `driverAI.js`, `infra.js` |
| Geen wit scherm meer vóór een trein met koplampen 's nachts (bloom-grens, WebGL2 + WebGPU) | ✅ unit + beelden (paar 20/21) | `src/rendering/godrays.js`, `renderer.js`, `rendererGPU.js` |
| Veldtest Oostende → Brugge met de M7 (dag en nacht) | ✅ e2e `field962` | `tests/e2e/field962.cjs` |

## Nieuw in 4.0
| Onderdeel | Status | Waar |
|---|---|---|
| Corridor-import Overture/OSM: gebouwen, landgebruik, landbedekking, water, wegen | ✅ | `tools/import/overture_corridor.py` |
| Landgebruikraster 8 m + objecttegels voor alle 8 routes | ✅ | `tools/import/landcover_raster.mjs`, `data/world/lc/` |
| Terreinkleur en -textuur per echt perceel (akker met rijen, weide, bos, bebouwing, water …), seizoenen | ✅ | `src/world/terrainCore.js`, `src/world/osmFeatures.js` |
| Water verlaagt het maaiveld, wateroppervlak, waterlopen als lint | ✅ | `terrainCore.js`, `osmFeatures.js` |
| Echte gebouwvoetafdrukken (≤650 m), zadel-/platte daken, regionale gevelstijlen, nachtverlichting | ✅ (afgeleide hoogte/stijl) | `osmFeatures.js` |
| OSM-wegen als linten met markering, fietspaden | ✅ (geen bruggen) | `osmFeatures.js` |
| 9 boomsoorten, 3 varianten, LOD0/LOD1/impostor, wind, alfa-mipcompensatie | ✅ | `src/world/trees.js` |
| Plaatsing van vegetatie volgens landgebruik en regio, riet langs water | ✅ | `src/world/vegetation.js` |
| Nieuwe stuurcabine (lessenaar, A-stijlen, zijramen, stoel, wisser), thema per land | ✅ (één gedeeld model) | `src/trains/cab.js` |
| Instelbare FOV, kijkhoek, camerabeweging | ✅ | `src/core/settings.js`, `src/ui/ui.js` |
| Beveiligingsweergave per land (TBL1+, ATB-EG, DMI-achtig voor ETCS/ATC/ZSI) | ✅ | `cab.js`, `src/gameplay/driver.js` |
| Compacte HUD met 3 modi, versleepbaar | ✅ | `src/ui/ui.js`, `src/ui/style.css` |
| Nationale seinkoppen, snelheidsborden, krokodillen (BE) | ✅ (logica blijft Ks) | `src/railway/trackMesh.js` |
| Bovenleiding per land (masten, portieken, jukken, dubbele draad DC) | ✅ | `trackMesh.js` |
| 3D-betondwarsliggers met klemmen (hoofdsporen) | ✅ | `trackMesh.js` |
| Nieuwe wolkenshader (domeinvervorming, zelfschaduw, cirrus) | ✅ | `src/rendering/renderer.js` |
| Live weer via Open-Meteo | ⚠️ code aanwezig, netwerkoproep niet getest | `src/weather/weather.js` |
| Alle 53 treinen op alle routes kiesbaar (waarschuwing bij andere spoorwijdte) | ✅ | `src/ui/ui.js` |
| WebGPU, TAA, volumetrische wolken, gescande PBR-texturen | ❌ | zie `LIMITATIONS.md` |

## Nieuw in 6.0
* **Doorlopende reizen**: 7 reizen over meerdere routes in één wereld, zonder laadscherm (`src/world/continental.js`).
* **Eigen GLB-treinen**: ICE 3, TGV Duplex en NMBS M7 (9 modellen, CC0, 3 LOD-niveaus, draaiende wielstellen, schuifdeuren).
* **Drie cabines op de echte voorruit** (ICE 3, TGV Duplex, M7) en een **nieuw M7-dubbeldeksinterieur**.
* **Drie megastations**: Liège-Guillemins, Frankfurt (Main) Hbf, Oostende (reconstructies).
* **Nationale seinregels**: dodemansinrichting, seinvorm en seinbeeldnamen per land.
* **3 nieuwe routes**: Innsbruck – Brenner, Gouvy – Luik, Frankfurt – Mannheim.
* **Pijltjesbediening voor alle treintypes**:
  - ↑ tractie+, ↓ rem+, → tractie−, ← rem−, spatie noodrem;
  - WASD blijft als alternatief;
  - een permanente, klikbare toetsenbalk met tractie- en rempercentage;
  - aanpasbare bindingen in de instellingen.
* **Camera** wordt niet meer door perronoverkappingen geblokkeerd.

## Nieuw in 5.0
| Onderdeel | Status | Waar |
|---|---|---|
| Assetpipeline: licentiecontrole aan de bron, download, SHA-256, glTF-Transform-optimalisatie, WebP, LOD1 | ✅ | `tools/assets/fetch_assets.mjs`, `sources.json` |
| 38 GLB-assets (CC0 / CC-BY 4.0 / MIT) met manifest en licentieoverzicht | ✅ (doel was ≥ 100) | `assets/` |
| AssetManager: laden met cache, normalisatie, instancing, LOD, skeletanimatie | ✅ | `src/assets/AssetManager.js` |
| Assets in het landschap volgens echt landgebruik (vee, hekken, rotsen, struiken, bloemen, vossen) | ✅ | `src/assets/scatter.js` |
| Stationsgebouw, hal, wachtzaal, winkel, lounge, stationsplein en geanimeerde reizigers voor alle `city`/`town`-stations | ✅ generiek gebouw | `src/stations/stations.js` |
| 7 nieuwe treintypes (60 totaal) | ✅ procedureel | `data/trains.json`, `src/trains/` |
| TGV-cabine (TVM 430, KVB, manipulator, GSM-R) en NMBS M7-cabine (TBL1+, DIS) | ✅ (6 cabine-indelingen, doel was 15) | `src/trains/cab.js` |
| Compatibiliteit trein/route met sandbox-modus | ✅ | `src/core/compat.js` |
| 11 nieuwe routes (19 totaal, 2.407,9 km), Frankrijk speelbaar (Paris Nord – Lille-Europe) | ✅ (doel was 20 routes / 3000 km) | `data/routes/` |
| Doorreizen zonder menu op 14 overstapstations | ✅ (Frankfurt → Alpen ontbreekt) | `data/routes/connections.json`, `src/main.js`, `src/ui/ui.js` |
| Profielen Batterijbesparing, Zeer laag, Fotorealistisch | ✅ (fotorealisme niet bereikt) | `src/core/settings.js` |
| 15 architectonisch nagebouwde stations | ❌ | — |
| Opgenomen geluiden, WebGPU | ❌ | — |

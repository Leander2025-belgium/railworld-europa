# Implementatiestatus RailWorld Europe 10.0.0-rc.1: afgesproken onderdelen

Peildatum 2026-12-26. Gecontroleerde code: branch `next-generation-100`.

Dit document legt elk afgesproken onderdeel naast wat er werkelijk in de code en de gegevens staat. Bronnen zijn de
opdracht "10.0 — Next Generation" en de vervolgopdrachten van 24 en 25 december 2026. Gecontroleerd is in de code (bestanden,
gegevens, modelmanifest) en niet alleen in de documentatie.

**Geslaagde tests betekenen niet automatisch dat een ontwikkelingsdoel gehaald is.** Een groene test bewijst dat iets werkt
zoals het gebouwd is, niet dat het de kwaliteit heeft die gevraagd werd. Subjectieve doelen, zoals "AAA-niveau",
"herkenbaar", "duidelijk zichtbaar verschil met 9.8" of "zo dicht mogelijk bij echte spoorwegfotografie", kunnen alleen
door de eigenaar beoordeeld worden. Zie `docs/TESTPROCEDURE-10.0.md`.

**Legenda**
- ✅ **volledig**: gebouwd, in het spel werkend en getest, zonder bekende grote beperking.
- 🟡 **gedeeltelijk**: werkt, maar niet zoals volledig gevraagd. De beperking staat erbij.
- ❌ **ontbreekt**: niet gebouwd.
- ❓ **niet meetbaar hier**: vraagt echte hardware of een oordeel van de eigenaar.

## Samenvatting

| | ✅ | 🟡 | ❌ | ❓ |
|---|---|---|---|---|
| Aantal regels hieronder | 105 | 50 | 11 | 4 |

**Hoofdpunten die 10.0 nog niet volledig maken**
1. **Niets is op echte hardware getest.** Er zijn geen FPS-metingen op een MacBook Air of HP ProBook, en iOS en Android zijn
   alleen in emulatie getest.
2. **Seamless World:** een wereldwissel terwijl de trein rijdt (zonder halte) ontbreekt.
3. **Treinen:**
   - 17 treintypes staan in de nieuwe Blender-pijplijn;
   - HLE 13, de klassieke ICE 3, de Stadler FLIRT en de goederenwagons zijn oude procedurele modellen;
   - de HLE 19 bestaat niet in het spel;
   - deuren, pantografen en koppelingen zijn procedureel;
   - er zijn geen vuil- of slijtagetexturen per model.
4. **Geluid:** de treinspecifieke klank komt uit modelparameters, niet uit opnames van het echte type.
5. **Stations:** alleen de vier Belgische referentiestations zijn in 10.0 herbouwd. De andere 14 prioritaire stations
   (Antwerpen-Centraal, Frankfurt Hbf, …) zijn niet opnieuw opgebouwd.
6. **OVFlow en Wheaterflow:** de adapters zijn klaar, maar niet aangesloten. De API-documentatie van de eigenaar ontbreekt
   nog; er worden geen endpoints verzonnen.
7. **Rendering:** TAA, cascaded shadow maps, volumetrische wolken en 8K-texturen ontbreken.
8. **Vertalingen:** nieuwere schermen zijn grotendeels alleen in het Nederlands (Europese reisplanner, RailPhone,
   prestatietest).
9. **Desktopinstallatiepakketten:** de workflows voor de Windows-EXE en Linux AppImage/DEB bestaan (sinds 9.5), maar zijn
   voor 10.0.0-rc.1 niet gebouwd. Er zijn nu installatiescripts voor het ZIP.

---

## 1. Bestaande game analyseren en herstellen
| onderdeel | status | toelichting |
|---|---|---|
| Herstelversie bewaren | ✅ | 9.8 op `main`, tag `v9.8.0`, onaangeroerd. |
| Bugs, regressies, technische schuld | ✅ | Zie `CHANGELOG.md` en `docs/tests-10.0/TESTREPORT-10.0.md`. Laatste ronde: 4 oorzaken van lange blokkades, 2 roodseinpassages, adhesie van 16 varianten, ICNG zonder romp. |
| Geen routes, treinen, stations of modi verwijderd | ✅ | 175 routes, 196 treintypes, 3 014 stations (`WORLD_COVERAGE.md`, opnieuw gemeten). |
| Alle knoppen en instellingen werken | 🟡 | Gecontroleerd in fase F1 en met e2e-tests op de belangrijkste schermen. Niet elke combinatie is handmatig nagelopen. |
| Onderscheid geïmplementeerd / gedeeltelijk / ontbrekend | ✅ | Dit document. |

## 2. Graphics engine
| onderdeel | status | toelichting |
|---|---|---|
| WebGPU met WebGL2-fallback | ✅ | Beide renderers: 175/175 routes zonder fouten. |
| Physically Based Rendering | ✅ | |
| Globale verlichting (waar haalbaar) | 🟡 | GTAO (ultra en cinematic) en gebakken AO in de Blender-modellen. Geen echte GI. |
| Dynamische schaduwen met hoge resolutie | 🟡 | Tot 4096² (ultra), maar geen cascades: voorbij 120 m (high) of 160 m (ultra) zijn er geen zonneschaduwen. |
| Reflecties op treinen, ramen en natte oppervlakken | ✅ | SSR (vanaf high) en fysisch treinglas. |
| Volumetrische mist | ✅ | Variabele dichtheid, hoogte en mistbanken. |
| Volumetrische wolken | ❌ | Wolkenlaag met wolkenschaduwtextuur. Geen volumetrische wolken. |
| Lichtstralen | 🟡 | Lichtkegels van lantaarns. Geen geraymarchte stralen door overkappingen of wolken. |
| Atmosferische verstrooiing, zonsopgang en zonsondergang | ✅ | |
| Automatische oogaanpassing | ✅ | `src/rendering/eyeAdapt.js` |
| Ambient occlusion | ✅ | GTAO en gebakken AO. |
| Temporal anti-aliasing | ❌ | SMAA in plaats van TAA. |
| 2K- en 4K-texturen | 🟡 | KTX2-pijplijn. 4K-scans in cinematic en extreme. Niet voor alle materialen. |
| Optionele 8K-texturen | ❌ | |
| Dynamische scherptediepte | 🟡 | Alleen in de fotomodus (bokeh), niet tijdens het rijden. |
| Nachtverlichting, nachthemel (maan, sterren) | ✅ | |
| Bewegingsonscherpte | ✅ | |
| Regen op ramen en voorruit | ✅ | |
| Natte spoorstaven, plassen, sneeuw, ijs | ✅ | |
| Gelijkwaardigheid WebGL2 ↔ WebGPU | 🟡 | Functioneel gelijk. WebGPU is overdag 4–20 % lichter en de bloom verschilt (`docs/RENDERING-10.0.md`). |
| Foto-realisme "zo dicht mogelijk bij echte foto's" | ❓ | Oordeel van de eigenaar op echte hardware. |

## 3. Treinmodellen (Blender)
De Blender-pijplijn (`tools/blender/`) bouwt nu 17 treintypes, met LOD0/1/2 en een SHA-256-manifest:
`nmbs_m7`, `nmbs_m6`, `nmbs_am08`, `nmbs_am96`, `nmbs_am80`, `nmbs_hle18`, `nmbs_i11`, `ice408` (ICE 3neo),
`ice411` (ICE T), `ice4`, `tgv_duplex`, `eurostar` (e320), `ns_icng`, `ns_virm`, `obb_railjet`, `br193` (Vectron) en
`pkp_eu44`. De overige 152 treintypes met een GLB komen uit de oudere procedurele generator (`tools/trainmodels`).

| prioritaire trein | status | toelichting |
|---|---|---|
| NMBS M7, M6, AM08, AM96, AM80, HLE 18 | ✅ | Blender |
| NMBS HLE 19 | ❌ | Bestaat niet in het spel (geen treintype). |
| NMBS HLE 13 | 🟡 | Alleen als `lineas_hle13`, oud procedureel model. |
| ICE 3neo, ICE 4, ICE T | ✅ | Blender |
| ICE 3 (klassiek) | 🟡 | `ice3` en `db_et403` zijn oude procedurele modellen. |
| TGV Duplex, Eurostar e320 | ✅ | Blender |
| NS VIRM, NS ICNG | ✅ | Blender (ICNG in deze ronde hersteld). |
| ÖBB Railjet, Siemens Vectron | ✅ | Blender (Taurus-loc + Railjet; BR 193) |
| Stadler FLIRT | 🟡 | `flirt`, `ns_flirt`, `mav_flirt`, `keolis_flirt_dd`: oude procedurele modellen. |
| Europese goederenwagons | 🟡 | Procedureel, niet in Blender. |

| eis per trein | status | toelichting |
|---|---|---|
| Correcte afmetingen en verhoudingen | 🟡 | Uit `data/trains.json`, vormen naar referentiefoto's. Benaderingen, geen bouwtekeningen. |
| Draaistellen, werkende wielstellen | ✅ | |
| Pantografen, bewegende koppelingen, deurmechanismen | 🟡 | Ze werken in het spel, maar procedureel: niet als Blender-onderdelen en niet treinspecifiek. |
| Transparante ramen | ✅ | Echte raamopeningen in de Blender-modellen. |
| Volledig uitgewerkte interieurs | 🟡 | M7 volledig, met een beloopbaar dubbeldek. Andere treinen hebben een algemene interieurkit per klasse (stoelen, rekken, lichtlijnen), niet treinspecifiek. |
| Binnenverlichting | ✅ | |
| Detailniveaus (LOD) | ✅ | LOD0/1/2 |
| Bestemmingsdisplays, kop- en sluitseinen | ✅ | |
| Vuil, slijtage, weersinvloeden | 🟡 | Shaderlaag op elk rijtuig (`src/rendering/grime.js`). Geen eigen texturen per model. |
| "Duidelijk zichtbaar kwaliteitsverschil met 9.8" | ❓ | Oordeel van de eigenaar. Vergelijkingsbeelden: `docs/screenshots-10.0/`. |

## 4. Interactieve stuurcabines
| onderdeel | status | toelichting |
|---|---|---|
| Snelheidsmeter, tractie- en remhendel, remdrukmeters | ✅ | |
| ETCS-DMI, TBL1+, PZB/LZB, SIFA, ATB, KVB | ✅ | Landspecifiek: `src/signalling/` |
| Batterij, pantograaf, hoofdschakelaar | ✅ | Toetsen 1, P, O en klikbaar. |
| Ruitenwissers met verschillende snelheden | ✅ | Uit, interval, continu (toets I). |
| Zonneschermen, cabineverlichting, instrumentverlichting | ✅ | Instrumentdimmer 100/65/35 % (N). |
| Deurbediening, zandstrooier, noodrem | ✅ | |
| Treinradio | 🟡 | GSM-R-meldingen. Geen volledig bedienbare radio. |
| Verwarming en ventilatie | ✅ | Toets X, ]/[ |
| Koude start, stuurpostwissel, remproef | ✅ | |
| Eigen herkenbare cabine per belangrijke trein | 🟡 | Vlaggenschipcabines voor een deel van de treinen. De rest gebruikt de algemene cabinekit, met een vorm per familie. |

## 5. Railway Physics 5.0
| onderdeel | status | toelichting |
|---|---|---|
| Tractie per snelheid, acceleratie, massa incl. reizigers en lading | ✅ | |
| Rol- en luchtweerstand, hellingen, verkanting | ✅ | |
| Adhesie, wielslip, wielblokkering | ✅ | 16 adhesiewaarden in deze ronde gecorrigeerd. |
| ED-, pneumatische en regeneratieve rem; remleiding per rijtuig; vertraging | ✅ | |
| Koppelkrachten, energieverbruik | ✅ | |
| Draaistel- en cabinebewegingen | ✅ | |
| Zijwind | ✅ | Nieuw in 10.0. |
| Weersinvloeden | ✅ | |
| Echte technische gegevens | 🟡 | Waar beschikbaar. Anders gedocumenteerde aannames; geen meetdata per treintype. |

## 6. European Railway Network 5.0 en Infrastructure 5.0
| onderdeel | status | toelichting |
|---|---|---|
| 15 landen, 175 routes, 26 148 km | ✅ | Behouden. |
| Eén aaneengesloten net | 🟡 | 17 netwerkdelen. Het grootste deel telt 137 routes, 17 667 km en 12 landen. |
| Oostende → … → Wenen zonder hoofdmenu | 🟡 | Mogelijk als drie doorgaande reizen na elkaar: Oostende–Frankfurt, Frankfurt–München, München–Wien. Niet als één reis. |
| Meersporige lijnen, wissels, bovenleiding, bruggen, tunnels, viaducten | ✅ | |
| Rangeerterreinen, goederenstations, depots | 🟡 | Waar OSM ze heeft en de route ze opbouwt. Niet overal. |
| Overwegen, kilometerpalen, snelheidsbeperkingen, landspecifieke seinen | ✅ | |
| Elektrificatiesystemen | ✅ | |
| Verschillende spoorbreedtes | 🟡 | Geen overgang tussen spoorbreedtes in het spel. Daarom kan een wereldwissel tijdens het rijden nog niet. |
| Ontbrekende OSM-imports voltooien | 🟡 | Voor Oostende–Brussel echte 3e en 4e sporen. De OSM-kilometerpalen en -wissels voor de resterende routebestanden uit 9.8 zijn niet in 10.0 afgewerkt. |
| Geen verzonnen spoorverbindingen | ✅ | |

## 7. Stations 5.0
| onderdeel | status | toelichting |
|---|---|---|
| Oostende, Brugge, Gent-Sint-Pieters, Brussel-Zuid | ✅ | Betreedbare hal: kolommen, daglichtkap, glasgevels, schuifdeuren, roltrap, lift, café, loketten, automaten, klokken met speltijd, vertrek- en aankomstborden. Maten zijn **geschat**, zonder bouwtekeningen. |
| Brussel-Centraal, Brussel-Noord, Antwerpen-Centraal, Luik-Guillemins | 🟡 | Stations uit 9.x. Niet herbouwd in 10.0. |
| Amsterdam C, Rotterdam C, Köln, Frankfurt, Berlin, München, Paris Nord, Zürich, Wien, St Pancras | 🟡 | Stations uit 9.x. Niet herbouwd in 10.0. |
| Straat → perron → instappen → zitten zonder teleportatie | ✅ | |
| Dynamische perronwijzigingen, omroepen in de lokale taal | ✅ | |
| Dynamische stationsverlichting (tijd, weer, daglicht, openingsuren) | ✅ | `src/stations/light100.js` |
| Stationspersoneel, schoonmakers, winkelpersoneel | ✅ | |
| Reizigersstromen (spits, weekend, feestdagen) | ✅ | |
| Bereikbaarheid van alle perrons (4 referentiestations) | ✅ | Gecontroleerd met grid-pathfinding (`tools/stationcheck.mjs`). |

## 8. Living Europe
| onderdeel | status | toelichting |
|---|---|---|
| Voetgangers, auto's, vrachtwagens, bussen | ✅ | |
| Trams en metro | ✅ | Gent, Antwerpen, Brussel, Luik en de Kusttram, met echte lijnen. |
| Fietsers | 🟡 | Fietsenstallingen en fietsen staan in de stad. Geen rijdende fietsers. |
| Verkeerslichten | 🟡 | Aanwezig in het straatbeeld. Geen volledig gestuurde kruispunten. |
| Winkels met openingsuren, hotels, appartementen | ✅ | |
| Water, landbouw, industrie, bergen | ✅ | |
| Scheepvaart Oostende | 🟡 | Er varen schepen. De beweegbare bruggen zijn niet geanimeerd. |

## 9. Live World 3.0
| onderdeel | status | toelichting |
|---|---|---|
| OVFlow-integratie | 🟡 | De adapter is klaar (`server/hub/providers/ownProjects.mjs`), maar niet aangesloten: de API-documentatie van de eigenaar ontbreekt. |
| Wheaterflow-integratie | 🟡 | Idem. Actueel weer werkt via de bestaande open bronnen. |
| Echte vertrektijden (BE/NL realtime, DE dienstregeling) | ✅ | Live World-modus |
| Onderscheid echt / geschat / gesimuleerd | ✅ | |
| Offline fallback | ✅ | |

## 10. Sound Engine 3.0
| onderdeel | status | toelichting |
|---|---|---|
| Treinspecifieke motor- en omvormerklank, deurwaarschuwing, hoorn | 🟡 | Per treintype, maar uit **modelparameters**. 18 vrij gelicentieerde opnames uit 9.8 spelen mee. Geen opnames van het echte type. |
| Compressoren, ventilatoren, remmen, wielen, flens, wissels, pantograaf | ✅ | |
| Doppler, 3D-positie, tunnelgalm, stationsakoestiek, gedempt in de trein | ✅ | |
| Regen op de voorruit, wind volgens snelheid, passerende treinen | ✅ | |
| Meertalige stationsomroepen | ✅ | |
| Surround | 🟡 | Ruimtelijk via Web Audio (HRTF of stereo). Geen expliciete 5.1-uitvoer. |
| "Aanzienlijk betere geluidskwaliteit" | ❓ | Oordeel van de eigenaar. |

## 11. Intelligent verkeer en verkeersleiding
| onderdeel | status | toelichting |
|---|---|---|
| AI-treinen, rijwegen, blokbeveiliging, conflictcontrole, voorrang, inhalen, tegenspoor | ✅ | |
| Goederentreinen, keren aan eindstations | ✅ | |
| Rangeerbewegingen | 🟡 | Voor de speler (zijsporen, stuurpostwissel tot 40 km/h). AI-rangeren is beperkt. |
| Verstoringen, spoorwerken, omleidingen, vertragingsvoortplanting | ✅ | 15 soorten verstoringen en verkeersleiding (aansluitingen, inkorten). |
| Geen botsingen, impasses of roodseinpassages | ✅ | 175 routes: 0 roodseinpassages, 0 lange blokkades. 4-uursritten: idem. |

## 12. Spelmodi en gameplay
| onderdeel | status | toelichting |
|---|---|---|
| Machinist, reiziger, conducteur, verkeersleider | ✅ | |
| Rangeerder | 🟡 | Rangeren kan in de machinistenmodus. Geen aparte modus. |
| Carrière (opleiding, examens, bevoegdheden) | ✅ | Career 4.0 |
| Vrije wereld, Live World, fotomodus, scenario-editor, museum (collectie) | ✅ | |
| Multiplayer | 🟡 | Zie §13. |
| Operationele gebeurtenissen (defecten, spoorwerken, weer, vervangtreinen) | ✅ | |

## 13. Multiplayer
| onderdeel | status | toelichting |
|---|---|---|
| Meerdere spelers per sessie (2–8) met rollen | ✅ | Alpha, lokaal en sandbox. Belastingstest: 10 sessies, 80 spelers lokaal. Geen capaciteitsclaim voor een server. |
| Gesynchroniseerde tijd, weer, sessietrein, deuren, vertreksein | ✅ | |
| Gesynchroniseerde seinen en wissels | 🟡 | Het vertreksein is gesynchroniseerd. Geen volledig gedeelde seingeving en wissels in de wereld. |
| Automatisch opnieuw verbinden, validatie op de server, misbruikbeveiliging | ✅ | |
| Publieke en private servers | 🟡 | Private sessies met code. Publiek staat bewust uit tot de eigenaar beslist (`MP_ENABLED=0`). |
| Singleplayer zonder internet | ✅ | |

## 14. Gebruikersinterface
| onderdeel | status | toelichting |
|---|---|---|
| HUD-inhoud (snelheid, toegestaan, volgende beperking, sein en afstand, station en afstand, ETA, vertraging, tractie, remdruk, helling, deuren, pantograaf, beveiliging) | ✅ | |
| HUD-modi | ✅ | Beginner, standaard, expert, immersief; daarnaast uitgebreid, compact, cabine of uit (F7). |
| Hoofdmenu, Europese kaart, treinselectie, dienstregeling, instellingen | ✅ | |
| Nederlands, Frans, Duits, Engels | 🟡 | Basisinterface in 4 talen (+ Deens). Nieuwere schermen, zoals de Europese reisplanner, delen van de RailPhone en de prestatietest, zijn grotendeels alleen Nederlands. |

## 15. Performance Engine
| onderdeel | status | toelichting |
|---|---|---|
| Asynchrone streaming, instancing, frustum culling, LOD, KTX2, Draco/meshopt, dynamische resolutie, automatische kwaliteit | ✅ | |
| ≥ 30 % minder renderbelasting in een zware stationsscène | ✅ | −42 % draw calls, −57 % driehoeken (deterministisch, SwiftShader). |
| Profielen: Battery Saver, Low, Medium, High, Ultra, Extreme Reality, Cinematic, Apple Silicon | ✅ | Plus mobiele profielen. |
| Benchmark voor de eigenaar (FPS, frametijden, geheugen, export) | ✅ | Instellingen → Prestaties. Export als JSON of CSV. |
| 30 FPS op lichtere toestellen, 60 FPS op krachtigere | ❓ | **Niet gemeten**: geen echte hardware beschikbaar. |
| Geheugen | 🟡 | JS-heap tot 2,2 GB in de passagiersmodus op een samengestelde reis van 200+ km (SwiftShader). Hoog voor toestellen met 8 GB; testpunt voor de eigenaar. |

## 16. Distributie
| onderdeel | status | toelichting |
|---|---|---|
| Volledig ZIP met SHA-256 | ✅ | Concept-release, twee delen. |
| Installatiescripts macOS, Windows, Linux (samenvoegen en controleren) | ✅ | `tools/release/`, getest op de echte releasedelen (Linux: sh en PowerShell 7). **Niet getest op echte macOS of Windows.** |
| Windows-installatiepakket (EXE), Linux AppImage/DEB | 🟡 | De workflows bestaan sinds 9.5, maar zijn voor 10.0.0-rc.1 niet gebouwd. |
| macOS: browserervaring | ✅ | Geen native app. Het spel draait in de browser via de lokale server. |
| Online browserversie op de eigen server | 🟡 | De installatie werkt in de sandbox (update, rollback en herinstallatie getest). De productieserver is bewust nog niet bijgewerkt. |
| Mobiele browser | 🟡 | Werkt in emulatie. Echte iPhone en Android zijn niet getest. |
| Offline wereldpakketten, updates, herstel, cloud saves, licenties, downloadbeheer, rollback | ✅ | Platform 9.4/9.5, in de sandbox getest met 10.0. |

## 17. Assets en licenties
| onderdeel | status | toelichting |
|---|---|---|
| Eigen Blender-modellen, Poly Haven, ambientCG, vrij gelicentieerde geluiden | ✅ | Automatische licentiecontrole. Referentiefoto's zitten niet in de ZIP. |
| Licenties van dienstregelingsbronnen (iRail, gtfs.de) voor verkoop | 🟡 | Moeten vóór commerciële verkoop schriftelijk bevestigd worden. Betalingen blijven uit. |

## 18. Kwaliteitscontrole
| onderdeel | status | toelichting |
|---|---|---|
| Regressie alle routes, beide renderers | ✅ | 175/175 in WebGL2 en in WebGPU. |
| Fysica, remmen, seinen, wissels, deuren, multiplayer, offline, installatie, update, rollback | ✅ | `npm test` 695/695, servers 52/52 en 11/11, sandbox. |
| Lange internationale ritten | ✅ | 4 uur, 9 reizen. |
| Streaming bij 300 km/h | 🟡 | Getest met 300 km/h speltijd. Door de trage softwareframes was dat in echte tijd ongeveer 120 km/h. |
| Regen, sneeuw, nacht | ✅ | |
| Visuele vergelijking met 9.8 | ✅ | `docs/screenshots-10.0/` |
| Gameplay-opnames (video) | ❌ | Geen nieuwe video's voor 10.0. Alleen screenshots. |
| Tests op echte hardware | ❌ | Niet beschikbaar in de ontwikkelcontainer. |

## Seamless World 2.0 (vervolgopdracht)
| onderdeel | status | toelichting |
|---|---|---|
| Geen laadscherm bij doorgaande diensten | ✅ | |
| Eén gedeelde renderer en GPU-bronnen | ✅ | |
| Voorspellend laden, prewarm van shaders en texturen | ✅ | |
| Routegrenzen op volle snelheid binnen een samengesteld tracé | ✅ | |
| Wereldwissel terwijl de trein rijdt (zonder halte) | ❌ | Wissels gebeuren bij de halte waar het deel eindigt. |
| Losse routes uit het menu zonder laadscherm | ❌ | |
| Geheugen bij wereldwissels gemeten | 🟡 | Gemeten in SwiftShader. Op hardware niet. |

## Premium Belgium (vervolgopdrachten)
| onderdeel | status | toelichting |
|---|---|---|
| Vier herbouwde stations | ✅ | Zie §7. |
| Echte 3e en 4e sporen, geluidsschermen, tussenstations (Maria-Aalter, Hansbeke, Landegem, Drongen) | ✅ | |
| Seinen op de parallelle sporen L50A | ❌ | Ontbreken. |
| Belgische seinen, TBL1+/ETCS, bovenleiding en portalen | ✅ | |
| Kusttramhalte, busstation, taxi, fietsen, plein en haven in Oostende | ✅ | Indeling deels geschat. |
| Beweegbare bruggen geanimeerd | ❌ | |
| Herkenbare gebouwen rond de stations en tussen de stations | 🟡 | Uit OSM-gebouwdata met variatie. Geen handgemaakte herkenningspunten. |

## Passenger Experience 3.0 en RailPhone 3.0
| onderdeel | status | toelichting |
|---|---|---|
| Volledige reis: woning of hotel → bus of tram → trein → bestemming | ✅ | Deur-tot-treinplanner, Kusttram en bussen. |
| Ticket kopen, rijtuig en zitplaats kiezen, overstappen | ✅ | |
| Reservering alleen waar het echte product die kent (geen reservering voor een NMBS-IC) | ✅ | Gecontroleerd. |
| Stoelnummers zichtbaar op de 3D-stoelen, sectoraanduiding op het perron | ❌ | |
| Europese reisplanner (offline, 175 routes) | 🟡 | Werkt. Internationale doorgaande treinen tussen routes (Eurostar, ICE Amsterdam–Frankfurt) ontbreken in het netwerk, waardoor er veel overstappen zijn. |
| Kaarten, digitale tickets, vertrektijden, meldingen bij vertraging, alternatieven, offline | ✅ | |
| Live treinposities | 🟡 | In het spel: gesimuleerde posities. Echt: alleen in Live World (BE/NL). |
| Weer via Wheaterflow, vervoer via OVFlow | 🟡 | Zie §9. |
| Europese dienstregelingen offline | 🟡 | Echte feeds voor DE (45 routes), BE (16 + grens) en NL. De rest is gegenereerd en zo gemarkeerd. De gratis gtfs.de-feed is onvolledig. |

## Wat zou RC2 moeten bevatten? (voorstel, geen nieuwe grote functionaliteit)
Afhankelijk van de praktijktests:
1. Problemen uit de hardwaretest oplossen: prestaties, geheugen, Safari/iOS, Android.
2. Vertalingen van de nieuwere schermen (FR/DE/EN).
3. De Windows-EXE en de Linux AppImage/DEB voor 10.0 bouwen met de bestaande workflow.
4. Seinen op L50A.
5. Kleinere ontbrekende punten uit deze lijst als de eigenaar ze voor 10.0.0 vereist, bijvoorbeeld de HLE 19 of
   stoelnummers.

De grote ontbrekende onderdelen passen niet in een release candidate zonder grote nieuwe functionaliteit:
- wereldwissel tijdens het rijden;
- herbouw van 14 internationale stations;
- treinspecifieke geluidsopnames;
- TAA, cascaded shadow maps en volumetrische wolken.

Daarvoor moet de eigenaar beslissen: als bekende beperking in 10.0.0, of in een latere versie.

---

# Status 10.0.0-rc.2 (peildatum 2026-12-26)

Zelfde legenda als hierboven. Alle metingen in de ontwikkelcontainer zijn **SwiftShader (softwarerendering)**; desktopbuilds zijn
gebouwd en gestart op GitHub-runners. Niets hieronder is een meting op echte hardware. Details per fase: de documenten in de
laatste kolom; testverslag: `docs/TESTS-RC2.md`.

| Fase | Onderdeel | Status | Toelichting | Document |
|---|---|---|---|---|
| 1 Memory Engine 2.0 | piek −30 %, gemiddeld −20 % | ✅ | WebGL2 piek 2338 → 1329 MB (−43 %), gemiddeld 1143 → 705 MB (−38 %); WebGPU piek −35 %, gemiddeld −34 % (JS-heap, seamcross100) | MEMORY-RC2 |
| | profielen 4/8/16/32/64 GB + Automatisch | ✅ | | MEMORY-RC2 |
| | diagnose in Instellingen: JS-heap, GPU, proces apart | ✅ | GPU = aantallen (geen browser geeft bytes); proces alleen in de desktopapp | MEMORY-RC2 |
| | geen groei over 4 uur | zie §6 TESTS-RC2 | duurtest 4 uur echte tijd | TESTS-RC2 |
| 2 Language Engine 3.0 | NL/FR/DE/EN, wisselen zonder herstart, notaties | 🟡 | interface (menu's, instellingen, HUD, RailPhone, rijmeldingen) volledig: 0 ontbrekende sleutels/teksten, e2e `lang_rc2`; **nog niet vertaald**: o.a. 131 stationsbeschrijvingen, beschrijvingen van beveiligingssystemen en geluiden (± 255 teksten) | LANGUAGE-RC2 |
| | installatieprogramma's vertaald | ✅ | NSIS-installer (Windows) met taalkeuze NL/FR/DE/EN; ZIP-installatiescripts (macOS/Linux/Windows) melden in de systeemtaal (NL/FR/DE/EN); DMG en AppImage hebben geen installatiedialoog | |
| | automatische controle ontbrekende sleutels / hardgecodeerde teksten | ✅ | `tools/i18n/check.mjs` in `npm test`; kandidaat-teksten 395 → 371, de test laat geen stijging toe | LANGUAGE-RC2 |
| 3 Seamless World 3.0 | grensovergang met rijdende trein, toestand behouden, geen laadscherm/sprong/dubbel | 🟡 | 7 van 7 reizen geslaagd (TGV tot 294 km/h op de aanloop); snelheid op de grens 54–58 km/h omdat alle grenzen in grote stations liggen (Speed Engine 60 km/h); **160–300 km/h op de grens alleen met seamcross100** (geforceerde snelheid), niet met echte rijdynamiek | SEAMLESS-RC2 |
| | gevraagde testtrajecten | 🟡 | Hamburg–Berlin–München, Zürich–Basel–DE: geen doorgaande reis; Paris–Strasbourg: geen route | SEAMLESS-RC2 |
| 4 European Network 3.0 | 11 gevraagde verbindingen | 🟡 | 5 volledig als één doorgaande trein, 2 gedeeltelijk, 3 routes zonder doorgaande reis (kopmaken/knik), Paris–London geblokkeerd (geen HS1/tunnel in de data); 14 doorgaande reizen waarvan 10 internationaal; geen fictieve verbindingen | NETWORK-RC2 |
| 5 Train Experience 6.0 | GLB-validatie, 3 LOD's | ✅ | 363 modellen, 0 fouten, 363/363 met 3 LOD's; goede modellen niet herbouwd | TRAINS-RC2 |
| | nieuwe/verbeterde Blender-modellen | 🟡 | in 10.0 t.o.v. 9.8: 1 nieuw type (BR 193) en 13 types opnieuw gebouwd (27 modellen), allemaal al in RC1; **tussen RC1 en RC2 geen enkel model gewijzigd**; AM96-livreigrens per vlak blijft zichtbaar | TRAINS-RC2 |
| 6 Desktop Engine 2.0 | Windows-EXE, Linux AppImage/DEB | ✅ | gebouwd en gestart op de runner; gebruikersgegevens behouden bij update | TESTS-RC2 §8 |
| | macOS Apple Silicon | 🟡 | gebouwd en gestart op een macOS-runner (WebGL2 via Metal, virtuele GPU), gegevens behouden bij update; **niet ondertekend/genotariseerd** (geen Apple-ontwikkelaarscertificaat), niet op een echte Mac getest | TESTS-RC2 §8 |
| 7 Graphics Engine 6.0 | vergelijking RC1 ↔ RC2 | 🟡 | 27 stations naast elkaar (WebGL2) + WebGPU-steekproef: 3D-wereld vrijwel identiek, verschillen door TAA/wolken; Utrechtse toren verdwenen (regressie, gedocumenteerd) | GRAPHICS-RC2 |
| | WebGPU-beeldbewijs | 🟡 | headless WebGPU (`?gpuOffscreen`) toont in een paginascreenshot alleen de HUD; daarom beelden via `renderer.capture()` met automatische zwart/egaal-controle. Geen echte GPU getest | GRAPHICS-RC2 |
| | TAA | ✅ | WebGL2 eigen TAAPass, WebGPU TRAANode; geen extra tekenaanroepen van betekenis | GRAPHICS-RC2 |
| | cascaded shadow maps | ❌ | niet gebouwd (risico op shaderbreuk via `onBeforeCompile` in de bestaande materialen) | GRAPHICS-RC2 |
| | volumetrische wolken | ❌ | ongewijzigd t.o.v. RC1 | |
| | profielen Ultra Low … Cinematic + Automatisch, Batterijbesparing | ✅ | | |
| | ≥ 30 % minder tekenaanroepen dan 9.8 | ✅ | RC2 gemeten: 2540 tegenover 4421 draw calls (−43 %), driehoeken −56 % (deterministische stationsscène) | PERFORMANCE-10.0 |
| 8 Station Experience 6.0 | 30 benoemde stations, gedeelde modules | 🟡 | 24 met Hal 6.0, 3 met eigen 9.x-landmark, 3 onmogelijk (Den Haag C., Strasbourg, St Pancras: op geen route); schermafbeeldingen binnen/buiten van 27 stations; **zichtbare fouten**: zwarte boogingangen, gras in de hal van Hamburg en op de vloer van Lille, zwarte dakdriehoek Rotterdam, zwarte overstek Luxembourg | STATIONS-RC2 |
| 9 QA | alle tests, routes, beide renderers, 4 talen, desktop, multiplayer, offline, install/update/rollback | zie TESTS-RC2 | | TESTS-RC2 |
| | echte hardware | ❓ | niet beschikbaar | |
| 10 Levering | volledig ZIP, installers, SHA-256, changelog, verslagen, herstelprocedure | conceptrelease | RC2 alleen als concept; RC1 en 9.8 blijven herstelversies | RECOVERY-RC2 |

**Niet aangeraakt:** `main`, de productieserver (Wheaterflow) en de diensten daarop, echte betalingen, publieke multiplayer.

# Status RC2+ (vervolgopdracht "rond de tests af, maar beschouw RC2 nog niet als voltooid", peildatum 2026-12-27)

Zelfde legenda. Alles in de ontwikkelcontainer is **SwiftShader**; desktopbuilds op GitHub-runners. Niets is op echte hardware gemeten.

| Doel | Status | Wat er nu echt is | Wat ontbreekt / beperking | Document |
|---|---|---|---|---|
| 1 Meertaligheid | ✅ | alle 371 (nu 463 door nieuwe code) kandidaten beoordeeld: **129 vertaald** via de taaltabellen (FR/DE/EN), **334 legitieme uitzonderingen** met reden per groep (o.a. 135 stationsbeschrijvingen die bij weergave met `_t()` vertaald worden — de vertalingen zelf staan in de tabellen —, eigennamen, bewegwijzering in de landstaal van het station, cabineopschriften in de taal van de trein); **0 niet geclassificeerd**; test faalt bij elke nieuwe onvertaalde tekst (niet alleen bij stijging) | menselijke taalcontrole door moedertaalsprekers niet gedaan | LANGUAGE-RC2 |
| 2 Treinmodellen | 🟡 | **60 van 371 manifestregels gewijzigd/nieuw t.o.v. RC1**: HLE 13 (eigen loc), HLE 19 (ES60U3-bak van de HLE 18), klassieke ICE 3 herbouwd, FLIRT nieuwe kop, **4 nieuwe goederenwagens** (Y25), I11/Railjet/EU44-rijtuigen en stuurstanden; **gekartelde kleurgrenzen opgelost in alle 58 Blender-modellen** (`crisp_split` + kopkap in ringen); RC1↔RC2+-beelden (Blender en in het spel) | interieurs, stuurcabines, deuranimaties, verlichting en reizigersdraaistellen **niet** vernieuwd; 311 modellen ongewijzigd | TRAINS-RC2 |
| 3 Stations | 🟡 | Frankfurt: deuren en trappen in de kopgebouwgevel, geen vloer meer onder de hal; Hamburg: geen gras in de hal; Brussel-C/Lille/Rotterdam: geen zwarte beelden meer (tunnelverduistering alleen nog als de camera echt in de tunnel zit); Utrecht: gebouw en golfdak zichtbaar; Gare de Lyon: boog met stijlen; nieuwe cameraposities (`headhigh`); 9 stations binnen/buiten 9/9 geslaagd + luchtbeelden, handmatig bekeken | Brussel-C en Lille blijven vereenvoudigde open bakken (geschatte geometrie); Luxembourg: donkere parapluluifel boven het voorplein in tegenlicht; Den Haag C. en St Pancras: **geen betrouwbare route uit de graaf** (verkeerde lijnen), Strasbourg: **station ontbreekt in de stationsdata** — geen fictieve sporen toegevoegd | STATIONS-RC2 |
| 4 Internationale treinen | 🟡 | nieuwe route `haute-picardie-brussel` (190,5 km, echte boog van Fretin) en reis **Paris – Brussel zonder kopmaken** (315 km); 15 doorgaande reizen, 11 internationaal; 6/11 gevraagde verbindingen volledig | Paris–London (HS1/tunnel niet in de data), Frankfurt–Basel en Zürich–Milano door de reiscontrole afgewezen (knik/kopmaken) | NETWORK-RC2 |
| 5 Graphics | 🟡 | **cascaded shadow maps in WebGPU** (3 cascades, Ultra en hoger, schakelaar), gevalideerd met render-target-captures en handmatig bekeken; +77 tekenaanroepen in Ultra | **geen CSM in WebGL2**; geen volumetrische wolken/mist (onderzocht, niet te valideren zonder hardware); reflecties ongewijzigd (SSR) | GRAPHICS-RC2 |
| 6 Geheugen | 🟡 loopt | vieruurstest op de eindcode opnieuw (test meet nu tot er echt 240 minuutmetingen zijn); vorige run (63c39f5): heap 469 → 505 MB mediaan, GPU-bronnen stabiel, 0 oude werelden in geheugen, 237/238 metingen (testfout, niet verlaagd maar gecorrigeerd) | | MEMORY-RC2, TESTS-RC2 |
| 6b Tekenaanroepen ≥ 30 % onder 9.8 | ✅ | profiel Hoog (zonder CSM) ongewijzigd: 2540 tegenover 4421 (−42 %) | CSM (+77) alleen in Ultra en hoger | PERFORMANCE-10.0 |
| 7 Kwaliteitscontrole | 🟡 loopt | unittests 738/738, CI groen (8546b1e), Build Factory 3/3 platformen gebouwd en rooktest geslaagd (3c6e3b0) | zie TESTS-RC2 "RC2+" | TESTS-RC2 |

**Niet aangeraakt:** `main`, de productieserver en de diensten daarop, echte betalingen, publieke multiplayer. RC1 en 9.8 blijven herstelversies.

# Status 10.0.0-rc.2 eind (opdracht "Voltooi RC2 vanaf 59eac57", peildatum 2026-12-27)

Geen nieuwe grote functionaliteit; alleen de laatste visuele correcties en de eindvalidatie. Spelcode getest op commit `2518505`;
de releasecommit voegt alleen documentatie, testresultaten, een testharnasregel en het buildverzoek toe. Alles in de container is
**SwiftShader**; desktopbuilds op GitHub-runners. Niets is op echte hardware gemeten.

## Laatste visuele correcties

| Opdracht | Status | Wat er gedaan is | Beperking |
|---|---|---|---|
| Donkere overkappingsvorm Luxembourg | ✅ | oorzaak: zadeldak 90° gedraaid in `building()` (dakplaat van 120 m over plein en sporen); opgelost voor Luxembourg, Aachen en 27 stations uit `landmarks90` | daken blijven eenvoudige zadeldaken (10.1) |
| Liftschacht Frankfurt Hbf | ✅ | het grijze blok was een zijwand (14 × 6 m) van de oude ontvangsthal; weggelaten, looproutes ongewijzigd (unittest `p81`) | echte stationshal met vijf overkappingen ontbreekt (10.1) |
| Dak Rotterdam Centraal in RVS | ✅ | onderzijde geborsteld roestvrij staal + stalen randprofiel | geen echte paneelindeling |
| Brussel-Centraal, Lille Europe | 🟡 | onderzocht; **niet aangepast**: geen betrouwbare maatgegevens; terug overkappen zou sporen in de luchtbeelden opnieuw verbergen | 10.1 |
| 58 Blender-modellen controleren | ✅ | alle 58: LOD0/1/2, draaistellen/wielen, materialen, geldige normalen, geen NaN; 53 726 driehoeken zonder oppervlak verwijderd (55 modellen), beeld identiek | interieurs/cabines van de nieuwe modellen ontbreken (10.1) |
| Schaduwen controleren | ✅ | geen CSM-artefacten gevonden; de donkere streepjes op de horizon waren de rijdraad als 1-pixellijn → verder dan 600 m niet meer getekend; CSM kost +77…+163 tekenaanroepen, alleen in Ultra en hoger | geen CSM in WebGL2 (10.1) |

## Eindvalidatie (details: `docs/TESTS-RC2.md` §0)

| Opdracht | Status | Resultaat |
|---|---|---|
| 738 unittests behouden | ✅ | 738/738 |
| 180 routes in WebGL2 en WebGPU | 🟡 | WebGL2 180/180; **WebGPU 178/180**: twee tunnelstarts soms bijna zwart, oorzaak niet gevonden, testgrens niet verlaagd |
| 8 naadloze reizen in beide renderers | ✅ | 8/8 WebGL2, 8/8 WebGPU |
| Vieruurstest | ✅ | 240 minuten, heap +7,7 % (grens 10 %), GPU-bronnen stabiel, 0 fouten |
| Geheugenlekken en oude wereldobjecten | ✅ | 0 oude werelden (soak en `restart_rc2`); geen extra luisteraars; piek −46 % (WebGL2) / −39 % (WebGPU) t.o.v. RC1 |
| Vier talen | ✅ | `lang_rc2` geslaagd; 463 kandidaten beoordeeld (129 vertaald, 334 uitzonderingen) — niet nagelezen door moedertaalsprekers |
| AI-verkeer: roodseinpassages en blokkades | ✅ | 180 routes: 0 SPAD, 0 lange blokkades; 4 u doorgaande ritten: 0 SPAD, 0 lange blokkades |
| Multiplayer en offline | ✅ | `mp97` (lokaal), `packs90`, `live91` (beide renderers) geslaagd. Lokaal, geen publieke server, geen capaciteitsclaim |
| Installatie, update, rollback, herinstallatie | ✅ | lokale Docker-sandbox, alle stappen rc=0 |
| Gebruikersgegevens en licenties behouden | ✅ | tabellen, sleutel en downloads identiek voor/na elke stap |
| Echte hardware | ❓ | niet beschikbaar |

## Levering

| Onderdeel | Status |
|---|---|
| FULL ZIP, Windows EXE, Linux AppImage/DEB, macOS DMG, installatiescripts, SHA-256 | zie de conceptrelease `v10.0.0-rc.2-…`; alle bestanden uit dezelfde releasecommit (Build Factory + `release-full-zip.yml`) |
| Changelog, testrapport, geheugenrapport, prestatierapport | `CHANGELOG.md`, `docs/TESTS-RC2.md`, `docs/MEMORY-RC2.md`, `docs/PERFORMANCE-10.0.md` |
| Screenshots | `docs/screenshots-rc2/` (eind: `eind/`, stations: `stations-rc2plus/`, schaduwen: `graphics/`) |
| Lijst voor 10.1 | `docs/ROADMAP-10.1.md` |
| macOS | niet ondertekend en niet genotariseerd (geen Apple-certificaat); Windows niet ondertekend |

**Niet aangeraakt:** `main`, de productieserver en de diensten daarop, echte betalingen, publieke multiplayer. RC1 en 9.8 blijven
herstelversies. RC2 alleen als conceptrelease.

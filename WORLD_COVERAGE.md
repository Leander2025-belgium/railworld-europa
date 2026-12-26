# WORLD COVERAGE — RailWorld Europe 10.0.0-rc.1

Automatisch gegenereerd met `node tools/coverage.mjs --md` uit de echte routebestanden (2026-12-26).
Alleen **speelbare** routes tellen (gegenereerd, met dienstregeling en standaardtrein). Routeringsgrafen zonder route tellen niet.

## Totaal
| Grootheid | Waarde |
|---|---|
| Speelbare routes | 175 |
| Spoor-km (som van routelengtes, incl. ±2 km uitloop per kopstation) | 26.148 |
| Unieke stations op speelbare routes | 3.014 |
| Landen met speelbare routes | 15 (AT, BE, CH, CZ, DE, DK, ES, FR, GB, HU, IT, LU, NL, PL, SE) |
| Doorlopende reizen (meerdere routes zonder hoofdmenu) | 11 |
| Treintypes in de catalogus | 196 (waarvan 136 9.0-varianten op een gedeelde vormfamilie) |
| Netwerkcomponenten (routes verbonden via overstapstations) | 17; grootste: 137 routes, 17.667 km, 12 landen |

## Netwerkcomponenten
Het net is **niet** volledig samenhangend. Losse delen ontstaan waar de echte verbindingslijn (nog) geen speelbare route is of de OSM-graaf een gat heeft.

| Routes | km | Landen | Routes (kleine delen) |
|---|---|---|---|
| 137 | 17.667 | AT, BE, CH, CZ, DE, DK, FR, HU, IT, LU, NL, SE |  |
| 8 | 1.895 | PL | warszawa-krakow, warszawa-gdansk, warszawa-poznan, wroclaw-krakow, poznan-wroclaw, krakow-przemysl, rzepin-poznan, lodz-warszawa |
| 4 | 1.253 | ES | madrid-zaragoza, madrid-valencia, madrid-cordoba, zaragoza-tarragona |
| 2 | 907 | FR | paris-bordeaux, paris-rennes |
| 6 | 773 | GB | london-birmingham, rugby-crewe, stafford-manchester, crewe-preston, preston-carlisle, carlisle-glasgow |
| 2 | 747 | FR | paris-lyon, lyon-marseille |
| 4 | 625 | GB | london-peterborough, peterborough-york, york-newcastle, newcastle-edinburgh |
| 2 | 408 | HU | budapest-debrecen, budapest-szeged |
| 1 | 332 | IT | spezia-civitavecchia |
| 1 | 304 | FR | paris-lorraine |
| 1 | 295 | IT | pescara-bari |
| 1 | 219 | GB | london-newport |
| 2 | 190 | ES, FR | perpignan-figueres, sete-perpignan |
| 1 | 184 | ES | madrid-valladolid |
| 1 | 181 | HU | budapest-miskolc |
| 1 | 112 | AT | semmering |
| 1 | 56 | DE | erkner-frankfurt-oder |

## Per land
Km van grensroutes is verdeeld naar het aandeel stations per land.

| Code | Land | Routes (incl. grensroutes) | km | Stations |
|---|---|---|---|---|
| AT | Oostenrijk | 11 | 1.106 | 177 |
| BE | België | 19 | 1.417 | 211 |
| CH | Zwitserland | 15 | 1.092 | 231 |
| CZ | Tsjechië | 8 | 943 | 194 |
| DE | Duitsland | 54 | 7.320 | 1009 |
| DK | Denemarken | 7 | 750 | 68 |
| ES | Spanje | 6 | 1.464 | 20 |
| FR | Frankrijk | 13 | 2.536 | 99 |
| GB | Verenigd Koninkrijk | 11 | 1.617 | 128 |
| HU | Hongarije | 6 | 1.099 | 154 |
| IT | Italië | 13 | 2.393 | 220 |
| LU | Luxemburg | 3 | 120 | 24 |
| NL | Nederland | 11 | 863 | 89 |
| PL | Polen | 8 | 1.895 | 270 |
| SE | Zweden | 8 | 1.534 | 120 |

## Alle routes
| id | Naam | Landen | km | Stations | Standaardtrein |
|---|---|---|---|---|---|
| hamburg-hannover | Hamburg – Lüneburg – Uelzen – Celle – Hannover | DE | 179.7 | 16 | ice4 |
| oostende-brussel | Oostende – Brugge – Gent – Brussel | BE | 112 | 9 | nmbs_m6 |
| brussel-koeln | Brussel – Leuven – Luik – Aken – Keulen | BE, DE | 232.2 | 43 | ice406 |
| antwerpen-rotterdam | Antwerpen – Roosendaal – Dordrecht – Rotterdam | BE, NL | 94.5 | 18 | ns_icng |
| luxembourg-troisvierges | Luxembourg – Ettelbruck – Clervaux – Troisvierges | LU | 70 | 18 | cfl_kiss |
| kobenhavn-odense | København – Roskilde – Storebælt – Odense | DK | 166.6 | 15 | dsb_ic3 |
| garmisch-innsbruck | Garmisch-Partenkirchen – Mittenwald – Seefeld – Innsbruck | DE, AT | 61 | 15 | talent2 |
| albula | Albulabahn: Chur – Thusis – Filisur – Bergün – Preda – St. Moritz | CH | 91.8 | 24 | rhb_allegra |
| paris-lille | Paris Nord – LGV Nord – TGV Haute-Picardie – Lille-Europe | FR | 222.7 | 6 | tgv_duplex |
| koeln-frankfurt | Köln – Siegburg/Bonn – Montabaur – Frankfurt Flughafen – Frankfurt (Main) Hbf | DE | 179.2 | 10 | ice3 |
| brussel-antwerpen | Brussel-Zuid – Brussel-Centraal – Brussel-Noord – Mechelen – Antwerpen-Centraal | BE | 50.4 | 15 | nmbs_m7 |
| gent-kortrijk-lille | Gent-Sint-Pieters – Kortrijk – Moeskroen – Lille-Flandres | BE, FR | 71.7 | 11 | nmbs_am08 |
| brugge-knokke | Brugge – Knokke | BE | 20.9 | 4 | nmbs_am08 |
| brugge-blankenberge | Brugge – Blankenberge | BE | 22.7 | 3 | nmbs_am96 |
| hamburg-odense | Hamburg – Neumünster – Rendsburg – Flensburg – Padborg – Odense | DE, DK | 359.9 | 32 | dsb_ic3 |
| luxembourg-metz | Luxembourg – Thionville – Metz | LU, FR | 61.8 | 10 | cfl_coradia |
| brussel-namen-luxembourg | Brussel-Luxemburg – Namen – Ciney – Libramont – Aarlen – Luxembourg | BE, LU | 220.8 | 35 | nmbs_i11 |
| rotterdam-amsterdam | Rotterdam Centraal – Den Haag HS – Leiden Centraal – Schiphol – Amsterdam Centraal | NL | 84.8 | 16 | ns_virm |
| munchen-garmisch | München Hbf – Weilheim – Murnau – Garmisch-Partenkirchen | DE | 105.2 | 18 | talent2 |
| innsbruck-brenner | Innsbruck – Patsch – Matrei – Steinach – Gries am Brenner – Brenner/Brennero | AT | 32.9 | 7 | obb_cityjet |
| gouvy-liege | Gouvy – Vielsalm – Trois-Ponts – Aywaille – Liège-Guillemins | BE | 78 | 12 | nmbs_am96 |
| frankfurt-mannheim | Frankfurt-Louisa – Darmstadt – Bensheim – Weinheim – Mannheim Hbf | DE | 85.5 | 19 | re146 |
| gotthard | Gotthard-Bergstrecke: Arth-Goldau – Erstfeld – Göschenen – Airolo – Bellinzona | CH | 140.4 | 17 | sbb_re460 |
| bernina | Berninabahn: St. Moritz – Pontresina – Alp Grüm – Poschiavo – Campocologno | CH | 53.8 | 18 | rhb_allegra |
| semmering | Semmeringbahn: Wien Meidling – Wiener Neustadt – Gloggnitz – Semmering – Mürzzuschlag | AT | 112.4 | 26 | obb_railjet |
| arlberg | Arlbergbahn: Innsbruck – Landeck-Zams – St. Anton – Bludenz – Feldkirch | AT | 156.6 | 27 | obb_railjet |
| tauern | Tauernbahn: Schwarzach-St. Veit – Bad Gastein – Mallnitz – Spittal – Villach | AT | 112.8 | 16 | obb_railjet |
| stuttgart-ulm | Filstalbahn / Geislinger Steige: Stuttgart – Plochingen – Göppingen – Geislingen – Ulm | DE | 92.5 | 27 | flirt |
| koeln-mainz | Linke Rheinstrecke: Köln – Remagen – Koblenz – Boppard – Bingen – Mainz | DE | 183.6 | 40 | ic101 |
| mosel | Moselstrecke: Koblenz – Cochem – Bullay – Wittlich – Trier | DE | 111 | 29 | flirt |
| schwarzwald | Schwarzwaldbahn: Offenburg – Hausach – Triberg – St. Georgen – Villingen – Singen – Konstanz | DE | 179.7 | 28 | ic2 |
| amsterdam-arnhem | Rhijnspoorweg: Amsterdam Centraal – Utrecht Centraal – Ede-Wageningen – Arnhem Centraal | NL | 97.2 | 14 | ns_virm |
| zwolle-groningen | Zwolle – Meppel – Assen – Groningen | NL | 104 | 8 | ns_icng |
| namur-mons | Sambre-Maas-as: Liège-Guillemins – Huy – Namur – Charleroi – Mons | BE | 136.5 | 38 | nmbs_am08 |
| hamburg-berlin | Hamburg – Ludwigslust – Wittenberge – Berlin-Spandau – Berlin Hbf | DE | 286.2 | 27 | ice4 |
| selestat-saint-louis | Elzas: Sélestat – Colmar – Mulhouse – Saint-Louis | FR | 92.2 | 13 | sncf_bb26000 |
| kystbanen | Kystbanen: København H – Hellerup – Klampenborg – Humlebæk – Helsingør | DK | 45.3 | 12 | dsb_ir4 |
| zuerich-chur | Zürich HB – Thalwil – Ziegelbrücke – Sargans – Landquart – Chur | CH | 116 | 33 | sbb_re460 |
| fredericia-aarhus | Fredericia – Vejle – Horsens – Skanderborg – Aarhus H | DK | 109.6 | 10 | dsb_ic3 |
| aarhus-aalborg | Aarhus H – Randers – Hobro – Aalborg | DK | 139 | 12 | dsb_ic3 |
| basel-bern | Basel SBB – Liestal – Olten – Langenthal – Burgdorf – Bern | CH | 101.8 | 19 | sbb_re460 |
| bern-interlaken | Bern – Münsingen – Thun – Spiez – Interlaken Ost | CH | 58.4 | 12 | sbb_re460 |
| brussel-charleroi | Brussel-Zuid – Nijvel – Charleroi-Centraal | BE | 54.4 | 14 | nmbs_am08 |
| oostende-kortrijk | Oostende – Brugge – Torhout – Lichtervelde – Roeselare – Kortrijk | BE | 72.2 | 8 | nmbs_am08 |
| brugge-zeebrugge | Brugge – Zeebrugge-Dorp – Zeebrugge-Strand | BE | 14.4 | 4 | nmbs_am08 |
| antwerpen-gent | Antwerpen-Centraal – Sint-Niklaas – Lokeren – Gent-Dampoort – Gent-Sint-Pieters | BE | 68.6 | 14 | nmbs_am08 |
| gent-dendermonde-mechelen | Gent-Sint-Pieters – Dendermonde – Mechelen | BE | 59.6 | 13 | nmbs_am08 |
| hasselt-antwerpen | Hasselt – Mol – Herentals – Lier – Antwerpen-Centraal | BE | 100.1 | 13 | nmbs_am08 |
| hasselt-leuven | Hasselt – Diest – Aarschot – Leuven | BE | 54.7 | 8 | nmbs_am08 |
| koeln-dortmund | Köln Hbf – Düsseldorf – Duisburg – Essen – Bochum – Dortmund | DE | 116.7 | 29 | ice3 |
| frankfurt-fulda | Frankfurt (Main) Hbf – Hanau – Fulda | DE | 110.9 | 20 | ice3 |
| fulda-hannover | Fulda – Kassel-Wilhelmshöhe – Göttingen – Hannover Hbf | DE | 233.4 | 9 | ice3 |
| frankfurt-nuernberg | Frankfurt (Main) Hbf – Aschaffenburg – Würzburg – Nürnberg Hbf | DE | 234.8 | 32 | ice3 |
| nuernberg-muenchen | Nürnberg Hbf – Ingolstadt – München Hbf | DE | 167.2 | 16 | ice3 |
| muenchen-salzburg | München Hbf – Rosenheim – Salzburg Hbf | DE, AT | 148 | 22 | obb_railjet |
| mannheim-stuttgart | Mannheim Hbf – Stuttgart Hbf | DE | 105.1 | 5 | ice3 |
| karlsruhe-basel | Karlsruhe Hbf – Offenburg – Freiburg (Breisgau) – Basel Bad Bf | DE, CH | 189.2 | 30 | ice4 |
| berlin-leipzig | Berlin Hbf – Lutherstadt Wittenberg – Leipzig Hbf | DE | 168.2 | 24 | ice3 |
| leipzig-dresden | Leipzig Hbf – Riesa – Dresden Hbf | DE | 114.5 | 18 | ice3 |
| berlin-hannover | Berlin Hbf – Stendal – Wolfsburg – Hannover Hbf | DE | 255.5 | 29 | ice3 |
| hannover-osnabrueck | Hannover Hbf – Osnabrück Hbf | DE | 134.8 | 21 | ice3 |
| osnabrueck-amersfoort | Osnabrück Hbf – Bad Bentheim – Hengelo – Deventer – Amersfoort Centraal | DE, NL | 212.4 | 18 | ice406 |
| ulm-muenchen | Ulm Hbf – Augsburg Hbf – München Hbf | DE | 143.6 | 26 | ice3 |
| hamburg-bremen | Hamburg Hbf – Bremen Hbf | DE | 114.3 | 15 | ice3 |
| saarbruecken-mannheim | Saarbrücken Hbf – Kaiserslautern – Mannheim Hbf | DE | 129.8 | 22 | ice3 |
| utrecht-eindhoven | Utrecht Centraal – 's-Hertogenbosch – Eindhoven Centraal | NL | 81.8 | 13 | ns_virm |
| brussel-lille | Brussel-Zuid – LGV 1 – Lille-Europe | BE, FR | 106.1 | 4 | eurostar |
| paris-lyon | Paris Gare de Lyon – LGV Sud-Est – Lyon Part-Dieu | FR | 425.1 | 9 | tgv_duplex |
| basel-zuerich | Basel SBB – Zürich HB | CH | 88.1 | 18 | sbb_re460 |
| salzburg-wien | Salzburg Hbf – Linz Hbf – St. Pölten Hbf – Wien Hbf | AT | 310.7 | 40 | obb_railjet |
| london-birmingham | London Euston – Milton Keynes – Rugby – Coventry – Birmingham New Street | GB | 180.4 | 21 | avanti_390 |
| rugby-crewe | Rugby – Nuneaton – Tamworth – Lichfield – Stafford – Crewe | GB | 116.3 | 9 | avanti_390 |
| stafford-manchester | Stafford – Stoke-on-Trent – Macclesfield – Stockport – Manchester Piccadilly | GB | 86.2 | 14 | avanti_390 |
| crewe-preston | Crewe – Warrington Bank Quay – Wigan North Western – Preston | GB | 81.1 | 9 | avanti_390 |
| preston-carlisle | Preston – Lancaster – Oxenholme – Penrith – Carlisle (Shap) | GB | 144.1 | 6 | avanti_390 |
| carlisle-glasgow | Carlisle – Lockerbie – Motherwell – Glasgow Central (Beattock) | GB | 164.8 | 9 | avanti_390 |
| london-peterborough | London King's Cross – Stevenage – Peterborough | GB | 119.5 | 18 | lner_azuma |
| peterborough-york | Peterborough – Grantham – Newark North Gate – Retford – Doncaster – York | GB | 181.6 | 6 | lner_azuma |
| york-newcastle | York – Darlington – Durham – Newcastle | GB | 125.1 | 7 | lner_azuma |
| newcastle-edinburgh | Newcastle – Alnmouth – Berwick-upon-Tweed – Dunbar – Edinburgh Waverley | GB | 199.2 | 16 | lner_azuma |
| milano-bologna | Milano Centrale – Lodi – Piacenza – Parma – Reggio Emilia – Modena – Bologna Centrale | IT | 218.1 | 25 | fs_etr1000 |
| bologna-firenze | Bologna Centrale – Firenze Santa Maria Novella | IT | 89 | 4 | fs_etr1000 |
| firenze-roma | Firenze SMN – Arezzo – Orvieto – Roma Termini | IT | 261.8 | 9 | fs_etr1000 |
| roma-napoli | Roma Termini – Napoli Afragola – Napoli Centrale | IT | 238.1 | 12 | fs_etr1000 |
| milano-torino | Milano Centrale – Novara – Torino Porta Susa – Torino Porta Nuova | IT | 151.2 | 23 | fs_etr1000 |
| milano-verona | Milano Centrale – Brescia – Desenzano – Verona Porta Nuova | IT | 147.5 | 21 | fs_etr1000 |
| verona-venezia | Verona Porta Nuova – Vicenza – Padova – Venezia Mestre – Venezia Santa Lucia | IT | 120.7 | 16 | fs_etr1000 |
| verona-brennero | Verona Porta Nuova – Rovereto – Trento – Bolzano – Fortezza – Brennero | IT | 231.9 | 28 | ec |
| madrid-zaragoza | Madrid Puerta de Atocha – Guadalajara-Yebes – Calatayud – Zaragoza-Delicias | ES | 304.5 | 4 | renfe_s103 |
| madrid-valencia | Madrid Puerta de Atocha – Cuenca – València Joaquín Sorolla | ES | 387.8 | 4 | renfe_s103 |
| madrid-valladolid | Madrid-Chamartín – Segovia-Guiomar – Valladolid-Campo Grande | ES | 183.8 | 4 | renfe_s103 |
| stockholm-hallsberg | Stockholm C – Södertälje Syd – Katrineholm – Hallsberg | SE | 196.3 | 12 | sj_x2000 |
| hallsberg-goteborg | Hallsberg – Skövde – Herrljunga – Alingsås – Göteborg C | SE | 256.7 | 20 | sj_x2000 |
| katrineholm-nassjo | Katrineholm – Norrköping – Linköping – Mjölby – Nässjö | SE | 219.3 | 12 | sj_x2000 |
| nassjo-malmo | Nässjö – Alvesta – Hässleholm – Lund – Malmö C | SE | 266.9 | 25 | sj_x2000 |
| stockholm-gavle | Stockholm C – Uppsala – Gävle | SE | 176.1 | 20 | sj_x2000 |
| warszawa-krakow | Warszawa Centralna – Włoszczowa Północ – Kraków Główny | PL | 292.8 | 22 | pkp_ed250 |
| warszawa-gdansk | Warszawa Centralna – Działdowo – Iława – Malbork – Gdańsk Główny – Gdynia Główna | PL | 349.3 | 55 | pkp_ed250 |
| warszawa-poznan | Warszawa Centralna – Kutno – Konin – Poznań Główny | PL | 301.4 | 47 | pkp_ed250 |
| wroclaw-krakow | Wrocław Główny – Opole Główne – Gliwice – Katowice – Kraków Główny | PL | 265 | 40 | pkp_ed250 |
| poznan-wroclaw | Poznań Główny – Leszno – Rawicz – Wrocław Główny | PL | 164.4 | 22 | pkp_ed250 |
| praha-ceska-trebova | Praha hl.n. – Kolín – Pardubice – Česká Třebová | CZ | 164.6 | 42 | cd_railjet |
| ceska-trebova-brno | Česká Třebová – Svitavy – Blansko – Brno hl.n. | CZ | 89.9 | 17 | cd_railjet |
| ceska-trebova-ostrava | Česká Třebová – Zábřeh – Olomouc – Přerov – Hranice – Ostrava-Svinov – Bohumín | CZ | 196.8 | 28 | cd_railjet |
| praha-decin | Praha hl.n. – Kralupy nad Vltavou – Ústí nad Labem – Děčín hl.n. | CZ | 134.8 | 28 | cd_railjet |
| brno-wien | Brno hl.n. – Břeclav – Hohenau – Wien Hbf | CZ, AT | 163.1 | 25 | cd_railjet |
| wien-budapest | Wien Hbf – Hegyeshalom – Győr – Tatabánya – Budapest-Kelenföld | AT, HU | 244.6 | 34 | obb_railjet |
| budapest-debrecen | Budapest-Nyugati – Cegléd – Szolnok – Debrecen | HU | 223.3 | 29 | mav_flirt |
| budapest-miskolc | Budapest-Keleti – Hatvan – Füzesabony – Miskolc-Tiszai | HU | 181.3 | 25 | mav_flirt |
| budapest-szeged | Budapest-Nyugati – Cegléd – Kecskemét – Szeged | HU | 184.4 | 33 | mav_flirt |
| budapest-siofok | Budapest-Kelenföld – Székesfehérvár – Siófok | HU | 115 | 27 | mav_flirt |
| madrid-cordoba | Madrid Puerta de Atocha – Ciudad Real – Puertollano – Córdoba | ES | 339 | 6 | renfe_s103 |
| zaragoza-tarragona | Zaragoza-Delicias – Lleida-Pirineus – Camp de Tarragona | ES | 221.9 | 4 | renfe_s103 |
| paris-lorraine | Paris-Est – Champagne-Ardenne TGV – Meuse TGV – Lorraine TGV | FR | 304.4 | 9 | tgv_duplex |
| paris-bordeaux | Paris-Montparnasse – Poitiers – Angoulême – Bordeaux-Saint-Jean | FR | 544.3 | 11 | tgv_duplex |
| paris-rennes | Paris-Montparnasse – Le Mans – Rennes | FR | 362.2 | 25 | tgv_duplex |
| lyon-marseille | Lyon Part-Dieu – Valence TGV – Avignon TGV – Aix-en-Provence TGV – Marseille Saint-Charles | FR | 322 | 7 | tgv_duplex |
| perpignan-figueres | Perpignan – Tunnel du Perthus – Figueres Vilafant | FR, ES | 54.8 | 2 | tgv_duplex |
| hamburg-kiel | Hamburg Hbf – Neumünster – Kiel Hbf | DE | 105.5 | 12 | ice4 |
| hamburg-luebeck | Hamburg Hbf – Bad Oldesloe – Lübeck Hbf | DE | 62.9 | 10 | ice4 |
| dortmund-hannover | Dortmund Hbf – Hamm – Gütersloh – Bielefeld – Minden – Hannover Hbf | DE | 207.4 | 34 | ice4 |
| nuernberg-erfurt | Nürnberg Hbf – Bamberg – Erfurt Hbf | DE | 192.2 | 17 | ice4 |
| erfurt-leipzig | Erfurt Hbf – Leipzig Hbf | DE | 116.9 | 7 | ice4 |
| stuttgart-singen | Stuttgart Hbf – Horb – Rottweil – Tuttlingen – Singen (Hohentwiel) | DE | 165.6 | 36 | ice4 |
| muenchen-regensburg | München Hbf – Landshut – Regensburg Hbf | DE | 134.7 | 25 | ice4 |
| regensburg-passau | Regensburg Hbf – Plattling – Passau Hbf | DE | 117.2 | 11 | ice4 |
| muenchen-lindau | München Hbf – Buchloe – Memmingen – Lindau-Reutin | DE | 198.4 | 29 | ice4 |
| wuerzburg-stuttgart | Würzburg Hbf – Lauda – Osterburken – Heilbronn – Stuttgart Hbf | DE | 177.3 | 44 | ice4 |
| dresden-decin | Dresden Hbf – Pirna – Bad Schandau – Děčín hl.n. | DE, CZ | 61.7 | 14 | ec |
| linz-passau | Linz Hbf – Wels – Schärding – Passau Hbf | AT, DE | 105 | 18 | obb_railjet |
| bern-lausanne | Bern – Fribourg/Freiburg – Lausanne | CH | 96.5 | 20 | sbb_re460 |
| lausanne-geneve | Lausanne – Morges – Nyon – Genève | CH | 60.7 | 13 | sbb_re460 |
| utrecht-zwolle | Utrecht Centraal – Amersfoort Centraal – Zwolle | NL | 87.3 | 13 | ns_icng |
| milano-genova | Milano Centrale – Pavia – Voghera – Tortona – Genova Piazza Principe | IT | 139.8 | 17 | fs_etr1000 |
| napoli-salerno | Napoli Centrale – Salerno | IT | 58.9 | 2 | fs_etr1000 |
| goteborg-malmo | Göteborg C – Kungsbacka – Varberg – Halmstad – Helsingborg – Lund – Malmö C | SE | 296.4 | 28 | sj_x2000 |
| krakow-przemysl | Kraków Główny – Tarnów – Rzeszów Główny – Przemyśl Główny | PL | 242.2 | 52 | pkp_ed250 |
| praha-plzen | Praha hl.n. – Beroun – Rokycany – Plzeň hl.n. | CZ | 101.8 | 21 | cd_regiopanter |
| budapest-pecs | Budapest-Kelenföld – Pusztaszabolcs – Dombóvár – Pécs | HU | 222 | 42 | mav_flirt |
| sete-perpignan | Sète – Béziers – Narbonne – Perpignan | FR | 135.5 | 11 | tgv_duplex |
| erkner-frankfurt-oder | Erkner – Fangschleuse – Fürstenwalde – Briesen – Frankfurt (Oder) | DE | 55.8 | 8 | kiss |
| rzepin-poznan | Rzepin – Świebodzin – Zbąszyń – Poznań Główny | PL | 154.7 | 18 | pkp_eu44 |
| bologna-rimini | Bologna Centrale – Imola – Faenza – Forlì – Cesena – Rimini | IT | 109.6 | 12 | fs_etr1000 |
| pescara-bari | Pescara Centrale – Termoli – Foggia – Barletta – Bari Centrale | IT | 294.8 | 30 | fs_etr1000 |
| spezia-civitavecchia | La Spezia Centrale – Pisa Centrale – Livorno – Grosseto – Civitavecchia | IT | 331.7 | 34 | fs_etr1000 |
| london-newport | London Paddington – Reading – Didcot – Swindon – Bristol Parkway – Severn Tunnel – Newport | GB | 218.6 | 21 | gwr_800 |
| amsterdam-leiden | Amsterdam Centraal – Schiphol Airport – Leiden Centraal | NL | 44.1 | 8 | ns_icng |
| kassel-frankfurt | Kassel-Wilhelmshöhe – Treysa – Marburg – Gießen – Friedberg – Frankfurt (Main) Hbf | DE | 195.1 | 49 | ice4 |
| leipzig-hof | Leipzig Hbf – Altenburg – Werdau – Reichenbach – Plauen – Hof Hbf | DE | 165.7 | 39 | ice4 |
| magdeburg-berlin | Magdeburg Hbf – Brandenburg – Potsdam – Berlin Hbf | DE | 143.5 | 22 | ice4 |
| berlin-rostock | Berlin Hbf – Oranienburg – Neustrelitz – Waren (Müritz) – Rostock Hbf | DE | 219.9 | 19 | ice4 |
| koeln-au | Köln Hbf – Siegburg/Bonn – Hennef – Eitorf – Au (Sieg) | DE | 64.3 | 19 | ice4 |
| bremen-osnabrueck | Bremen Hbf – Diepholz – Osnabrück Hbf | DE | 120.9 | 16 | ice4 |
| lodz-warszawa | Łódź Fabryczna – Koluszki – Skierniewice – Warszawa Zachodnia | PL | 125.2 | 29 | pkp_ed160 |
| praha-ceske-budejovice | Praha hl.n. – Benešov – Tábor – České Budějovice | CZ | 163.5 | 50 | cd_regiopanter |
| stockholm-vasteras | Stockholm C – Sundbyberg – Bålsta – Enköping – Västerås C | SE | 104.4 | 11 | sj_x55 |
| hannover-magdeburg | Hannover Hbf – Braunschweig – Helmstedt – Magdeburg Hbf | DE | 143.8 | 25 | ice4 |
| augsburg-nuernberg | Augsburg Hbf – Donauwörth – Treuchtlingen – Nürnberg Hbf | DE | 138.3 | 28 | ice4 |
| karlsruhe-stuttgart | Karlsruhe Hbf – Pforzheim – Mühlacker – Vaihingen (Enz) – Stuttgart Hbf | DE | 89.9 | 30 | ice4 |
| nuernberg-regensburg | Nürnberg Hbf – Neumarkt (Oberpf) – Regensburg Hbf | DE | 100 | 22 | ice4 |
| zuerich-st-gallen | Zürich HB – Winterthur – St. Gallen | CH | 82.3 | 24 | sbb_re460 |
| leuven-liege | Leuven – Tienen – Landen – Liège-Guillemins | BE | 70 | 13 | nmbs_am08 |
| ulm-friedrichshafen | Ulm Hbf – Biberach (Riß) – Ravensburg – Friedrichshafen Stadt | DE | 103.2 | 17 | ice4 |
| mannheim-karlsruhe | Mannheim Hbf – Schwetzingen – Hockenheim – Graben-Neudorf – Karlsruhe Hbf | DE | 61.4 | 13 | ice4 |
| zwolle-leeuwarden | Zwolle – Meppel – Heerenveen – Leeuwarden | NL | 98.4 | 8 | ns_icng |
| breda-eindhoven | Breda – Tilburg – Eindhoven Centraal | NL | 56.9 | 8 | ns_icng |
| lausanne-brig | Lausanne – Montreux – Martigny – Sion – Brig | CH | 143.1 | 34 | sbb_re460 |
| halle-magdeburg | Halle (Saale) Hbf – Köthen – Schönebeck (Elbe) – Magdeburg Hbf | DE | 82.1 | 15 | ice4 |
| basel-verbindungsbahn | Basel Badischer Bahnhof – Rheinbrücke – Basel SBB | CH | 4.1 | 2 | ice4 |
| kobenhavn-malmo | København H – Ørestad – Københavns Lufthavn – Hyllie – Malmö C | DK, SE | 42.3 | 7 | sj_x2000 |
| fredericia-odense | Fredericia – Middelfart – Odense | DK | 62.5 | 12 | dsb_ic3 |
| leiden-rotterdam | Leiden Centraal – Den Haag HS – Delft – Rotterdam Centraal | NL | 38.3 | 8 | ns_icng |
| salzburg-schwarzach | Salzburg Hbf – Hallein – Golling – Bischofshofen – Schwarzach-St. Veit | AT | 66.2 | 20 | obb_railjet |
| zuerich-arth-goldau | Zürich HB – Thalwil – Zug – Arth-Goldau | CH | 45.2 | 15 | sbb_re460 |
| saint-louis-basel | Saint-Louis (Haut-Rhin) – Basel SBB | FR, CH | 7.8 | 2 | tgv_pos |

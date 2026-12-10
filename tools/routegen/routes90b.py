#!/usr/bin/env python3
"""9.0 (deel 2): routes in GB, IT, ES, SE, PL, CZ, HU + grensroutes. Echte hoofdlijnen, gerouteerd over de
OSM/Overture-graaf; alleen via-stations die in data/world/stations.json bestaan. Idempotent.
Genereren: RW_CC=<landen> node tools/routegen/routegen.mjs <id>  (landen staan in 'cc' hieronder)."""
import json
P = 'tools/routegen/routes.json'
D = json.load(open(P))
C = {
 'GB': dict(el='25 kV 50 Hz', prot='AWS / TPWS', ic=['avanti_390'], loc=['gb_class350'], fr=[], rp='R', rl='Regional'),
 'IT': dict(el='3 kV DC', prot='SCMT / ETCS', ic=['fs_etr1000'], loc=['tn_pop'], fr=['br193'], rp='R', rl='Regionale'),
 'ES': dict(el='25 kV 50 Hz', prot='LZB / ETCS / ASFA', ic=['renfe_s103'], loc=['renfe_s114'], fr=[], rp='Avant', rl='Avant'),
 'SE': dict(el='15 kV 16,7 Hz', prot='ATC2 / ETCS', ic=['sj_x2000'], loc=['sj_x55'], fr=['br193'], rp='R', rl='Regionaltåg'),
 'PL': dict(el='3 kV DC', prot='SHP / ETCS L1', ic=['pkp_ed250'], loc=['pkp_ed160'], fr=['br193'], rp='TLK', rl='TLK / IC'),
 'CZ': dict(el='3 kV DC', prot='LS / ETCS', ic=['cd_railjet'], loc=['cd_regiopanter'], fr=['br193'], rp='R', rl='Rychlík'),
 'HU': dict(el='25 kV 50 Hz', prot='EVM / ETCS', ic=['obb_railjet'], loc=['mav_flirt'], fr=['br193'], rp='Z', rl='Zónázó'),
 'DE': dict(el='15 kV 16,7 Hz', prot='PZB / LZB', ic=['ice4', 'ice3'], loc=['talent2', 'kiss', 'mireo'], fr=['br185', 'br193'], rp='RE', rl='Regional-Express'),
 'FR': dict(el='25 kV 50 Hz', prot='TVM 430 / KVB', ic=['tgv_duplex', 'tgv_pos'], loc=['tgv_duplex'], fr=['sncf_bb26000'], rp='TGV', rl='TGV'),
 'AT': dict(el='15 kV 16,7 Hz', prot='PZB / ETCS', ic=['obb_railjet'], loc=['obb_cityjet'], fr=['br193'], rp='REX', rl='Regionalexpress'),
 'CH': dict(el='15 kV 16,7 Hz', prot='ZUB / ETCS', ic=['sbb_re460'], loc=['flirt'], fr=['br185'], rp='RE', rl='RegioExpress'),
 'NL': dict(el='1,5 kV DC', prot='ATB-EG', ic=['ns_icng', 'ns_virm'], loc=['ns_sng'], fr=['br189'], rp='SPR', rl='Sprinter'),
 'DK': dict(el='25 kV 50 Hz', prot='ATC / ETCS', ic=['dsb_ic3', 'dsb_vectron'], loc=['dsb_ir4'], fr=['br189'], rp='RE', rl='Regionaltog'),
 'BE': dict(el='3 kV DC', prot='TBL1+ / ETCS', ic=['nmbs_am08', 'nmbs_i11'], loc=['nmbs_am96', 'nmbs_am80'], fr=['lineas_hle13'], rp='L', rl='Lokale trein'),
}
def spec(id, name, line, cc, via, vmax, grade=0.02, spacing=3000, ic_label='IC', ic_every=60, loc=True, hs=False, num=1, ic=None, lc=None, el=None, prot=None, ccs=None, **kw):
    c = C[cc]; ic = ic or c['ic']; lc = lc or c['loc']
    lines = [{'id': 'IC', 'product': 'IC', 'label': ic_label, 'trains': ic, 'every': ic_every, 'first': '05:40', 'last': '22:10', 'stops': 'major', 'num': num * 100 + 1, 'dwell': 90 if hs else 60}]
    if loc: lines.append({'id': 'R', 'product': c['rp'], 'label': c['rl'], 'trains': lc, 'every': 60, 'first': '05:20', 'last': '22:20', 'stops': 'all', 'num': num * 100 + 51, 'dwell': 40})
    if c['fr']: lines.append({'id': 'GZ', 'product': 'GZ', 'label': 'Goederentrein', 'trains': c['fr'], 'every': 120, 'first': '05:10', 'last': '21:10', 'stops': [via[0], via[-1]], 'freight': True, 'num': num * 100 + 81, 'dwell': 0})
    s = {'id': id, 'name': name, 'line': line, 'country': cc, 'cc': ccs or cc, 'classes': ['standard_gauge', 'unknown'], 'via': via, 'majors': [v for v in via if isinstance(v, str)], 'vmax': vmax, 'sections': [],
         'electrification': el or c['el'], 'protection': prot or c['prot'], 'defaultTrain': ic[0], 'maxGrade': grade, 'minSpacing': spacing, 'lines': lines, 'v90': True, 'v90b': True}
    s.update(kw); return s
AV = dict(el='25 kV 50 Hz', prot='ETCS L2', loc=False, hs=True)
NEW = [
 # Verenigd Koninkrijk — West Coast Main Line
 spec('london-birmingham', 'London Euston – Milton Keynes – Rugby – Coventry – Birmingham New Street', 'West Coast Main Line', 'GB', ['London Euston', 'Milton Keynes Central', 'Rugby', 'Coventry', 'Birmingham New Street'], 200, 0.012, num=101),
 spec('rugby-crewe', 'Rugby – Nuneaton – Tamworth – Lichfield – Stafford – Crewe', 'WCML · Trent Valley', 'GB', ['Rugby', 'Nuneaton', 'Tamworth', 'Lichfield Trent Valley', 'Stafford', 'Crewe'], 200, 0.01, num=102),
 spec('stafford-manchester', 'Stafford – Stoke-on-Trent – Macclesfield – Stockport – Manchester Piccadilly', 'WCML · Stoke-tak', 'GB', ['Stafford', 'Stoke-on-Trent', 'Macclesfield', 'Stockport', 'Manchester Piccadilly'], 200, 0.012, num=103),
 spec('crewe-preston', 'Crewe – Warrington Bank Quay – Wigan North Western – Preston', 'West Coast Main Line', 'GB', ['Crewe', 'Warrington Bank Quay', 'Wigan North Western', 'Preston'], 200, 0.012, num=104),
 spec('preston-carlisle', 'Preston – Lancaster – Oxenholme – Penrith – Carlisle (Shap)', 'WCML · Shap', 'GB', ['Preston', 'Lancaster', 'Oxenholme Lake District', 'Penrith (North Lakes)', 'Carlisle'], 200, 0.014, num=105),
 spec('carlisle-glasgow', 'Carlisle – Lockerbie – Motherwell – Glasgow Central (Beattock)', 'WCML · Beattock', 'GB', ['Carlisle', 'Lockerbie', 'Motherwell', 'Glasgow Central'], 200, 0.013, num=106),
 # East Coast Main Line (LNER Azuma)
 spec('london-peterborough', "London King's Cross – Stevenage – Peterborough", 'East Coast Main Line', 'GB', ["London King's Cross", 'Stevenage', 'Peterborough'], 200, 0.01, ic=['lner_azuma'], loc=False, num=111),
 spec('peterborough-york', 'Peterborough – Grantham – Newark North Gate – Retford – Doncaster – York', 'East Coast Main Line', 'GB', ['Peterborough', 'Grantham', 'Newark Northgate', 'Retford', 'Doncaster', 'York'], 200, 0.01, ic=['lner_azuma'], loc=False, num=112),
 spec('york-newcastle', 'York – Darlington – Durham – Newcastle', 'East Coast Main Line', 'GB', ['York', 'Darlington', 'Durham', 'Newcastle'], 200, 0.01, ic=['lner_azuma'], loc=False, num=113),
 spec('newcastle-edinburgh', 'Newcastle – Alnmouth – Berwick-upon-Tweed – Dunbar – Edinburgh Waverley', 'East Coast Main Line', 'GB', ['Newcastle', 'Alnmouth', 'Berwick-upon-Tweed', 'Dunbar', 'Edinburgh Waverley'], 200, 0.01, ic=['lner_azuma'], loc=False, num=114),
 # Italië
 spec('milano-bologna', 'Milano Centrale – Lodi – Piacenza – Parma – Reggio Emilia – Modena – Bologna Centrale', 'Linea Milano–Bologna (Via Emilia)', 'IT', ['Milano Centrale', 'Lodi', 'Piacenza', 'Parma', 'Reggio Emilia', 'Modena', 'Bologna Centrale'], 200, 0.012, ic_label='Frecciarossa', num=121),
 spec('bologna-firenze', 'Bologna Centrale – Firenze Santa Maria Novella', 'AV/AC Bologna–Firenze', 'IT', ['Bologna Centrale', 'Firenze Santa Maria Novella'], 300, 0.015, ic_label='Frecciarossa', num=122, **AV),
 spec('firenze-roma', 'Firenze SMN – Arezzo – Orvieto – Roma Termini', 'Direttissima Firenze–Roma', 'IT', ['Firenze Santa Maria Novella', 'Arezzo', 'Orvieto', 'Roma Termini'], 250, 0.0085, ic_label='Frecciarossa', loc=False, hs=True, num=123),
 spec('roma-napoli', 'Roma Termini – Napoli Afragola – Napoli Centrale', 'AV/AC Roma–Napoli', 'IT', ['Roma Termini', 'Napoli Afragola', 'Napoli Centrale'], 300, 0.021, ic_label='Frecciarossa', num=124, **AV),
 spec('milano-torino', 'Milano Centrale – Novara – Torino Porta Susa – Torino Porta Nuova', 'AV/AC Torino–Milano', 'IT', ['Milano Centrale', 'Novara', 'Torino Porta Susa', 'Torino Porta Nuova'], 300, 0.015, ic_label='Frecciarossa', num=125, **AV),
 spec('milano-verona', 'Milano Centrale – Brescia – Desenzano – Verona Porta Nuova', 'Milano–Venezia', 'IT', ['Milano Centrale', 'Brescia', 'Desenzano del Garda-Sirmione', 'Verona Porta Nuova'], 250, 0.012, ic_label='Frecciarossa', num=126),
 spec('verona-venezia', 'Verona Porta Nuova – Vicenza – Padova – Venezia Mestre – Venezia Santa Lucia', 'Milano–Venezia', 'IT', ['Verona Porta Nuova', 'Vicenza', 'Padova', 'Venezia Mestre', 'Venezia Santa Lucia'], 200, 0.01, ic_label='Frecciarossa', num=127),
 spec('verona-brennero', 'Verona Porta Nuova – Rovereto – Trento – Bolzano – Fortezza – Brennero', 'Brennerbahn', 'IT', ['Verona Porta Nuova', 'Rovereto', 'Trento', 'Brenner - Brennero'], 160, 0.025, ic_label='EC', num=128, majors=['Verona Porta Nuova', 'Rovereto', 'Trento', 'Bolzano - Bozen', 'Franzensfeste - Fortezza', 'Brenner - Brennero']),
 # Spanje (normaalspoor-AVE)
 spec('madrid-zaragoza', 'Madrid Puerta de Atocha – Guadalajara-Yebes – Calatayud – Zaragoza-Delicias', 'LAV Madrid–Barcelona', 'ES', ['Madrid-Puerta de Atocha-Almudena Grandes', 'Guadalajara - Yebes', 'Calatayud', 'Zaragoza-Delicias'], 300, 0.025, ic_label='AVE', num=131, hs=True),
 spec('zaragoza-barcelona', 'Zaragoza-Delicias – Lleida-Pirineus – Camp de Tarragona – Barcelona-Sants', 'LAV Madrid–Barcelona', 'ES', ['Zaragoza-Delicias', 'Lleida-Pirineus', 'Camp de Tarragona', 'Barcelona - Sants'], 300, 0.03, ic_label='AVE', num=132, hs=True),
 spec('madrid-sevilla', 'Madrid Puerta de Atocha – Ciudad Real – Puertollano – Córdoba – Sevilla-Santa Justa', 'LAV Madrid–Sevilla', 'ES', ['Madrid-Puerta de Atocha-Almudena Grandes', 'Ciudad Real', 'Puertollano', 'Córdoba Julio Anguita', 'Sevilla - Santa Justa'], 300, 0.0125, ic_label='AVE', num=133, hs=True),
 spec('madrid-valencia', 'Madrid Puerta de Atocha – Cuenca – València Joaquín Sorolla', 'LAV Madrid–Levante', 'ES', ['Madrid-Puerta de Atocha-Almudena Grandes', 'Cuenca-Fernando Zóbel', 'València Joaquín Sorolla'], 300, 0.025, ic_label='AVE', num=134, hs=True),
 spec('madrid-valladolid', 'Madrid-Chamartín – Segovia-Guiomar – Valladolid-Campo Grande', 'LAV Madrid–Valladolid', 'ES', ['Madrid-Chamartín-Clara Campoamor', 'Estación de Segovia-Guiomar', 'Valladolid - Campo Grande'], 300, 0.025, ic_label='AVE', num=135, hs=True),
 spec('cordoba-malaga', 'Córdoba – Antequera-Santa Ana – Málaga María Zambrano', 'LAV Córdoba–Málaga', 'ES', ['Córdoba Julio Anguita', 'Antequera-Santa Ana', 'Málaga María Zambrano'], 300, 0.03, ic_label='AVE', num=136, hs=True),
 spec('barcelona-figueres', 'Barcelona-Sants – Girona – Figueres Vilafant', 'LAV Barcelona–Frontera', 'ES', ['Barcelona - Sants', 'Girona', 'Figueres Vilafant'], 300, 0.02, ic_label='AVE', num=137, hs=True),
 # Zweden
 spec('stockholm-hallsberg', 'Stockholm C – Södertälje Syd – Katrineholm – Hallsberg', 'Västra stambanan', 'SE', ['Stockholm Central', 'Flemingsberg', 'Södertälje Syd', 'Katrineholm C', 'Hallsberg'], 200, 0.01, num=141),
 spec('hallsberg-goteborg', 'Hallsberg – Skövde – Herrljunga – Alingsås – Göteborg C', 'Västra stambanan', 'SE', ['Hallsberg', 'Skövde', 'Herrljunga', 'Alingsås', 'Göteborgs central'], 200, 0.01, num=142),
 spec('katrineholm-nassjo', 'Katrineholm – Norrköping – Linköping – Mjölby – Nässjö', 'Södra stambanan', 'SE', ['Katrineholm C', 'Norrköping C', 'Linköping C', 'Mjölby', 'Nässjö C'], 200, 0.012, num=143),
 spec('nassjo-malmo', 'Nässjö – Alvesta – Hässleholm – Lund – Malmö C', 'Södra stambanan', 'SE', ['Nässjö C', 'Alvesta', 'Hässleholm C', 'Lund centralstation', 'Malmö central'], 200, 0.01, num=144),
 spec('stockholm-gavle', 'Stockholm C – Uppsala – Gävle', 'Ostkustbanan', 'SE', ['Stockholm Central', 'Uppsala central', 'Gävle'], 200, 0.01, num=145),
 # Polen
 spec('warszawa-krakow', 'Warszawa Centralna – Włoszczowa Północ – Kraków Główny', 'CMK (linia 4) · E65', 'PL', ['Warszawa Centralna', 'Włoszczowa Północ', 'Kraków Główny'], 200, 0.008, ic_label='EIP', num=151, hs=True),
 spec('warszawa-gdansk', 'Warszawa Centralna – Działdowo – Iława – Malbork – Gdańsk Główny – Gdynia Główna', 'E65 (linia 9)', 'PL', ['Warszawa Centralna', 'Działdowo', 'Iława Główna', 'Malbork', 'Gdańsk Główny', 'Gdynia Główna'], 200, 0.008, ic_label='EIP', num=152, hs=True),
 spec('warszawa-poznan', 'Warszawa Centralna – Kutno – Konin – Poznań Główny', 'E20 (linia 3)', 'PL', ['Warszawa Centralna', 'Kutno', 'Konin', 'Poznań Główny'], 160, 0.006, ic_label='EIC', num=153),
 spec('wroclaw-krakow', 'Wrocław Główny – Opole Główne – Gliwice – Katowice – Kraków Główny', 'E30', 'PL', ['Wrocław Główny', 'Opole Główne', 'Gliwice', 'Katowice', 'Kraków Główny'], 160, 0.01, ic_label='IC', num=154),
 spec('poznan-wroclaw', 'Poznań Główny – Leszno – Rawicz – Wrocław Główny', 'E59 (linia 271)', 'PL', ['Poznań Główny', 'Leszno', 'Rawicz', 'Wrocław Główny'], 160, 0.006, ic_label='IC', num=155),
 # Tsjechië
 spec('praha-ceska-trebova', 'Praha hl.n. – Kolín – Pardubice – Česká Třebová', '1. koridor (trať 010)', 'CZ', ['Praha hlavní nádraží', 'Kolín', 'Pardubice hlavní nádraží', 'Česká Třebová'], 160, 0.01, ic_label='railjet', num=161),
 spec('ceska-trebova-brno', 'Česká Třebová – Svitavy – Blansko – Brno hl.n.', 'Trať 260', 'CZ', ['Česká Třebová', 'Svitavy', 'Blansko', 'Brno hlavní nádraží'], 160, 0.012, ic_label='railjet', num=162),
 spec('ceska-trebova-ostrava', 'Česká Třebová – Zábřeh – Olomouc – Přerov – Hranice – Ostrava-Svinov – Bohumín', '2./3. koridor (trať 270)', 'CZ', ['Česká Třebová', 'Zábřeh na Moravě', 'Olomouc hlavní nádraží', 'Přerov', 'Hranice na Moravě', 'Ostrava-Svinov', 'Bohumín'], 160, 0.01, ic_label='railjet', num=163),
 spec('praha-decin', 'Praha hl.n. – Kralupy nad Vltavou – Ústí nad Labem – Děčín hl.n.', '1. koridor (trať 090)', 'CZ', ['Praha hlavní nádraží', 'Kralupy nad Vltavou', 'Ústí nad Labem hlavní nádraží', 'Děčín hlavní nádraží'], 140, 0.01, ic_label='EC', num=164),
 spec('brno-wien', 'Brno hl.n. – Břeclav – Hohenau – Wien Hbf', '2. koridor · Nordbahn', 'CZ', ['Brno hlavní nádraží', 'Břeclav', 'Wien Hauptbahnhof'], 160, 0.01, ic_label='railjet', num=165, ccs='CZ,AT', el='25 kV 50 Hz / 15 kV 16,7 Hz', prot='LS / PZB / ETCS', loc=False),
 # Hongarije
 spec('wien-budapest', 'Wien Hbf – Hegyeshalom – Győr – Tatabánya – Budapest-Kelenföld', 'Ostbahn · MÁV 1', 'HU', ['Wien Hauptbahnhof', 'Hegyeshalom', 'Győr', 'Tatabánya', 'Budapest-Kelenföld'], 160, 0.01, ic_label='railjet', num=171, ccs='AT,HU', el='15 kV 16,7 Hz / 25 kV 50 Hz', prot='PZB / EVM / ETCS', loc=False),
 spec('budapest-debrecen', 'Budapest-Nyugati – Cegléd – Szolnok – Debrecen', 'MÁV 100a / 100', 'HU', ['Budapest-Nyugati', 'Cegléd', 'Szolnok', 'Debrecen'], 160, 0.006, ic_label='IC', ic=['mav_flirt'], num=172),
 spec('budapest-miskolc', 'Budapest-Keleti – Hatvan – Füzesabony – Miskolc-Tiszai', 'MÁV 80', 'HU', ['Budapest-Keleti', 'Hatvan', 'Füzesabony', 'Miskolc-Tiszai'], 160, 0.008, ic_label='IC', ic=['mav_flirt'], num=173),
 spec('budapest-szeged', 'Budapest-Nyugati – Cegléd – Kecskemét – Szeged', 'MÁV 140', 'HU', ['Budapest-Nyugati', 'Cegléd', 'Kecskemét', 'Szeged'], 160, 0.006, ic_label='IC', ic=['mav_flirt'], num=174, straightTail=True),
 spec('budapest-siofok', 'Budapest-Kelenföld – Székesfehérvár – Siófok', 'MÁV 30', 'HU', ['Budapest-Kelenföld', 'Székesfehérvár', 'Siófok'], 160, 0.01, ic_label='IC', ic=['mav_flirt'], num=175),
]

HS = dict(loc=False, hs=True)
NEW += [
 # Frankrijk
 spec('paris-lorraine', "Paris-Est – Champagne-Ardenne TGV – Meuse TGV – Lorraine TGV", 'LGV Est européenne', 'FR', ["Paris Gare de l'Est", 'Champagne-Ardenne TGV', 'Meuse TGV', 'Lorraine TGV'], 320, 0.035, ic_label='TGV inOui', num=201, **HS),
 spec('paris-bordeaux', 'Paris-Montparnasse – Poitiers – Angoulême – Bordeaux-Saint-Jean', 'LGV Atlantique / LGV SEA', 'FR', ['Gare Montparnasse', 'Poitiers', 'Angoulême', 'Bordeaux-Saint-Jean'], 300, 0.025, ic_label='TGV inOui', num=202, **HS),
 spec('paris-rennes', 'Paris-Montparnasse – Le Mans – Rennes', 'LGV Atlantique / LGV BPL', 'FR', ['Gare Montparnasse', 'Le Mans', 'Rennes'], 300, 0.025, ic_label='TGV inOui', num=203, **HS),
 spec('lyon-marseille', 'Lyon Part-Dieu – Valence TGV – Avignon TGV – Aix-en-Provence TGV – Marseille Saint-Charles', 'LGV Rhône-Alpes / Méditerranée', 'FR', ['Lyon Part-Dieu', 'Valence TGV Sud Rhône-Alpes', 'Avignon TGV', 'Aix-en-Provence TGV', 'Marseille Saint-Charles'], 300, 0.035, ic_label='TGV inOui', num=204, **HS),
 spec('montpellier-perpignan', 'Montpellier Saint-Roch – Sète – Béziers – Narbonne – Perpignan', 'Ligne Tarascon–Sète / Narbonne–Port-Bou', 'FR', ['Montpellier Saint-Roch', 'Sète', 'Béziers', 'Narbonne', 'Gare de Perpignan'], 160, 0.01, ic_label='TGV / Intercités', el='1,5 kV DC', prot='KVB', num=205, loc=False),
 spec('perpignan-figueres', 'Perpignan – Tunnel du Perthus – Figueres Vilafant', 'LGV Perpignan–Figueres', 'FR', ['Gare de Perpignan', 'Figueres Vilafant'], 300, 0.02, ic_label='TGV / AVE', el='25 kV 50 Hz', prot='ETCS L1', ccs='FR,ES', num=206, **HS),
 # Duitsland
 spec('hamburg-kiel', 'Hamburg Hbf – Neumünster – Kiel Hbf', 'KBS 130', 'DE', ['Hamburg Hauptbahnhof', 'Neumünster', 'Kiel Hauptbahnhof'], 160, 0.01, ic_label='IC / RE', num=211),
 spec('hamburg-luebeck', 'Hamburg Hbf – Bad Oldesloe – Lübeck Hbf', 'KBS 140', 'DE', ['Hamburg Hauptbahnhof', 'Bad Oldesloe', 'Lübeck Hauptbahnhof'], 160, 0.01, ic_label='RE', num=212),
 spec('dortmund-hannover', 'Dortmund Hbf – Hamm – Gütersloh – Bielefeld – Minden – Hannover Hbf', 'KBS 400 · Köln-Mindener Bahn', 'DE', ['Dortmund Hbf', 'Hamm (Westf) Hbf', 'Gütersloh Hbf', 'Bielefeld Hauptbahnhof', 'Minden (Westf)', 'Hannover Hauptbahnhof'], 200, 0.01, ic_label='ICE / IC', num=213, hs=True),
 spec('nuernberg-erfurt', 'Nürnberg Hbf – Bamberg – Erfurt Hbf', 'VDE 8.1 · SFS Ebensfeld–Erfurt', 'DE', ['Nürnberg Hauptbahnhof', 'Bamberg', 'Erfurt Hauptbahnhof'], 300, 0.0125, ic_label='ICE', num=214, **HS),
 spec('erfurt-leipzig', 'Erfurt Hbf – Leipzig Hbf', 'VDE 8.2 · SFS Erfurt–Leipzig/Halle', 'DE', ['Erfurt Hauptbahnhof', 'Leipzig Hauptbahnhof'], 300, 0.0125, ic_label='ICE', num=215, **HS),
 spec('stuttgart-singen', 'Stuttgart Hbf – Horb – Rottweil – Tuttlingen – Singen (Hohentwiel)', 'Gäubahn · KBS 740', 'DE', ['Stuttgart Hauptbahnhof', 'Horb', 'Rottweil', 'Tuttlingen', 'Singen (Hohentwiel)'], 160, 0.0125, ic_label='IC', num=216),
 spec('muenchen-regensburg', 'München Hbf – Landshut – Regensburg Hbf', 'KBS 930', 'DE', ['München Hauptbahnhof', 'Landshut (Bay) Hbf', 'Regensburg Hauptbahnhof'], 160, 0.01, ic_label='RE / IC', num=217),
 spec('regensburg-passau', 'Regensburg Hbf – Plattling – Passau Hbf', 'KBS 880', 'DE', ['Regensburg Hauptbahnhof', 'Plattling', 'Passau Hbf'], 160, 0.01, ic_label='ICE', num=218),
 spec('muenchen-lindau', 'München Hbf – Buchloe – Memmingen – Lindau-Reutin', 'KBS 970 · ABS 48', 'DE', ['München Hauptbahnhof', 'Buchloe', 'Memmingen', 'Lindau-Reutin'], 160, 0.0125, ic_label='EC', num=219),
 spec('wuerzburg-stuttgart', 'Würzburg Hbf – Lauda – Osterburken – Heilbronn – Stuttgart Hbf', 'Frankenbahn · KBS 780', 'DE', ['Würzburg Hauptbahnhof', 'Lauda', 'Osterburken', 'Heilbronn Hauptbahnhof', 'Stuttgart Hauptbahnhof'], 160, 0.015, ic_label='RE / IC', num=220),
 spec('berlin-poznan', 'Berlin Ostbahnhof – Fürstenwalde – Frankfurt (Oder) – Rzepin – Poznań Główny', 'Berlin–Warszawa-Express · E20', 'DE', ['Berlin Ostbahnhof', 'Fürstenwalde (Spree)', 'Frankfurt (Oder)', 'Rzepin', 'Poznań Główny'], 160, 0.008, ic_label='EC', ic=['pkp_eu44'], loc=False, ccs='DE,PL', el='15 kV 16,7 Hz / 3 kV DC', prot='PZB / SHP / ETCS', num=221),
 spec('dresden-decin', 'Dresden Hbf – Pirna – Bad Schandau – Děčín hl.n.', 'Elbtalbahn · KBS 241', 'DE', ['Dresden Hbf', 'Pirna', 'Bad Schandau', 'Děčín hlavní nádraží'], 120, 0.01, ic_label='EC', ic=['ec'], loc=False, ccs='DE,CZ', el='15 kV 16,7 Hz / 3 kV DC', prot='PZB / LS', num=222),
 # Oostenrijk, Zwitserland, Nederland
 spec('linz-passau', 'Linz Hbf – Wels – Schärding – Passau Hbf', 'Westbahn / Passauer Bahn', 'AT', ['Linz Hauptbahnhof', 'Wels Hauptbahnhof', 'Passau Hbf'], 160, 0.012, ic_label='ICE / RJ', ccs='AT,DE', num=231),
 spec('bern-lausanne', 'Bern – Fribourg/Freiburg – Lausanne', 'Ligne Lausanne–Berne', 'CH', ['Bern', 'Fribourg/Freiburg', 'Lausanne'], 160, 0.02, ic_label='IC 1', num=232),
 spec('lausanne-geneve', 'Lausanne – Morges – Nyon – Genève', 'Ligne Lausanne–Genève', 'CH', ['Lausanne', 'Morges', 'Nyon', 'Genève'], 160, 0.01, ic_label='IC 1 / IR', num=233),
 spec('amsterdam-den-haag', 'Amsterdam Centraal – Schiphol – Leiden – Den Haag Centraal', 'Schiphollijn / Oude Lijn', 'NL', ['Amsterdam Centraal', 'Schiphol Airport', 'Leiden Centraal', 'Den Haag Centraal'], 140, 0.025, ic_label='Intercity', ic_every=15, num=234),
 spec('utrecht-zwolle', 'Utrecht Centraal – Amersfoort Centraal – Zwolle', 'Centraalspoorweg / Utrecht–Kampen', 'NL', ['Utrecht Centraal', 'Amersfoort Centraal', 'Zwolle'], 140, 0.01, ic_label='Intercity', ic_every=15, num=235),
 # Italië
 spec('bologna-ancona', 'Bologna Centrale – Rimini – Ancona', 'Linea Adriatica', 'IT', ['Bologna Centrale', 'Rimini', 'Ancona'], 200, 0.01, ic_label='Frecciarossa', num=241),
 spec('ancona-bari', 'Ancona – Pescara Centrale – Foggia – Bari Centrale', 'Linea Adriatica', 'IT', ['Ancona', 'Pescara Centrale', 'Foggia', 'Bari Centrale'], 200, 0.01, ic_label='Frecciarossa', num=242),
 spec('milano-genova', 'Milano Centrale – Pavia – Voghera – Tortona – Genova Piazza Principe', 'Milano–Genova (Giovi)', 'IT', ['Milano Centrale', 'Pavia', 'Voghera', 'Tortona', 'Genova Piazza Principe'], 160, 0.035, ic_label='Intercity', num=243),
 spec('genova-pisa', 'Genova Brignole – La Spezia Centrale – Pisa Centrale', 'Linea Tirrenica', 'IT', ['Genova Brignole', 'La Spezia Centrale', 'Pisa Centrale'], 160, 0.012, ic_label='Intercity', num=244),
 spec('pisa-roma', 'Pisa Centrale – Livorno – Grosseto – Civitavecchia – Roma Termini', 'Linea Tirrenica', 'IT', ['Pisa Centrale', 'Livorno Centrale', 'Grosseto', 'Civitavecchia', 'Roma Termini'], 200, 0.01, ic_label='Frecciabianca / IC', num=245),
 spec('napoli-salerno', 'Napoli Centrale – Salerno', 'Linea Napoli–Salerno', 'IT', ['Napoli Centrale', 'Salerno'], 160, 0.012, ic_label='Frecciarossa', num=246),
 # Verenigd Koninkrijk, Zweden, Polen, Tsjechië, Hongarije, Spanje
 spec('london-cardiff', 'London Paddington – Reading – Didcot – Swindon – Bristol Parkway – Newport – Cardiff Central', 'Great Western Main Line', 'GB', ['London Paddington', 'Reading', 'Didcot Parkway', 'Swindon', 'Bristol Parkway', 'Newport', 'Cardiff Central'], 200, 0.01, ic_label='GWR', ic=['gwr_800'], loc=False, num=251),
 spec('goteborg-malmo', 'Göteborg C – Kungsbacka – Varberg – Halmstad – Helsingborg – Lund – Malmö C', 'Västkustbanan', 'SE', ['Göteborgs central', 'Kungsbacka', 'Varberg', 'Halmstad C', {'n': 'Helsingborg C', 'cc': 'SE'}, 'Lund centralstation', 'Malmö central'], 200, 0.012, num=252),
 spec('krakow-przemysl', 'Kraków Główny – Tarnów – Rzeszów Główny – Przemyśl Główny', 'E30 (linia 91)', 'PL', ['Kraków Główny', 'Tarnów', 'Rzeszów Główny', 'Przemyśl Główny'], 160, 0.01, ic_label='IC', num=253),
 spec('praha-plzen', 'Praha hl.n. – Beroun – Rokycany – Plzeň hl.n.', '3. koridor (trať 170)', 'CZ', ['Praha hlavní nádraží', 'Beroun', 'Rokycany', 'Plzeň hlavní nádraží'], 160, 0.015, ic_label='R', ic=['cd_regiopanter'], num=254),
 spec('budapest-pecs', 'Budapest-Kelenföld – Pusztaszabolcs – Dombóvár – Pécs', 'MÁV 40', 'HU', ['Budapest-Kelenföld', 'Pusztaszabolcs', 'Dombóvár', 'Pécs'], 120, 0.012, ic_label='IC', ic=['mav_flirt'], num=255),
 spec('valladolid-leon', 'Valladolid-Campo Grande – Palencia – León', 'LAV Valladolid–León', 'ES', ['Valladolid - Campo Grande', 'Palencia', 'León'], 300, 0.02, ic_label='AVE / Alvia', num=256, hs=True),
]

NEW += [  # batch 4: regionale hoofdlijnen (veel stations)
 spec('kassel-frankfurt', 'Kassel-Wilhelmshöhe – Treysa – Marburg – Gießen – Friedberg – Frankfurt (Main) Hbf', 'Main-Weser-Bahn · KBS 630', 'DE', ['Kassel-Wilhelmshöhe', 'Treysa', 'Marburg (Lahn)', 'Gießen', 'Friedberg (Hess)', 'Frankfurt (Main) Hauptbahnhof'], 160, 0.0125, ic_label='IC / RE', num=301),
 spec('leipzig-hof', 'Leipzig Hbf – Altenburg – Werdau – Reichenbach – Plauen – Hof Hbf', 'Sachsen-Franken-Magistrale · KBS 530/540', 'DE', ['Leipzig Hauptbahnhof', 'Altenburg', 'Zwickau (Sachsen) Hauptbahnhof', 'Plauen (Vogtl) ob Bf', 'Hof Hauptbahnhof'], 160, 0.02, ic_label='RE', num=302),
 spec('magdeburg-berlin', 'Magdeburg Hbf – Brandenburg – Potsdam – Berlin Hbf', 'RE1 · KBS 201', 'DE', ['Magdeburg Hauptbahnhof', 'Brandenburg Hauptbahnhof', 'Potsdam Hauptbahnhof', 'Berlin Hauptbahnhof'], 160, 0.01, ic_label='IC / RE', num=303),
 spec('berlin-rostock', 'Berlin Hbf – Oranienburg – Neustrelitz – Waren (Müritz) – Rostock Hbf', 'Berliner Nordbahn · KBS 205', 'DE', ['Berlin Hauptbahnhof', 'Oranienburg', 'Neustrelitz Hauptbahnhof', 'Waren (Müritz)', 'Rostock Hauptbahnhof'], 160, 0.01, ic_label='IC / RE', num=304),
 spec('koeln-au', 'Köln Hbf – Siegburg/Bonn – Hennef – Eitorf – Au (Sieg)', 'Siegstrecke · KBS 460', 'DE', ['Köln Hauptbahnhof', 'Siegburg/Bonn', 'Au (Sieg)'], 120, 0.015, ic_label='RE', num=305),
 spec('bremen-osnabrueck', 'Bremen Hbf – Diepholz – Osnabrück Hbf', 'Rollbahn · KBS 385', 'DE', ['Bremen Hauptbahnhof', 'Diepholz', 'Osnabrück Hauptbahnhof'], 200, 0.01, ic_label='IC', num=306),
 spec('lodz-warszawa', 'Łódź Fabryczna – Koluszki – Skierniewice – Warszawa Zachodnia', 'Linia 17 / 1', 'PL', ['Łódź Fabryczna', 'Koluszki', 'Skierniewice', 'Warszawa Zachodnia'], 160, 0.01, ic_label='IC', ic=['pkp_ed160'], num=307),
 spec('praha-ceske-budejovice', 'Praha hl.n. – Benešov – Tábor – České Budějovice', '4. koridor (trať 220)', 'CZ', ['Praha hlavní nádraží', 'Benešov u Prahy', 'Tábor', 'České Budějovice'], 160, 0.017, ic_label='R', ic=['cd_regiopanter'], el='3 kV DC / 25 kV 50 Hz', num=308),
 spec('stockholm-vasteras', 'Stockholm C – Sundbyberg – Bålsta – Enköping – Västerås C', 'Mälarbanan', 'SE', ['Stockholm Central', 'Sundbyberg', 'Bålsta', 'Enköping', 'Västerås Central'], 200, 0.01, ic_label='Regional', ic=['sj_x55'], num=309),
]

NEW += [  # batch 5
 spec('hannover-magdeburg', 'Hannover Hbf – Braunschweig – Helmstedt – Magdeburg Hbf', 'KBS 310 / 320', 'DE', ['Hannover Hauptbahnhof', 'Braunschweig Hauptbahnhof', 'Helmstedt', 'Magdeburg Hauptbahnhof'], 160, 0.0125, ic_label='IC / RE', num=311),
 spec('augsburg-nuernberg', 'Augsburg Hbf – Donauwörth – Treuchtlingen – Nürnberg Hbf', 'KBS 900 / 910', 'DE', ['Augsburg Hauptbahnhof', 'Donauwörth', 'Treuchtlingen', 'Nürnberg Hauptbahnhof'], 160, 0.0125, ic_label='IC / RE', num=312),
 spec('karlsruhe-stuttgart', 'Karlsruhe Hbf – Pforzheim – Mühlacker – Vaihingen (Enz) – Stuttgart Hbf', 'KBS 770 / Residenzbahn', 'DE', ['Karlsruhe Hauptbahnhof', 'Pforzheim Hauptbahnhof', 'Mühlacker', 'Vaihingen (Enz)', 'Stuttgart Hauptbahnhof'], 160, 0.0125, ic_label='IC / RE', num=313),
 spec('nuernberg-regensburg', 'Nürnberg Hbf – Neumarkt (Oberpf) – Regensburg Hbf', 'KBS 880', 'DE', ['Nürnberg Hauptbahnhof', 'Neumarkt (Oberpf)', 'Regensburg Hauptbahnhof'], 160, 0.015, ic_label='ICE / RE', num=314),
 spec('zuerich-st-gallen', 'Zürich HB – Winterthur – St. Gallen', 'Linie Zürich–Winterthur–St. Gallen', 'CH', ['Zürich Hauptbahnhof', 'Winterthur', 'St. Gallen'], 160, 0.02, ic_label='IC 1', num=315),
 spec('leuven-liege', 'Leuven – Tienen – Landen – Liège-Guillemins', 'Lijn 36 / HSL 2', 'BE', ['Leuven', 'Tienen', 'Landen', 'Liège-Guillemins'], 160, 0.02, ic_label='IC', num=316),
]

NEW += [  # batch 6: regionale lijnen met veel haltes
 spec('ulm-friedrichshafen', 'Ulm Hbf – Biberach (Riß) – Ravensburg – Friedrichshafen Stadt', 'Südbahn · KBS 751', 'DE', ['Ulm Hauptbahnhof', 'Biberach (Riß)', 'Ravensburg', 'Friedrichshafen Stadt'], 160, 0.01, ic_label='IC / RE', num=321),
 spec('mannheim-karlsruhe', 'Mannheim Hbf – Schwetzingen – Hockenheim – Graben-Neudorf – Karlsruhe Hbf', 'Rheinbahn · KBS 700', 'DE', ['Mannheim Hauptbahnhof', 'Schwetzingen', 'Hockenheim', 'Graben-Neudorf', 'Karlsruhe Hauptbahnhof'], 160, 0.01, ic_label='RE', num=322),
 spec('zwolle-leeuwarden', 'Zwolle – Meppel – Heerenveen – Leeuwarden', 'Staatslijn A', 'NL', ['Zwolle', 'Meppel', 'Heerenveen', 'Leeuwarden'], 140, 0.01, ic_label='Intercity', ic_every=30, num=323),
 spec('breda-eindhoven', 'Breda – Tilburg – Eindhoven Centraal', 'Staatslijn E', 'NL', ['Breda', 'Tilburg', 'Eindhoven Centraal'], 140, 0.01, ic_label='Intercity', ic_every=30, num=324),
 spec('lausanne-brig', 'Lausanne – Montreux – Martigny – Sion – Brig', 'Simplonlinie', 'CH', ['Lausanne', 'Montreux', 'Martigny', 'Sion', 'Brig'], 160, 0.015, ic_label='IR 90 / IC', num=325),
 spec('zuerich-luzern', 'Zürich HB – Thalwil – Zug – Luzern', 'Zimmerberg / Zug–Luzern', 'CH', ['Zürich Hauptbahnhof', 'Thalwil', 'Zug', 'Luzern'], 160, 0.02, ic_label='IR / IC', num=326),
]

NEW += [  # batch 7
 spec('olten-luzern', 'Olten – Zofingen – Sursee – Luzern', 'Linie Olten–Luzern', 'CH', ['Olten', 'Zofingen', 'Sursee', 'Luzern'], 140, 0.015, ic_label='IR / IC', num=331, minSpacing=1200),
 spec('halle-magdeburg', 'Halle (Saale) Hbf – Köthen – Schönebeck (Elbe) – Magdeburg Hbf', 'KBS 340', 'DE', ['Halle (Saale) Hauptbahnhof', 'Köthen', 'Schönebeck (Elbe)', 'Magdeburg Hauptbahnhof'], 160, 0.01, ic_label='IC / RE', num=332, minSpacing=1200),
]
NEW = [x for x in NEW if x['id'] not in ('zuerich-luzern', 'olten-luzern')]  # Luzern: kopstation niet bereikbaar in de graaf  # Zug–Luzern: geen doorgaande route in de graaf (richtingsvergrendeling), niet speelbaar

NEW += [  # batch 8: koppeling Duits ↔ Zwitsers net (echte ICE-verbinding Basel Bad Bf – Basel SBB)
 spec('basel-verbindungsbahn', 'Basel Badischer Bahnhof – Rheinbrücke – Basel SBB', 'Basler Verbindungsbahn', 'CH', ['Basel Badischer Bahnhof', 'Basel SBB'], 80, 0.02, ic_label='ICE / IC', ic=['ice4'], ccs='DE,CH', el='15 kV 16,7 Hz', prot='PZB / ZUB / ETCS', num=341, loc=False),
]
NEW += [  # batch 9: echte koppelingen tussen netwerkdelen (Øresund, Lillebælt, Oude Lijn)
 spec('kobenhavn-malmo', 'København H – Ørestad – Københavns Lufthavn – Hyllie – Malmö C', 'Øresundsbanen', 'SE', ['Københavns Hovedbanegård', {'n': 'Københavns Lufthavn Kastrup', 'cc': 'DK'}, 'Hyllie', 'Malmö central'], 200, 0.015, ic_label='X2000 / Øresund', ic=['sj_x2000'], loc=False, el='25 kV 50 Hz / 15 kV 16,7 Hz', prot='ATC / ETCS', ccs='DK,SE', num=341, minSpacing=1200),
 spec('fredericia-odense', 'Fredericia – Middelfart – Odense', 'Den fynske hovedbane', 'DK', ['Fredericia', 'Middelfart', 'Odense'], 180, 0.012, ic_label='InterCity', ic_every=30, num=342, minSpacing=1200),
 spec('leiden-rotterdam', 'Leiden Centraal – Den Haag HS – Delft – Rotterdam Centraal', 'Oude Lijn', 'NL', ['Leiden Centraal', 'Den Haag HS', 'Delft', 'Rotterdam Centraal'], 140, 0.01, ic_label='Intercity', ic_every=15, num=343, minSpacing=1200),
]
NEW += [  # batch 10: echte aansluitingen van losse routes op het hoofdnet
 spec('salzburg-schwarzach', 'Salzburg Hbf – Hallein – Golling – Bischofshofen – Schwarzach-St. Veit', 'Salzburg-Tiroler-Bahn', 'AT', ['Salzburg Hauptbahnhof', 'Hallein', 'Golling-Abtenau', 'Bischofshofen', 'Schwarzach-St. Veit'], 140, 0.015, ic_label='Railjet / IC', ic_every=60, num=351, minSpacing=1200),
 spec('zuerich-arth-goldau', 'Zürich HB – Thalwil – Zug – Arth-Goldau', 'Zimmerberg / Zug–Arth-Goldau', 'CH', ['Zürich Hauptbahnhof', 'Thalwil', 'Zug', 'Arth-Goldau'], 160, 0.02, ic_label='IC 2 / EC', ic_every=60, num=352, minSpacing=1200),
 spec('saint-louis-basel', 'Saint-Louis (Haut-Rhin) – Basel SBB', 'Ligne Strasbourg–Bâle', 'FR', ['Saint-Louis (Haut-Rhin)', 'Basel SBB'], 140, 0.01, ic_label='TER 200', ic=['sncf_bb26000'] if False else None, loc=False, ccs='FR,CH', el='25 kV 50 Hz / 15 kV 16,7 Hz', num=353),
]
import os
if os.path.exists('tools/routegen/via_overrides.json'):
    O = json.load(open('tools/routegen/via_overrides.json'))
    MS = set(O.pop('__minSpacing1200__', []))  # regionale lijnen: alle echte haltes (min. 1,2 km uit elkaar)
    REP = O.pop('__replace__', {})  # vervangen routes (ontbrekende grensbrug Frankfurt (Oder)–Słubice; gat bij Montpellier)
    for s_ in NEW:
        if s_['id'] in O: s_.update(O[s_['id']])
    for k, v in REP.items():
        NEW = [x for x in NEW if x['id'] != k] + (v if isinstance(v, list) else [v])
    for s_ in NEW:
        if s_['id'] in MS: s_['minSpacing'] = 1200
# Spanje: de OSM/Overture-graaf onderscheidt Iberisch breedspoor niet van normaalspoor. Alleen trajecten waarvan
# gecontroleerd is dat ze uitsluitend over de normaalspoor-LAV lopen (alleen LAV-stations op de route) blijven over.
ES_DROP = {'barcelona-figueres', 'cordoba-malaga'}
for s_ in NEW:
    if s_['id'] == 'madrid-sevilla': s_.update(id='madrid-cordoba', name='Madrid Puerta de Atocha – Ciudad Real – Puertollano – Córdoba', via=['Madrid-Puerta de Atocha-Almudena Grandes', 'Ciudad Real', 'Puertollano', 'Córdoba Julio Anguita']); s_['majors'] = list(s_['via'])
    if s_['id'] == 'zaragoza-barcelona': s_.update(id='zaragoza-tarragona', name='Zaragoza-Delicias – Lleida-Pirineus – Camp de Tarragona', via=['Zaragoza-Delicias', 'Lleida-Pirineus', 'Camp de Tarragona']); s_['majors'] = list(s_['via'])
    for l in s_['lines']:
        if l.get('freight'): l['stops'] = [s_['via'][0], s_['via'][-1]]
NEW = [s_ for s_ in NEW if s_['id'] not in ES_DROP]
have = {r['id'] for r in D['routes']}; add = [s for s in NEW if s['id'] not in have]
D['routes'] += add; json.dump(D, open(P, 'w'), ensure_ascii=False, indent=1)
print('toegevoegd', len(add))

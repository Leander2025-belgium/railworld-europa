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
 spec('verona-brennero', 'Verona Porta Nuova – Rovereto – Trento – Bolzano – Fortezza – Brennero', 'Brennerbahn', 'IT', ['Verona Porta Nuova', 'Rovereto', 'Trento', 'Brenner - Brennero'], majors=['Verona Porta Nuova', 'Rovereto', 'Trento', 'Bolzano - Bozen', 'Franzensfeste - Fortezza', 'Brenner - Brennero'], 160, 0.025, ic_label='EC', num=128),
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
import os
if os.path.exists('tools/routegen/via_overrides.json'):
    O = json.load(open('tools/routegen/via_overrides.json'))
    for s_ in NEW:
        if s_['id'] in O: s_.update(O[s_['id']])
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

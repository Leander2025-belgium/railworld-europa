#!/usr/bin/env python3
"""10.1 Connected Europe: Kanaaltunnel en High Speed 1. Echte lijnen uit de OSM/Overture-graaf; het onderzeese deel van de
Kanaaltunnel komt uit data/world/network/XM.json (tools/import/sealinks101.mjs, echte Overture-segmenten 'Running Tunnel
North/South'). Dienstregelingen zijn gegenereerde patronen (geen officiële dienstregeling), zoals bij alle andere routes.
Genereren: RW_CC=GB,FR,XM node tools/routegen/routegen.mjs london-lille"""
import json
src = open('tools/routegen/routes90b.py', encoding='utf8').read().split('AV = dict(')[0]
ns = {}; exec(src, ns); spec = ns['spec']
P = 'tools/routegen/routes.json'; D = json.load(open(P, encoding='utf8'))
NEW = [
 # London St Pancras International – HS1 (Stratford, Ebbsfleet, Ashford) – Kanaaltunnel (Running Tunnel North) – Calais-Fréthun – LGV Nord – Lille-Europe.
 # Tussenpunt in de noordelijke tunnelbuis: zonder dat punt mag de generator ook over de klassieke lijn via Folkestone rijden.
 spec('london-lille', 'London St Pancras – High Speed 1 – Kanaaltunnel – Calais-Fréthun – Lille-Europe', 'High Speed 1 / Channel Tunnel / LGV Nord', 'GB',
      [{'wp': [-0.12885, 51.53462], 'label': 'St Pancras International (HS1-perrons)', 'r': 20, 'strict': True}, {'wp': [-0.08399, 51.54869], 'label': 'HS1 London Tunnel 1', 'r': 30, 'strict': True}, {'wp': [0.07733, 51.54142], 'label': 'HS1 London Tunnel 2', 'r': 30, 'strict': True}, 'Ebbsfleet International', 'Ashford International',
       {'wp': [1.41884, 51.06343], 'label': 'Kanaaltunnel', 'r': 30, 'strict': True}, 'Calais - Fréthun', 'Lille-Europe'], 300, 0.025,
      ic_label='Eurostar', ic=['eurostar', 'eurostar_e300'], ic_every=60, loc=False, hs=True, num=1011, ccs='GB,FR',
      el='25 kV 50 Hz', prot='TVM 430 / KVB (HS1, Kanaaltunnel, LGV Nord)', v101=True,
      majors=['St Pancras International', 'Stratford International', 'Ebbsfleet International', 'Ashford International', 'Calais - Fréthun', 'Lille-Europe'],
      # Kanaaltunnel: 160 km/h voor reizigerstreinen (Eurotunnel, Network Statement). De OSM-import vond op de onderzeese
      # ways geen bruikbare maxspeed; zonder deze vaste limiet zou het spel er de benaderde 300 km/h gebruiken.
      speedOverrides=[{'a': [51.097113, 1.157226], 'b': [50.922948, 1.779791], 'kmh': 160, 'why': 'Kanaaltunnel: 160 km/h (Eurotunnel Network Statement)'}],
      headTo=[-0.12545, 51.53038], headPast=250, headStation='St Pancras International',
      # vaste stationslijst: alleen stations met HS1-/LGV-perrons (Dalston, Hackney, Rainham, Sandling … liggen naast of boven HS1 op andere lijnen)
      stations=[{'name': 'London St Pancras International', 'osm': 'St Pancras International'}, {'name': 'Stratford International'}, {'name': 'Ebbsfleet International'},
                {'name': 'Ashford International'}, {'name': 'Calais-Fréthun', 'osm': 'Calais - Fréthun'}, {'name': 'Lille-Europe'}],
      rename={'St Pancras International': 'London St Pancras International', 'Calais - Fréthun': 'Calais-Fréthun'}),
]
# 10.1 §3.3: ontbrekende schakels in de prioritaire verbindingen (alleen echte lijnen uit de graaf; geen nieuw spoor)
LINKS = [
  # Onderzocht maar NIET opgenomen (zie docs/NETWORK-101.md): frankfurt-oder-rzepin (Oderbrug: graaf ook na het toevoegen van de
  # echte brugsegmenten niet routeerbaar tussen station en Kunowice), berlin-erkner (omweg via de Berliner Außenring: schakel bij
  # Ostkreuz ontbreekt in het uittreksel), montpellier-sete (omweg via Nîmes: aansluiting CNM–Sète bij Lattes niet routeerbaar).
 # LGV Est européenne fase 2 (Baudrecourt – Vendenheim, open sinds 2016; Saverne-tunnel) en verder over de lijn Noisy-le-Sec – Strasbourg.
 # Tussenpunten liggen op de LGV zelf (anders mag de generator de klassieke lijn via Sarrebourg/Saverne kiezen). TGV's stoppen tussen
 # Lorraine TGV en Strasbourg niet; daarom een vaste stationslijst. Strasbourg zelf komt uit tools/import/add_stations101.py (gtfs.de).
 spec('lorraine-strasbourg', 'Lorraine TGV – LGV Est (Saverne-tunnel) – Vendenheim – Strasbourg', 'LGV Est européenne', 'FR',
      ['Lorraine TGV', {'wp': [6.80689, 48.85767], 'label': 'LGV Est', 'r': 30, 'strict': True}, {'wp': [7.41827, 48.77829], 'label': 'LGV Est (Vendenheim)', 'r': 30, 'strict': True}, {'wp': [7.73541, 48.5868], 'label': 'Strasbourg (perronhal, lijn Noisy-le-Sec – Strasbourg)', 'r': 15, 'strict': True}, 'Strasbourg', {'wp': [7.729529, 48.578699], 'label': 'Strasbourg (zuid, doorloop)', 'r': 25, 'strict': True}], 320, 0.035,
      ic_label='TGV inOui', ic=['tgv_duplex', 'tgv_pos'], ic_every=60, loc=False, hs=True, num=1025, v101=True,
      stations=[{'name': 'Lorraine TGV'}, {'name': 'Strasbourg'}]),
 # Europabahn Strasbourg – Kehl (Rheinbrücke) – Appenweierer Kurve – Rheintalbahn – Karlsruhe Hbf: de weg van de TGV/ICE Paris – Stuttgart/
 # München/Frankfurt (gtfs.de-Fernverkehr-feed 2026-12-28: 'Strasbourg > Kehl(Gr) > Karlsruhe Hbf', geen tussenstop). Systeemwissel
 # 25 kV / 15 kV bij Kehl. Patroon om de 2 uur (geen officiële dienstregeling).
 # NIET opgenomen: strasbourg-offenburg (RS4 van de SWEG via de zuidboog bij Appenweier). Spoor en haltes zijn bekend (gtfs.de), maar het
 # treinenbestand heeft geen regionaal tweesysteemvoertuig met KVB én PZB, en het werkelijke RS4-materieel is niet nagekeken; een TGV
 # of een Duits-only treinstel op die dienst zou fictief zijn.
 # Tussenpunten: zuidkant van Strasbourg (rijrichting; anders keert de generator op een overloopwissel) en de Appenweierer Kurve.
 # Via station Rastatt over de bestaande Rheintalbahn: de graaf bevat ook de nieuwe Tunnel Rastatt, maar of die al in dienst is,
 # is niet nagekeken.
 spec('strasbourg-karlsruhe', 'Strasbourg – Kehl – Appenweier – Baden-Baden – Karlsruhe Hbf', 'Europabahn / Rheintalbahn', 'FR',
      ['Strasbourg', {'wp': [7.729529, 48.578699], 'label': 'Strasbourg (zuid)', 'r': 25, 'strict': True}, 'Kehl',
       {'wp': [7.97236, 48.54384], 'label': 'Appenweierer Kurve', 'r': 20, 'strict': True}, 'Rastatt', 'Karlsruhe Hauptbahnhof'], 250, 0.012,
      ic_label='TGV / ICE', ic=['tgv_pos', 'ice406'], ic_every=120, loc=False, num=1026, ccs='FR,DE', el='25 kV 50 Hz / 15 kV 16,7 Hz', prot='KVB / PZB / LZB', v101=True,
      majors=['Strasbourg', 'Karlsruhe Hauptbahnhof'], rename={'Krimmeri Meinau': 'Krimmeri-Meinau', 'Karlsruhe Hauptbahnhof': 'Karlsruhe Hbf'}, straightHead=True),
 # Den Haag Centraal (kopstation). Eerst geprobeerd via de lijn Leiden – Den Haag C (IC20/IC30, Sprinters S42/S43): de spoorgraaf
 # (Overture-uittreksel) heeft aan die kant geen perronsporen van Den Haag C – het enige perronspoor in de graaf is alleen vanaf de
 # zuidoostkant bereikbaar; de generator moest dan via Ypenburg of Rotterdam keren. Geen verzonnen spoor → die route niet.
 # Wel echt rijdbaar: Den Haag C – Gouda (Leiden-onafhankelijke oostkant). Haltes en bediening volgens de NS-dienstregeling in de
 # OVapi GTFS (CC0, opgehaald 2026-12-28, woensdag 13-01-2027): IC5/IC6/IC15 Den Haag C – Gouda zonder tussenstop (samen ±4 per
 # uur → elke 15 min); Sprinter S78 met Voorburg, Ypenburg, Zoetermeer, Zoetermeer Oost, Lansingerland-Zoetermeer (elke 30 min).
 spec('denhaag-gouda', 'Den Haag Centraal – Zoetermeer – Gouda', 'Den Haag – Gouda', 'NL', ['Den Haag Centraal', 'Den Haag Ypenburg', 'Gouda'], 140, 0.01,
      ic_label='Intercity', ic=['ns_virm', 'ns_icm'], ic_every=15, lc=['ns_sng', 'ns_slt'], num=1027, v101=True, minSpacing=1000,
      majors=['Den Haag Centraal', 'Gouda'],
      stations=[{'name': 'Den Haag Centraal'}, {'name': 'Voorburg'}, {'name': 'Den Haag Ypenburg'}, {'name': 'Zoetermeer'}, {'name': 'Zoetermeer Oost'}, {'name': 'Lansingerland-Zoetermeer'}, {'name': 'Gouda'}]),
 spec('figueres-barcelona', 'Figueres Vilafant – Girona – Barcelona Sants (LAV)', 'Línea de alta velocidad Madrid–Barcelona–Frontera francesa', 'ES', ['Figueres Vilafant', 'Girona', 'Barcelona - Sants'], 300, 0.02,
      ic_label='AVE / TGV', ic=['tgv_duplex', 'renfe_s103'], loc=False, num=1024, el='25 kV 50 Hz', prot='ETCS L1', hs=True, v101=True, rename={'Barcelona - Sants': 'Barcelona Sants'},
      # alleen stations met LAV-perrons (Maçanet, Hostalric, Montmeló … liggen aan de parallelle klassieke lijn)
      stations=[{'name': 'Figueres Vilafant'}, {'name': 'Girona'}, {'name': 'Barcelona Sants', 'osm': 'Barcelona - Sants'}]),
]
NEW += LINKS
for s_ in NEW:
    if s_['id'] == 'lorraine-strasbourg': s_['lines'] = [l for l in s_['lines'] if not l.get('freight')]  # geen goederentreinen op de LGV
    if s_['id'] == 'denhaag-gouda':
        s_['lines'] = [l for l in s_['lines'] if not l.get('freight')]
        for l in s_['lines']: l.update({'first': '05:40', 'last': '23:40', 'stops': ['Den Haag Centraal', 'Gouda']} if l['id'] == 'IC' else {'every': 30, 'first': '05:45', 'last': '23:45'})
    if s_['id'] == 'strasbourg-karlsruhe': s_['lines'][0].update({'first': '06:50', 'last': '20:50'})
for s_ in NEW[:1]:
    # Southeastern Highspeed (Class 395) rijdt in werkelijkheid St Pancras – Ashford over HS1; niet door de tunnel. Daarom alleen Eurostar.
    # Eurostar stopt sinds 2020 niet meer in Ebbsfleet en Ashford (stations en perrons bestaan wel); daarom St Pancras – Lille-Europe zonder tussenstops.
    # Patroon (geen officiële dienstregeling): om de 2 uur, zoals het aantal Londen–Lille/Brussel-treinen per dag.
    s_['lines'][0].update({'origin': 'London St Pancras International', 'dest': 'Lille-Europe', 'stops': ['St Pancras International', 'Lille-Europe'], 'every': 120, 'first': '07:04', 'last': '19:04', 'dwell': 120, 'id': 'EST', 'product': 'EST'})
have = {r['id']: i for i, r in enumerate(D['routes'])}
for s in NEW:
    if s['id'] in have: D['routes'][have[s['id']]] = s
    else: D['routes'].append(s)
json.dump(D, open(P, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('10.1-routes:', [s['id'] for s in NEW])

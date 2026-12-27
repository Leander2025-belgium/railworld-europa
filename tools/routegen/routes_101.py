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
 spec('figueres-barcelona', 'Figueres Vilafant – Girona – Barcelona Sants (LAV)', 'Línea de alta velocidad Madrid–Barcelona–Frontera francesa', 'ES', ['Figueres Vilafant', 'Girona', 'Barcelona - Sants'], 300, 0.02,
      ic_label='AVE / TGV', ic=['tgv_duplex', 'renfe_s103'], loc=False, num=1024, el='25 kV 50 Hz', prot='ETCS L1', hs=True, v101=True, rename={'Barcelona - Sants': 'Barcelona Sants'},
      # alleen stations met LAV-perrons (Maçanet, Hostalric, Montmeló … liggen aan de parallelle klassieke lijn)
      stations=[{'name': 'Figueres Vilafant'}, {'name': 'Girona'}, {'name': 'Barcelona Sants', 'osm': 'Barcelona - Sants'}]),
]
NEW += LINKS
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

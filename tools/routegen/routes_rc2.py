#!/usr/bin/env python3
"""10.0.0-rc.2 European Network 3.0: ontbrekende schakels van echte internationale verbindingen. Gerouteerd over de
OSM/Overture-graaf; alleen via-stations uit data/world/stations.json; tussenpunten (wp) alleen OP bestaand spoor om de
juiste (echte) lijn te kiezen, bv. de Gotthard-basistunnel i.p.v. de bergstrecke. Dienstregelingen zijn gegenereerde
patronen (geen officiële dienstregeling), zoals bij alle andere routes. Idempotent.
Genereren: RW_CC=<cc> node tools/routegen/routegen.mjs <id>   (cc staat per route hieronder)."""
import json, importlib.util, sys
spec_ = importlib.util.spec_from_file_location('r90b', 'tools/routegen/routes90b.py')
# hergebruik de spec()-helper en landprofielen zonder routes90b.py opnieuw te laten schrijven
src = open('tools/routegen/routes90b.py', encoding='utf8').read().split('AV = dict(')[0]
ns = {}; exec(src, ns); spec = ns['spec']
P = 'tools/routegen/routes.json'; D = json.load(open(P, encoding='utf8'))
NEW = [
 spec('arnhem-duisburg', 'Arnhem Centraal – Zevenaar – Emmerich – Wesel – Oberhausen Hbf – Duisburg Hbf', 'Hollandstrecke · KBS 420', 'DE',
      ['Arnhem Centraal', 'Zevenaar', 'Emmerich', 'Wesel', 'Oberhausen Hbf', 'Duisburg Hauptbahnhof'], 160, 0.01, ic_label='ICE International', ic=['ice3'], ic_every=120,
      lc=['flirt'], num=361, ccs='NL,DE', el='1,5 kV DC / 15 kV 16,7 Hz', prot='ATB-EG / PZB / ETCS L2', rc2=True),
 spec('berlin-dresden', 'Berlin Hbf – Berlin Südkreuz – Elsterwerda – Dresden-Neustadt – Dresden Hbf', 'Dresdner Bahn · KBS 240', 'DE',
      ['Berlin Hauptbahnhof', 'Berlin Südkreuz', 'Elsterwerda', 'Dresden-Neustadt', 'Dresden Hbf'], 160, 0.01, ic_label='EC Berlin–Praha', ic=['ec'], ic_every=120,
      loc=False, num=362, ccs='DE', rc2=True),
 spec('gotthard-basis', 'Arth-Goldau – Erstfeld – Gotthard-Basistunnel – Bellinzona – Ceneri-Basistunnel – Lugano – Chiasso – Como – Milano Centrale', 'Gotthard-/Ceneri-Achse (NEAT)', 'CH',
      ['Arth-Goldau', 'Erstfeld', {'wp': [8.7701, 46.6661], 'label': 'Gotthard-Basistunnel (MFS Sedrun)', 'r': 60}, 'Bellinzona',
       {'wp': [8.9672, 46.0985], 'label': 'Ceneri-Basistunnel', 'r': 60}, 'Lugano', 'Chiasso', 'Como San Giovanni', 'Milano Centrale'], 200, 0.0125,
      ic_label='EC (Giruno)', ic=['sbb_giruno'], ic_every=60, loc=False, num=363, ccs='CH,IT', el='15 kV 16,7 Hz / 3 kV DC', prot='ETCS L2 / ZUB / SCMT', rc2=True),
 spec('lyon-montpellier', 'Lyon Part-Dieu – Valence TGV – Nîmes Pont-du-Gard – Montpellier Sud de France', 'LGV Rhône-Alpes / Méditerranée / CNM', 'FR',
      ['Lyon Part-Dieu', 'Valence TGV Sud Rhône-Alpes', 'Nîmes Pont du Gard', 'Montpellier-Sud-de-France'], 300, 0.035,
      ic_label='TGV', ic=['tgv_duplex'], ic_every=60, loc=False, hs=True, num=364, ccs='FR', el='25 kV 50 Hz', prot='TVM 430 / KVB', rc2=True),
 spec('figueres-barcelona', 'Figueres Vilafant – Girona – Barcelona Sants (LAV)', 'LAV Madrid–Barcelona–Frontera francesa', 'ES',
      ['Figueres Vilafant', 'Girona', 'Barcelona - Sants'], 300, 0.02,
      ic_label='AVE / TGV', ic=['renfe_s103'], ic_every=120, loc=False, hs=True, num=365, ccs='ES', el='25 kV 50 Hz', prot='ETCS L1 / ASFA', rc2=True),
]
have = {r['id']: i for i, r in enumerate(D['routes'])}
for s in NEW:
    if s['id'] in have: D['routes'][have[s['id']]] = s
    else: D['routes'].append(s)
json.dump(D, open(P, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('rc2-routes:', [s['id'] for s in NEW])

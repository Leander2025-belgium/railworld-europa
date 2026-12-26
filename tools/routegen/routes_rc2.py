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
      ['Arnhem Centraal', 'Zevenaar', 'Emmerich', 'Wesel', 'Oberhausen Hbf', 'Duisburg Hauptbahnhof'], 160, 0.01, ic_label='ICE International', ic=['ice406'], ic_every=120,
      lc=['flirt'], num=361, ccs='NL,DE', el='1,5 kV DC / 15 kV 16,7 Hz', prot='ATB-EG / PZB / ETCS L2', rc2=True),
 spec('berlin-dresden', 'Berlin Hbf – Berlin Südkreuz – Elsterwerda – Dresden-Neustadt – Dresden Hbf', 'Dresdner Bahn · KBS 240', 'DE',
      ['Berlin Hauptbahnhof', 'Berlin Südkreuz', 'Elsterwerda', 'Dresden-Neustadt', 'Dresden Hbf'], 160, 0.01, ic_label='EC Berlin–Praha', ic=['ec'], ic_every=120,
      loc=False, num=362, ccs='DE', rc2=True),
 spec('gotthard-basis', 'Arth-Goldau – Altdorf – Gotthard-Basistunnel – Bellinzona – Ceneri-Basistunnel – Lugano – Chiasso – Como – Milano Centrale', 'Gotthard-/Ceneri-Achse (NEAT)', 'CH',
      ['Arth-Goldau', 'Altdorf UR', {'wp': [8.7701, 46.6661], 'label': 'Gotthard-Basistunnel (MFS Sedrun)', 'r': 60}, 'Bellinzona',
       {'wp': [8.9672, 46.0985], 'label': 'Ceneri-Basistunnel', 'r': 60}, 'Lugano', 'Chiasso', 'Como San Giovanni', 'Milano Centrale'], 200, 0.0125,
      ic_label='EC (Giruno)', ic=['sbb_giruno'], ic_every=60, loc=False, num=363, ccs='CH,IT', el='15 kV 16,7 Hz / 3 kV DC', prot='ETCS L2 / ZUB / SCMT', rc2=True),
 spec('lyon-montpellier', 'Lyon Part-Dieu – Valence TGV – Nîmes Pont-du-Gard – Montpellier Sud de France', 'LGV Rhône-Alpes / Méditerranée / CNM', 'FR',
      ['Lyon Part-Dieu', 'Valence TGV Sud Rhône-Alpes', 'Nîmes Pont du Gard', 'Montpellier-Sud-de-France'], 300, 0.035,
      ic_label='TGV', ic=['tgv_duplex'], ic_every=60, loc=False, hs=True, num=364, ccs='FR', el='25 kV 50 Hz', prot='TVM 430 / KVB', rc2=True),
 # RC2+: schakel voor de doorgaande trein Paris – Brussel: TGV Haute-Picardie – LGV Nord – verbindingsboog van Fretin – HSL 1 – Brussel-Zuid
 # (zonder kopmaken in Lille-Europe). Het stuk Paris Nord – Haute-Picardie komt uit de bestaande route paris-lille (reis paris-brussel):
 # het perronspoor van Paris Nord ontbreekt in het huidige graafextract (alleen de RER-tunnelsporen), dus een eigen route tot Paris
 # Nord is niet correct te genereren.
 spec('haute-picardie-brussel', 'TGV Haute-Picardie – LGV Nord – Fretin – HSL 1 – Brussel-Zuid', 'LGV Nord / HSL 1 (via Fretin)', 'FR',
      ['TGV Haute-Picardie', 'Bruxelles-Midi - Brussel-Zuid'], 300, 0.035,
      ic_label='Eurostar (Paris–Brussel)', ic=['eurostar'], ic_every=60, loc=False, hs=True, num=365, ccs='FR,BE', el='25 kV 50 Hz / 3 kV DC', prot='TVM 430 / TBL2 / TBL1+', rc2=True,
      rename={'Bruxelles-Midi - Brussel-Zuid': 'Brussel-Zuid'}),
 # RC2+: premiumstations die nog op geen speelbare route lagen (Den Haag Centraal, London St Pancras). Echte lijnen:
 # Den Haag Centraal – Leiden Centraal (Oude Lijn-aftakking, IC/Sprinter) en HS1 St Pancras – Stratford – Ebbsfleet – Ashford (Southeastern HS / Eurostar).
 # denhaag-leiden: NIET opgenomen. Zonder tussenpunt liep het pad via Ypenburg/Voorburg, met een tussenpunt bij Laan van NOI zelfs via Delft
 # en Rotterdam: de aansluiting van het kopstation Den Haag Centraal op de lijn naar Leiden ontbreekt in het graafextract. Niet verzonnen.
 # london-ashford-hs1: NIET opgenomen. De generator vond geen pad over HS1 in de graaf (route liep over de Northern City Line, de North London
 # Line en de c2c-lijn): de Londense HS1-tunnels ontbreken of zijn niet verbonden in het extract. Een route over die klassieke lijnen zou
 # voor St Pancras – Ashford fictief zijn en wordt daarom niet gebouwd.
 # figueres-barcelona: onderzocht en NIET opgenomen – de graaf routeert over de breedspoorlijn (Maçanet, Hostalric:
 # R11/Iberisch spoor), niet over de LAV. Zelfde beperking als in 9.0 (ES_DROP). Zie docs/STATUS-10.0.md.
]
for s_ in NEW:  # RC2+: geen goederentrein op de HSL/LGV Brussel–Paris (geen goederenverkeer op deze hogesnelheidslijnen)
    if s_['id'] == 'haute-picardie-brussel': s_['lines'] = [l for l in s_['lines'] if l['id'] != 'GZ']
have = {r['id']: i for i, r in enumerate(D['routes'])}
for s in NEW:
    if s['id'] in have: D['routes'][have[s['id']]] = s
    else: D['routes'].append(s)
json.dump(D, open(P, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('rc2-routes:', [s['id'] for s in NEW])

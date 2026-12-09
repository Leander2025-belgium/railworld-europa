#!/usr/bin/env python3
"""9.0: voegt nieuwe routespecificaties toe aan tools/routegen/routes.json (echte lijnen, gerouteerd over de OSM/Overture-graaf).
Alleen via-stations die in data/world/stations.json bestaan; geen verzonnen verbindingen. Idempotent (bestaande id's worden overgeslagen)."""
import json, sys
P = 'tools/routegen/routes.json'
D = json.load(open(P))
C = {  # landstandaarden (energie, beveiliging, treinen)
 'BE': dict(el='3 kV DC', prot='TBL1+ / ETCS', ic=['nmbs_am08', 'nmbs_m7', 'nmbs_i11'], loc=['nmbs_am96', 'nmbs_am80', 'nmbs_am08'], fr=['lineas_hle13'], dt='nmbs_am08'),
 'DE': dict(el='15 kV 16,7 Hz', prot='PZB / LZB', ic=['ice3', 'ice4', 'ice1'], loc=['talent2', 'kiss', 'desirohc', 'mireo'], fr=['br185', 'br187', 'br193'], dt='ice4'),
 'NL': dict(el='1,5 kV DC', prot='ATB-EG', ic=['ns_virm', 'ns_icng', 'ns_icm'], loc=['ns_sng', 'ns_slt'], fr=['br189'], dt='ns_virm'),
 'AT': dict(el='15 kV 16,7 Hz', prot='PZB / ETCS', ic=['obb_railjet'], loc=['obb_cityjet', 'obb_talent'], fr=['br193'], dt='obb_railjet'),
 'CH': dict(el='15 kV 16,7 Hz', prot='ZUB / ETCS', ic=['sbb_re460'], loc=['flirt'], fr=['br185'], dt='sbb_re460'),
 'FR': dict(el='25 kV 50 Hz', prot='TVM 430 / KVB', ic=['tgv_duplex', 'tgv_pos', 'ouigo'], loc=['tgv_duplex'], fr=['sncf_bb26000'], dt='tgv_duplex'),
}
def spec(id, name, line, cc, via, vmax, grade=0.02, spacing=2000, ic_label='IC', ic_every=60, loc=True, hs=False, rename=None, num=1):
    c = C[cc]; lines = [{'id': 'IC', 'product': 'ICE' if (hs and cc == 'DE') else ('TGV' if hs and cc == 'FR' else 'IC'), 'label': ic_label, 'trains': c['ic'], 'every': ic_every, 'first': '05:40', 'last': '22:10', 'stops': 'major', 'num': num * 100 + 1, 'dwell': 90 if hs else 60}]
    if loc: lines.append({'id': 'R', 'product': 'RE' if cc in ('DE', 'AT') else ('L' if cc == 'BE' else 'SPR' if cc == 'NL' else 'R'), 'label': 'Regionaal' if cc in ('BE', 'NL') else 'Regional', 'trains': c['loc'], 'every': 60, 'first': '05:20', 'last': '22:20', 'stops': 'all', 'num': num * 100 + 51, 'dwell': 40})
    lines.append({'id': 'GZ', 'product': 'GZ', 'label': 'Goederentrein', 'trains': c['fr'], 'every': 120, 'first': '05:10', 'last': '21:10', 'stops': [via[0], via[-1]], 'freight': True, 'num': num * 100 + 81, 'dwell': 0})
    s = {'id': id, 'name': name, 'line': line, 'country': cc, 'classes': ['standard_gauge', 'unknown'], 'via': via, 'majors': via, 'vmax': vmax, 'sections': [], 'electrification': c['el'], 'protection': c['prot'], 'defaultTrain': c['ic'][0] if hs or cc != 'BE' else c['dt'], 'maxGrade': grade, 'minSpacing': spacing, 'lines': lines, 'v90': True}
    if rename: s['rename'] = rename
    return s
BXL = 'Bruxelles-Midi - Brussel-Zuid'; RB = {BXL: 'Brussel-Zuid'}
NEW = [
 spec('brussel-charleroi', 'Brussel-Zuid – Nijvel – Charleroi-Centraal', 'Lijn 124', 'BE', [BXL, 'Nivelles', 'Charleroi-Central'], 120, 0.016, 1500, rename=RB, num=31),
 spec('oostende-kortrijk', 'Oostende – Torhout – Lichtervelde – Roeselare – Kortrijk', 'Lijn 62 / 66', 'BE', ['Oostende', 'Torhout', 'Lichtervelde', 'Roeselare', 'Kortrijk'], 120, 0.012, 1500, num=32),
 spec('brugge-zeebrugge', 'Brugge – Zeebrugge-Dorp – Zeebrugge-Strand', 'Lijn 51A', 'BE', ['Brugge', 'Zeebrugge-Dorp', 'Zeebrugge-Strand'], 120, 0.01, 1500, num=33),
 spec('antwerpen-gent', 'Antwerpen-Centraal – Sint-Niklaas – Lokeren – Gent-Dampoort – Gent-Sint-Pieters', 'Lijn 59', 'BE', ['Antwerpen-Centraal', 'Sint-Niklaas', 'Lokeren', 'Gent-Dampoort', 'Gent-Sint-Pieters'], 140, 0.012, 1500, num=34),
 spec('gent-dendermonde-mechelen', 'Gent-Sint-Pieters – Dendermonde – Mechelen', 'Lijn 53 / 57 / 53', 'BE', ['Gent-Sint-Pieters', 'Dendermonde', 'Mechelen'], 120, 0.012, 1500, num=35),
 spec('hasselt-antwerpen', 'Hasselt – Herentals – Lier – Antwerpen-Centraal', 'Lijn 15 / 16', 'BE', ['Hasselt', 'Herentals', 'Lier', 'Antwerpen-Centraal'], 120, 0.012, 1500, num=36),
 spec('hasselt-leuven', 'Hasselt – Diest – Aarschot – Leuven', 'Lijn 35', 'BE', ['Hasselt', 'Diest', 'Aarschot', 'Leuven'], 120, 0.012, 1500, num=37),
 spec('koeln-dortmund', 'Köln Hbf – Düsseldorf – Duisburg – Essen – Bochum – Dortmund', 'KBS 415 · Strecke 2650', 'DE', ['Köln Hauptbahnhof', 'Düsseldorf Hauptbahnhof', 'Duisburg Hauptbahnhof', 'Essen Hauptbahnhof', 'Bochum Hauptbahnhof', 'Dortmund Hbf'], 160, 0.012, 2000, 'ICE / IC', 30, hs=True, num=41),
 spec('frankfurt-fulda', 'Frankfurt (Main) Hbf – Hanau – Fulda', 'KBS 615 · Kinzigtalbahn', 'DE', ['Frankfurt (Main) Hauptbahnhof', 'Hanau Hbf', 'Fulda'], 200, 0.015, 3000, 'ICE', 30, hs=True, num=42),
 spec('fulda-hannover', 'Fulda – Kassel-Wilhelmshöhe – Göttingen – Hannover Hbf', 'SFS Hannover–Würzburg', 'DE', ['Fulda', 'Kassel-Wilhelmshöhe', 'Göttingen', 'Hannover Hauptbahnhof'], 250, 0.0125, 4000, 'ICE', 30, loc=False, hs=True, num=43),
 spec('frankfurt-nuernberg', 'Frankfurt (Main) Hbf – Aschaffenburg – Würzburg – Nürnberg Hbf', 'KBS 800 / 805', 'DE', ['Frankfurt (Main) Hauptbahnhof', 'Aschaffenburg Hbf', 'Würzburg Hauptbahnhof', 'Nürnberg Hauptbahnhof'], 200, 0.02, 3000, 'ICE', 60, hs=True, num=44),
 spec('nuernberg-muenchen', 'Nürnberg Hbf – Ingolstadt – München Hbf', 'SFS Nürnberg–Ingolstadt', 'DE', ['Nürnberg Hauptbahnhof', 'Ingolstadt Hbf', 'München Hauptbahnhof'], 300, 0.02, 4000, 'ICE', 60, hs=True, num=45),
 spec('muenchen-salzburg', 'München Hbf – Rosenheim – Salzburg Hbf', 'KBS 950 / 951', 'DE', ['München Hauptbahnhof', 'Rosenheim', 'Salzburg Hauptbahnhof'], 160, 0.012, 3000, 'Railjet / EC', 60, num=46),
 spec('mannheim-stuttgart', 'Mannheim Hbf – Stuttgart Hbf', 'SFS Mannheim–Stuttgart', 'DE', ['Mannheim Hauptbahnhof', 'Stuttgart Hauptbahnhof'], 280, 0.0125, 5000, 'ICE', 30, loc=False, hs=True, num=47),
 spec('karlsruhe-basel', 'Karlsruhe Hbf – Offenburg – Freiburg (Breisgau) – Basel Bad Bf', 'Rheintalbahn · KBS 702', 'DE', ['Karlsruhe Hauptbahnhof', 'Offenburg', 'Freiburg (Breisgau) Hauptbahnhof', 'Basel Badischer Bahnhof'], 250, 0.01, 3000, 'ICE', 60, hs=True, num=48),
 spec('berlin-leipzig', 'Berlin Hbf – Lutherstadt Wittenberg – Leipzig Hbf', 'VDE 8.3 · Anhalter Bahn', 'DE', ['Berlin Hauptbahnhof', 'Lutherstadt Wittenberg Hbf', 'Leipzig Hauptbahnhof'], 200, 0.0125, 4000, 'ICE', 60, hs=True, num=49),
 spec('leipzig-dresden', 'Leipzig Hbf – Riesa – Dresden Hbf', 'KBS 500', 'DE', ['Leipzig Hauptbahnhof', 'Riesa', 'Dresden Hbf'], 200, 0.012, 3000, 'ICE / IC', 60, hs=True, num=50),
 spec('berlin-hannover', 'Berlin Hbf – Stendal – Wolfsburg – Hannover Hbf', 'SFS Hannover–Berlin', 'DE', ['Berlin Hauptbahnhof', 'Stendal Hauptbahnhof', 'Wolfsburg Hauptbahnhof', 'Hannover Hauptbahnhof'], 250, 0.0125, 5000, 'ICE', 30, hs=True, num=51),
 spec('hannover-osnabrueck', 'Hannover Hbf – Osnabrück Hbf', 'KBS 370', 'DE', ['Hannover Hauptbahnhof', 'Osnabrück Hauptbahnhof'], 200, 0.012, 4000, 'IC', 120, num=52),
 spec('osnabrueck-amersfoort', 'Osnabrück Hbf – Bad Bentheim – Hengelo – Deventer – Amersfoort Centraal', 'IC Berlijn', 'DE', ['Osnabrück Hauptbahnhof', 'Bad Bentheim', 'Hengelo', 'Deventer', 'Amersfoort Centraal'], 160, 0.012, 3000, 'IC Berlin', 120, num=53),
 spec('ulm-muenchen', 'Ulm Hbf – Augsburg Hbf – München Hbf', 'KBS 980', 'DE', ['Ulm Hauptbahnhof', 'Augsburg Hauptbahnhof', 'München Hauptbahnhof'], 230, 0.012, 3000, 'ICE', 60, hs=True, num=54),
 spec('hamburg-bremen', 'Hamburg Hbf – Bremen Hbf', 'KBS 120 · Rollbahn', 'DE', ['Hamburg Hauptbahnhof', 'Bremen Hauptbahnhof'], 200, 0.01, 3000, 'IC / ICE', 60, hs=True, num=55),
 spec('saarbruecken-mannheim', 'Saarbrücken Hbf – Kaiserslautern – Mannheim Hbf', 'KBS 670 · POS Est', 'DE', ['Saarbrücken Hauptbahnhof', 'Kaiserslautern Hauptbahnhof', 'Mannheim Hauptbahnhof'], 200, 0.015, 3000, 'ICE / TGV', 120, hs=True, num=56),
 spec('utrecht-eindhoven', "Utrecht Centraal – 's-Hertogenbosch – Eindhoven Centraal", 'Staatslijn H / E', 'NL', ['Utrecht Centraal', "'s-Hertogenbosch", 'Eindhoven Centraal'], 140, 0.01, 1500, 'Intercity', 15, num=61),
 spec('brussel-lille', 'Brussel-Zuid – LGV 1 – Lille-Europe', 'HSL 1 / LGV Nord', 'BE', [BXL, 'Lille-Europe'], 300, 0.025, 5000, 'Eurostar / TGV', 60, loc=False, hs=True, rename=RB, num=62),
 spec('paris-lyon', 'Paris Gare de Lyon – LGV Sud-Est – Lyon Part-Dieu', 'LGV Sud-Est', 'FR', ['Gare de Lyon', 'Lyon Part-Dieu'], 300, 0.035, 6000, 'TGV inOui', 60, loc=False, hs=True, num=71),
 spec('basel-zuerich', 'Basel SBB – Zürich HB', 'Bözberglinie', 'CH', ['Basel SBB', 'Zürich Hauptbahnhof'], 160, 0.015, 3000, 'IC 3', 30, num=81),
 spec('salzburg-wien', 'Salzburg Hbf – Linz Hbf – St. Pölten Hbf – Wien Hbf', 'Westbahn', 'AT', ['Salzburg Hauptbahnhof', 'Linz Hauptbahnhof', 'St. Pölten Hauptbahnhof', 'Wien Hauptbahnhof'], 230, 0.012, 4000, 'Railjet', 30, num=82),
]
# Belgische IC-treinen op HSL 1 en TGV-lijnen: echte hogesnelheidstreinen
for s in NEW:
    if s['id'] == 'brussel-lille': s['lines'][0]['trains'] = ['eurostar', 'tgv_duplex']; s['defaultTrain'] = 'eurostar'; s['electrification'] = '25 kV 50 Hz'; s['protection'] = 'TBL2 / TVM 430'
have = {r['id'] for r in D['routes']}; add = [s for s in NEW if s['id'] not in have]
D['routes'] += add; json.dump(D, open(P, 'w'), ensure_ascii=False, indent=1)
print('toegevoegd', len(add), [s['id'] for s in add])

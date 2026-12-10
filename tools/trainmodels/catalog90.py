#!/usr/bin/env python3
"""9.0: voegt echte treintypes toe aan data/trains.json, elk met een EIGEN kopvorm (shape) — geen kleurvarianten.
Hoofdgegevens (bouwjaar, vermogen, vmax, massa, lengte, zitplaatsen, spanning, beveiliging) zijn afgeronde publieke waarden
van de echte types; rijdynamiek-details (Davis, remmen) komen van een vergelijkbaar bestaand type (sjabloon).
Vormen zijn parametrisch benaderd naar foto's (neuslengte, helling, voorruit, lampen, kopdeur), geen externe 3D-data.
Idempotent: bestaande ids worden overschreven. Gebruik: python3 tools/trainmodels/catalog90.py
"""
import json, copy, os
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
P = os.path.join(ROOT, 'data', 'trains.json')
C = json.load(open(P, encoding='utf-8')); T = {t['id']: t for t in C['trains']}

def tpl(src, **phys):
    p = copy.deepcopy(T[src]['phys']); p.update(phys)
    if 'powerKW' in phys and 'edKW' in p: p['edKW'] = phys['powerKW']
    return p

def emu(i, name, model, built, country, cat, codes, lens, n_mid, seats, mass, kw, kn, vmax, volts, protect, livery, shape, desc, diesel=False, src=None, admit=None, family='emu', dd=False):
    h, m = codes
    form = [h] + [m] * n_mid + [h + 'R']
    carLen = {h: lens[0], h + 'R': lens[0], m: lens[1]}
    t = {'id': i, 'name': name, 'model': model, 'cat': cat, 'built': built, 'family': family, 'traction': 'diesel' if diesel else 'electric',
         'cab': 'emu', 'sound': 'diesel' if diesel else ('sbahn' if cat == 'sbahn' else 'emu'), 'livery': livery, 'formation': form, 'seats': seats,
         'phys': tpl(src or ('lint' if diesel else ('ns_virm' if dd else 'ns_sng')), massT=mass, powerKW=kw, tractiveKN=kn, vmax=vmax),
         'desc': desc, 'lengthM': round(lens[0] * 2 + lens[1] * n_mid, 1), 'country': country, 'carLen': carLen,
         'protect': protect, 'volts': volts if not diesel else [], 'admit': admit or [country], 'v90': True, 'shape': shape}
    if diesel: t['phys'].pop('edKW', None); t['phys']['regen'] = False
    return t

def loco(i, name, model, built, country, cat, lcode, coaches, llen, seats, mass, kw, kn, vmax, volts, protect, livery, shape, desc, src='ic101', admit=None, sound='loco', clen=None):
    form = [lcode] + coaches
    carLen = {lcode: llen}
    if clen:
        for c in set(coaches): carLen[c] = clen
    L = llen + sum(carLen.get(c, C['carLengths'].get(c, 26.4)) for c in coaches)
    return {'id': i, 'name': name, 'model': model, 'cat': cat, 'built': built, 'family': 'loco', 'traction': 'electric', 'cab': 'loco', 'sound': sound,
            'livery': livery, 'formation': form, 'seats': seats, 'phys': tpl(src, massT=mass, powerKW=kw, tractiveKN=kn, vmax=vmax), 'desc': desc,
            'lengthM': round(L, 1), 'country': country, 'carLen': carLen, 'protect': protect, 'volts': volts, 'admit': admit or [country], 'v90': True, 'shape': shape}

def hs(i, name, model, built, country, codes, lens, n_mid, seats, mass, kw, kn, vmax, volts, protect, livery, shape, desc, admit=None):
    t = emu(i, name, model, built, country, 'hst', codes, lens, n_mid, seats, mass, kw, kn, vmax, volts, protect, livery, shape, desc, src='ice3', admit=admit, family='hs')
    t['cab'] = 'ice'; t['sound'] = 'ice3'; return t

N = lambda **k: k  # neusparameters
LV = lambda body, stripe, front=None, **k: {'body': body, 'stripe': stripe, 'window': '#141b24', **({'front': front} if front else {}), **k}
NEW = [
 # --- Nederland ---
 emu('ns_ddz', 'NS DDZ', 'DDZ (gemoderniseerde mDDM, Bombardier/NedTrain)', 1992, 'NL', 'ic', ('kisse', 'kissm'), (26.9, 26.4), 4, 490, 330, 2400, 210, 140, ['1.5kV'], ['ATB'],
     LV('#ffc917', '#003082', '#ffc917'), {'nose': N(len=1.5, k=0.62, drop=0.2, wt=0.06, ws=0.8, round=0.12), 'head': {'lampStyle': 'band', 'lampY': 0.75, 'topLamp': False}},
     'Dubbeldeks-treinstel (ex-mDDM) in de NS-intercity- en sprinterdienst.', dd=True),
 emu('arriva_gtw', 'Arriva GTW 2/8', 'Stadler GTW 2/8 (diesel)', 2007, 'NL', 'regional', ('linte', 'linte'), (18.0, 18.0), 0, 108, 85, 1100, 90, 140, [], ['ATB'],
     LV('#e8e8e8', '#00b2a9', '#00b2a9'), {'nose': N(len=1.7, k=0.48, drop=0.36, wt=0.12, ws=0.82, round=0.25), 'head': {'lampStyle': 'pair', 'frontDoor': False, 'lampY': 0.85}},
     'Dieseltreinstel van Arriva in Noord-Nederland en Limburg (GTW met aandrijfmodule).', diesel=True),
 # --- Duitsland ---
 loco('db_br111', 'DB BR 111 + n-Wagen', 'BR 111 (Krauss-Maffei/Siemens) + n-Wagen', 1974, 'DE', 'regional', 'br101', ['nwagen'] * 4, 16.75, 380, 290, 3700, 274, 160, ['15kV'], ['PZB', 'LZB'],
     LV('#c8102e', '#ffffff', loco='#c8102e', locoAccent='#ffffff'), {'nose': N(len=1.1, k=0.66, drop=0.2, wt=0.05, ws=0.8, round=0.06), 'head': {'lampStyle': 'pair', 'lampY': 1.0, 'grille': True}},
     'Klassieke DB-locomotief met Silberlinge (n-Wagen) in de regionale dienst.'),
 loco('db_br143', 'DB BR 143 + Dostos', 'BR 143 (LEW Hennigsdorf, ex-DR 243) + dubbeldeksrijtuigen', 1984, 'DE', 'regional', 'br146', ['dosto', 'dosto', 'dosto', 'dosto_ctrlR'], 16.64, 480, 300, 3720, 248, 120, ['15kV'], ['PZB'],
     LV('#c8102e', '#ffffff', loco='#c8102e', locoAccent='#ffffff'), {'nose': N(len=0.9, k=0.72, drop=0.16, wt=0.04, ws=0.84, round=0.04), 'head': {'lampStyle': 'quad', 'lampY': 1.05}},
     'Oost-Duitse locomotief (DR 243) met dubbeldekrijtuigen in de S-Bahn- en regiodienst.'),
 loco('db_br120', 'DB BR 120 + IC', 'BR 120 (Henschel/BBC) + IC-rijtuigen', 1987, 'DE', 'ic', 'br101', ['ic_a', 'ic_b', 'ic_b', 'ic_b', 'ic_b'], 19.2, 400, 350, 5600, 340, 200, ['15kV'], ['PZB', 'LZB'],
     LV('#f0f0f0', '#ec0016', loco='#f0f0f0', locoAccent='#ec0016'), {'nose': N(len=1.9, k=0.5, drop=0.38, wt=0.08, ws=0.82, round=0.1), 'head': {'lampStyle': 'pair', 'lampY': 1.0}},
     'Eerste draaistroomlocomotief van de DB, lang in de IC-dienst.'),
 emu('db_br425', 'DB BR 425', 'BR 425 (Bombardier/Siemens)', 1999, 'DE', 'regional', ('mire', 'mirm'), (17.0, 16.8), 2, 200, 114, 2350, 160, 160, ['15kV'], ['PZB'],
     LV('#f0f0f0', '#ec0016', '#ec0016'), {'nose': N(len=1.5, k=0.6, drop=0.28, wt=0.1, ws=0.86, round=0.2), 'head': {'lampStyle': 'pair', 'lampY': 0.95, 'frontDoor': True}},
     'Vierdelig regionaal treinstel ("Quietschie") van DB Regio.'),
 emu('db_br628', 'DB BR 628', 'BR 628.4 (Duewag/LHB)', 1993, 'DE', 'regional', ('linte', 'linte'), (22.5, 22.5), 0, 146, 70, 485, 60, 120, [], ['PZB'],
     LV('#f0f0f0', '#ec0016', '#ec0016'), {'nose': N(len=0.9, k=0.75, drop=0.12, wt=0.04, ws=0.82, round=0.05), 'head': {'lampStyle': 'pair', 'lampY': 0.95, 'faceGlass': {'y0': 0.56, 'y1': 0.85, 'w': 0.86, 'split': 2}}},
     'Tweedelig dieseltreinstel op niet-geëlektrificeerde lijnen.', diesel=True),
 emu('db_br642', 'DB BR 642 Desiro', 'Siemens Desiro Classic (BR 642)', 2000, 'DE', 'regional', ('linte', 'linte'), (20.6, 20.6), 0, 123, 69, 550, 70, 120, [], ['PZB'],
     LV('#f0f0f0', '#ec0016', '#ec0016'), {'nose': N(len=2.6, k=0.42, drop=0.55, wt=0.22, ws=0.84, round=0.45), 'head': {'lampStyle': 'pair', 'lampY': 0.9}},
     'Gelede dieseltreinstel (Desiro Classic) met lage vloer.', diesel=True),
 emu('db_br445', 'DB BR 445 Twindexx', 'Bombardier Twindexx Vario (BR 445)', 2012, 'DE', 'regional', ('kisse', 'kissm'), (26.8, 26.8), 2, 520, 240, 4000, 300, 160, ['15kV'], ['PZB', 'LZB'],
     LV('#f0f0f0', '#ec0016', '#ec0016'), {'nose': N(len=2.4, k=0.52, drop=0.34, wt=0.1, ws=0.86, round=0.15), 'head': {'lampStyle': 'band', 'lampY': 0.7}},
     'Dubbeldeks-treinstel van DB Regio (o.a. RE Hamburg–Lübeck, Kiel).', dd=True),
 # --- België ---
 emu('nmbs_am86', 'NMBS AM86 "Snorkel"', 'AM86 (BN/ACEC)', 1988, 'BE', 'regional', ('core', 'corm'), (25.6, 25.6), 0, 140, 100, 700, 100, 120, ['3kV'], ['TBL1+', 'Memor'],
     LV('#e3e3e3', '#004b93', '#004b93'), {'nose': N(len=1.3, k=0.55, drop=0.5, wt=0.04, ws=0.66, round=0.05), 'head': {'lampStyle': 'quad', 'lampY': 0.78, 'topLamp': True}},
     'Tweedelig treinstel met de typische schuine kop en verhoogde middenruit ("snorkel").'),
 loco('nmbs_hle27', 'NMBS HLE 27 + I6', 'HLE 27 (BN/ACEC) + I6-rijtuigen', 1981, 'BE', 'ic', 'br101', ['ec_a', 'ec_b', 'ec_b', 'ec_b'], 18.65, 330, 270, 4150, 234, 160, ['3kV'], ['TBL1+', 'Memor'],
     LV('#d9dde0', '#004b93', loco='#004b93', locoAccent='#f6c400'), {'nose': N(len=0.95, k=0.72, drop=0.14, wt=0.04, ws=0.82, round=0.05), 'head': {'lampStyle': 'pair', 'lampY': 1.05}},
     'Chopper-gestuurde locomotief met I6-rijtuigen in de IC-dienst.'),
 # --- Zwitserland / Oostenrijk ---
 hs('sbb_giruno', 'SBB Giruno', 'Stadler SMILE RABe 501', 2019, 'CH', ('ice3e', 'ice3m'), (27.0, 18.8), 9, 405, 375, 6000, 300, 250, ['15kV'], ['ZUB', 'ETCS'],
     LV('#f0f0f0', '#eb0000', '#eb0000'), {'nose': N(hs=True, len=4.0, tip=0.4, wE=1.8, wP=0.55, tE=1.5, tP=0.6, ws=[0.22, 0.6, 1.1])},
     'Hogesnelheidstreinstel voor de Gotthard-basistunnel (Zürich–Milano).', admit=['CH', 'DE', 'IT']),
 emu('sbb_icn', 'SBB ICN', 'RABDe 500 (Adtranz/SIG/Alstom, kantelbak)', 2000, 'CH', 'ic', ('icete', 'icetm'), (27.4, 26.5), 5, 474, 355, 5200, 210, 200, ['15kV'], ['ZUB', 'ETCS'],
     LV('#f0f0f0', '#eb0000', '#1a1a1a'), {'nose': N(hs=True, len=3.0, tip=0.48, wE=1.6, wP=0.6, tE=1.7, tP=0.55, ws=[0.18, 0.58, 1.15])},
     'Kantelbak-intercity van de SBB op de Jurafuss-lijn.'),
 loco('sbb_re44ii', 'SBB Re 4/4 II + EW IV', 'Re 4/4 II (SLM/BBC) + EW IV-rijtuigen', 1964, 'CH', 'ic', 'br101', ['ic_a', 'ic_b', 'ic_b', 'ic_b'], 15.41, 300, 300, 4700, 255, 140, ['15kV'], ['ZUB'],
     LV('#2d2d2d', '#eb0000', loco='#eb0000', locoAccent='#ffffff'), {'nose': N(len=0.8, k=0.75, drop=0.12, wt=0.04, ws=0.84, round=0.08), 'head': {'lampStyle': 'pair', 'lampY': 1.1, 'topLamp': True}},
     'Klassieke SBB-locomotief met EW IV-rijtuigen.'),
 emu('obb_4024', 'ÖBB 4024 Talent', 'Bombardier Talent (ÖBB 4024)', 2004, 'AT', 'regional', ('core', 'corm'), (17.4, 17.3), 2, 199, 114, 1520, 200, 140, ['15kV'], ['PZB'],
     LV('#e3e3e3', '#e2002a', '#e2002a'), {'nose': N(len=2.1, k=0.4, drop=0.58, wt=0.26, ws=0.82, round=0.55), 'head': {'lampStyle': 'pair', 'lampY': 0.85}},
     'Vierdelig regionaal treinstel van de ÖBB (S-Bahn Wien, Tirol, Vorarlberg).', admit=['AT', 'DE']),
 loco('obb_1144', 'ÖBB 1144 + CityShuttle', '1144 (SGP/BBC) + CityShuttle-rijtuigen', 1978, 'AT', 'regional', 'br101', ['ic_b', 'ic_b', 'ic_b', 'ic_ctrlR'], 16.0, 350, 280, 5300, 330, 160, ['15kV'], ['PZB'],
     LV('#e3e3e3', '#e2002a', loco='#e2002a', locoAccent='#e3e3e3'), {'nose': N(len=0.85, k=0.74, drop=0.1, wt=0.03, ws=0.82, round=0.04), 'head': {'lampStyle': 'pair', 'lampY': 1.0, 'topLamp': True}},
     'Oostenrijkse locomotief met CityShuttle-rijtuigen en stuurstandrijtuig.'),
 # --- Frankrijk ---
 emu('sncf_regio2n', 'SNCF Regio 2N', 'Bombardier Omneo (Régio 2N)', 2014, 'FR', 'regional', ('dhce', 'dhcm'), (26.0, 16.6), 4, 505, 300, 3200, 240, 200, ['25kV', '1.5kV'], ['KVB'],
     LV('#e8e8e8', '#1c4a96', '#1c4a96'), {'nose': N(len=2.9, k=0.42, drop=0.55, wt=0.2, ws=0.86, round=0.4), 'head': {'lampStyle': 'band', 'lampY': 0.8}},
     'Dubbeldeks-regionaal treinstel van TER/Transilien met de karakteristieke bolle kop.'),
 emu('sncf_z50000', 'SNCF Z 50000 Francilien', 'Bombardier Spacium (Z 50000)', 2009, 'FR', 'sbahn', ('core', 'corm'), (18.5, 14.0), 6, 320, 240, 2600, 230, 140, ['25kV', '1.5kV'], ['KVB'],
     LV('#e6e6e6', '#6e2c87', '#1a1a1a'), {'nose': N(len=1.5, k=0.6, drop=0.22, wt=0.06, ws=0.9, round=0.12), 'head': {'lampStyle': 'band', 'lampY': 0.75, 'winStyle': 'band'}, 'mid': {'winStyle': 'band'}},
     'Breed Transilien-treinstel met doorloop over de hele lengte (Paris-Nord/-Est).'),
 emu('sncf_agc', 'SNCF AGC', 'Bombardier AGC (B 81500, bimodus)', 2004, 'FR', 'regional', ('core', 'corm'), (19.8, 16.8), 1, 160, 135, 1300, 120, 160, ['25kV', '1.5kV'], ['KVB'],
     LV('#d9d9d9', '#3a7bc8', '#3a7bc8'), {'nose': N(len=2.5, k=0.36, drop=0.6, wt=0.18, ws=0.84, round=0.3), 'head': {'lampStyle': 'pair', 'lampY': 0.75}},
     'Autorail à grande capacité: bimodaal TER-treinstel.'),
 # --- Italië / Spanje ---
 emu('fs_rock', 'Trenitalia Rock', 'Hitachi Caravaggio ETR 521', 2019, 'IT', 'regional', ('dhce', 'dhcm'), (27.3, 26.5), 3, 600, 280, 4000, 270, 160, ['3kV'], ['SCMT', 'ETCS'],
     LV('#f2f2f2', '#008c45', '#1a1a1a'), {'nose': N(len=3.0, k=0.48, drop=0.44, wt=0.16, ws=0.88, round=0.22), 'head': {'lampStyle': 'band', 'lampY': 0.72}},
     'Dubbeldeks-regionaal treinstel van Trenitalia (Regionale).'),
 hs('italo_agv', 'Italo AGV', 'Alstom AGV ETR 575', 2012, 'IT', ('ice3e', 'ice3m'), (20.2, 17.3), 9, 460, 410, 7500, 350, 300, ['3kV', '25kV'], ['SCMT', 'ETCS'],
     LV('#7a1b20', '#c9c9c9', '#7a1b20'), {'nose': N(hs=True, len=6.0, tip=0.28, wE=2.8, wP=0.45, tE=1.25, tP=0.66, ws=[0.34, 0.7, 1.12])},
     'Particuliere hogesnelheidstrein (NTV Italo) met gespreide aandrijving en Jacobs-draaistellen.'),
 loco('renfe_s130', 'Renfe S-130 "Pato"', 'Talgo 250 (S-130, bimodus) – motorkop + Talgo-rijtuigen', 2007, 'ES', 'hst', 'br101', ['ic_a', 'ic_b', 'ic_b', 'ic_b', 'ic_b', 'ic_b'], 20.0, 299, 322, 4800, 220, 250, ['25kV', '3kV'], ['ASFA', 'LZB', 'ETCS'],
     LV('#f0f0f0', '#6e2c87', loco='#f0f0f0', locoAccent='#6e2c87'), {'nose': N(len=5.2, k=0.3, drop=0.7, wt=0.3, ws=0.7, round=0.2), 'head': {'lampStyle': 'band', 'lampY': 0.6}},
     'Talgo-hogesnelheidstrein met de lange "eendensnavel"-motorkop.', src='ice3', clen=13.14),
 # --- Denemarken / Polen / Tsjechië / VK ---
 emu('dsb_ic4', 'DSB IC4', 'AnsaldoBreda IC4 (diesel)', 2007, 'DK', 'ic', ('linte', 'linte'), (21.0, 21.0), 2, 208, 162, 1560, 120, 200, [], ['ATC'],
     LV('#e3e3e3', '#b41f2e', '#1a1a1a'), {'nose': N(len=2.8, k=0.38, drop=0.55, wt=0.25, ws=0.86, round=0.5), 'head': {'lampStyle': 'band', 'lampY': 0.7}},
     'Viertelig diesel-intercitytreinstel van DSB.', diesel=True),
 emu('pkp_en57', 'PKP EN57', 'Pafawag EN57', 1962, 'PL', 'regional', ('core', 'corm'), (21.6, 21.0), 1, 212, 125, 580, 80, 110, ['3kV'], ['SHP'],
     LV('#f0c400', '#1c3d8f', '#f0c400'), {'nose': N(len=0.8, k=0.78, drop=0.08, wt=0.05, ws=0.84, round=0.12), 'head': {'lampStyle': 'pair', 'lampY': 0.8, 'topLamp': True, 'faceGlass': {'y0': 0.58, 'y1': 0.84, 'w': 0.82, 'split': 2}}},
     'Het meest gebouwde Poolse treinstel (meer dan 1400 stuks).'),
 emu('cd_471', 'ČD 471 CityElefant', 'Škoda 471 CityElefant', 1997, 'CZ', 'sbahn', ('kisse', 'kissm'), (26.4, 26.4), 1, 310, 156, 2000, 120, 140, ['3kV', '25kV'], ['LS'],
     LV('#e3e3e3', '#0a6ab0', '#0a6ab0'), {'nose': N(len=1.9, k=0.5, drop=0.4, wt=0.14, ws=0.86, round=0.22), 'head': {'lampStyle': 'pair', 'lampY': 0.72}},
     'Dubbeldeks-treinstel van de Praagse Esko (S-Bahn).', dd=True),
 loco('gb_class43', 'Class 43 HST', 'BREL Class 43 (InterCity 125) + Mark 3', 1976, 'GB', 'ic', 'br101', ['ic_a', 'ic_b', 'ic_b', 'ic_b', 'ic_b'], 17.8, 340, 300, 1680, 80, 200, [], ['AWS', 'TPWS'],
     LV('#f0f0f0', '#0b2d6b', loco='#f6c400', locoAccent='#0b2d6b'), {'nose': N(len=3.2, k=0.35, drop=0.55, wt=0.12, ws=0.7, round=0.3), 'head': {'lampStyle': 'pair', 'lampY': 0.55}},
     'De dieselklassieker InterCity 125 met gestroomlijnde motorkop.', clen=23.0),
 emu('gb_class375', 'Class 375 Electrostar', 'Bombardier Electrostar (Class 375)', 1999, 'GB', 'regional', ('mire', 'mirm'), (20.4, 20.0), 2, 240, 174, 1500, 140, 160, ['25kV'], ['AWS', 'TPWS'],
     LV('#f0f0f0', '#0b6fb8', '#f6c400'), {'nose': N(len=1.6, k=0.55, drop=0.38, wt=0.12, ws=0.78, round=0.2), 'head': {'frontDoor': True, 'lampStyle': 'pair', 'lampY': 0.85}},
     'Electrostar met kopdoorgang (Kent, Southeastern).'),
]
# Class 43 is een dieselmotorkop
for t in NEW:
    if t['id'] == 'gb_class43': t.update(traction='diesel', sound='diesel', volts=[]); t['phys'].pop('edKW', None); t['phys']['regen'] = False
for t in NEW: T[t['id']] = t
ids = [t['id'] for t in C['trains']]
C['trains'] = [T[i] for i in ids] + [t for t in NEW if t['id'] not in ids]
# bestaande NS ICM kreeg een ICE-T-neus; de echte Koploper heeft een hoge cabine boven een kopdoorgang
T['ns_icm']['shape'] = {'nose': N(len=1.6, k=0.55, drop=0.08, wt=0.08, ws=0.8, round=0.3), 'head': {'frontDoor': True, 'lampStyle': 'pair', 'lampY': 0.72, 'faceGlass': {'y0': 0.74, 'y1': 0.94, 'w': 0.84}}}
json.dump(C, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(NEW), 'treintypes toegevoegd/bijgewerkt; totaal', len(C['trains']))

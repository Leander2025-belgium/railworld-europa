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

 # ===== reeks 2 =====
 # Nederland / België / Luxemburg
 emu('ns_flirt', 'NS Flirt', 'Stadler FLIRT 3 (NS)', 2016, 'NL', 'sbahn', ('flre', 'flrm'), (19.9, 15.0), 2, 200, 130, 2000, 180, 160, ['1.5kV'], ['ATB'],
     LV('#ffc917', '#003082', '#ffc917'), {'nose': N(len=2.3, k=0.45, drop=0.46, wt=0.18, ws=0.86, round=0.28), 'head': {'lampStyle': 'band', 'lampY': 0.78}}, 'Gelede Sprinter van NS (FLIRT 3, 3- en 4-delig).'),
 emu('ns_slt6', 'NS SLT (6-delig)', 'Bombardier/Siemens Sprinter Lighttrain SLT-6', 2009, 'NL', 'sbahn', ('core', 'corm'), (16.8, 16.2), 4, 254, 160, 1700, 160, 160, ['1.5kV'], ['ATB'],
     LV('#ffc917', '#003082', '#ffc917'), {'nose': N(len=1.9, k=0.52, drop=0.34, wt=0.12, ws=0.88, round=0.25), 'head': {'lampStyle': 'pair', 'lampY': 0.8, 'frontDoor': False}}, 'Sprinter Lighttrain met gelede rijtuigen.'),
 emu('keolis_flirt_dd', 'Keolis FLIRT', 'Stadler FLIRT 3 (Keolis/Blauwnet)', 2017, 'NL', 'regional', ('flre', 'flrm'), (20.3, 15.0), 1, 160, 110, 2000, 170, 160, ['1.5kV'], ['ATB'],
     LV('#e6f0f8', '#0072bb', '#0072bb'), {'nose': N(len=2.5, k=0.43, drop=0.5, wt=0.2, ws=0.84, round=0.32), 'head': {'lampStyle': 'quad', 'lampY': 0.82}}, 'Regionaal treinstel in Overijssel/Gelderland (Blauwnet).'),
 emu('nmbs_am75', 'NMBS AM75', 'AM75 Brel (vierdelig)', 1975, 'BE', 'regional', ('mire', 'mirm'), (24.0, 23.0), 2, 300, 210, 1240, 140, 140, ['3kV'], ['TBL1+', 'Memor'],
     LV('#2b3f6f', '#f6c400', '#f6c400'), {'nose': N(len=0.9, k=0.76, drop=0.1, wt=0.04, ws=0.8, round=0.06), 'head': {'lampStyle': 'pair', 'lampY': 0.8, 'frontDoor': True, 'faceGlass': {'y0': 0.57, 'y1': 0.84, 'w': 0.86}}}, 'Vierdelig klassiek treinstel uit de jaren 1970.'),
 emu('nmbs_am62', 'NMBS AM62-79', 'AM66 "Bec de canard"', 1966, 'BE', 'regional', ('mire', 'mirm'), (23.0, 23.0), 0, 150, 98, 620, 90, 130, ['3kV'], ['TBL1+', 'Memor'],
     LV('#2b5c2e', '#f6c400', '#2b5c2e'), {'nose': N(len=1.4, k=0.55, drop=0.3, wt=0.08, ws=0.72, round=0.05), 'head': {'lampStyle': 'quad', 'lampY': 0.6, 'frontDoor': True}}, 'Klassiek tweedelig treinstel ("klassiekers") met vooruitstekende neus.'),
 loco('cfl_4000', 'CFL 4000 + Wendezug', 'Alstom Prima CFL 4000 + Dosto', 1998, 'LU', 'regional', 'br146', ['dosto', 'dosto', 'dosto_ctrlR'], 19.2, 360, 250, 5000, 290, 140, ['25kV', '3kV'], ['ETCS', 'Memor', 'TBL1+'],
     LV('#e6e6e6', '#d4021d', loco='#d4021d', locoAccent='#e6e6e6'), {'nose': N(len=1.3, k=0.64, drop=0.25, wt=0.06, ws=0.88, round=0.08), 'head': {'lampStyle': 'band', 'lampY': 1.0}}, 'Luxemburgse tweespanningslocomotief met dubbeldeks-trekduwtrein.', admit=['LU', 'BE', 'FR']),
 # Duitsland
 loco('db_br218_ic', 'DB BR 218 + IC (Marschbahn)', 'BR 218 (Krupp/Henschel) + IC-rijtuigen', 1971, 'DE', 'ic', 'br101', ['ic_b'] * 5, 16.4, 400, 360, 1840, 245, 140, [], ['PZB'],
     LV('#c8102e', '#ffffff', loco='#c8102e', locoAccent='#ffffff'), {'nose': N(len=1.0, k=0.7, drop=0.18, wt=0.06, ws=0.82, round=0.06), 'head': {'lampStyle': 'pair', 'lampY': 1.0, 'topLamp': True}}, 'Diesel-hydraulische locomotief met IC-rijtuigen (Hamburg–Westerland).'),
 emu('db_br440', 'DB BR 440 Coradia Continental', 'Alstom Coradia Continental (BR 440)', 2008, 'DE', 'regional', ('core', 'corm'), (18.0, 17.5), 3, 250, 180, 2900, 200, 160, ['15kV'], ['PZB', 'LZB'],
     LV('#f0f0f0', '#ec0016', '#ec0016'), {'nose': N(len=2.3, k=0.5, drop=0.36, wt=0.12, ws=0.86, round=0.18), 'head': {'lampStyle': 'triple', 'lampY': 0.84}}, 'Regionaal treinstel van DB Regio (o.a. Main-Spessart, Ostbayern).'),
 emu('db_br481', 'S-Bahn Berlin BR 481', 'BR 481 (Adtranz/Siemens)', 1996, 'DE', 'sbahn', ('sbe', 'sbm'), (18.4, 17.6), 0, 94, 66, 594, 90, 100, ['15kV'], ['PZB'],
     LV('#8b1a1a', '#f6c400', '#f6c400'), {'nose': N(len=1.0, k=0.68, drop=0.2, wt=0.05, ws=0.86, round=0.18), 'head': {'lampStyle': 'pair', 'lampY': 0.7}}, 'Berlijnse S-Bahn (750 V gelijkstroom via derde rail in werkelijkheid; hier vereenvoudigd).'),
 emu('db_br1462', 'DB BR 1462 Talent 3', 'Bombardier Talent 3 (BR 1462)', 2019, 'DE', 'regional', ('tl2e', 'tl2m'), (21.0, 15.0), 2, 220, 150, 2700, 200, 160, ['15kV'], ['PZB', 'LZB', 'ETCS'],
     LV('#f0f0f0', '#ec0016', '#ec0016'), {'nose': N(len=2.7, k=0.44, drop=0.48, wt=0.17, ws=0.88, round=0.25), 'head': {'lampStyle': 'band', 'lampY': 0.82}}, 'Regionaal treinstel van de laatste Bombardier-generatie.'),
 emu('db_br4110', 'Flixtrain/Abellio Coradia LINT 54', 'Alstom Coradia LINT 54 (diesel)', 2014, 'DE', 'regional', ('linte', 'linte'), (27.0, 27.0), 0, 170, 100, 780, 90, 140, [], ['PZB'],
     LV('#f0f0f0', '#e8592b', '#e8592b'), {'nose': N(len=2.0, k=0.48, drop=0.44, wt=0.16, ws=0.8, round=0.32), 'head': {'lampStyle': 'pair', 'lampY': 0.92}}, 'Tweedelig dieseltreinstel (LINT 54).', diesel=True),
 # Zwitserland / Oostenrijk
 emu('sbb_rabe514', 'SBB RABe 514', 'Siemens Desiro Double Deck (RABe 514)', 2006, 'CH', 'sbahn', ('dhce', 'dhcm'), (26.1, 25.0), 2, 380, 220, 3200, 240, 140, ['15kV'], ['ZUB', 'ETCS'],
     LV('#f0f0f0', '#0050a0', '#eb0000'), {'nose': N(len=1.8, k=0.56, drop=0.3, wt=0.1, ws=0.84, round=0.16), 'head': {'lampStyle': 'quad', 'lampY': 0.76}}, 'Dubbeldeks-treinstel van de S-Bahn Zürich.'),
 loco('sbb_re450', 'SBB Re 450 + DPZ', 'Re 450 (SLM/ABB) + dubbeldeks-pendeltrein', 1989, 'CH', 'sbahn', 'br146', ['dosto', 'dosto', 'dosto_ctrlR'], 18.4, 380, 250, 3200, 240, 130, ['15kV'], ['ZUB', 'ETCS'],
     LV('#f0f0f0', '#0050a0', loco='#0050a0', locoAccent='#f0f0f0'), {'nose': N(len=1.4, k=0.6, drop=0.32, wt=0.1, ws=0.82, round=0.12), 'head': {'lampStyle': 'pair', 'lampY': 1.0}}, 'Eencabine-locomotief van de S-Bahn Zürich (DPZ).'),
 emu('sob_traverso', 'SOB Traverso', 'Stadler FLIRT 3 "Traverso" (RABe 526)', 2019, 'CH', 'ic', ('flre', 'flrm'), (20.0, 15.0), 6, 375, 290, 6000, 300, 160, ['15kV'], ['ZUB', 'ETCS'],
     LV('#4f6b3a', '#c0a060', '#4f6b3a'), {'nose': N(len=2.6, k=0.4, drop=0.52, wt=0.2, ws=0.82, round=0.36), 'head': {'lampStyle': 'quad', 'lampY': 0.86}}, 'Groen-koperen treinstel van de Südostbahn (Voralpen-Express, Gotthard-Panorama).'),
 loco('obb_1216', 'ÖBB 1216 Taurus III + EC', 'Siemens ES64U4 (1216) + EC-rijtuigen', 2006, 'AT', 'ic', 'taurus', ['ec_a', 'ec_b', 'ec_b', 'ec_bistro', 'ec_b'], 19.58, 400, 360, 6400, 300, 230, ['15kV', '25kV', '3kV'], ['PZB', 'LZB', 'ETCS'],
     LV('#e3e3e3', '#e2002a', loco='#e2002a', locoAccent='#e3e3e3'), {'nose': N(len=2.0, k=0.48, drop=0.44, wt=0.12, ws=0.84, round=0.24), 'head': {'lampStyle': 'quad', 'lampY': 1.0}}, 'Viersysteem-Taurus (wereldrecord 357 km/h) met EC-rijtuigen naar Italië en Slovenië.', admit=['AT', 'DE', 'IT']),
 # Frankrijk / Italië / Spanje
 loco('sncf_bb7200', 'SNCF BB 7200 + Corail', 'BB 7200 (Alsthom, "nez cassé") + Corail', 1976, 'FR', 'ic', 'br101', ['ic_a', 'ic_b', 'ic_b', 'ic_b'], 17.48, 300, 300, 4360, 290, 160, ['1.5kV'], ['KVB'],
     LV('#5a6b86', '#ff6600', loco='#d4d6d8', locoAccent='#ff6600'), {'nose': N(len=1.6, k=0.25, drop=0.62, wt=0.05, ws=0.84, round=0.0), 'head': {'lampStyle': 'pair', 'lampY': 0.9}}, 'Locomotief met de "nez cassé" (gebroken neus, ontwerp Paul Arzens).'),
 emu('sncf_regiolis', 'SNCF Régiolis', 'Alstom Coradia Polyvalent (Z 51500)', 2013, 'FR', 'regional', ('core', 'corm'), (20.0, 17.0), 4, 300, 200, 2700, 200, 160, ['25kV', '1.5kV'], ['KVB'],
     LV('#e8e8e8', '#d8232a', '#1a1a1a'), {'nose': N(len=3.1, k=0.4, drop=0.52, wt=0.24, ws=0.84, round=0.36), 'head': {'lampStyle': 'band', 'lampY': 0.78}}, 'Lagevloer-treinstel van TER met de "eenden"-kop.'),
 emu('fs_jazz', 'Trenitalia Jazz', 'Alstom Coradia Meridian ETR 425', 2014, 'IT', 'regional', ('core', 'corm'), (19.8, 16.4), 3, 300, 160, 2600, 180, 160, ['3kV'], ['SCMT'],
     LV('#e8e8e8', '#008c45', '#1a1a1a'), {'nose': N(len=2.7, k=0.48, drop=0.46, wt=0.2, ws=0.86, round=0.24), 'head': {'lampStyle': 'band', 'lampY': 0.76}}, 'Regionaal treinstel van Trenitalia (Meridian).'),
 loco('fs_e464', 'Trenitalia E.464 + Vivalto', 'Bombardier E.464 + Vivalto (eencabine-loc)', 1999, 'IT', 'regional', 'br146', ['dosto', 'dosto', 'dosto', 'dosto_ctrlR'], 15.75, 520, 330, 3500, 200, 160, ['3kV'], ['SCMT'],
     LV('#e8e8e8', '#008c45', loco='#e8e8e8', locoAccent='#008c45'), {'nose': N(len=1.5, k=0.55, drop=0.36, wt=0.1, ws=0.84, round=0.18), 'head': {'lampStyle': 'pair', 'lampY': 0.95}}, 'Meest gebouwde Italiaanse locomotief (één cabine) met Vivalto-dubbeldekkers.'),
 hs('fs_etr500', 'Trenitalia ETR 500', 'ETR 500 (motorkoppen + rijtuigen)', 2000, 'IT', ('ice3e', 'ice3m'), (20.0, 26.1), 10, 590, 640, 8800, 370, 300, ['3kV', '25kV'], ['SCMT', 'ETCS'],
     LV('#e8e8e8', '#c8102e', '#c8102e'), {'nose': N(hs=True, len=5.4, tip=0.24, wE=2.0, wP=0.62, tE=1.15, tP=0.72, ws=[0.3, 0.64, 1.06])}, 'Italiaanse hogesnelheidstrein met twee motorkoppen (Frecciarossa vóór de ETR 1000).'),
 emu('renfe_s120', 'Renfe S-120 Alvia', 'CAF S-120 (Alvia, spoorwijdtewissel)', 2006, 'ES', 'hst', ('mire', 'mirm'), (27.0, 25.4), 2, 238, 230, 4000, 220, 250, ['25kV', '3kV'], ['ASFA', 'LZB', 'ETCS'],
     LV('#f0f0f0', '#6e2c87', '#f0f0f0'), {'nose': N(len=3.4, k=0.4, drop=0.55, wt=0.24, ws=0.82, round=0.4), 'head': {'lampStyle': 'pair', 'lampY': 0.78}}, 'Alvia-treinstel dat zowel op hogesnelheidslijnen als op breedspoor rijdt (hier normaalspoor).'),
 hs('renfe_s112', 'Renfe S-112', 'Talgo 350 (S-112)', 2010, 'ES', ('ice3e', 'ice3m'), (20.0, 13.14), 12, 365, 320, 8000, 220, 330, ['25kV'], ['ASFA', 'LZB', 'ETCS'],
     LV('#f0f0f0', '#6e2c87', '#f0f0f0'), {'nose': N(hs=True, len=7.5, tip=0.18, wE=2.6, wP=0.42, tE=1.1, tP=0.8, ws=[0.36, 0.7, 1.0])}, 'Talgo-hogesnelheidstrein met de lange "pato"-neus (Madrid–Barcelona/Valladolid).'),
 # Scandinavië / Centraal-Europa / VK
 loco('sj_rc6', 'SJ Rc6 + rijtuigen', 'ASEA Rc6 + SJ-rijtuigen', 1985, 'SE', 'ic', 'br101', ['ic_a', 'ic_b', 'ic_b', 'ic_b'], 15.52, 300, 290, 3600, 275, 160, ['15kV'], ['ATC'],
     LV('#2b3a4f', '#e0e0e0', loco='#2b3a4f', locoAccent='#e0e0e0'), {'nose': N(len=0.75, k=0.8, drop=0.08, wt=0.03, ws=0.86, round=0.04), 'head': {'lampStyle': 'pair', 'lampY': 0.95, 'topLamp': True}}, 'Zweedse standaardlocomotief (Rc-familie) met getrokken rijtuigen.'),
 emu('dsb_me_dd', 'DSB Kystbanen ET', 'Siemens/ADtranz ET (Øresundståg)', 2000, 'DK', 'regional', ('core', 'corm'), (26.0, 26.0), 1, 230, 155, 2300, 170, 180, ['25kV', '15kV'], ['ATC'],
     LV('#c8c8c8', '#1a1a1a', '#1a1a1a'), {'nose': N(len=2.2, k=0.45, drop=0.5, wt=0.16, ws=0.84, round=0.24), 'head': {'lampStyle': 'pair', 'lampY': 0.72, 'frontDoor': True}}, 'Øresundstreinstel (Kopenhagen–Malmö) met koppelbare kop.', admit=['DK', 'SE']),
 emu('pkp_elf', 'PKP Impuls', 'Newag Impuls 45WE', 2015, 'PL', 'regional', ('mire', 'mirm'), (19.5, 16.0), 3, 260, 180, 2400, 200, 160, ['3kV'], ['SHP'],
     LV('#f0f0f0', '#e2001a', '#e2001a'), {'nose': N(len=2.4, k=0.46, drop=0.44, wt=0.16, ws=0.88, round=0.28), 'head': {'lampStyle': 'band', 'lampY': 0.8}}, 'Pools regionaal treinstel van Newag.'),
 emu('cd_660', 'ČD 660 InterPanter', 'Škoda 660 InterPanter', 2013, 'CZ', 'ic', ('kisse', 'kissm'), (26.4, 26.4), 3, 500, 260, 4000, 240, 160, ['3kV', '25kV'], ['LS'],
     LV('#e3e3e3', '#0a6ab0', '#0a6ab0'), {'nose': N(len=2.6, k=0.46, drop=0.44, wt=0.16, ws=0.88, round=0.24), 'head': {'lampStyle': 'band', 'lampY': 0.72}}, 'Dubbeldeks-intercitytreinstel van ČD.', dd=True),
 emu('mav_kiss', 'MÁV KISS', 'Stadler KISS (MÁV 815)', 2020, 'HU', 'sbahn', ('kisse', 'kissm'), (26.0, 26.0), 4, 600, 300, 6000, 300, 160, ['25kV'], ['EVM'],
     LV('#2a5ba8', '#f2f2f2', '#2a5ba8'), {'nose': N(len=3.0, k=0.5, drop=0.4, wt=0.14, ws=0.86, round=0.3), 'head': {'lampStyle': 'quad', 'lampY': 0.7}}, 'Dubbeldeks-voorstadtrein rond Boedapest.', dd=True),
 emu('gb_class158', 'Class 158 Express Sprinter', 'BREL Class 158 (diesel)', 1990, 'GB', 'regional', ('linte', 'linte'), (22.6, 22.6), 0, 140, 77, 520, 60, 140, [], ['AWS', 'TPWS'],
     LV('#e6e6e6', '#6e2c87', '#f6c400'), {'nose': N(len=1.2, k=0.62, drop=0.24, wt=0.06, ws=0.82, round=0.1), 'head': {'frontDoor': True, 'lampStyle': 'pair', 'lampY': 0.75}}, 'Tweedelig diesel-treinstel met kopdoorgang.', diesel=True),
 loco('gb_class66', 'Class 66 + goederen', 'EMD JT42CWR Class 66', 1998, 'GB', 'freight', 'br185', ['wag_container'] * 10, 21.35, 0, 1500, 2385, 409, 120, [], ['AWS', 'TPWS'],
     LV('#555b60', '#f6c400', loco='#7a1f2b', locoAccent='#f6c400'), {'nose': N(len=0.9, k=0.74, drop=0.14, wt=0.04, ws=0.76, round=0.03), 'head': {'lampStyle': 'pair', 'lampY': 0.75, 'topLamp': True}}, 'Diesel-goederenlocomotief, ook in Duitsland en Nederland actief.', src='br185', sound='freight', admit=['GB', 'NL', 'DE']),
 emu('gb_class700', 'Class 700 Desiro City', 'Siemens Desiro City (Thameslink)', 2016, 'GB', 'sbahn', ('mire', 'mirm'), (20.5, 20.2), 6, 427, 280, 3300, 200, 160, ['25kV'], ['AWS', 'TPWS', 'ETCS'],
     LV('#e6e6e6', '#d6007e', '#1a1a1a'), {'nose': N(len=2.2, k=0.5, drop=0.4, wt=0.14, ws=0.9, round=0.22), 'head': {'lampStyle': 'band', 'lampY': 0.8, 'winStyle': 'band'}, 'mid': {'winStyle': 'band'}}, 'Thameslink-treinstel dwars door Londen.'),
]
# Class 43 is een dieselmotorkop
for t in NEW:
    if t['id'] in ('gb_class43', 'db_br218_ic', 'gb_class66'): t.update(traction='diesel', sound='diesel', volts=[]); t['phys'].pop('edKW', None); t['phys']['regen'] = False
for t in NEW: T[t['id']] = t
ids = [t['id'] for t in C['trains']]
C['trains'] = [T[i] for i in ids] + [t for t in NEW if t['id'] not in ids]
# bestaande NS ICM kreeg een ICE-T-neus; de echte Koploper heeft een hoge cabine boven een kopdoorgang
T['ns_icm']['shape'] = {'nose': N(len=1.6, k=0.55, drop=0.08, wt=0.08, ws=0.8, round=0.3), 'head': {'frontDoor': True, 'lampStyle': 'pair', 'lampY': 0.72, 'faceGlass': {'y0': 0.74, 'y1': 0.94, 'w': 0.84}}}
json.dump(C, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(NEW), 'treintypes toegevoegd/bijgewerkt; totaal', len(C['trains']))

#!/usr/bin/env python3
"""10.1 Connected Europe: hoofdstations die in het Overture-uittreksel (data/world/stations.json) ontbreken, toevoegen.
Bron van de coördinaten: gtfs.de Fernverkehr- en Regionalverkehr-feed (DELFI e.V., CC BY 4.0, https://gtfs.de/), stops.txt, opgehaald 2026-12-28
(download.gtfs.de/germany/fv_free/latest.zip). Geen verzonnen ligging: alleen stops die in die feed staan.
Het station wordt op dezelfde manier op de spoorgraaf gesnapt als in build_network.py (dichtstbijzijnde knooppunt, max. 650 m).
Nederland: OVapi GTFS (gtfs.ovapi.nl, stops.txt CC0-1.0).
Gebruik: python3 tools/import/add_stations101.py [--dry]"""
import json, math, sys
NEW = [  # naam in het spel, land, gtfs.de stop_id, lat, lon (uit stops.txt)
    {'n': 'Strasbourg', 'cc': 'FR', 'gtfs': '620c', 'lat': 48.58534, 'lon': 7.734067, 'op': 'SNCF Gares & Connexions'},
    # Regionalverkehr-feed (download.gtfs.de/germany/rv_free/latest.zip, zelfde licentie): halte van de RS4 Offenburg – Strasbourg
    {'n': 'Legelshurst', 'cc': 'DE', 'gtfs': '2q02', 'lat': 48.558582, 'lon': 7.91361, 'op': None, 'k': 'halt'},
    # OVapi GTFS Nederland (gtfs.ovapi.nl/nl/gtfs-nl.zip, stops.txt: CC0-1.0, opgehaald 2026-12-28), stoparea:17901 (IFF laa):
    # halte van de Sprinters S42/S43 Leiden Centraal – Den Haag Centraal
    {'n': 'Den Haag Laan van NOI', 'cc': 'NL', 'gtfs': 'nl17901', 'lat': 52.0789900522, 'lon': 4.34311330318, 'op': 'NS', 'src': 'OVapi GTFS NL (CC0-1.0)'},
]
P = 'data/world/stations.json'
def ll_dist(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2)); return math.hypot((a[0] - b[0]) * k * 111320, (a[1] - b[1]) * 110540)
def dec(g):
    out = []; x = y = 0
    for i in range(0, len(g), 2): x += g[i]; y += g[i + 1]; out.append([x * 1e-5, y * 1e-5])
    return out
D = json.load(open(P, encoding='utf8')); have = {(s['n'], s['cc']) for s in D['stations']}
nets = {}
for s in NEW:
    if (s['n'], s['cc']) in have: print(s['n'], 'bestaat al'); continue
    net = nets.get(s['cc']) or nets.setdefault(s['cc'], json.load(open(f"data/world/network/{s['cc']}.json")))
    best = None; bd = 1e9
    for ei, e in enumerate(net['edges']):
        g = dec(e['g'])
        if min(abs(p[0] - s['lon']) for p in g) > 0.5 or min(abs(p[1] - s['lat']) for p in g) > 0.5: continue
        pen = 0 if e['c'] in ('standard_gauge', 'narrow_gauge') else 80 if e['c'] == 'unknown' else 200
        for pi in range(len(g) - 1):  # loodrecht op het segment (rechte stukken hebben weinig knooppunten); 'e' = dichtstbijzijnd knooppunt
            a, b = g[pi], g[pi + 1]; k = math.cos(math.radians(s['lat'])); ax, ay, bx, by = a[0] * k, a[1], b[0] * k, b[1]; px, py = s['lon'] * k, s['lat']
            L2 = (bx - ax) ** 2 + (by - ay) ** 2 or 1e-18; t = max(0, min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L2))
            q = [(ax + (bx - ax) * t) / k, ay + (by - ay) * t]; d = ll_dist(q, [s['lon'], s['lat']]) + pen
            if d < bd: bd, best = d, (ei, pi if t < 0.5 else pi + 1, q)
    if not best or bd > 650: raise SystemExit(f"{s['n']}: geen spoor binnen 650 m")
    st = {'id': 'g' + s['gtfs'][:7], 'n': s['n'], 'lon': s['lon'], 'lat': s['lat'], 'cc': s['cc'], 'k': s.get('k', 'station'), 'uic': None, 'op': s['op'], 'wd': None,
          'e': [s['cc'], best[0], best[1]], 'd': round(bd), 'src': s.get('src', 'gtfs.de (DELFI e.V., CC BY 4.0)')}
    D['stations'].append(st); print('toegevoegd', st)
if '--dry' not in sys.argv: json.dump(D, open(P, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

#!/usr/bin/env python3
"""9.0: echte dienstregeling voor Nederlandse routes uit de GTFS-feed van OVapi (https://gtfs.ovapi.nl, open data
van de vervoerders via NDOV; zie README van OVapi: vrij te gebruiken, zonder de vervoerders te vertegenwoordigen).

Voor elke route met Nederlandse stations:
  * stations van de route koppelen aan GTFS-haltes (afstand < 350 m, spoorhaltes, ouderstation);
  * alle treinritten (route_type 2) op een gewone werkdag (--date) die >= 2 opeenvolgende haltes van de route aandoen;
  * ritten groeperen per product (IC/SPR/...), richting en haltepatroon -> lijnen met expliciete ritten (echte tijden, echte treinnummers);
  * goederenlijnen en lijnen van niet-Nederlandse delen uit de bestaande (gegenereerde) dienstregeling blijven behouden en
    blijven gemarkeerd als gegenereerd.
Gebruik: python3 tools/import/gtfs_nl.py <gtfs-nl.zip> --date 20261215 [--routes a,b]
"""
import csv, io, json, math, os, sys, zipfile, argparse, re
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ap = argparse.ArgumentParser(); ap.add_argument('zip'); ap.add_argument('--date', default='20261215'); ap.add_argument('--routes', default='')
A = ap.parse_args(); Z = zipfile.ZipFile(A.zip)
def rows(name):
    with Z.open(name) as f: yield from csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig'))
def hav(a, b, c, d):
    R = 6371000; p1, p2 = math.radians(a), math.radians(c); dp = p2 - p1; dl = math.radians(d - b)
    return 2 * R * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))
def tsec(t):
    h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + int(s)

# --- routes / diensten op de gekozen datum
rail_routes = {r['route_id']: r for r in rows('routes.txt') if r['route_type'] in ('2', '100', '101', '102', '103', '106', '109')}
agency = {a['agency_id']: a['agency_name'] for a in rows('agency.txt')}
services = set()
if 'calendar_dates.txt' in Z.namelist():
    for r in rows('calendar_dates.txt'):
        if r['date'] == A.date and r['exception_type'] == '1': services.add(r['service_id'])
trips = {}
for t in rows('trips.txt'):
    if t['route_id'] in rail_routes and t['service_id'] in services: trips[t['trip_id']] = t
print('spoorritten op', A.date, len(trips), file=sys.stderr)
stops = {s['stop_id']: s for s in rows('stops.txt')}
def parent(sid):
    s = stops.get(sid); return (s.get('parent_station') or sid) if s else sid

# --- routes van het spel
idx = json.load(open(os.path.join(ROOT, 'data/routes/index.json')))['routes']
want = set(A.routes.split(',')) if A.routes else None
games = {}
for r in idx:
    if want and r['id'] not in want: continue
    d = json.load(open(os.path.join(ROOT, 'data/routes', r['id'] + '.json')))
    if not any(s.get('cc') == 'NL' for s in d['stations']): continue
    games[r['id']] = d
print('routes met NL-stations', len(games), file=sys.stderr)

# station -> GTFS-ouderhalte (dichtstbijzijnde spoorhalte binnen 350 m)
rail_stop_ids = set()
st_by_trip = defaultdict(list)
for r in rows('stop_times.txt'):
    if r['trip_id'] in trips: st_by_trip[r['trip_id']].append(r); rail_stop_ids.add(parent(r['stop_id']))
rail_parents = [stops[p] for p in rail_stop_ids if p in stops]
def match(st):
    best = None
    for s in rail_parents:
        d = hav(st['lat'], st['lon'], float(s['stop_lat']), float(s['stop_lon']))
        if d < 350 and (best is None or d < best[0]): best = (d, s['stop_id'], s['stop_name'])
    return best

CODE = {'SPR': 'SPR', 'IC': 'IC', 'ICD': 'ICD', 'ICE': 'ICE', 'EST': 'EST', 'THA': 'EST', 'NJ': 'NJ', 'EN': 'NJ', 'ES': 'EST', 'EC': 'EC', 'ST': 'SPR', 'RE': 'RE', 'RB': 'RE', 'S': 'SPR', 'IR': 'IC', 'L': 'SPR', 'P': 'SPR'}
def product(t):
    m = re.match(r'IFF:([A-Z]+):', t.get('realtime_trip_id') or '')
    if m and m.group(1) in CODE: return CODE[m.group(1)]
    ln = (t.get('trip_long_name') or '').lower()
    if ln == 'sprinter' or ln == 'stoptrein': return 'SPR'
    if ln == 'intercity': return 'IC'
    r = rail_routes[t['route_id']]; txt = ' '.join([r.get('route_short_name', ''), r.get('route_long_name', ''), r.get('route_desc', ''), t.get('trip_headsign', '')]).lower()
    if 'sprinter' in txt or re.search(r'\bspr\b', txt) or 'stoptrein' in txt: return 'SPR'
    if 'intercity direct' in txt: return 'ICD'
    if 'eurocity' in txt or re.search(r'\bec\b', txt): return 'EC'
    if 'ice' in txt.split(): return 'ICE'
    if 'eurostar' in txt or 'thalys' in txt: return 'EST'
    if 'nightjet' in txt: return 'NJ'
    if 'intercity' in txt or re.search(r'\bic\d*\b', txt): return 'IC'
    if re.search(r'\b(re|rb|s)\d+\b', txt): return 'RE'
    return 'RE'
LABEL = {'SPR': 'Sprinter', 'IC': 'Intercity', 'ICD': 'Intercity direct', 'EC': 'EuroCity', 'ICE': 'ICE International', 'EST': 'Eurostar', 'RE': 'Regionaltrein', 'NJ': 'Nightjet'}

for rid, d in games.items():
    sts = d['stations']; m = {}
    for k, st in enumerate(sts):
        if st.get('cc') != 'NL': continue
        b = match(st)
        if b: m[b[1]] = k
    if len(m) < 2: print(rid, 'te weinig gekoppelde stations', file=sys.stderr); continue
    WP = [(w['lat'], w['lon']) for w in d['waypoints'] if 'lat' in w][::3] + [(s['lat'], s['lon']) for s in d['stations']]; near_cache = {}
    def onroute(pid):
        if pid in near_cache: return near_cache[pid]
        sp = stops.get(pid); ok = False
        if sp:
            la, lo = float(sp['stop_lat']), float(sp['stop_lon'])
            ok = any(abs(la - a) < 0.004 and abs(lo - b) < 0.006 and hav(la, lo, a, b) < 250 for a, b in WP)
        near_cache[pid] = ok; return ok
    groups = defaultdict(list)
    for tid, sl in st_by_trip.items():
        sl.sort(key=lambda r: int(r['stop_sequence'])); seq = []
        for r in sl:
            k = m.get(parent(r['stop_id']))
            if k is None and onroute(parent(r['stop_id'])): k = 'pass'   # halte op het spoor van de route, maar niet in de stationslijst: doorrijden
            seq.append((k, r))
        # langste aaneengesloten reeks haltes op de route (geen haltes buiten de route ertussen)
        best, cur = [], []
        for k, r in seq:
            if k is None: cur = []
            elif k == 'pass': continue
            else:
                if cur and k == cur[-1][0]: continue
                cur.append((k, r));
                if len(cur) > len(best): best = list(cur)
        if len(best) < 2: continue
        ks = [k for k, _ in best]
        if not (all(a < b for a, b in zip(ks, ks[1:])) or all(a > b for a, b in zip(ks, ks[1:]))): continue
        dirn = 1 if ks[1] > ks[0] else -1; t = trips[tid]; pr = product(t)
        times = [[tsec(r['arrival_time']) if i > 0 else None, tsec(r['departure_time']) if i < len(best) - 1 else None] for i, (_, r) in enumerate(best)]
        num = int(re.sub(r'\D', '', t.get('trip_short_name') or '') or 0) or abs(hash(tid)) % 90000 + 10000
        org = stops[parent(sl[0]['stop_id'])]['stop_name'] if parent(sl[0]['stop_id']) in stops else ''
        dst = stops[parent(sl[-1]['stop_id'])]['stop_name'] if parent(sl[-1]['stop_id']) in stops else ''
        groups[(pr, dirn, tuple(ks))].append({'num': num, 'origin': org, 'dest': dst, 't': times, 'agency': agency.get(rail_routes[t['route_id']].get('agency_id'), '')})
    tt_p = os.path.join(ROOT, 'data/timetables', rid + '.json'); old = json.load(open(tt_p))
    keep = [l for l in old['lines'] if l.get('freight')]
    trains_by = {}
    for l in old['lines']: trains_by.setdefault(l['product'], l['trains'])
    fallback = old['lines'][0]['trains'] if old['lines'] else []
    TRAINMAP = {'NJ': ['NJ', 'EC', 'IC'], 'SPR': ['SPR', 'S', 'RB', 'SPR'], 'IC': ['IC', 'ICD', 'RE'], 'ICD': ['ICD', 'IC'], 'EC': ['EC', 'IC'], 'ICE': ['ICE', 'IC'], 'EST': ['EST', 'TGV', 'IC'], 'RE': ['RE', 'SPR', 'IC']}
    lines = []; n_trips = 0
    for (pr, dirn, ks), tl in sorted(groups.items(), key=lambda x: -len(x[1])):
        if len(tl) < 2 and len(ks) < 3: continue
        tl.sort(key=lambda x: x['t'][0][1]); n_trips += len(tl)
        trains = next((trains_by[p] for p in TRAINMAP.get(pr, [pr]) if p in trains_by), fallback)
        lid = f'{pr}-{dirn > 0 and "a" or "b"}{len(lines)}'
        lines.append({'id': lid, 'product': pr, 'label': LABEL.get(pr, pr), 'trains': trains, 'dwell': 60, 'freight': False, 'source': 'gtfs-ovapi',
                      'dirs': [{'dir': dirn, 'stops': [sts[k]['id'] for k in ks], 'origin': tl[0]['origin'], 'dest': tl[0]['dest'], 'num': tl[0]['num'], 'trips': tl}]})
    if not lines: print(rid, 'geen ritten', file=sys.stderr); continue
    out = {'routeId': rid, 'note': f'Echte dienstregeling (GTFS OVapi/NDOV, dienstdag {A.date}) voor de Nederlandse haltes; goederentreinen gegenereerd naar het patroon van het werkelijke aanbod.',
           'source': {'name': 'OVapi GTFS (NDOV open data)', 'url': 'https://gtfs.ovapi.nl/', 'date': A.date}, 'lines': lines + keep}
    json.dump(out, open(tt_p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(rid, 'lijnen', len(lines), 'ritten', n_trips, 'gekoppelde stations', len(m), '/', sum(1 for s in sts if s.get('cc') == 'NL'), file=sys.stderr)

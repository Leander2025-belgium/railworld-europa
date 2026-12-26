#!/usr/bin/env python3
"""10.0: echte dienstregeling uit één of meer GTFS-feeds voor de routes van één land (veralgemening van gtfs_nl.py).
Werkwijze zoals gtfs_nl.py (stations koppelen < 350 m, ritten met >= 2 opeenvolgende haltes, groeperen per product/richting/
haltepatroon), plus: calendar.txt (weekdagen + geldigheid) naast calendar_dates.txt, meerdere feeds tegelijk (ids krijgen een
voorvoegsel per feed), en routes die al een echte dienstregeling hebben (veld 'source') worden niet overschreven.
Gebruik: python3 tools/import/gtfs_import.py <feed.zip> [<feed2.zip> ...] --cc DE --date 20270113 --tag gtfs-de \
           --name "gtfs.de (DELFI e.V.)" --url https://gtfs.de/ --license "CC BY 4.0" [--routes a,b]
"""
import zlib, unicodedata, csv, io, json, math, os, sys, zipfile, argparse, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from local_stock100 import fix_stock  # 10.0 RC
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROUTE_CC = {f[:-5]: json.load(open(os.path.join(ROOT, 'data/routes', f))).get('country') for f in os.listdir(os.path.join(ROOT, 'data/routes')) if f.endswith('.json') and f not in ('index.json', 'connections.json')}  # 10.0 RC
ap = argparse.ArgumentParser(); ap.add_argument('zips', nargs='+'); ap.add_argument('--date', required=True); ap.add_argument('--routes', default='')
ap.add_argument('--cc', required=True); ap.add_argument('--tag', required=True); ap.add_argument('--name', required=True); ap.add_argument('--url', required=True); ap.add_argument('--license', required=True)
ap.add_argument('--merge', action='store_true', help='routes met een echte dienstregeling uit een andere feed aanvullen met de haltes van dit land (grensroutes)')
A = ap.parse_args(); ZS = [zipfile.ZipFile(z) for z in A.zips]
IDK = ('route_id', 'trip_id', 'service_id', 'stop_id', 'parent_station', 'agency_id')
def rows(name):
    for i, Z in enumerate(ZS):
        if name not in Z.namelist(): continue
        with Z.open(name) as f:
            for r in csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')):
                for k in IDK:
                    if r.get(k): r[k] = f'{i}:{r[k]}'
                yield r
def hav(a, b, c, d):
    R = 6371000; p1, p2 = math.radians(a), math.radians(c); dp = p2 - p1; dl = math.radians(d - b)
    return 2 * R * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))
def tsec(t):
    h, m, s = t.split(':'); return int(h) * 3600 + int(m) * 60 + int(s)

# --- routes / diensten op de gekozen datum
rail_routes = {r['route_id']: r for r in rows('routes.txt') if r['route_type'] in ('2', '100', '101', '102', '103', '106', '109')}
agency = {a['agency_id']: a['agency_name'] for a in rows('agency.txt')}
import datetime
services = set(); WD = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'][datetime.date(int(A.date[:4]), int(A.date[4:6]), int(A.date[6:])).weekday()]
for r in rows('calendar.txt'):
    if r['start_date'] <= A.date <= r['end_date'] and r.get(WD) == '1': services.add(r['service_id'])
for r in rows('calendar_dates.txt'):
    if r['date'] == A.date and r['exception_type'] == '1': services.add(r['service_id'])
    if r['date'] == A.date and r['exception_type'] == '2': services.discard(r['service_id'])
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
    if not any(s.get('cc') == A.cc for s in d['stations']): continue
    tt0 = json.load(open(os.path.join(ROOT, 'data/timetables', r['id'] + '.json')))
    MERGE = False
    if tt0.get('source') and tt0['source'].get('name') != A.name:
        if not A.merge or tt0['source'].get('cc') == A.cc:
            print(r['id'], 'heeft al een echte dienstregeling:', tt0['source'].get('name'), file=sys.stderr); continue
        MERGE = True
    d['_merge'] = MERGE
    games[r['id']] = d
print('routes met', A.cc, '-stations', len(games), file=sys.stderr)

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

def nname(x): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', x.lower()).encode('ascii', 'ignore').decode()).replace('hauptbahnhof', 'hbf').strip()
def match_name(st):  # 10.0: zelfde stationsnaam binnen 3 km (stationspunt van de route ligt soms naast het echte station)
    n = nname(st.get('name', '')); best = None
    for s in rail_parents:
        if nname(s['stop_name']) != n: continue
        d = hav(st['lat'], st['lon'], float(s['stop_lat']), float(s['stop_lon']))
        if d < 3000 and (best is None or d < best[0]): best = (d, s['stop_id'], s['stop_name'])
    if best: print('  naamkoppeling', st.get('id'), '->', best[2], int(best[0]), 'm', file=sys.stderr)
    return best
CODE = {'SPR': 'SPR', 'IC': 'IC', 'ICD': 'ICD', 'ICE': 'ICE', 'EST': 'EST', 'THA': 'EST', 'NJ': 'NJ', 'EN': 'NJ', 'ES': 'EST', 'EC': 'EC', 'ST': 'SPR', 'RE': 'RE', 'RB': 'RE', 'S': 'SPR', 'IR': 'IC', 'L': 'SPR', 'P': 'SPR'}
def product(t):
    m = re.match(r'IFF:([A-Z]+):', t.get('realtime_trip_id') or '')
    if m and m.group(1) in CODE: return CODE[m.group(1)]
    rs = re.sub(r'\d+$', '', (rail_routes[t['route_id']].get('route_short_name') or '').upper())  # bv. iRail: IC, L, S1, P, ICE, EUR, THA, EXTRA
    if A.cc == 'BE' and rs in ('L', 'S', 'P', 'IC', 'EC', 'ICE', 'NJ'): return rs  # Belgische productnamen behouden (L 3255, S 1234, P 7xxx)
    if rs in CODE: return CODE[rs]
    if rs in ('EUR', 'ES'): return 'EST'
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
LABEL_CC = {'DE': {'SPR': 'S-Bahn', 'RE': 'Regionalverkehr', 'IC': 'Intercity', 'ICE': 'ICE', 'EC': 'EuroCity'}, 'BE': {'SPR': 'L/S-trein', 'IC': 'IC', 'L': 'L-trein', 'S': 'S-trein', 'P': 'P-trein (spits)', 'EC': 'EuroCity'}}
LABEL = {'SPR': 'Sprinter', 'IC': 'Intercity', 'ICD': 'Intercity direct', 'EC': 'EuroCity', 'ICE': 'ICE International', 'EST': 'Eurostar', 'RE': 'Regionaltrein', 'NJ': 'Nightjet'}

for rid, d in games.items():
    sts = d['stations']; m = {}
    for k, st in enumerate(sts):
        b = match(st) or match_name(st)  # alle stations (ook over de grens: internationale ritten staan vaak met hun buitenlandse haltes in de feed)
        if b:
            m[b[1]] = k
            # 10.0: een station kan in de feed meerdere ouderhaltes hebben (bv. aparte halte voor fern- en regionaalverkeer):
            # alle spoorhaltes binnen 300 m die niet dichter bij een ander station van de route liggen, horen erbij
            for s2 in rail_parents:
                if s2['stop_id'] in m: continue
                la, lo = float(s2['stop_lat']), float(s2['stop_lon'])
                b0 = stops[b[1]]; dk = hav(float(b0['stop_lat']), float(b0['stop_lon']), la, lo)  # afstand tot de gekoppelde halte
                if dk < 300 and all(hav(st['lat'], st['lon'], la, lo) - b[0] <= hav(o['lat'], o['lon'], la, lo) for o in sts if o is not st): m[s2['stop_id']] = k
    if len(set(m.values())) < 2: print(rid, 'te weinig gekoppelde stations', file=sys.stderr); continue
    ccidx = {k for k, st in enumerate(sts) if st.get('cc') == A.cc}
    if d['_merge'] and len(set(m.values()) & ccidx) < 0.9 * len(ccidx): print(rid, 'overgeslagen (aanvullen): feed dekt', len(set(m.values()) & ccidx), '/', len(ccidx), A.cc, '-stations', file=sys.stderr); continue
    if not d['_merge'] and len(set(m.values())) < 0.9 * len(sts): print(rid, "overgeslagen: feed dekt", len(set(m.values())), '/', len(sts), 'stations (gegenereerde dienstregeling blijft)', file=sys.stderr); continue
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
        # 10.0: hoogstens 2 haltes naast de route (bv. ICE via Köln/Bonn Flughafen-lus) onderbreken de reeks niet
        best, cur, off = [], [], 0
        for k, r in seq:
            if k is None:
                off += 1
                if off > 2: cur = []
                continue
            if k != 'pass': off = 0
            if False: pass
            elif k == 'pass': continue
            else:
                if cur and k == cur[-1][0]: continue
                cur.append((k, r));
                if len(cur) > len(best): best = list(cur)
        if d['_merge'] and best:  # aanvullen: alleen het deel in dit land, plus hoogstens één grensstation aan elke kant
            ins = [i for i, (k, _) in enumerate(best) if k in ccidx]
            if not ins: continue
            i0, i1 = max(0, ins[0] - 1), min(len(best) - 1, ins[-1] + 1); best = best[i0:i1 + 1]
            if sum(1 for k, _ in best if k in ccidx) < 1: continue
        if len(best) < 2: continue
        ks = [k for k, _ in best]
        if not (all(a < b for a, b in zip(ks, ks[1:])) or all(a > b for a, b in zip(ks, ks[1:]))): continue
        dirn = 1 if ks[1] > ks[0] else -1; t = trips[tid]; pr = product(t)
        times = [[tsec(r['arrival_time']) if i > 0 else None, tsec(r['departure_time']) if i < len(best) - 1 else None] for i, (_, r) in enumerate(best)]
        nums = re.findall(r'\d+', t.get('trip_short_name') or ''); num = int(nums[-1]) if nums else zlib.crc32(tid.encode()) % 90000 + 10000  # laatste getal (iRail: 'S32 18622' → 18622)
        org = stops[parent(sl[0]['stop_id'])]['stop_name'] if parent(sl[0]['stop_id']) in stops else ''
        dst = stops[parent(sl[-1]['stop_id'])]['stop_name'] if parent(sl[-1]['stop_id']) in stops else ''
        groups[(pr, dirn, tuple(ks))].append({'num': num, 'origin': org, 'dest': dst, 't': times, 'agency': agency.get(rail_routes[t['route_id']].get('agency_id'), '')})
    tt_p = os.path.join(ROOT, 'data/timetables', rid + '.json'); old = json.load(open(tt_p))
    keep = [l for l in old['lines'] if l.get('freight') or (d['_merge'] and l.get('source') and l.get('source') != A.tag)]
    trains_by = {}
    for l in old['lines']: trains_by.setdefault(l['product'], l['trains'])
    fallback = old['lines'][0]['trains'] if old['lines'] else []
    TRAINMAP = {'L': ['L', 'S', 'SPR'], 'S': ['S', 'L', 'SPR'], 'P': ['P', 'L', 'S', 'IC'], 'NJ': ['NJ', 'EC', 'IC'], 'SPR': ['SPR', 'S', 'L', 'RB'], 'IC': ['IC', 'ICD', 'RE'], 'ICD': ['ICD', 'IC'], 'EC': ['EC', 'IC'], 'ICE': ['ICE', 'IC'], 'EST': ['EST', 'TGV', 'IC'], 'RE': ['RE', 'SPR', 'IC']}
    lines = []; n_trips = 0
    for (pr, dirn, ks), tl in sorted(groups.items(), key=lambda x: -len(x[1])):
        if len(tl) < 2 and len(ks) < 3: continue
        tl.sort(key=lambda x: x['t'][0][1]); n_trips += len(tl)
        trains = next((trains_by[p] for p in TRAINMAP.get(pr, [pr]) if p in trains_by), fallback)
        if A.cc == 'BE' and pr in ('L', 'S', 'P') and not any(p in trains_by for p in ('L', 'S', 'P')): trains = ['nmbs_am08', 'nmbs_am96', 'nmbs_am80']  # NMBS-stoptreinen (niet het materieel van een buitenlandse feed)
        trains = fix_stock(pr, trains, A.cc, ROUTE_CC.get(rid))  # 10.0 RC: lokaal product nooit met hogesnelheidsmaterieel (tools/import/local_stock100.py)
        lid = f'{pr}-{dirn > 0 and "a" or "b"}{len(lines)}'
        lines.append({'id': lid, 'product': pr, 'label': LABEL_CC.get(A.cc, {}).get(pr) or LABEL.get(pr, pr), 'trains': trains, 'dwell': 60, 'freight': False, 'source': A.tag,
                      'dirs': [{'dir': dirn, 'stops': [sts[k]['id'] for k in ks], 'origin': tl[0]['origin'], 'dest': tl[0]['dest'], 'num': tl[0]['num'], 'trips': tl, **({} if ks[-1] in (0, len(sts) - 1) else {'noCont': True})}]})  # 10.0 noCont: verlaat de route aan de laatste halte (geen spookrit tot de routerand)
    if not lines: print(rid, 'geen ritten', file=sys.stderr); continue
    # 10.0: sommige open feeds (bv. de gratis gtfs.de-fernverkehrfeed) bevatten maar een deel van het langeafstandsverkeer.
    # Heeft de feed voor deze route minder dan de helft van de langeafstandsritten van de gegenereerde regeling, dan blijven de
    # gegenereerde langeafstandslijnen (zonder 'source', in het spel als gegenereerd gemarkeerd) staan in plaats van de feedritten.
    FV = {'ICE', 'IC', 'EC', 'EST', 'ICD', 'NJ', 'TGV'}
    def ntr(l):
        t = 0
        for dd in l['dirs']:
            if 'trips' in dd: t += len(dd['trips']); continue
            hm = lambda x: int(x[:2]) * 60 + int(x[3:5]); e = l.get('every') or 0
            t += (hm(dd.get('last', '22:00')) - hm(dd.get('first', '06:00'))) // e + 1 if e else 1
        return t
    gen_fv = [l for l in old['lines'] if not l.get('freight') and not l.get('source') and l['product'] in FV]
    if gen_fv and sum(ntr(l) for l in lines if l['product'] in FV) < 0.5 * sum(ntr(l) for l in gen_fv):
        lines = [l for l in lines if l['product'] not in FV] + gen_fv
        print(rid, 'langeafstand: feed onvolledig, gegenereerde lijnen behouden', file=sys.stderr)
    src = {'name': A.name, 'url': A.url, 'license': A.license, 'date': A.date, 'cc': A.cc}
    out = {'routeId': rid, 'note': f'Echte dienstregeling ({A.name}, dienstdag {A.date}) voor de haltes in {A.cc}; overige lijnen (goederen) gegenereerd naar het patroon van het werkelijke aanbod.',
           'source': src, 'lines': lines + keep}
    if d['_merge']:
        o = old['source']; out['source'] = o; out['sources'] = [o] + [x for x in old.get('sources', [])[1:] if x.get('name') != A.name] + [src]
        out['note'] = old.get('note', '') + f' Aangevuld met {A.name} (dienstdag {A.date}) voor de haltes in {A.cc}.'
    json.dump(out, open(tt_p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(rid, 'lijnen', len(lines), 'ritten', n_trips, 'gekoppelde stations', len(m), '/', len(sts), file=sys.stderr)


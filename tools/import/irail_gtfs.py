#!/usr/bin/env python3
"""10.0: Belgische dienstregeling uit de iRail-API (https://api.irail.be, open data van NMBS/SNCB via iRail) als GTFS-bestand,
zodat tools/import/gtfs_import.py ze op dezelfde manier op de routes legt als de Duitse en Nederlandse feeds.

Werkwijze: voor elk station van elke route met Belgische stations het vertrekbord (liveboard) van één dienstdag ophalen
(blokken van 50 vertrekken tot na middernacht), alle ritten (vehicle) verzamelen en per rit de volledige haltelijst met de
geplande tijden opvragen (tijd - vertraging). Antwoorden worden in een cachemap bewaard (herhaalbaar, geen dubbele verzoeken).
Beleefd: hoogstens ~3 verzoeken per seconde, eigen User-Agent zonder persoonsgegevens.
Gebruik: python3 tools/import/irail_gtfs.py <uit.zip> --date 20270113 --cache <map> [--routes a,b]
Daarna:  python3 tools/import/gtfs_import.py <uit.zip> --cc BE --date 20270113 --tag irail --name "iRail (NMBS/SNCB open data)" \\
           --url https://api.irail.be/ --license "open data (iRail)"
"""
import argparse, csv, io, json, math, os, sys, time, urllib.parse, urllib.request, zipfile, hashlib, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--date', required=True); ap.add_argument('--cache', required=True); ap.add_argument('--routes', default='')
A = ap.parse_args(); os.makedirs(A.cache, exist_ok=True)
D = datetime.date(int(A.date[:4]), int(A.date[4:6]), int(A.date[6:])); DDMMYY = D.strftime('%d%m%y')
UA = 'RailWorld-Europe-dataimport/10.0'; last = [0.0]

def get(path, **q):
    q.update(format='json', lang='nl'); url = 'https://api.irail.be/v1/' + path + '/?' + urllib.parse.urlencode(q)
    key = os.path.join(A.cache, hashlib.sha1(url.encode()).hexdigest() + '.json')
    if os.path.exists(key): return json.load(open(key))
    for i in range(6):
        dt = time.time() - last[0]
        if dt < 0.35: time.sleep(0.35 - dt)
        last[0] = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'}), timeout=40) as r: d = json.load(r)
            json.dump(d, open(key, 'w')); return d
        except urllib.error.HTTPError as e:
            if e.code == 404: json.dump({'error': 404}, open(key, 'w')); return {'error': 404}
            time.sleep(2 + 3 * i)
        except Exception: time.sleep(2 + 3 * i)
    return {'error': 'fail'}

def hav(a, b, c, d):
    R = 6371000; p1, p2 = math.radians(a), math.radians(c); dp = p2 - p1; dl = math.radians(d - b)
    return 2 * R * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))

stations = get('stations')['station']; print('iRail-stations', len(stations), file=sys.stderr)
idx = json.load(open(os.path.join(ROOT, 'data/routes/index.json')))['routes']; want = set(A.routes.split(',')) if A.routes else None
targets = {}
for r in idx:
    if want and r['id'] not in want: continue
    d = json.load(open(os.path.join(ROOT, 'data/routes', r['id'] + '.json')))
    for st in d['stations']:
        if st.get('cc') != 'BE' or 'lat' not in st: continue
        best = min(((hav(st['lat'], st['lon'], float(s['locationY']), float(s['locationX'])), s) for s in stations), key=lambda x: x[0])
        if best[0] < 400: targets[best[1]['id']] = best[1]
print('stations op de routes', len(targets), file=sys.stderr)

midnight = int(time.mktime(datetime.datetime(D.year, D.month, D.day, 0, 0).timetuple()))  # lokale tijd van de container
def localsec(ts):  # epoch -> seconden na middernacht (Europe/Brussels), onafhankelijk van de tijdzone van de container
    import zoneinfo
    z = zoneinfo.ZoneInfo('Europe/Brussels'); t = datetime.datetime.fromtimestamp(int(ts), z); base = datetime.datetime(D.year, D.month, D.day, tzinfo=z)
    return int((t - base).total_seconds())

vehicles = set()
for k, (sid, s) in enumerate(targets.items()):
    hhmm = '0300'
    for _ in range(14):
        d = get('liveboard', id=sid, date=DDMMYY, time=hhmm, arrdep='departure')
        deps = (d.get('departures') or {}).get('departure') or []
        if not deps: break
        for x in deps: vehicles.add(x['vehicle'])
        ls = localsec(deps[-1]['time'])
        if ls >= 24 * 3600 or len(deps) < 50: break
        hhmm = '%02d%02d' % ((ls + 60) // 3600, ((ls + 60) % 3600) // 60)
    if k % 20 == 0: print('vertrekborden', k + 1, '/', len(targets), 'ritten', len(vehicles), file=sys.stderr)
print('ritten', len(vehicles), file=sys.stderr)

stops = {}; trips = []; st_rows = []; routes = {}
for k, v in enumerate(sorted(vehicles)):
    d = get('vehicle', id=v, date=DDMMYY)
    sl = (d.get('stops') or {}).get('stop') or []
    if len(sl) < 2: continue
    vi = d.get('vehicleinfo') or {}; typ = vi.get('type') or ''; short = vi.get('shortname') or v.split('.')[-1]
    rid = 'R_' + typ; routes[rid] = typ
    tid = v.replace('BE.NMBS.', ''); trips.append({'route_id': rid, 'service_id': 'S', 'trip_id': tid, 'trip_short_name': short, 'trip_headsign': sl[-1]['station']})
    for i, s in enumerate(sl):
        si = s['stationinfo']; stops[si['id']] = si
        arr = localsec(int(s.get('scheduledArrivalTime') or s['time'])) if i > 0 else None
        dep = localsec(int(s.get('scheduledDepartureTime') or s['time'])) if i < len(sl) - 1 else None
        a = arr if arr is not None else dep; b = dep if dep is not None else arr
        fmt = lambda x: '%02d:%02d:%02d' % (x // 3600, (x % 3600) // 60, x % 60)
        st_rows.append({'trip_id': tid, 'arrival_time': fmt(a), 'departure_time': fmt(b), 'stop_id': si['id'], 'stop_sequence': i + 1})
    if k % 100 == 0: print('ritdetails', k + 1, '/', len(vehicles), file=sys.stderr)

def csvtxt(rows, cols):
    b = io.StringIO(); w = csv.DictWriter(b, fieldnames=cols); w.writeheader(); [w.writerow({c: r.get(c, '') for c in cols}) for r in rows]; return b.getvalue()
with zipfile.ZipFile(A.out, 'w', zipfile.ZIP_DEFLATED) as Z:
    Z.writestr('agency.txt', csvtxt([{'agency_id': 'NMBS', 'agency_name': 'NMBS/SNCB (via iRail)', 'agency_url': 'https://irail.be', 'agency_timezone': 'Europe/Brussels'}], ['agency_id', 'agency_name', 'agency_url', 'agency_timezone']))
    Z.writestr('routes.txt', csvtxt([{'route_id': r, 'agency_id': 'NMBS', 'route_short_name': t, 'route_long_name': t, 'route_type': 3 if t == 'BUS' else 2} for r, t in routes.items()], ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type']))
    Z.writestr('trips.txt', csvtxt(trips, ['route_id', 'service_id', 'trip_id', 'trip_short_name', 'trip_headsign']))
    Z.writestr('stops.txt', csvtxt([{'stop_id': i, 'stop_name': s['standardname'], 'stop_lat': s['locationY'], 'stop_lon': s['locationX']} for i, s in stops.items()], ['stop_id', 'stop_name', 'stop_lat', 'stop_lon']))
    Z.writestr('stop_times.txt', csvtxt(st_rows, ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence']))
    Z.writestr('calendar_dates.txt', csvtxt([{'service_id': 'S', 'date': A.date, 'exception_type': 1}], ['service_id', 'date', 'exception_type']))
    Z.writestr('feed_info.txt', csvtxt([{'feed_publisher_name': 'iRail (open data NMBS/SNCB), omgezet door RailWorld tools/import/irail_gtfs.py', 'feed_publisher_url': 'https://api.irail.be', 'feed_lang': 'nl', 'feed_version': A.date}], ['feed_publisher_name', 'feed_publisher_url', 'feed_lang', 'feed_version']))
print('GTFS geschreven', A.out, 'ritten', len(trips), 'haltes', len(stops), file=sys.stderr)

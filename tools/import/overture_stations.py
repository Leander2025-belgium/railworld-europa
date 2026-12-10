#!/usr/bin/env python3
"""Stap 2: stations en haltes (OSM railway=station/halt via Overture 'base/infrastructure', ODbL)
en landsgrenzen (Overture 'divisions/division_area').
Gebruik: python3 overture_stations.py --bbox -5.5,41.3,17.3,58.0 --out raw_stations.ndjson --borders borders.json
"""
import argparse, json, re, sys, time, threading, struct
from concurrent.futures import ThreadPoolExecutor
import requests, fsspec, pyarrow.parquet as pq, pyarrow.compute as pc
B = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
import os
COUNTRIES = os.environ.get('RW_COUNTRIES', 'DE,BE,NL,LU,DK,FR,CH,AT').split(',')  # 9.0: configureerbaar (RW_COUNTRIES=GB,IT,...)

def keys_for(rel, theme, typ):
    r = requests.get(B + f'?list-type=2&prefix=release/{rel}/theme={theme}/type={typ}/', timeout=30).text
    return re.findall(r'<Key>([^<]*\.parquet)', r)

def wkb(b):
    def rd(o):
        e = '<' if b[o] == 1 else '>'; t = struct.unpack(e + 'I', b[o+1:o+5])[0] & 0xff; o += 5
        if t == 1: x, y = struct.unpack(e + 'dd', b[o:o+16]); return ('P', [x, y]), o + 16
        if t == 2:
            n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; p = struct.unpack(e + 'd' * 2 * n, b[o:o+16*n]); return ('L', [[p[i], p[i+1]] for i in range(0, 2*n, 2)]), o + 16*n
        if t == 3:
            nr = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; rings = []
            for _ in range(nr):
                n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; p = struct.unpack(e + 'd' * 2 * n, b[o:o+16*n]); o += 16*n; rings.append([[p[i], p[i+1]] for i in range(0, 2*n, 2)])
            return ('A', rings), o
        if t in (4, 5, 6):
            n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; parts = []
            for _ in range(n): g, o = rd(o); parts.append(g)
            return ('M', parts), o
        return (None, None), o
    return rd(0)[0]

def centroid(g):
    k, v = g
    if k == 'P': return v
    pts = []
    def walk(g):
        k, v = g
        if k == 'P': pts.append(v)
        elif k == 'L': pts.extend(v)
        elif k == 'A': pts.extend(v[0])
        elif k == 'M': [walk(x) for x in v]
    walk(g); return [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)] if pts else None

def simplify(pts, tol):
    if len(pts) < 3: return pts
    import math
    keep = [0, len(pts) - 1]; stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = pts[a]; bx, by = pts[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy); best, bi = 0, -1
        for i in range(a + 1, b):
            d = abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L if L > 1e-9 else math.hypot(pts[i][0] - ax, pts[i][1] - ay)
            if d > best: best, bi = d, i
        if best > tol: keep.append(bi); stack += [(a, bi), (bi, b)]
    return [[round(pts[i][0], 4), round(pts[i][1], 4)] for i in sorted(keep)]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--bbox', default='-5.5,41.3,17.3,58.0'); ap.add_argument('--out', required=True); ap.add_argument('--borders'); ap.add_argument('--release', default='2026-11-18.0'); ap.add_argument('--skip-stations', action='store_true'); a = ap.parse_args()
    W = list(map(float, a.bbox.split(','))); fs = fsspec.filesystem('https'); out = None if a.skip_stations else open(a.out, 'w'); lock = threading.Lock(); cnt = [0]
    def rgs(f):
        m = f.metadata; res = []
        for i in range(m.num_row_groups):
            rg = m.row_group(i); st = {}
            for j in range(rg.num_columns):
                c = rg.column(j)
                if c.path_in_schema.startswith('bbox.') and c.statistics: st[c.path_in_schema] = (c.statistics.min, c.statistics.max)
            if len(st) == 4 and not (st['bbox.xmax'][1] < W[0] or st['bbox.xmin'][0] > W[2] or st['bbox.ymax'][1] < W[1] or st['bbox.ymin'][0] > W[3]): res.append(i)
        return res
    def work(k):
        for att in range(4):
            try:
                f = pq.ParquetFile(fs.open(B + k, block_size=1 << 20))
                for i in rgs(f):
                    t = f.read_row_group(i, columns=['subtype', 'class'])
                    msk = pc.and_(pc.equal(t['subtype'], 'transit'), pc.is_in(t['class'], value_set=__import__('pyarrow').array(['railway_station', 'railway_halt'])))
                    if not pc.any(msk).as_py(): continue
                    t = f.read_row_group(i, columns=['id', 'subtype', 'class', 'names', 'geometry', 'source_tags', 'wikidata', 'bbox']).filter(msk)
                    rows = []
                    for r in t.to_pylist():
                        c = centroid(wkb(r['geometry']))
                        if not c or not (W[0] <= c[0] <= W[2] and W[1] <= c[1] <= W[3]): continue
                        tags = dict(r['source_tags'] or [])
                        rows.append(json.dumps({'id': r['id'], 'k': r['class'], 'n': (r['names'] or {}).get('primary'), 'lon': round(c[0], 6), 'lat': round(c[1], 6), 'wd': r['wikidata'],
                            't': {k2: v for k2, v in tags.items() if k2 in ('railway', 'public_transport', 'train', 'uic_ref', 'railway:ref', 'operator', 'network', 'usage', 'station', 'subway', 'light_rail', 'tram')}}, ensure_ascii=False, separators=(',', ':')))
                    with lock: out.write('\n'.join(rows) + ('\n' if rows else '')); cnt[0] += len(rows)
                return
            except Exception as e:
                print('retry', att, e, file=sys.stderr); time.sleep(2 + att * 2)
        print('MISLUKT', k, file=sys.stderr)
    if not a.skip_stations:
        keys = keys_for(a.release, 'base', 'infrastructure')
        with ThreadPoolExecutor(12) as ex: list(ex.map(work, keys))
        out.close(); print('stations', cnt[0], file=sys.stderr)
    if a.borders:
        res = {}
        for k in keys_for(a.release, 'divisions', 'division_area'):
            f = pq.ParquetFile(fs.open(B + k, block_size=1 << 20))
            for i in range(f.metadata.num_row_groups):  # grenzen: rijgroep-bbox-statistieken zijn hier onbetrouwbaar
                t = f.read_row_group(i, columns=['subtype', 'country', 'class'])
                msk = pc.and_(pc.equal(t['subtype'], 'country'), pc.is_in(t['country'], value_set=__import__('pyarrow').array(COUNTRIES)))
                if not pc.any(msk).as_py(): continue
                t = f.read_row_group(i, columns=['country', 'class', 'geometry', 'names']).filter(msk)
                for r in t.to_pylist():
                    if r['class'] != 'land': continue
                    g = wkb(r['geometry']); polys = g[1] if g[0] == 'M' else [g]
                    rings = [simplify(p[1][0], 0.004) for p in polys if p[0] == 'A' and len(p[1][0]) > 8]
                    res.setdefault(r['country'], []).extend([x for x in rings if len(x) > 3])
        json.dump(res, open(a.borders, 'w'), separators=(',', ':')); print('grenzen', {k: len(v) for k, v in res.items()}, file=sys.stderr)

if __name__ == '__main__': main()

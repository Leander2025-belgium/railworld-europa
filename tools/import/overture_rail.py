#!/usr/bin/env python3
"""Stap 1 van de geografische importpipeline.
Leest Overture Maps 'transportation/segment' (afgeleid van OpenStreetMap, ODbL) rechtstreeks uit de publieke
S3-bucket met HTTP-range-requests, selecteert alleen rijgroepen die het opgegeven gebied raken en bewaart
uitsluitend spoorsegmenten. Uitvoer: NDJSON met één segment per regel.

Gebruik:  python3 overture_rail.py --bbox -5.5,41.3,17.3,58.0 --out raw_rail.ndjson [--release 2026-11-18.0]
Vereist:  pip install pyarrow fsspec aiohttp requests
"""
import argparse, json, re, sys, time, threading
from concurrent.futures import ThreadPoolExecutor
import requests, fsspec, pyarrow.parquet as pq, pyarrow.compute as pc

B = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
KEEP = {'standard_gauge', 'narrow_gauge', 'funicular', 'light_rail', 'unknown'}
COLS = ['id', 'names', 'subtype', 'class', 'rail_flags', 'connectors', 'level_rules', 'geometry', 'bbox']

def latest_release():
    r = requests.get(B + '?list-type=2&prefix=release/&delimiter=/', timeout=30).text
    return sorted(re.findall(r'<Prefix>release/([^<]+)/', r))[-1]

def list_keys(rel):
    keys, tok = [], None
    while True:
        u = B + f'?list-type=2&prefix=release/{rel}/theme=transportation/type=segment/' + (f'&continuation-token={requests.utils.quote(tok)}' if tok else '')
        r = requests.get(u, timeout=30).text; keys += re.findall(r'<Key>([^<]*\.parquet)', r)
        m = re.search(r'<NextContinuationToken>([^<]*)', r)
        if not m: return keys
        tok = m.group(1)

def wkb_line(b):  # minimale WKB-lezer voor (Multi)LineString
    import struct
    def rd(o):
        le = b[o] == 1; e = '<' if le else '>'; t = struct.unpack(e + 'I', b[o+1:o+5])[0] & 0xff; o += 5
        if t == 2:
            n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4
            pts = struct.unpack(e + 'd' * (2 * n), b[o:o + 16 * n]); o += 16 * n
            return [[round(pts[i], 6), round(pts[i+1], 6)] for i in range(0, 2 * n, 2)], o
        if t == 5:
            n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; out = []
            for _ in range(n): l, o = rd(o); out += l
            return out, o
        return [], o
    return rd(0)[0]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--bbox', default='-5.5,41.3,17.3,58.0'); ap.add_argument('--out', required=True)
    ap.add_argument('--release'); ap.add_argument('--threads', type=int, default=12); a = ap.parse_args()
    W = list(map(float, a.bbox.split(','))); rel = a.release or latest_release(); keys = list_keys(rel)
    print(f'release {rel}: {len(keys)} bestanden', file=sys.stderr)
    fs = fsspec.filesystem('https'); lock = threading.Lock(); out = open(a.out, 'w'); stats = {'rg': 0, 'seg': 0, 'bytes': 0}
    def inside(st):
        return not (st['bbox.xmax'][1] < W[0] or st['bbox.xmin'][0] > W[2] or st['bbox.ymax'][1] < W[1] or st['bbox.ymin'][0] > W[3])
    def work(k):
        for attempt in range(4):
            try:
                f = pq.ParquetFile(fs.open(B + k, block_size=1 << 20)); m = f.metadata
                rgs = []
                for i in range(m.num_row_groups):
                    rg = m.row_group(i); st = {}
                    for j in range(rg.num_columns):
                        c = rg.column(j)
                        if c.path_in_schema.startswith('bbox.') and c.statistics: st[c.path_in_schema] = (c.statistics.min, c.statistics.max)
                    if len(st) == 4 and inside(st): rgs.append(i)
                for i in rgs:
                    sub = f.read_row_group(i, columns=['subtype'])['subtype']
                    if not pc.any(pc.equal(sub, 'rail')).as_py(): continue
                    t = f.read_row_group(i, columns=COLS); t = t.filter(pc.equal(t['subtype'], 'rail'))
                    lines = []
                    for r in t.to_pylist():
                        bb = r['bbox']
                        if bb['xmax'] < W[0] or bb['xmin'] > W[2] or bb['ymax'] < W[1] or bb['ymin'] > W[3]: continue
                        if r['class'] not in KEEP: continue
                        fl = set()
                        for x in (r['rail_flags'] or []): fl.update(x.get('values') or [])
                        if fl & {'is_abandoned', 'is_disused'}: continue
                        fb = [[sorted(x.get('values') or []), x.get('between')] for x in (r['rail_flags'] or [])]
                        lines.append(json.dumps({'id': r['id'], 'c': r['class'], 'n': (r['names'] or {}).get('primary'), 'f': sorted(fl), 'fb': fb,
                            'lv': [[x.get('value'), x.get('between')] for x in (r['level_rules'] or [])],
                            'cn': [[x['connector_id'], round(x['at'], 5)] for x in (r['connectors'] or [])], 'g': wkb_line(r['geometry'])}, separators=(',', ':')))
                    with lock:
                        out.write('\n'.join(lines) + ('\n' if lines else '')); stats['rg'] += 1; stats['seg'] += len(lines)
                return
            except Exception as e:
                print(f'retry {attempt+1} {k[-30:]}: {e}', file=sys.stderr); time.sleep(2 * (attempt + 1))
        print('MISLUKT ' + k, file=sys.stderr)
    t0 = time.time()
    with ThreadPoolExecutor(a.threads) as ex:
        for n, _ in enumerate(ex.map(work, keys)):
            print(f'{n+1}/{len(keys)} bestanden, {stats["seg"]} segmenten, {time.time()-t0:.0f}s', file=sys.stderr)
    out.close()

if __name__ == '__main__': main()

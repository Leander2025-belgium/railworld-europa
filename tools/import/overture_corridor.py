#!/usr/bin/env python3
"""Importeert echte omgevingsdata (OSM via Overture Maps, ODbL) in een corridor rond elke speelbare route:
gebouwen (contour, hoogte, verdiepingen, dakvorm, klasse), landgebruik, landbedekking, water en wegen.
Alleen rijgroepen waarvan de bbox-statistiek de route raakt worden via HTTP-range-requests gelezen.

Gebruik:  python3 tools/import/overture_corridor.py --routes oostende-brussel,brussel-koeln [--themes buildings,land_use,water,roads,land_cover]
Uitvoer:  data/world/corridor/<route>.json   (lon/lat x 1e6 als gehele getallen, delta-gecodeerd)
"""
import argparse, json, os, re, struct, sys, threading, time, math
from concurrent.futures import ThreadPoolExecutor
import requests, fsspec, pyarrow.parquet as pq

B = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
REL = '2026-11-18.0'
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
THEMES = {
  'buildings': ('theme=buildings/type=building', ['id', 'subtype', 'class', 'height', 'num_floors', 'roof_shape', 'roof_material', 'facade_material', 'names', 'geometry', 'bbox'], 1.3),
  'land_use': ('theme=base/type=land_use', ['subtype', 'class', 'geometry', 'bbox'], 2.5),
  'land_cover': ('theme=base/type=land_cover', ['subtype', 'geometry', 'bbox'], 2.5),
  'water': ('theme=base/type=water', ['subtype', 'class', 'names', 'geometry', 'bbox'], 3.0),
  'roads': ('theme=transportation/type=segment', ['subtype', 'class', 'road_flags', 'geometry', 'bbox'], 1.5),
}

def keys(prefix):
  out, tok = [], None
  while True:
    u = B + f'?list-type=2&prefix=release/{REL}/{prefix}/' + (f'&continuation-token={requests.utils.quote(tok)}' if tok else '')
    r = requests.get(u, timeout=60).text; out += re.findall(r'<Key>([^<]*\.parquet)', r)
    m = re.search(r'<NextContinuationToken>([^<]*)', r)
    if not m: return out
    tok = m.group(1)

def wkb(b):
  """(Multi)Polygon/(Multi)LineString → lijst van ringen/lijnen [[lon,lat],...]"""
  def rd(o):
    e = '<' if b[o] == 1 else '>'; t = struct.unpack(e + 'I', b[o+1:o+5])[0] & 0xff; o += 5
    if t == 2:
      n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; p = struct.unpack(e + 'd' * 2 * n, b[o:o+16*n]); o += 16 * n
      return [[(p[i], p[i+1]) for i in range(0, 2*n, 2)]], o
    if t == 3:
      nr = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; rings = []
      for _ in range(nr):
        n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; p = struct.unpack(e + 'd' * 2 * n, b[o:o+16*n]); o += 16 * n
        rings.append([(p[i], p[i+1]) for i in range(0, 2*n, 2)])
      return [rings[0]] if rings else [], o   # alleen buitenring (gaten genegeerd)
    if t in (5, 6):
      n = struct.unpack(e + 'I', b[o:o+4])[0]; o += 4; out = []
      for _ in range(n): r, o = rd(o); out += r
      return out, o
    return [], o
  return rd(0)[0]

def simplify(pts, tol):
  if len(pts) < 4: return pts
  a, b = pts[0], pts[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy); bi, bd = 0, -1
  for i in range(1, len(pts)-1):
    p = pts[i]; d = abs(dy*(p[0]-a[0]) - dx*(p[1]-a[1])) / L if L > 1e-12 else math.hypot(p[0]-a[0], p[1]-a[1])
    if d > bd: bd, bi = d, i
  if bd <= tol: return [a, b]
  return simplify(pts[:bi+1], tol)[:-1] + simplify(pts[bi:], tol)

def enc(pts):
  out, px, py = [], 0, 0
  for x, y in pts:
    X, Y = round(x * 1e6), round(y * 1e6); out += [X - px, Y - py]; px, py = X, Y
  return out

class Corridor:
  def __init__(self, route, km):
    pts = []
    byid = {s['id']: s for s in route['stations']}
    for w in route['waypoints']:
      w = byid.get(w['station'], w) if 'station' in w else w
      if 'lon' in w: pts.append((w['lon'], w['lat']))
    self.cells = set(); c = 0.005; lat0 = pts[0][1]; rx = km / (111.32 * math.cos(math.radians(lat0))); ry = km / 110.54
    for i in range(0, len(pts), 3):
      x, y = pts[i]
      for gx in range(math.floor((x - rx) / c), math.floor((x + rx) / c) + 1):
        for gy in range(math.floor((y - ry) / c), math.floor((y + ry) / c) + 1):
          cx, cy = (gx + .5) * c, (gy + .5) * c
          if ((cx - x) / rx) ** 2 + ((cy - y) / ry) ** 2 <= 1.15: self.cells.add((gx, gy))
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; self.bb = (min(xs) - rx, min(ys) - ry, max(xs) + rx, max(ys) + ry); self.c = c
  def has(self, x, y): return (math.floor(x / self.c), math.floor(y / self.c)) in self.cells

def run(theme, cors, threads):
  prefix, cols, _ = THEMES[theme]; ks = keys(prefix); fs = fsspec.filesystem('https'); res = {r: [] for r in cors}; lock = threading.Lock(); st = {'rg': 0, 'n': 0}
  BB = (min(c.bb[0] for c in cors.values()), min(c.bb[1] for c in cors.values()), max(c.bb[2] for c in cors.values()), max(c.bb[3] for c in cors.values()))
  def hit(s, bb): return not (s['bbox.xmax'][1] < bb[0] or s['bbox.xmin'][0] > bb[2] or s['bbox.ymax'][1] < bb[1] or s['bbox.ymin'][0] > bb[3])
  def work(k):
    for attempt in range(4):
      try:
        f = pq.ParquetFile(fs.open(B + k, block_size=1 << 20)); m = f.metadata; todo = []
        for i in range(m.num_row_groups):
          rg = m.row_group(i); s = {}
          for j in range(rg.num_columns):
            cc = rg.column(j)
            if cc.path_in_schema.startswith('bbox.') and cc.statistics and cc.statistics.has_min_max: s[cc.path_in_schema] = (cc.statistics.min, cc.statistics.max)
          if len(s) == 4 and hit(s, BB): todo.append((i, [r for r, c in cors.items() if hit(s, c.bb)]))
        for i, rids in todo:
          if not rids: continue
          t = f.read_row_group(i, columns=cols).to_pylist(); local = {r: [] for r in rids}
          for row in t:
            if theme == 'roads' and row['subtype'] != 'road': continue
            bb = row['bbox']; cx, cy = (bb['xmin'] + bb['xmax']) / 2, (bb['ymin'] + bb['ymax']) / 2
            for r in rids:
              if not cors[r].has(cx, cy): continue
              geo = wkb(row['geometry']); tol = 0.000004 if theme == 'buildings' else 0.00002
              g = [enc(simplify(list(p), tol)) for p in geo if len(p) >= 2]
              if not g: continue
              if theme == 'buildings':
                rec = [g[0], row.get('height'), row.get('num_floors'), row.get('class') or row.get('subtype'), row.get('roof_shape'), row.get('facade_material'), row.get('roof_material')]
              elif theme == 'roads':
                fl = set();
                for x in (row.get('road_flags') or []): fl.update(x.get('values') or [])
                rec = [g, row.get('class'), 'is_bridge' in fl, 'is_tunnel' in fl]
              elif theme == 'land_cover': rec = [g, row.get('subtype')]
              else: rec = [g, row.get('subtype'), row.get('class'), ((row.get('names') or {}).get('primary') if theme == 'water' else None)]
              local[r].append(rec)
          with lock:
            for r in rids: res[r] += local[r]
            st['rg'] += 1; st['n'] += sum(len(v) for v in local.values())
        return
      except Exception as e:
        if attempt == 3: print('MISLUKT', k, e, file=sys.stderr)
        time.sleep(2 * (attempt + 1))
  t0 = time.time()
  with ThreadPoolExecutor(threads) as ex: list(ex.map(work, ks))
  print(f'{theme}: {st["rg"]} rijgroepen, {st["n"]} objecten, {time.time()-t0:.0f} s', file=sys.stderr); return res

def main():
  ap = argparse.ArgumentParser(); ap.add_argument('--routes', required=True); ap.add_argument('--themes', default='buildings,land_use,water,roads,land_cover'); ap.add_argument('--threads', type=int, default=16); a = ap.parse_args()
  ids = a.routes.split(','); routes = {r: json.load(open(os.path.join(ROOT, 'data/routes', r + '.json'))) for r in ids}
  od = os.path.join(ROOT, 'data/world/corridor'); os.makedirs(od, exist_ok=True)
  out = {}
  for r in ids:
    p = os.path.join(od, r + '.json'); out[r] = json.load(open(p)) if os.path.exists(p) else {'route': r, 'source': f'OSM-bijdragers via Overture Maps {REL} (ODbL)', 'q': 1e-6}
  for th in a.themes.split(','):
    cors = {r: Corridor(routes[r], THEMES[th][2]) for r in ids}; res = run(th, cors, a.threads)
    for r in ids: out[r][th] = res[r]
  for r in ids:
    json.dump(out[r], open(os.path.join(od, r + '.json'), 'w'), separators=(',', ':'))
    print(r, {k: len(v) for k, v in out[r].items() if isinstance(v, list)}, round(os.path.getsize(os.path.join(od, r + '.json')) / 2**20, 1), 'MB', file=sys.stderr)
main()

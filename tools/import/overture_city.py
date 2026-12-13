#!/usr/bin/env python3
"""9.3 Showcase-steden: volledige stadsdata uit Overture Maps (OSM-bijdragers e.a., ODbL / CDLA per thema) voor een bbox.

Thema's:
  buildings      gebouwen (contour, hoogte, verdiepingen, dak, gevelkleur/-materiaal, naam, klasse)
  segments       wegen (klasse, naam, eenrichting, brug/tunnel), spoor en tram (subtype rail), voet- en fietspaden
  infrastructure haltes, straatverlichting, banken, fietsenstallingen, verkeerslichten, zebrapaden, ...
  water          water en zee (is_salt)
  land           land/zand/strand (kustlijn) — geclipt op de bbox
  land_use       parken, pleinen, havens, ...
  places         POI's (categorie, naam, merk) — namen worden in het spel NIET als merk gebruikt (zie LICENSES.md)

Gebruik: python3 tools/import/overture_city.py --city oostende [--themes ...]
Uitvoer: data/world/city/<stad>.json  (lon/lat × 1e6 gehele getallen, delta-gecodeerd per lijn/ring)
"""
import argparse, json, os, re, struct, sys, threading, time, math
from concurrent.futures import ThreadPoolExecutor
import requests, fsspec, pyarrow.parquet as pq
from shapely.geometry import Polygon, LineString, box
from shapely import wkb as swkb

B = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
REL = '2026-11-18.0'
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
CITIES = {  # bbox: lon0, lat0, lon1, lat1 (stadskern + station + kust/haven waar van toepassing)
  'oostende': (2.875, 51.195, 2.960, 51.245),
  'brugge': (3.195, 51.190, 3.250, 51.225),
  'gent': (3.690, 51.025, 3.745, 51.065),
  'brussel': (4.330, 50.825, 4.395, 50.870),
  'antwerpen': (4.385, 51.200, 4.435, 51.235),
  'luik': (5.555, 50.615, 5.600, 50.655),
}
LICENSE = {'buildings': 'ODbL (OSM) / CDLA-Permissive-2.0 (overige bronnen)', 'segments': 'ODbL', 'infrastructure': 'ODbL', 'water': 'ODbL', 'land': 'ODbL', 'land_use': 'ODbL', 'places': 'CDLA-Permissive-2.0 (Meta/Microsoft) / ODbL'}
THEMES = {
  'buildings': ('theme=buildings/type=building', ['id', 'subtype', 'class', 'height', 'min_height', 'num_floors', 'roof_shape', 'roof_height', 'roof_direction', 'roof_color', 'roof_material', 'facade_color', 'facade_material', 'names', 'is_underground', 'geometry', 'bbox']),
  'segments': ('theme=transportation/type=segment', ['id', 'subtype', 'class', 'subclass', 'names', 'road_flags', 'access_restrictions', 'connectors', 'geometry', 'bbox']),
  'infrastructure': ('theme=base/type=infrastructure', ['subtype', 'class', 'names', 'geometry', 'bbox']),
  'water': ('theme=base/type=water', ['subtype', 'class', 'names', 'is_salt', 'geometry', 'bbox']),
  'land': ('theme=base/type=land', ['subtype', 'class', 'geometry', 'bbox']),
  'land_use': ('theme=base/type=land_use', ['subtype', 'class', 'names', 'geometry', 'bbox']),
  'places': ('theme=places/type=place', ['names', 'categories', 'basic_category', 'taxonomy', 'operating_status', 'confidence', 'brand', 'geometry', 'bbox']),
}

def keys(prefix):
  out, tok = [], None
  while True:
    u = B + f'?list-type=2&prefix=release/{REL}/{prefix}/' + (f'&continuation-token={requests.utils.quote(tok)}' if tok else '')
    r = requests.get(u, timeout=60).text; out += re.findall(r'<Key>([^<]*\.parquet)', r)
    m = re.search(r'<NextContinuationToken>([^<]*)', r)
    if not m: return out
    tok = m.group(1)

def enc(coords):
  out, px, py = [], 0, 0
  for x, y in coords:
    X, Y = round(x * 1e6), round(y * 1e6); out += [X - px, Y - py]; px, py = X, Y
  return out

def geoms(g, clip):
  """shapely-geometrie → lijst van ('P', [ringen]) of ('L', lijn) of ('T', punt), geclipt op de bbox"""
  if not g.intersects(clip): return []
  if g.geom_type in ('Polygon', 'MultiPolygon', 'LineString', 'MultiLineString') and not clip.contains(g): g = g.intersection(clip)
  out = []
  def add(x):
    if x.is_empty: return
    t = x.geom_type
    if t == 'Polygon':
      x = x.simplify(0.0000025, preserve_topology=True)
      if x.is_empty or x.geom_type != 'Polygon': return
      out.append(('P', [enc(list(x.exterior.coords))] + [enc(list(i.coords)) for i in x.interiors if len(i.coords) >= 4]))
    elif t == 'LineString': out.append(('L', enc(list(x.simplify(0.000002).coords))))
    elif t == 'Point': out.append(('T', enc([(x.x, x.y)])))
    elif hasattr(x, 'geoms'):
      for y in x.geoms: add(y)
  add(g); return out

def prim(names): return (names or {}).get('primary') if names else None

def record(theme, row, kind, geo):
  if theme == 'buildings':
    return {'g': geo, 'c': row.get('class') or row.get('subtype'), 'h': row.get('height'), 'mh': row.get('min_height'), 'f': row.get('num_floors'), 'rs': row.get('roof_shape'), 'rh': row.get('roof_height'), 'rc': row.get('roof_color'), 'rm': row.get('roof_material'), 'fc': row.get('facade_color'), 'fm': row.get('facade_material'), 'n': prim(row.get('names')), 'u': bool(row.get('is_underground'))}
  if theme == 'segments':
    fl = set()
    for x in (row.get('road_flags') or []): fl.update(x.get('values') or [])
    one = None
    for a in (row.get('access_restrictions') or []):
      if a.get('access_type') == 'denied' and (a.get('when') or {}).get('heading') in ('backward', 'forward'): one = (a['when'] or {}).get('heading')
    return {'g': geo, 't': row.get('subtype'), 'c': row.get('class'), 'sc': row.get('subclass'), 'n': prim(row.get('names')), 'b': 'is_bridge' in fl, 'tu': 'is_tunnel' in fl, 'one': one,
            'cn': [[c.get('connector_id'), round(c.get('at') or 0, 4)] for c in (row.get('connectors') or [])]}
  if theme == 'places':
    cat = row.get('categories') or {}; tx = row.get('taxonomy') or {}; br = row.get('brand') or {}
    return {'g': geo, 'cat': row.get('basic_category') or cat.get('primary') or tx.get('primary'), 'tax': (tx.get('hierarchy') or [])[:4], 'st': row.get('operating_status'), 'n': prim(row.get('names')), 'brand': prim(br.get('names')) if br else None, 'cf': round(row.get('confidence') or 0, 2)}
  return {'g': geo, 's': row.get('subtype'), 'c': row.get('class'), 'n': prim(row.get('names')), **({'salt': bool(row.get('is_salt'))} if theme == 'water' else {})}

def run(theme, bb, threads):
  prefix, cols = THEMES[theme]; ks = keys(prefix); fs = fsspec.filesystem('https'); res = []; lock = threading.Lock(); st = {'rg': 0}
  clip = box(*bb)
  def hit(s): return not (s['bbox.xmax'][1] < bb[0] or s['bbox.xmin'][0] > bb[2] or s['bbox.ymax'][1] < bb[1] or s['bbox.ymin'][0] > bb[3])
  def work(k):
    for attempt in range(4):
      try:
        f = pq.ParquetFile(fs.open(B + k, block_size=1 << 20)); m = f.metadata; names = set(f.schema_arrow.names); cc = [c for c in cols if c in names]
        todo = []
        for i in range(m.num_row_groups):
          rg = m.row_group(i); s = {}
          for j in range(rg.num_columns):
            c = rg.column(j)
            if c.path_in_schema.startswith('bbox.') and c.statistics and c.statistics.has_min_max: s[c.path_in_schema] = (c.statistics.min, c.statistics.max)
          if len(s) == 4 and hit(s): todo.append(i)
        local = []
        for i in todo:
          for row in f.read_row_group(i, columns=cc).to_pylist():
            b = row['bbox']
            if b['xmax'] < bb[0] or b['xmin'] > bb[2] or b['ymax'] < bb[1] or b['ymin'] > bb[3]: continue
            if theme == 'places' and ((row.get('confidence') or 0) < 0.6 or row.get('operating_status') in ('permanently_closed',)): continue
            g = swkb.loads(row['geometry'])
            for kind, geo in geoms(g, clip): local.append(record(theme, row, kind, geo) | {'k': kind})
        with lock: res.extend(local); st['rg'] += len(todo)
        return
      except Exception as e:
        if attempt == 3: print('MISLUKT', k, e, file=sys.stderr)
        time.sleep(2 * (attempt + 1))
  t0 = time.time()
  with ThreadPoolExecutor(threads) as ex: list(ex.map(work, ks))
  print(f'{theme}: {st["rg"]} rijgroepen, {len(res)} objecten, {time.time()-t0:.0f} s', file=sys.stderr); return res

def main():
  ap = argparse.ArgumentParser(); ap.add_argument('--city', required=True); ap.add_argument('--themes', default=','.join(THEMES)); ap.add_argument('--threads', type=int, default=16); a = ap.parse_args()
  bb = CITIES[a.city]; od = os.path.join(ROOT, 'data/world/city'); os.makedirs(od, exist_ok=True); p = os.path.join(od, a.city + '.json')
  out = json.load(open(p)) if os.path.exists(p) else {}
  out.update({'city': a.city, 'bbox': bb, 'release': REL, 'source': f'Overture Maps Foundation {REL}: OpenStreetMap-bijdragers en andere bronnen', 'licenses': LICENSE, 'q': 1e-6})
  for th in a.themes.split(','): out[th] = run(th, bb, a.threads)
  json.dump(out, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
  print(a.city, {k: len(v) for k, v in out.items() if isinstance(v, list)}, round(os.path.getsize(p) / 2**20, 1), 'MB', file=sys.stderr)
main()

#!/usr/bin/env python3
"""Stap 3: bouwt uit de ruwe Overture/OSM-segmenten een routeerbare spoorweggraaf voor de 8 landen.
- knooppunten = OSM/Overture-connectors; segmenten worden op connectors gesplitst en ketens via graad-2 knopen samengevoegd
- korte doodlopende stukken (zijsporen, stootjukken) worden gesnoeid; doorgaande lijnen blijven
- bruggen/tunnels blijven als intervallen per keten bewaard; stations worden op de dichtstbijzijnde keten gesnapt
Uitvoer (in --out): network/<LAND>.json (gedetailleerd, delta-gecodeerd 1e-5°), overview.json (vereenvoudigd), borders.json, stations.json, stats.json
"""
import json, math, sys, os, argparse, collections

def ll_dist(a, b):
    return math.hypot((b[0] - a[0]) * 111320 * math.cos(math.radians((a[1] + b[1]) / 2)), (b[1] - a[1]) * 110540)

def plen(g): return sum(ll_dist(g[i], g[i + 1]) for i in range(len(g) - 1))

def dp(pts, tol_m):
    if len(pts) < 3: return list(range(len(pts)))
    lat0 = math.radians(pts[0][1]); kx = 111320 * math.cos(lat0); ky = 110540
    keep = {0, len(pts) - 1}; st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop(); ax, ay = pts[a][0] * kx, pts[a][1] * ky; bx, by = pts[b][0] * kx, pts[b][1] * ky; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy); best, bi = 0, -1
        for i in range(a + 1, b):
            px, py = pts[i][0] * kx, pts[i][1] * ky
            d = abs((px - ax) * dy - (py - ay) * dx) / L if L > 1e-6 else math.hypot(px - ax, py - ay)
            if d > best: best, bi = d, i
        if best > tol_m: keep.add(bi); st += [(a, bi), (bi, b)]
    return sorted(keep)

class Countries:
    def __init__(self, borders):
        self.polys = [(cc, r, (min(p[0] for p in r), min(p[1] for p in r), max(p[0] for p in r), max(p[1] for p in r))) for cc, rings in borders.items() for r in rings]
        self.cache = {}
    def at(self, lon, lat, exact=False):
        key = (round(lon * 50), round(lat * 50))  # cel ~1,4 km voor segmenten; stations exact
        if not exact and key in self.cache: return self.cache[key]
        x, y = (lon, lat) if exact else (key[0] / 50, key[1] / 50); res = None
        for cc, r, bb in self.polys:
            if not (bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3]): continue
            ins = False; j = len(r) - 1
            for i in range(len(r)):
                xi, yi = r[i]; xj, yj = r[j]
                if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi: ins = not ins
                j = i
            if ins: res = cc; break
        if res is None and not exact and y > 53.8:  # op zee in de Oostzee-straten (Storebælt, Lillebælt, Fehmarnsund): dichtstbijzijnd land; elders niet (zou buurlanden meetellen)
            for rr in range(1, 13):  # tot ~25 km (Storebælt, Fehmarn, Øresund)
                for dx in range(-rr, rr + 1):
                    for dy in (-rr, rr) if abs(dx) != rr else range(-rr, rr + 1):
                        res = self._pip(x + dx * 0.02, y + dy * 0.02)
                        if res: break
                    if res: break
                if res: break
        if not exact: self.cache[key] = res
        elif res is None: res = self.at(lon, lat)  # kustpunt: val terug op de cel
        return res
    def _pip(self, x, y):
        for cc, r, bb in self.polys:
            if not (bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3]): continue
            ins = False; j = len(r) - 1
            for i in range(len(r)):
                xi, yi = r[i]; xj, yj = r[j]
                if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi: ins = not ins
                j = i
            if ins: return cc
        return None

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--raw', required=True); ap.add_argument('--stations', required=True); ap.add_argument('--borders', required=True); ap.add_argument('--out', required=True); a = ap.parse_args()
    borders = json.load(open(a.borders)); C = Countries(borders)
    # 1. segmenten splitsen op connectors
    pieces = []  # (n0, n1, geom, cls, flags, name)
    for line in open(a.raw):
        r = json.loads(line); g = r['g']
        if len(g) < 2: continue
        cs = r['cn']
        if not cs or len(cs) < 2: continue
        if 'is_under_construction' in r['f']: continue
        cum = [0.0]
        for i in range(len(g) - 1): cum.append(cum[-1] + ll_dist(g[i], g[i + 1]))
        L = cum[-1] or 1e-9
        def cut(f0, f1):
            s0, s1 = f0 * L, f1 * L; out = []
            for i in range(len(g) - 1):
                if cum[i + 1] < s0 or cum[i] > s1: continue
                for s, p, q, c0, c1 in ((s0, g[i], g[i + 1], cum[i], cum[i + 1]),):
                    pass
                if not out:
                    t = (s0 - cum[i]) / ((cum[i + 1] - cum[i]) or 1e-9); t = min(max(t, 0), 1); out.append([g[i][0] + (g[i + 1][0] - g[i][0]) * t, g[i][1] + (g[i + 1][1] - g[i][1]) * t])
                if cum[i + 1] <= s1: out.append(g[i + 1])
                else:
                    t = (s1 - cum[i]) / ((cum[i + 1] - cum[i]) or 1e-9); out.append([g[i][0] + (g[i + 1][0] - g[i][0]) * t, g[i][1] + (g[i + 1][1] - g[i][1]) * t]); break
            return out
        lv = 0
        for v, btw in r['lv']:
            if btw is None and v: lv = v
        # brug/tunnel gelden per deelbereik ('between' als fracties van het segment); OSM 'layer' wordt bewust genegeerd
        tunR = [(b or [0, 1]) for v, b in r.get('fb', []) if 'is_tunnel' in v]; briR = [(b or [0, 1]) for v, b in r.get('fb', []) if 'is_bridge' in v]
        for k in range(len(cs) - 1):
            f0, f1 = cs[k][1], cs[k + 1][1]; sub = cut(f0, f1)
            if len(sub) < 2: continue
            rel = lambda R: [[max(0.0, (a - f0) / ((f1 - f0) or 1e-9)), min(1.0, (b - f0) / ((f1 - f0) or 1e-9))] for a, b in R if b > f0 and a < f1]
            tr, br = rel(tunR), rel(briR)
            pieces.append([cs[k][0], cs[k + 1][0], sub, r['c'], (1 if tr else 0) | (2 if br else 0) | (4 if 'is_passenger' in r['f'] else 0) | (8 if 'is_freight' in r['f'] else 0), r['n'], tr, br])
    print('stukken', len(pieces), file=sys.stderr)
    # 2. landfilter
    keep = []
    for p in pieces:
        c0 = C.at(*p[2][0]); c1 = C.at(*p[2][-1])
        if c0 or c1: p.append(c0 or c1); keep.append(p)  # p[8] = land
    pieces = keep; print('in 8 landen', len(pieces), file=sys.stderr)
    # 3. graaf + snoeien
    adj = collections.defaultdict(set)
    for i, p in enumerate(pieces): adj[p[0]].add(i); adj[p[1]].add(i)
    alive = [True] * len(pieces)
    for it in range(6):
        removed = 0
        for i, p in enumerate(pieces):
            if not alive[i]: continue
            # doodlopend kort stuk (op keten-niveau benaderd via herhaling)
            if (len(adj[p[0]]) == 1 or len(adj[p[1]]) == 1) and plen(p[2]) < 350:
                alive[i] = False; adj[p[0]].discard(i); adj[p[1]].discard(i); removed += 1
        print('snoei', it, removed, file=sys.stderr)
        if not removed: break
    # 4. ketens samenvoegen door graad-2 knopen
    used = [False] * len(pieces); chains = []
    def other(i, n): return pieces[i][1] if pieces[i][0] == n else pieces[i][0]
    def oriented(i, start):
        p = pieces[i]; return (p[2], p) if p[0] == start else (p[2][::-1], p)
    for i, p in enumerate(pieces):
        if not alive[i] or used[i]: continue
        # zoek ketenbegin: loop terug zolang graad 2
        start = p[0]; cur = i; seen = {i}
        while len(adj[start]) == 2:
            nxt = [j for j in adj[start] if j != cur][0]
            if nxt in seen: break
            seen.add(nxt); cur = nxt; start = other(cur, start)
        # loop vooruit vanaf (cur, start)
        geom = []; segs = []; n = start; j = cur
        while True:
            used[j] = True; g, pp = oriented(j, n)
            off = len(geom) - (1 if geom else 0)
            geom += g if not geom else g[1:]
            segs.append((off, len(geom) - 1, pp[4], pp[3], pp[5], pp[8], pp[6] if pp[0] == n else [[1 - b2, 1 - a2] for a2, b2 in pp[6]], pp[7] if pp[0] == n else [[1 - b2, 1 - a2] for a2, b2 in pp[7]]))
            n = other(j, n)
            if len(adj[n]) != 2: break
            nx = [k for k in adj[n] if k != j][0]
            if used[nx]: break
            j = nx
        chains.append({'a': start, 'b': n, 'g': geom, 'segs': segs})
    print('ketens', len(chains), file=sys.stderr)
    # 5. tweede snoeironde op ketenniveau
    deg = collections.Counter()
    for c in chains: deg[c['a']] += 1; deg[c['b']] += 1
    chains = [c for c in chains if not ((deg[c['a']] == 1 or deg[c['b']] == 1) and plen(c['g']) < 600)]
    # 6. vereenvoudigen + attributen
    nodes = {}; out_edges = collections.defaultdict(list); total_km = collections.Counter(); bridges = 0; tunnels = 0
    for c in chains:
        g = c['g']; idx = dp(g, 4.0); idxset = set(idx); gm = [g[i] for i in idx]
        remap = {}; k = 0
        for i in range(len(g)):
            if i in idxset: k = idx.index(i) if False else k
        # intervallen in vereenvoudigde index-ruimte
        pos = {v: n for n, v in enumerate(idx)}
        def near(i):
            lo = 0; hi = len(idx) - 1
            while lo < hi:
                m = (lo + hi) // 2
                if idx[m] < i: lo = m + 1
                else: hi = m
            return lo
        tun = []; bri = []; cls = collections.Counter(); pax = 0; frt = 0; names = collections.Counter(); ccs = collections.Counter()
        def fidx(s0, s1, f):  # fractie langs een deelstuk -> puntindex in de keten
            tot = plen(g[s0:s1 + 1]) * f; acc = 0
            for i in range(s0, s1):
                d = ll_dist(g[i], g[i + 1])
                if acc + d >= tot: return i if tot - acc < d / 2 else i + 1
                acc += d
            return s1
        for s0, s1, fl, cl, nm, cc, tr, br in c['segs']:
            sl = plen(g[s0:s1 + 1]); cls[cl] += sl; ccs[cc] += sl
            if nm: names[nm] += sl
            if fl & 4: pax += sl
            if fl & 8: frt += sl
            for a2, b2 in tr: tun.append([near(fidx(s0, s1, a2)), near(fidx(s0, s1, b2))])
            for a2, b2 in br: bri.append([near(fidx(s0, s1, a2)), near(fidx(s0, s1, b2))])
        def merge(iv):
            iv.sort(); res = []
            for x in iv:
                if res and x[0] <= res[-1][1]: res[-1][1] = max(res[-1][1], x[1])
                else: res.append(list(x))
            return res
        tun = merge(tun); bri = merge(bri); bridges += len(bri); tunnels += len(tun)
        L = plen(g); cc = ccs.most_common(1)[0][0]; cl = cls.most_common(1)[0][0]
        e = {'a': c['a'], 'b': c['b'], 'c': cl, 'len': round(L), 'n': names.most_common(1)[0][0] if names else None, 'cc': cc,
             'pax': 1 if pax > L * 0.3 else 0, 'frt': 1 if frt > L * 0.3 else 0, 'tun': tun, 'bri': bri, 'g': gm}
        nodes[c['a']] = g[0]; nodes[c['b']] = g[-1]
        out_edges[cc].append(e); total_km[(cc, cl)] += L / 1000
    # 7. stations snappen
    grid = collections.defaultdict(list)
    for cc, es in out_edges.items():
        for ei, e in enumerate(es):
            for pi, p in enumerate(e['g']): grid[(int(p[0] * 200), int(p[1] * 200))].append((cc, ei, pi))
    stations = []; seen = {}
    for line in open(a.stations):
        s = json.loads(line); t = s['t']
        if not s['n']: continue
        if t.get('subway') == 'yes' or t.get('tram') == 'yes' or t.get('station') in ('subway', 'tram', 'light_rail', 'monorail', 'funicular_xx'): continue
        cc0 = C.at(s['lon'], s['lat'], True)
        if not cc0: continue
        best = None; bd = 1e9; gx, gy = int(s['lon'] * 200), int(s['lat'] * 200)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for cc, ei, pi in grid.get((gx + dx, gy + dy), ()):
                    p = out_edges[cc][ei]['g'][pi]; ec = out_edges[cc][ei]['c']; d = ll_dist(p, [s['lon'], s['lat']]) + (0 if ec in ('standard_gauge', 'narrow_gauge') else 80 if ec == 'unknown' else 200)
                    if d < bd: bd, best = d, (cc, ei, pi)
        if not best or bd > 650: continue
        key = s['n']
        if key in seen and ll_dist(seen[key], [s['lon'], s['lat']]) < 1500: continue
        seen[key] = [s['lon'], s['lat']]
        stations.append({'id': s['id'][:8], 'n': s['n'], 'lon': s['lon'], 'lat': s['lat'], 'cc': cc0, 'k': 'halt' if s['k'] == 'railway_halt' else 'station', 'uic': t.get('uic_ref'), 'op': t.get('operator'), 'wd': s.get('wd'), 'e': [best[0], best[1], best[2]], 'd': round(ll_dist(out_edges[best[0]][best[1]]['g'][best[2]], [s['lon'], s['lat']]))})
    print('stations', len(stations), file=sys.stderr)
    # 8. uitvoer
    os.makedirs(os.path.join(a.out, 'network'), exist_ok=True)
    def enc(g):
        out = []; px = py = 0
        for x, y in g:
            ix, iy = round(x * 1e5), round(y * 1e5); out += [ix - px, iy - py]; px, py = ix, iy
        return out
    for cc, es in out_edges.items():
        json.dump({'cc': cc, 'q': 1e-5, 'edges': [{**{k: v for k, v in e.items() if k != 'g'}, 'g': enc(e['g'])} for e in es]}, open(os.path.join(a.out, 'network', cc + '.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    ov = []
    for cc, es in out_edges.items():
        for e in es:
            if e['len'] < 1500 and not e['pax']: continue
            ix = dp(e['g'], 120); ov.append([cc, e['c'], 1 if e['tun'] else 0, enc([e['g'][i] for i in ix])])
    json.dump({'q': 1e-5, 'lines': ov}, open(os.path.join(a.out, 'overview.json'), 'w'), separators=(',', ':'))
    json.dump({'stations': stations}, open(os.path.join(a.out, 'stations.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump(borders, open(os.path.join(a.out, 'borders.json'), 'w'), separators=(',', ':'))
    st = {'source': 'OpenStreetMap-bijdragers via Overture Maps (ODbL)', 'km': {f'{cc}:{cl}': round(v) for (cc, cl), v in sorted(total_km.items())},
          'kmPerCountry': {cc: round(sum(v for (c2, _), v in total_km.items() if c2 == cc)) for cc in out_edges}, 'edges': sum(len(v) for v in out_edges.values()),
          'stations': collections.Counter(s['cc'] for s in stations), 'bridges': bridges, 'tunnels': tunnels}
    json.dump(st, open(os.path.join(a.out, 'stats.json'), 'w'), indent=1); print(json.dumps(st), file=sys.stderr)

if __name__ == '__main__': main()

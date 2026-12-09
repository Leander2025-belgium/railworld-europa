// Europese spoorweggraaf (puur, draait in Node en browser).
// Bron: data/world/network/<LAND>.json, gegenereerd door tools/import/build_network.py uit OSM-data (via Overture Maps).
// Ketens (edges) tussen knooppunten (OSM-verbindingspunten); routering is randgebaseerd (toestand = rand + rijrichting)
// zodat een trein op een knooppunt alleen een aansluitende rand kan kiezen met een realistische hoek (geen 'kering' op een wissel).

export const CLASS_COST = { standard_gauge: 1, narrow_gauge: 1, funicular: 1, light_rail: 2.5, unknown: 1.4 };
const R2D = 180 / Math.PI;
export function llDist(a, b) { return Math.hypot((b[0] - a[0]) * 111320 * Math.cos((a[1] + b[1]) / 2 / R2D), (b[1] - a[1]) * 110540); }
export function decodeLine(d, q = 1e-5) { const out = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; out.push([x * q, y * q]); } return out; }

class Heap { constructor() { this.a = []; } push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; } }

export class RailNetwork {
  constructor(files) {
    this.edges = []; this.nodeEdges = new Map(); this.offset = {};
    for (const f of files) {
      this.offset[f.cc] = this.edges.length;
      for (const e of f.edges) { const g = decodeLine(e.g, f.q); const ed = { ...e, g, i: this.edges.length }; ed.ha = this._bearing(g, false); ed.hb = this._bearing(g, true); this.edges.push(ed);
        for (const n of [e.a, e.b]) { if (!this.nodeEdges.has(n)) this.nodeEdges.set(n, []); this.nodeEdges.get(n).push(ed.i); } }
    }
  }
  // Topologie-opschoning: losse eindpunten (graad 1) die binnen maxM van een ander knooppunt liggen, samenvoegen.
  // OSM/Overture splitst lijnen soms zonder gedeeld knooppunt (bijv. op landsgrenzen of kunstwerken). Er wordt geen nieuw spoor verzonnen.
  snapGaps(maxM = 15) {
    const pos = new Map(); for (const e of this.edges) { pos.set(e.a, e.g[0]); pos.set(e.b, e.g[e.g.length - 1]); }
    const cell = maxM / 111000 * 2, grid = new Map(), key = (p) => Math.floor(p[0] / cell) + ',' + Math.floor(p[1] / cell);
    for (const [n, p] of pos) { const k = key(p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n); }
    const alias = new Map(); let merged = 0;
    for (const [n, list] of this.nodeEdges) { if (list.length !== 1 || alias.has(n)) continue; const p = pos.get(n); const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell); let best = null, bd = maxM;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of grid.get((gx + a) + ',' + (gy + b)) || []) { if (m === n || alias.has(m)) continue; const q = pos.get(m); const d = llDist(p, q); if (d < bd && !this.nodeEdges.get(m).includes(list[0])) { bd = d; best = m; } }
      if (best) { alias.set(n, best); const ei = list[0], e = this.edges[ei]; if (e.a === n) e.a = best; if (e.b === n) e.b = best; this.nodeEdges.get(best).push(ei); this.nodeEdges.delete(n); merged++; } }
    this.snapped = merged; return merged;
  }
  // richting (eenheidsvector, in meters) aan het begin (of eind) van een rand, gemeten over ~30 m
  _bearing(g, atEnd) {
    const pts = atEnd ? g.slice().reverse() : g; const a = pts[0]; let b = pts[1], acc = 0;
    for (let i = 1; i < pts.length; i++) { acc += llDist(pts[i - 1], pts[i]); b = pts[i]; if (acc > 30) break; }
    const dx = (b[0] - a[0]) * Math.cos(a[1] / R2D), dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; // wijst van het knooppunt de rand in
  }
  edgeOf(cc, idx) { return this.edges[this.offset[cc] + idx]; }
  // randgebaseerde Dijkstra. start/doel: {edge, pi} (puntindex op de rand). dirs: toegestane vertrekrichtingen (+1 = richting b, -1 = richting a)
  // kandidaat-sporen rond een coördinaat (voor stations met meerdere sporen/zijsporen)
  candidates(lon, lat, radius = 150, classes = null) {
    if (!this._grid) { this._grid = new Map(); for (const e of this.edges) e.g.forEach((p, pi) => { const k = Math.floor(p[0] * 100) + ',' + Math.floor(p[1] * 100); if (!this._grid.has(k)) this._grid.set(k, []); this._grid.get(k).push([e.i, pi]); }); }
    const best = new Map(); const gx = Math.floor(lon * 100), gy = Math.floor(lat * 100);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ei, pi] of this._grid.get((gx + a) + ',' + (gy + b)) || []) { const e = this.edges[ei]; if (classes && !classes.includes(e.c)) continue; const d = llDist(e.g[pi], [lon, lat]); if (d < radius && (!best.has(ei) || d < best.get(ei).d)) best.set(ei, { edge: ei, pi, d }); }
    return [...best.values()].sort((x, y) => x.d - y.d).slice(0, 24);
  }
  // randgebaseerde Dijkstra met meerdere starten en doelen. from/to: {edge, pi} of lijsten daarvan; dirs: toegestane vertrekrichtingen (+1 = richting b)
  route(from, to, { classes = null, startDirs = [1, -1], maxTurnDeg = 65, maxCost = 3e6, exclude = null } = {}) {
    const cosMax = Math.cos(maxTurnDeg / R2D);
    const posLen = (e, pi) => { let s = 0; for (let i = 0; i < pi; i++) s += llDist(e.g[i], e.g[i + 1]); return s; };
    const froms = Array.isArray(from) ? from : [from], tos = Array.isArray(to) ? to : [to];
    const ok = (e) => (!classes || classes.includes(e.c)) && !(exclude && exclude.has(e.i)); // 9.0: exclude = uitgesloten randen (bv. stedelijke S-Bahntunnels)
    const tgt = new Map(); for (const t of tos) { const e = this.edges[t.edge]; tgt.set(t.edge, { pi: t.pi, s: posLen(e, t.pi) }); }
    const dist = new Map(), prev = new Map(), H = new Heap(); let goal = null;
    for (const f of froms) { const fe = this.edges[f.edge]; const fs = posLen(fe, f.pi); const dirs = f.dirs || startDirs;
      const T = tgt.get(fe.i); if (T) for (const d of dirs) if ((T.s - fs) * d >= 0) { const c = Math.abs(T.s - fs); if (!goal || c < goal.cost) goal = { cost: c, same: { e: fe.i, dir: d, from: f.pi, to: T.pi } }; }
      for (const d of dirs) { const c = d > 0 ? fe.len - fs : fs; const k = fe.i + ':' + d; if (c < (dist.get(k) ?? Infinity)) { dist.set(k, c); H.push(c, [fe.i, d]); prev.set(k, null); this._startPi = this._startPi || new Map(); } } }
    const startPi = new Map(froms.map(f => [f.edge, f.pi]));
    while (H.size) {
      const [c, [ei, d]] = H.pop(); const k = ei + ':' + d; if (c > dist.get(k)) continue; if (c > maxCost) break; if (goal && c > goal.cost) break;
      const e = this.edges[ei]; const node = d > 0 ? e.b : e.a; const inDir = d > 0 ? e.hb : e.ha;
      for (const nj of this.nodeEdges.get(node) || []) {
        if (nj === ei) continue; const n = this.edges[nj]; if (!ok(n)) continue;
        const nd = n.a === node ? 1 : -1; const outDir = nd > 0 ? n.ha : n.hb;
        const dot = -(inDir[0] * outDir[0] + inDir[1] * outDir[1]); if (dot < cosMax) continue;
        const T = tgt.get(nj); if (T) { const add = nd > 0 ? T.s : n.len - T.s; const tot = c + add; if (!goal || tot < goal.cost) goal = { cost: tot, last: [nj, nd], prevKey: k }; }
        const nc = c + n.len * (CLASS_COST[n.c] || 1.5) * (n.pax ? 1 : 1.15); const nk = nj + ':' + nd;
        if (nc < (dist.get(nk) ?? Infinity)) { dist.set(nk, nc); prev.set(nk, k); H.push(nc, [nj, nd]); }
      }
    }
    if (!goal) return null;
    if (goal.same) return { legs: [goal.same], cost: goal.cost };
    const te = this.edges[goal.last[0]]; const T = tgt.get(te.i);
    const legs = [{ e: goal.last[0], dir: goal.last[1], from: goal.last[1] > 0 ? 0 : te.g.length - 1, to: T.pi }];
    let k = goal.prevKey;
    while (k) { const [ei, d] = k.split(':').map(Number); const e = this.edges[ei]; legs.unshift({ e: ei, dir: d, from: d > 0 ? 0 : e.g.length - 1, to: d > 0 ? e.g.length - 1 : 0 }); k = prev.get(k); }
    legs[0].from = startPi.get(legs[0].e) ?? legs[0].from; return { legs, cost: goal.cost };
  }
  // routedelen -> polyline met per punt de afstand, plus tunnel-/brugintervallen in meters
  assemble(legs) {
    const pts = [], cum = [], tun = [], bri = [];
    for (const L of legs) {
      const e = this.edges[L.e]; const idx = []; if (L.dir > 0) for (let i = L.from; i <= L.to; i++) idx.push(i); else for (let i = L.from; i >= L.to; i--) idx.push(i);
      const base = pts.length ? pts.length - 1 : 0; const sAt = {};
      for (let k = 0; k < idx.length; k++) { const p = e.g[idx[k]]; if (pts.length && k === 0) { sAt[idx[k]] = cum[cum.length - 1]; continue; } if (pts.length) cum.push(cum[cum.length - 1] + llDist(pts[pts.length - 1], p)); else cum.push(0); pts.push(p); sAt[idx[k]] = cum[cum.length - 1]; }
      const lo = Math.min(L.from, L.to), hi = Math.max(L.from, L.to);
      for (const [list, out] of [[e.tun, tun], [e.bri, bri]]) for (const [a, b] of list || []) { const a2 = Math.max(a, lo), b2 = Math.min(b, hi); if (a2 >= b2) continue; const s0 = sAt[a2], s1 = sAt[b2]; if (s0 == null || s1 == null) continue; out.push([Math.min(s0, s1), Math.max(s0, s1)]); }
    }
    const merge = (iv) => { iv.sort((a, b) => a[0] - b[0]); const r = []; for (const x of iv) { if (r.length && x[0] <= r[r.length - 1][1] + 15) r[r.length - 1][1] = Math.max(r[r.length - 1][1], x[1]); else r.push(x.slice()); } return r; };
    return { pts, cum, tunnels: merge(tun), bridges: merge(bri), length: cum[cum.length - 1] || 0 };
  }
}

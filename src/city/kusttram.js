// 9.3: Kusttram in Oostende – op de ECHTE tramsporen (Overture/OSM 'tram'-segmenten) met de ECHTE haltenamen
// (OSM stop_position). Elk spoor (één per rijrichting) wordt een doorlopende keten; de trams rijden een
// fysisch rijprofiel (optrekken, remmen, bochtsnelheid, halteertijd) dat deterministisch uit de speltijd volgt,
// zodat posities na opslaan/laden en tussen sessies kloppen.
// EERLIJKHEID: de echte De Lijn-dienstregeling (GTFS) is vanuit deze omgeving niet bereikbaar. De frequentie is
// daarom een BENADERING (zomer elke 10 min, anders 15 min, 05:30–24:00) en wordt zo in het spel vermeld; er worden
// geen vertrektijden als officieel voorgesteld. Het voertuig is een generieke lagevloertram (geen merklogo's).
import { _t } from '../core/i18n.js';
import * as THREE from 'three';
import { ORIGIN } from '../world/origin.js';

const VMAX = 13.9, VCURVE = 7, ACC = 1.0, DEC = 1.1, DWELL = 20, LAYOVER = 240, SEC = [6.6, 6.0, 6.6, 6.0, 6.6], GAP = 0.25, W = 2.3, HGT = 3.3;
export const TRAM_FREQ_NOTE = 'Benadering (geen officiële De Lijn-dienstregeling): zomer elke 10 min, anders elke 15 min, 05:30–24:00';
// 9.7 Public Transport 3.0: stadsnetten (Gent, Antwerpen, Brussel, Luik) met ECHTE lijnnummers, eindpunten, haltes en sporen uit
// OSM-routerelaties (tools/transit/osm-lines.mjs). Dienstregeling: niet beschikbaar → benaderde frequentie, zo gelabeld.
export const CITY_FREQ_NOTE = 'Benadering (geen officiële dienstregeling van De Lijn, MIVB of TEC): tram elke 10 min, metro elke 6 min, 05:30–24:00';
const TERMINI = { west: 'De Panne', east: 'Knokke' }; // echte eindpunten van de Kusttram (buiten het geladen stadsgebied)

// ---------------------------------------------------------------- netwerk: componenten → langste keten per spoor
function chains(city) {
  const segs = city.roads.filter(r => r.t === 'rail' && r.cls === 'tram' && r.P.length >= 2); if (!segs.length) return [];
  const len = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
  // graaf op ALLE verbindingspunten (ook halverwege een segment): elk stuk tussen twee opeenvolgende connectoren is een kant
  const cut = (P, a, b) => { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const at = (d) => { let i = 1; while (i < S.length - 1 && S[i] < d) i++; const t = (d - S[i - 1]) / ((S[i] - S[i - 1]) || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; };
    const out = [at(a)]; for (let i = 0; i < P.length; i++) if (S[i] > a && S[i] < b) out.push(P[i]); out.push(at(b)); return out; };
  const adj = new Map(), add = (n, e) => (adj.get(n) || adj.set(n, []).get(n)).push(e);
  // knoop = connector-id + plaats: in de brondata dragen enkele lange samengevoegde sporen (heen/terug) dezelfde connectorlijst,
  // dus een id telt alleen als knoop wanneer de punten echt samenvallen (≤ 3 m); anders wordt het een aparte knoop
  const nodes = new Map(), keyOf = (id, p) => { const L = nodes.get(id) || nodes.set(id, []).get(id); for (const o of L) if (Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 3) return o.k; const k = id + '#' + L.length; L.push({ p, k }); return k; };
  for (const s of segs) { const L = len(s.P), cn = s.cn.length >= 2 ? s.cn.slice().sort((a, b) => a[1] - b[1]) : [[s.id + ':a', 0], [s.id + ':b', 1]];
    for (let i = 0; i + 1 < cn.length; i++) { const a = cn[i][1] * L, b = cn[i + 1][1] * L; const P = b - a < 0.05 ? [cut(s.P, a, a)[0], cut(s.P, a, a)[0]] : cut(s.P, a, b), e = { u: keyOf(cn[i][0], P[0]), v: keyOf(cn[i + 1][0], P[P.length - 1]), P, L: Math.max(0.01, b - a) }; /* ook nul-lange stukken verbinden twee connectoren op hetzelfde punt */ add(e.u, e); add(e.v, e); } }
  const named = city.infra.filter(i => i.c === 'stop_position' && i.n && i.n !== 'Oostende' && i.x != null);
  const seen = new Set(), out = [];
  for (const start of adj.keys()) { if (seen.has(start)) continue; const comp = []; const st = [start]; seen.add(start); while (st.length) { const n = st.pop(); comp.push(n); for (const e of adj.get(n)) { const m = e.u === n ? e.v : e.u; if (!seen.has(m)) { seen.add(m); st.push(m); } } }
    const pos = (n) => { const e = adj.get(n)[0]; return e.u === n ? e.P[0] : e.P[e.P.length - 1]; };
    const byX = comp.slice().sort((a, b) => pos(a)[0] - pos(b)[0]); if (byX.length < 2) continue; const A = byX[0], B = byX[byX.length - 1]; // uiterste punten van het net (west ↔ oost)
    // kortste paden (Dijkstra) vanaf één knoop; pen = al gebruikte kanten (×12) zodat de terugrit het andere spoor neemt
    const sssp = (src, pen) => { const dist = new Map([[src, 0]]), prev = new Map(), done = new Set(); const q = [[0, src]]; while (q.length) { let bi = 0; for (let k = 1; k < q.length; k++) if (q[k][0] < q[bi][0]) bi = k; const [d, n] = q.splice(bi, 1)[0]; if (done.has(n)) continue; done.add(n); for (const e of adj.get(n)) { const m = e.u === n ? e.v : e.u, nd = d + e.L * (pen && pen.has(e) ? 12 : 1); if (!dist.has(m) || nd < dist.get(m)) { dist.set(m, nd); prev.set(m, [n, e]); q.push([nd, m]); } } } return { dist, prev, src }; };
    const pathOf = (sp, dst) => { const parts = [], used = []; let n = dst; while (n !== sp.src) { const pe = sp.prev.get(n); if (!pe) return null; const [p, e] = pe; used.push(e); parts.push(e.u === p ? e.P : e.P.slice().reverse()); n = p; } parts.reverse(); return { parts, used }; };
    // per halte alle knopen binnen 40 m als kandidaat (dubbelspoor: elke richting heeft zijn eigen spoor); keuze per laag met dynamisch programmeren
    const cands = (x, z) => comp.map(n => [n, Math.hypot(pos(n)[0] - x, pos(n)[1] - z)]).filter(a => a[1] < 40).sort((a, b) => a[1] - b[1]).slice(0, 8).map(a => a[0]);
    const byName = new Map(); for (const q of named) { if (byName.has(q.n)) continue; const c = cands(q.x, q.z); if (c.length) byName.set(q.n, { c, x: q.x }); }
    const layersE = [[A], ...[...byName.values()].sort((a, b) => a.x - b.x).map(o => o.c), [B]];
    const route = (layers, pen) => { const cache = new Map(), sp = (n) => cache.get(n) || cache.set(n, sssp(n, pen)).get(n);
      let cost = new Map(layers[0].map(n => [n, { c: 0, back: null }])); const hist = [cost];
      for (let li = 1; li < layers.length; li++) { const nx = new Map(); for (const [n, o] of cost) { const d = sp(n); for (const m of layers[li]) { const dd = d.dist.get(m); if (dd === undefined) continue; const c = o.c + dd; if (!nx.has(m) || c < nx.get(m).c) nx.set(m, { c, back: n }); } } if (!nx.size) return null; cost = nx; hist.push(nx); }
      const seq = []; let n = layers[layers.length - 1].find(m => cost.has(m)); for (let li = layers.length - 1; li >= 0; li--) { seq.push(n); n = hist[li].get(n).back; } seq.reverse();
      const P = [], used = new Set(); for (let i = 0; i + 1 < seq.length; i++) { if (seq[i] === seq[i + 1]) continue; const r = pathOf(sp(seq[i]), seq[i + 1]); if (!r) return null; for (const e of r.used) used.add(e); for (const q of r.parts) for (const pt of q) { const l = P[P.length - 1]; if (!l || Math.hypot(l[0] - pt[0], l[1] - pt[1]) > 0.3) P.push(pt); } }
      return { P, used }; };
    const go = route(layersE, null); if (!go || len(go.P) < 400) continue; const back = route(layersE.slice().reverse(), go.used); out.push(go.P); if (back && len(back.P) > 400) out.push(back.P); }
  return out;
}
class Line { // polyline met booglengte
  constructor(P) { this.P = P; this.S = [0]; for (let i = 1; i < P.length; i++) this.S.push(this.S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); this.L = this.S[this.S.length - 1]; }
  at(s, o = {}) { s = Math.max(0, Math.min(this.L, s)); let lo = 0, hi = this.S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.S[m] <= s) lo = m; else hi = m; } const a = this.P[lo], b = this.P[hi], d = this.S[hi] - this.S[lo] || 1, t = (s - this.S[lo]) / d; o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t; o.tx = (b[0] - a[0]) / d; o.tz = (b[1] - a[1]) / d; return o; }
  project(x, z) { let best = null; for (let i = 0; i + 1 < this.P.length; i++) { const a = this.P[i], b = this.P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (!best || d < best.d) best = { d, s: this.S[i] + Math.sqrt(L2) * t }; } return best; }
  tunnelAt(s) { if (!this.tu) return false; let lo = 0, hi = this.S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.S[m] <= s) lo = m; else hi = m; } return !!(this.tu[lo] && this.tu[hi]); }
  curve(s) { const a = this.at(s - 12), b = this.at(s + 12); return Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) / 24; } // rad/m
}
// rijprofiel: tijd → positie, met halteren aan elke halte en bochtsnelheid
function profile(line, stops) {
  const lim = (s) => { const k = line.curve(s); return k > 0.004 ? Math.max(VCURVE * 0.7, Math.min(VMAX, Math.sqrt(1.1 / k))) : VMAX; };
  const T = [], Sx = []; let s = 0, v = 0, t = 0, si = 0; const dt = 0.5; const stopAt = stops.map(x => x.s);
  while (s < line.L - 0.5 && t < 6 * 3600) { T.push(t); Sx.push(s); const next = si < stopAt.length ? stopAt[si] : line.L; const dist = next - s; const vb = Math.sqrt(Math.max(0, 2 * DEC * dist));
    const vt = Math.min(lim(s + 10), vb, VMAX); v = v < vt ? Math.min(vt, v + ACC * dt) : Math.max(vt, v - DEC * 1.6 * dt); if (dist < 0.6 && si < stopAt.length) { for (let k = 0; k < DWELL / dt; k++) { t += dt; T.push(t); Sx.push(s); } si++; v = 0; continue; }
    s += Math.max(v, 0.3) * dt; t += dt; }
  T.push(t); Sx.push(line.L); return { T, S: Sx, dur: t };
}
const sAt = (pr, tau) => { if (tau <= 0) return 0; if (tau >= pr.dur) return pr.S[pr.S.length - 1]; let lo = 0, hi = pr.T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pr.T[m] <= tau) lo = m; else hi = m; } const u = (tau - pr.T[lo]) / ((pr.T[hi] - pr.T[lo]) || 1); return pr.S[lo] + (pr.S[hi] - pr.S[lo]) * u; };

export class Kusttram {
  constructor(city, scene, season = 'summer', net = null) {
    this.city = city; this.season = season; this.headway = season === 'summer' ? 600 : 900; this.service = [5.5 * 3600, 24 * 3600];
    const H = city.ctx.H; this.H = H; this.label = 'Kusttram'; this.note = _t(TRAM_FREQ_NOTE);
    if (net) { this.initNet(net); this.build(scene); return; }
    this.lines = chains(city).map(P => new Line(P));
    // richting: van west (x klein) naar oost of omgekeerd; voor elk spoor de bestemming
    for (const L of this.lines) { L.dir = L.P[0][0] < L.P[L.P.length - 1][0] ? 'east' : 'west'; L.dest = TERMINI[L.dir]; }
    // haltes: OSM stop_position met naam, geprojecteerd op het dichtstbijzijnde spoor (≤ 50 m)
    const named = city.infra.filter(i => i.c === 'stop_position' && i.n && i.n !== 'Oostende' && i.x != null);
    for (const L of this.lines) { const by = new Map(); for (const i of named) { const pr = L.project(i.x, i.z); if (!pr || pr.d > 50) continue; const o = by.get(i.n); if (!o || pr.d < o.d) by.set(i.n, { name: i.n, s: pr.s, d: pr.d, x: i.x, z: i.z }); }
      L.stops = [...by.values()].filter(x => x.s > 4 && x.s < L.L - 4).sort((a, b) => a.s - b.s); L.prof = profile(L, L.stops); L.cycle = L.prof.dur + LAYOVER; }
    this.lines = this.lines.filter(L => L.stops.length >= 2); // stelsporen/remise zonder reizigershaltes niet in dienst
    this.build(scene);
  }
  // 9.7: vooraf opgebouwde lijnen (lokale x/z) uit OSM; per lijn een eigen frequentie (tram 10 min, metro 6 min)
  initNet(net) {
    this.label = net.label || 'Tram'; this.note = _t(CITY_FREQ_NOTE); this.headway = 600;
    this.lines = net.lines.map(l => { const L = new Line(l.P); Object.assign(L, { ref: l.ref, mode: l.mode, dest: l.dest, colour: l.colour, name: l.name, dir: l.ref + '>' + l.dest, tu: l.tu || null, headway: l.mode === 'subway' ? 360 : 600 });
      const by = new Map(); for (const st of l.stops) { const pr = L.project(st.x, st.z); if (!pr || pr.d > 40) continue; const o = by.get(st.name); if (!o || pr.d < o.d) by.set(st.name, { name: st.name, s: pr.s, d: pr.d, x: st.x, z: st.z, tu: L.tunnelAt(pr.s) }); }
      L.stops = [...by.values()].filter(x => x.s > 4 && x.s < L.L - 4).sort((a, b) => a.s - b.s); L.prof = profile(L, L.stops); L.cycle = L.prof.dur + LAYOVER; return L; }).filter(L => L.stops.length >= 2);
  }
  info() { return { lines: this.lines.map(L => ({ dir: L.dir, dest: L.dest, km: +(L.L / 1000).toFixed(2), stops: L.stops.map(s => s.name), runMin: +(L.prof.dur / 60).toFixed(1) })), headway: this.headway, note: TRAM_FREQ_NOTE }; }
  // trams op tijdstip t (speltijd, s): vertrek aan het begin van elke keten elke headway binnen de dienstperiode
  vehicles(t) { const out = []; const day = 86400, td = ((t % day) + day) % day, d0 = t - td;
    for (const L of this.lines) { const first = this.service[0], last = this.service[1], hw = L.headway || this.headway; const kMax = Math.floor((last - first) / hw);
      const kLo = Math.max(0, Math.ceil((td - L.prof.dur - first) / hw)), kHi = Math.min(kMax, Math.floor((td - first) / hw));
      for (let k = kLo; k <= kHi; k++) { const dep = first + k * hw, tau = td - dep; if (tau < 0 || tau > L.prof.dur) continue; const s = sAt(L.prof, tau); const st = L.stops.find(x => Math.abs(x.s - s) < 0.8); out.push({ id: L.dir + ':' + k, L, s, dep: d0 + dep, dwell: !!st && sAt(L.prof, tau + 1) - s < 0.01, stop: st || null }); } }
    return out; }
  // volgende vertrekken aan een halte (benadering, zie TRAM_FREQ_NOTE)
  departures(name, t, n = 4) { const out = []; const day = 86400, td = ((t % day) + day) % day;
    for (const L of this.lines) { const st = L.stops.find(x => x.name === name); if (!st) continue; let tau = 0; for (let i = 0; i < L.prof.S.length; i++) if (L.prof.S[i] >= st.s - 0.5) { tau = L.prof.T[i]; break; }
      for (let k = 0; out.filter(o => o.L === L).length < n && k < 400; k++) { const dep = this.service[0] + k * (L.headway || this.headway) + tau; if (dep > this.service[1] + L.prof.dur) break; if (dep >= td) out.push({ dest: L.dest, ref: L.ref || '', mode: L.mode || 'tram', L, time: t - td + dep }); } }
    return out.sort((a, b) => a.time - b.time); }
  // 9.7 reisplanner: tijd langs het rijprofiel (aankomst aan een halte) en ritten tussen twee haltes, direct of met één overstap
  tauAt(L, s) { const S = L.prof.S; for (let i = 0; i < S.length; i++) if (S[i] >= s - 0.5) return L.prof.T[i]; return L.prof.dur; }
  leg(a, b, t) { let best = null; for (const L of this.lines) { const A = L.stops.find(x => x.name === a), B = L.stops.find(x => x.name === b); if (!A || !B || B.s <= A.s) continue;
      const d = this.departures(a, t, 1).find(o => o.L === L); if (!d) continue; const arr = d.time + this.tauAt(L, B.s) - this.tauAt(L, A.s);
      if (!best || arr < best.arr) best = { L, ref: L.ref || '', mode: L.mode || 'tram', dest: L.dest, colour: L.colour || null, from: a, to: b, dep: d.time, arr, n: L.stops.filter(x => x.s > A.s && x.s <= B.s).length }; }
    return best; }
  trip(from, to, t, change = 90) { if (from === to) return { legs: [], dep: t, arr: t }; const d = this.leg(from, to, t); let best = d ? { legs: [d], dep: d.dep, arr: d.arr } : null;
    const toLines = this.lines.filter(L => L.stops.some(x => x.name === to)); const via = new Set(); for (const L of toLines) for (const x of L.stops) if (x.name !== from && x.name !== to) via.add(x.name);
    for (const X of via) { const a = this.leg(from, X, t); if (!a || (best && a.arr >= best.arr)) continue; const b = this.leg(X, to, a.arr + change); if (b && (!best || b.arr < best.arr) && !(a.L.ref && a.L.ref === b.L.ref)) best = { legs: [a, b], dep: a.dep, arr: b.arr }; }
    return best; }
  stopNames() { const m = new Map(); for (const L of this.lines) for (const st of L.stops) { const c = L.at(st.s, {}); if (!m.has(st.name)) m.set(st.name, { name: st.name, x: c.x, z: c.z, refs: new Set() }); m.get(st.name).refs.add((L.mode === 'subway' ? 'M' : '') + (L.ref || '')); }
    return [...m.values()].map(o => ({ ...o, refs: [...o.refs].filter(Boolean).sort() })).sort((a, b) => a.name.localeCompare(b.name)); }
  // ---------------------------------------------------------------- 3D: generieke lagevloertram, 5 bakken, instanced
  build(scene) {
    const N = this.N = this.label === 'Kusttram' ? 64 : 160, mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, N * SEC.length); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
    const body = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.45, metalness: 0.1 }), stripe = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }) /* 9.7: lijnkleur per tram via instanceColor (Kusttram: geel) */, glass = new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.08, metalness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.7 });
    this.mBody = mk(new THREE.BoxGeometry(1, 1, 1), body); this.mGlass = mk(new THREE.BoxGeometry(1, 1, 1), glass); this.mStripe = mk(new THREE.BoxGeometry(1, 1, 1), stripe); this.mRoof = mk(new THREE.BoxGeometry(1, 1, 1), dark); this.mSkirt = mk(new THREE.BoxGeometry(1, 1, 1), dark);
    this.mats = [body, stripe, glass, dark]; this.meshes = [this.mBody, this.mGlass, this.mStripe, this.mRoof, this.mSkirt];
  }
  // plaats alle trams (render) – sec i volgt het spoor op zijn eigen positie (bochten kloppen per bak)
  update(t, extra = []) {
    const V = this.vehicles(t).concat(extra); this.last = V; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(); let n = 0; const o = {};
    const put = (mesh, i, x, y, z, yaw, sx, sy, sz) => { e.set(0, yaw, 0); q.setFromEuler(e); p.set(x - ORIGIN.x, y, z - ORIGIN.z); sc.set(sx, sy, sz); M.compose(p, q, sc); mesh.setMatrixAt(i, M); };
    const col = this._col || (this._col = new THREE.Color()); for (const v of V) { if (n >= this.N * SEC.length - SEC.length) break; let off = 0; if (v.L.colour) col.set(v.L.colour); else col.setHex(0xf0c419);
      for (let k = 0; k < SEC.length; k++) { const len = SEC[k], sm = v.s - off - len / 2; off += len + GAP; if (v.L.tu && v.L.tunnelAt(sm)) continue; /* 9.7: in een (pre)metrotunnel niet aan de oppervlakte tekenen */ const c = v.L.at(sm, o), yaw = Math.atan2(-c.tz, c.tx), y = this.H(c.x, c.z) + 0.13;
        put(this.mSkirt, n, c.x, y + 0.25, c.z, yaw, len, 0.35, W - 0.1); put(this.mBody, n, c.x, y + 0.42 + 1.35, c.z, yaw, len, 2.7, W); put(this.mGlass, n, c.x, y + 1.95, c.z, yaw, len * 0.92, 1.05, W + 0.02);
        put(this.mStripe, n, c.x, y + 0.95, c.z, yaw, len * 0.98, 0.22, W + 0.03); put(this.mRoof, n, c.x, y + HGT - 0.05, c.z, yaw, len * 0.7, 0.3, W * 0.8); this.mStripe.setColorAt(n, col); n++; } }
    for (const m of this.meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; } if (this.mStripe.instanceColor) this.mStripe.instanceColor.needsUpdate = true;
    return V.length;
  }
  // wereldpositie/-richting van een punt in tram v (lokale u langs de tram vanaf de neus, zijdelings w, hoogte h boven de vloer)
  pose(v, u = 10, w = 0, h = 1.6) { const c = v.L.at(v.s - u, {}); const nx = -c.tz, nz = c.tx; return { x: c.x + nx * w, z: c.z + nz * w, y: this.H(c.x, c.z) + 0.13 + 0.42 + h, yaw: Math.atan2(c.tz, c.tx) }; }
  // dichtstbijzijnde halte (en spoor) bij een wereldpunt
  stopsNear(x, z, r = 25) { const out = []; for (const L of this.lines) for (const st of L.stops) { const c = L.at(st.s, {}); const d = Math.hypot(c.x - x, c.z - z); if (d < r) out.push({ L, st, d, x: c.x, z: c.z }); } return out.sort((a, b) => a.d - b.d); }
  stopNear(x, z, r = 25) { let best = null; for (const L of this.lines) for (const st of L.stops) { const c = L.at(st.s, {}); const d = Math.hypot(c.x - x, c.z - z); if (d < r && (!best || d < best.d)) best = { L, st, d, x: c.x, z: c.z }; } return best; }
  dispose() { for (const m of this.meshes) { m.parent?.remove(m); m.geometry.dispose(); } for (const m of this.mats) m.dispose(); }
}

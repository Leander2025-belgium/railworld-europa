// Routegeometrie op ware schaal (puur, zonder three.js).
// Bouwt uit de routedata een gladde spoorhartlijn met booglengte-parametrisatie, hoogteprofiel,
// stations, rivierkruisingen (bruggen) en baanvaksnelheden.
import { clamp, lerp, smooth } from '../core/util.js';
import { DemGrid } from './dem.js';
import { CompositeDem } from './continental.js';
import { buildSpeedProfile } from './speedEngine.js';

export const DS = 2;          // bemonsteringsafstand (m)
export const LB = 25;         // emmer voor snelheidsprofiel (m)
export const MAIN_LAT = 2.25; // halve spoorafstand (4,50 m)

function catmull(p0, p1, p2, p3, t) {
  // centripetale Catmull-Rom (Barry-Goldman)
  const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, 0.5);
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = lerp(t1, t2, t);
  const L = (a, b, ta, tb) => [a[0] + (b[0] - a[0]) * (tt - ta) / (tb - ta), a[1] + (b[1] - a[1]) * (tt - ta) / (tb - ta)];
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}
function segIntersect(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

// 9.0: geografisch opgeslagen zijsporen op dit tracé projecteren: [{ side, sw:[0|1,0|1], S:[s...], Lt:[lat...], s0, s1 }]
export function decodeSidings(list, R) {
  const out = []; if (!Array.isArray(list)) return out;
  for (const sd of list) { const g = sd.g || []; let a = 0, b = 0; const P = [];
    for (let i = 0; i + 1 < g.length; i += 2) { a += g[i]; b += g[i + 1]; const [x, z] = R.project(a / 1e6, b / 1e6); const r = R.nearest(x, z, 4); P.push(r && r.dist < 50 && r.dist > 2.0 ? [r.s, r.lat] : null); }
    let cur = [], first = true; const flush = (atEnd) => { if (cur.length >= 2) { let S = cur.map(p => p[0]), Lt = cur.map(p => p[1]), sw = [first && sd.sw?.[0] ? 1 : 0, atEnd && sd.sw?.[1] ? 1 : 0];
        if (S[0] > S[S.length - 1]) { S = S.reverse(); Lt = Lt.reverse(); sw = sw.reverse(); }
        if (S[S.length - 1] - S[0] >= 40) out.push({ side: Math.sign(Lt[Lt.length >> 1]), sw, S, Lt, s0: S[0], s1: S[S.length - 1] }); }
      cur = []; first = false; };
    for (const p of P) { if (!p) { flush(false); continue; } if (cur.length) { const l = cur[cur.length - 1], dir = cur.length > 1 ? Math.sign(cur[1][0] - cur[0][0]) : 0; if (Math.sign(p[1]) !== Math.sign(l[1]) || Math.abs(p[0] - l[0]) > 40 || Math.abs(p[0] - l[0]) < 0.3 || (dir && Math.sign(p[0] - l[0]) !== dir)) flush(false); } cur.push(p); }
    flush(true); }
  out.sort((x, y) => x.s0 - y.s0); return out;
}
// 9.2: echte overloopwissels tussen de twee hoofdsporen (OSM via Overture; tools/routegen/crossovers.mjs).
// Elk element: { id, sA, sB, sideA, sideB, s0, s1 } — van het hoofdspoor sideA bij sA naar het hoofdspoor sideB bij sB.
export function decodeCrossovers(list, R) {
  const out = []; if (!Array.isArray(list)) return out;
  for (const x of list) { const P = [x.a, x.b].map(([la, lo]) => { const [px, pz] = R.project(la / 1e6, lo / 1e6); const r = R.nearest(px, pz, 4); return r && r.dist < 15 ? [r.s, r.lat] : null; });
    if (!P[0] || !P[1] || Math.abs(P[1][1] - P[0][1]) < 3 || Math.abs(P[1][0] - P[0][0]) < 15) continue;
    const sideA = P[0][1] > P[1][1] ? 1 : -1; out.push({ sA: P[0][0], sB: P[1][0], sideA, sideB: -sideA, s0: Math.min(P[0][0], P[1][0]), s1: Math.max(P[0][0], P[1][0]) }); }
  out.sort((a, b) => a.s0 - b.s0); out.forEach((x, i) => { x.id = 'X' + (i + 1); }); return out;
}
// laterale ligging op een overloopwissel (vloeiende S-bocht van sideA·MAIN_LAT bij sA naar sideB·MAIN_LAT bij sB)
export function crossoverLat(x, s) { const u = Math.max(0, Math.min(1, (s - x.sA) / (x.sB - x.sA))); const k = u * u * (3 - 2 * u); return (x.sideA + (x.sideB - x.sideA) * k) * MAIN_LAT; }
export function sidingLat(sd, s) { const S = sd.S; let lo = 0, hi = S.length - 1; if (s <= S[0]) return sd.Lt[0]; if (s >= S[hi]) return sd.Lt[hi]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } const t = (s - S[lo]) / ((S[hi] - S[lo]) || 1); return sd.Lt[lo] + (sd.Lt[hi] - sd.Lt[lo]) * t; }

const gk = (x, z) => x * 131072 + z; /* uniek zolang |z| < 65536 cellen (16 000 km) */
export class Route {
  static defaultSpeedMode = 'balanced';
  constructor(data) {
    this.data = data; this.id = data.id;
    const cosLat = Math.cos(data.refLat * Math.PI / 180);
    this.project = (lat, lon) => [(lon - data.refLon) * cosLat * 111320, -(lat - data.refLat) * 110540];
    this.unproject = (x, z) => [data.refLat - z / 110540, data.refLon + x / (cosLat * 111320)];
    this.stations = data.stations.map(s => ({ ...s, p: this.project(s.lat, s.lon) }));
    this.stationById = Object.fromEntries(this.stations.map(s => [s.id, s]));
    this.exact = !!data.exact; this.gauge = data.gauge || 1.435; this.halfGauge = this.gauge / 2 + 0.0325;
    this.dem = data.dem ? (data.dem.composite ? new CompositeDem(data.dem, this) : new DemGrid(data.dem)) : null; // 6.0: reis over meerdere routes
    this._buildCenterline();
    this._buildStructures();
    this._buildElevation();
    this._buildLimits();
  }
  // echte tunnels/bruggen (OSM) en landsgrenzen op de booglengte afbeelden
  get mapB() { // schaal voor minikaarten (telefoon): bounding box van de route
    if (this._mapB) return this._mapB; let x0 = 1e18, x1 = -1e18, z0 = 1e18, z1 = -1e18; for (let i = 0; i < this.N; i += 50) { x0 = Math.min(x0, this.PX[i]); x1 = Math.max(x1, this.PX[i]); z0 = Math.min(z0, this.PZ[i]); z1 = Math.max(z1, this.PZ[i]); }
    const k = Math.max(x1 - x0, z1 - z0, 1) / 260; return (this._mapB = { x0, z0, k, cx: (x1 - x0) / k / 2, cz: (z1 - z0) / k / 2 }); }
  nearestSWin(x, z, sA, sB) { const i0 = Math.max(0, Math.floor(sA / DS)), i1 = Math.min(this.N - 1, Math.ceil(sB / DS)); let bi = i0, bd = 1e18; for (let i = i0; i <= i1; i++) { const d = (this.PX[i] - x) ** 2 + (this.PZ[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi * DS; }
  _buildStructures() {
    const S = (p, hint) => hint != null ? this.nearestSWin(...this.project(p.lat, p.lon), hint - 300, hint + 300) : this.nearestS(...this.project(p.lat, p.lon), true);
    const far = (p) => this.data.composite && (this.nearest(...this.project(p.lat, p.lon), 40)?.dist ?? 1e9) > 45; // reis: objecten van niet-gebruikte routedelen weglaten
    const iv = (list) => (list || []).filter(t => !far(t.a) && !far(t.b)).map(t => { const a = S(t.a, t.sa), b = S(t.b, t.sb); return { ...t, s0: Math.min(a, b), s1: Math.max(a, b) }; }).filter(t => t.s1 - t.s0 > 8).sort((a, b) => a.s0 - b.s0);
    this.tunnels = openStations(iv(this.data.tunnels), this.data.stations || [], (st) => (this.nearest(...this.project(st.lat, st.lon), 40)?.dist ?? 1e9) < 60 ? S(st, st.s) : null); this.bridges = iv(this.data.bridges);
    this.countries = (this.data.countries || []).filter(c => !this.data.composite || c.keep || !far(c)).map(c => ({ cc: c.cc, s: S(c, c.s) })).sort((a, b) => a.s - b.s); if (this.countries.length) this.countries[0].s = 0;
  }
  tunnelAt(s) { for (const t of this.tunnels) { if (s < t.s0) return null; if (s <= t.s1) return t; } return null; }
  bridgeAt(s, pad = 0) { for (const b of this.bridges) { if (s < b.s0 - pad) return null; if (s <= b.s1 + pad) return b; } return null; }
  // 0 buiten een tunnel, 1 dieper dan 'ramp' meter in de tunnel
  tunnelDepth(s, ramp = 70) { const t = this.tunnelAt(s); if (!t) return 0; return clamp(Math.min(s - t.s0, t.s1 - s) / ramp, 0, 1); }
  countryAt(s) { let cc = this.data.country || null; for (const c of this.countries) { if (c.s <= s) cc = c.cc; else break; } return cc; }
  // 8.0: OSM-doorloop achter kopstations keert soms om over het naastliggende spoor (180°-keerlus met straal < 10 m).
  // Zulke keerpunten worden verwijderd; wat achter het eerste/laatste station wegvalt wordt vervangen door een rechte uitloop.
  _dropHairpins(ctrl) {
    this._dropW = new Set();
    const rev = (a, b, c) => { const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], l = Math.hypot(ux, uz) * Math.hypot(vx, vz); return l > 1e-9 && (ux * vx + uz * vz) / l < -0.5; };
    const firstSt = ctrl.findIndex(c => c.station), lastSt = ctrl.length - 1 - [...ctrl].reverse().findIndex(c => c.station);
    let lostHead = 0, lostTail = 0, removed = 0;
    for (let guard = 0; guard < 4000; guard++) { let hit = -1;
      const ls = ctrl.length - 1 - [...ctrl].reverse().findIndex(c => c.station), fs = ctrl.findIndex(c => c.station);
      const far = (i, d) => { const p = ctrl[i].p; let j = i; do { j += d; } while (j > 0 && j < ctrl.length - 1 && Math.hypot(ctrl[j].p[0] - p[0], ctrl[j].p[1] - p[1]) < 12); return ctrl[Math.max(0, Math.min(ctrl.length - 1, j))].p; };
      for (let i = 1; i < ctrl.length - 1; i++) if ((!ctrl[i].station || i === ls || i === fs) && (rev(ctrl[i - 1].p, ctrl[i].p, ctrl[i + 1].p) || rev(far(i, -1), ctrl[i].p, far(i, 1)))) { hit = i; break; }
      if (hit < 0) break;
      const drop = c => { if (c.w) this._dropW.add(c.w); };
      // achter het laatste station: de rest van de staart is de terugkerende lus -> afknippen
      if (hit >= ls) { for (let k = hit; k < ctrl.length - 1; k++) { lostTail += Math.hypot(ctrl[k + 1].p[0] - ctrl[k].p[0], ctrl[k + 1].p[1] - ctrl[k].p[1]); drop(ctrl[k + 1]); } removed += ctrl.length - hit - 1; ctrl.length = hit + 1; continue; }
      if (hit <= fs) { for (let k = 0; k < hit; k++) { lostHead += Math.hypot(ctrl[k + 1].p[0] - ctrl[k].p[0], ctrl[k + 1].p[1] - ctrl[k].p[1]); drop(ctrl[k]); } removed += hit; ctrl.splice(0, hit); continue; }
      drop(ctrl[hit]); ctrl.splice(hit, 1); removed++; }
    const ext = (atEnd, m) => { m = Math.min(400, m); if (m < 50 || ctrl.length < 2) return; const p = atEnd ? ctrl[ctrl.length - 1].p : ctrl[0].p; let q = p; for (let k = 1; k < ctrl.length && Math.hypot(q[0] - p[0], q[1] - p[1]) < 120; k++) q = ctrl[atEnd ? ctrl.length - 1 - k : k].p; const dx = p[0] - q[0], dz = p[1] - q[1], l = Math.hypot(dx, dz) || 1; const n = Math.ceil(m / 50), add = []; for (let k = 1; k <= n; k++) add.push({ p: [p[0] + dx / l * 50 * k, p[1] + dz / l * 50 * k], ext: true }); if (atEnd) ctrl.push(...add); else ctrl.unshift(...add.reverse()); };
    ext(true, lostTail); ext(false, lostHead); this.hairpinsRemoved = removed; void firstSt; void lastSt;
  }
  _buildCenterline() {
    const data = this.data, wps = data.waypoints;
    const pts = wps.map(w => w.station ? this.stationById[w.station].p : this.project(w.lat, w.lon));
    const ctrl = [];
    const anchorLen = st => st.layout === 'hbf' ? 900 : 700;
    for (let i = 0; i < wps.length && this.exact; i++) { // echt tracé: alle punten gebruiken, stations liggen op het spoor
      const w = wps[i]; if (w.station) { const st = this.stationById[w.station]; const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)]; let bx = next[0] - prev[0], bz = next[1] - prev[1]; const bl = Math.hypot(bx, bz) || 1; st.bearing = [bx / bl, bz / bl]; ctrl.push({ p: pts[i], station: st.id }); } else ctrl.push({ p: pts[i], w });
    }
    for (let i = 0; i < wps.length && !this.exact; i++) {
      const w = wps[i];
      if (!w.station) {
        // tussenpunten die te dicht bij een station liggen worden weggelaten (station is recht)
        const near = this.stations.some(st => Math.hypot(st.p[0] - pts[i][0], st.p[1] - pts[i][1]) < anchorLen(st) + 300);
        if (!near) ctrl.push({ p: pts[i], w });
        continue;
      }
      const st = this.stationById[w.station], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let bx = next[0] - prev[0], bz = next[1] - prev[1]; const bl = Math.hypot(bx, bz); bx /= bl; bz /= bl;
      st.bearing = [bx, bz];
      const A = anchorLen(st), offs = i === 0 ? [-2400, -1600, -A, -A / 2, 0, A / 2, A] : i === wps.length - 1 ? [-A, -A / 2, 0, A / 2, A, 1600, 2400] : [-A, -A / 2, 0, A / 2, A];
      for (const o of offs) ctrl.push({ p: [st.p[0] + bx * o, st.p[1] + bz * o], station: o === 0 ? st.id : null });
    }
    if (this.exact) this._dropHairpins(ctrl);
    // dicht bemonsteren
    const dense = []; const P = ctrl.map(c => c.p);
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (this.exact ? 1 : 0.5)));
      for (let k = 0; k < n; k++) dense.push(catmull(p0[0] === p1[0] && p0[1] === p1[1] ? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]] : p0, p1, p2, (p3[0] === p2[0] && p3[1] === p2[1]) ? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]] : p3, k / n));
    }
    dense.push(P[P.length - 1]);
    const cum = new Float64Array(dense.length); for (let i = 1; i < dense.length; i++) cum[i] = cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    const L = cum[cum.length - 1]; this.L = L; const N = Math.floor(L / DS) + 1; this.N = N;
    const PX = new Float64Array(N), PZ = new Float64Array(N), TX = new Float32Array(N), TZ = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) { const t = i * DS; while (j < dense.length - 2 && cum[j + 1] < t) j++; const f = (t - cum[j]) / ((cum[j + 1] - cum[j]) || 1); PX[i] = lerp(dense[j][0], dense[j + 1][0], f); PZ[i] = lerp(dense[j][1], dense[j + 1][1], f); }
    for (let i = 0; i < N; i++) { const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2); const dx = PX[b] - PX[a], dz = PZ[b] - PZ[a], l = Math.hypot(dx, dz) || 1; TX[i] = dx / l; TZ[i] = dz / l; }
    Object.assign(this, { PX, PZ, TX, TZ });
    this._buildGrid();
    if (this.exact) { // monotoon langs het tracé (spiraaltunnels: het spoor kruist zichzelf, dus geen globale 'dichtstbijzijnde')
      let sp = 0; this.waypointS = wps.map((w, i) => { if (this._dropW && this._dropW.has(w)) return { w, s: sp }; sp = this.nearestSWin(pts[i][0], pts[i][1], sp - 20, sp + 400); return { w, s: sp }; });
      for (const { w, s } of this.waypointS) if (w.station) this.stationById[w.station].s = s;
      // 9.7.1: kopstation (tools/routegen/terminus971.mjs) – het OSM-stationspunt ligt bij de stootjukken; het perron ligt
      // ervóór. Het station (en dus perron, stopplaats en uitrijsein) schuift zo dat het perron 25 m voor het routeeinde stopt.
      const ord = this.stations.slice().sort((a, b) => a.s - b.s), fst = ord[0], lst = ord[ord.length - 1];
      for (const st of [fst, lst]) { if (!st?.terminus) continue; const half = (st.platformLen || 400) / 2; st.sOsm = st.s; st.bufferS = st === lst ? L : 0;
        st.s = st === lst ? Math.min(st.s, L - 25 - half) : Math.max(st.s, 25 + half); }
    } else {
      for (const st of this.stations) st.s = this.nearestS(st.p[0], st.p[1], true);
      this.waypointS = wps.map((w, i) => ({ w, s: this.nearestS(pts[i][0], pts[i][1], true) }));
    }
    this.stations.sort((a, b) => a.s - b.s);
    // rivieren
    this.rivers = (data.rivers || []).map(r => ({ ...r, P: r.points.map(([la, lo]) => this.project(la, lo)) }));
    this.crossings = [];
    for (const r of this.rivers) for (let k = 0; k < r.P.length - 1; k++) {
      for (let i = 0; i < N - 5; i += 5) {
        const t = segIntersect([PX[i], PZ[i]], [PX[i + 5], PZ[i + 5]], r.P[k], r.P[k + 1]);
        if (t !== null) this.crossings.push({ river: r, s: (i + 5 * t) * DS, width: r.width, level: r.level, name: r.name });
      }
    }
    this.villages = [];
    for (const { w, s } of this.waypointS) if (w.name && (this.data.villages || []).includes(w.name)) this.villages.push({ name: w.name, s, p: [this.PX[Math.round(s / DS)], this.PZ[Math.round(s / DS)]] });
    const nearOk = (la, lo) => !data.composite || (this.nearest(...this.project(la, lo), 40)?.dist ?? 1e9) < 120;
    this.yards = (data.yards || []).filter(y => nearOk(y.nearLat, y.nearLon)).map(y => ({ ...y, s: this.nearestS(...this.project(y.nearLat, y.nearLon), true) }));
    this.levelCrossings = (data.levelCrossings || []).filter(c => nearOk(c.lat, c.lon)).map(c => ({ ...c, s: this.nearestS(...this.project(c.lat, c.lon), true) }));
    this.crossovers = decodeCrossovers(data.crossovers, this); // 9.2: echte overloopwissels
    // 9.8 Infrastructure 3.0: echte kilometerpalen en wisseltypes uit OSM (tools/osm/trackside98.mjs, ODbL); opnieuw geprojecteerd
    const onTrack = (o, max) => { if (!o.pos) return null; const q = this.nearest(...this.project(o.pos[0], o.pos[1]), 40); return q && q.dist < max ? q : null; };
    this.milestones = (data.milestones || []).map(m => { const q = onTrack(m, 35); return q ? { km: m.km, s: q.s, side: Math.sign(q.lat) || -1, line: m.line, osm: m.osm } : null; }).filter(Boolean).sort((a, b) => a.s - b.s);
    this.osmSwitches = (data.osmSwitches || []).map(w => { const q = onTrack(w, 15); return q ? { s: q.s, off: q.lat, type: w.type, side: w.side, ref: w.ref, local: w.local, electric: w.electric, osm: w.osm } : null; }).filter(Boolean).sort((a, b) => a.s - b.s);
    this.sidings = decodeSidings(data.sidings, this); // 9.0: echte zij- en emplacementsporen (OSM via Overture, tools/routegen/sidings.mjs)
    if (this.stations.some(st => st.terminus)) this.sidings = this.sidings.filter(sd => !this.stations.some(st => st.terminus && !(sd.s1 < st.s - 380 || sd.s0 > st.s + 380))); // 9.7.1: zelfde stationszone-regel als de generator na het verschuiven van een kopstationperron
  }
  _buildElevation() {
    const N = this.N, keys = [];
    for (const { w, s } of this.waypointS) { if (this._dropW && this._dropW.has(w)) continue; const e = w.station ? this.stationById[w.station].elev : w.elev; if (e != null) keys.push([s, e]); }
    keys.sort((a, b) => a[0] - b[0]);
    const raw = new Float32Array(N); let k = 0;
    for (let i = 0; i < N; i++) { const s = i * DS; while (k < keys.length - 2 && keys[k + 1][0] < s) k++; const a = keys[k], b = keys[Math.min(k + 1, keys.length - 1)]; raw[i] = b[0] === a[0] ? a[1] : lerp(a[1], b[1], clamp((s - a[0]) / (b[0] - a[0]), 0, 1)); }
    if (this.exact) { // profiel komt al gladgemaakt uit DEM (tools/routegen); alleen kleine stapjes wegwerken
      let a = raw; const pre = new Float64Array(N + 1); for (let i = 0; i < N; i++) pre[i + 1] = pre[i] + a[i]; const W = 15, out = new Float32Array(N); for (let i = 0; i < N; i++) { const lo = Math.max(0, i - W), hi = Math.min(N, i + W + 1); out[i] = (pre[hi] - pre[lo]) / (hi - lo); }
      this.PY = out; return;
    }
    // bruggen: spoor boven het water houden
    for (const c of this.crossings) {
      const need = c.level + (c.width > 100 ? 10 : 6), half = c.width / 2 + 30;
      for (let i = 0; i < N; i++) { const d = Math.max(0, Math.abs(i * DS - c.s) - half); const req = need - d * 0.009; if (raw[i] < req) raw[i] = req; }
    }
    // stations vlak
    for (const st of this.stations) for (let i = 0; i < N; i++) { const d = Math.abs(i * DS - st.s); const w = 1 - smooth(500, 1200, d); if (w > 0) raw[i] = lerp(raw[i], st.elev, w); }
    // glad maken (glijdend gemiddelde ~600 m), twee keer
    let a = raw; for (let pass = 0; pass < 2; pass++) { const pre = new Float64Array(N + 1); for (let i = 0; i < N; i++) pre[i + 1] = pre[i] + a[i]; const W = 150, out = new Float32Array(N); for (let i = 0; i < N; i++) { const lo = Math.max(0, i - W), hi = Math.min(N, i + W + 1); out[i] = (pre[hi] - pre[lo]) / (hi - lo); } a = out; }
    for (const c of this.crossings) { const need = c.level + (c.width > 100 ? 10 : 6), half = c.width / 2 + 25; for (let i = 0; i < N; i++) { const req = need - Math.max(0, Math.abs(i * DS - c.s) - half) * 0.008; if (a[i] < req) a[i] = req; } }
    this.PY = a;
  }
  // 9.5 Speed Engine 5.0 (src/world/speedEngine.js): echte/benaderde baanvaksnelheid, robuuste boogstraal, samengevoegde zones met bron
  _buildLimits() {
    const p = buildSpeedProfile(this, { mode: this.speedMode || Route.defaultSpeedMode, LB, overrides: Route.overridesFor?.(this.id) });
    this.limLine = p.line; this.limLzb = p.lzb; this.radius = p.radius; this.speedZones = p.zones; this.limNominal = p.nominal; this.limCurve = p.curveV; this.speedMode = p.mode;
  }
  setSpeedMode(mode) { this.speedMode = mode; this._buildLimits(); return this; }
  zoneAt(s) { const z = this.speedZones; let lo = 0, hi = z.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (z[m].s0 <= s) lo = m; else hi = m - 1; } return z[lo]; }
  // RC2 Memory Engine 2.0: numerieke rastersleutels (vroeger een nieuwe string per bekeken cel: tot 225 per oproep, miljoenen per minuut)
  _buildGrid() {
    const C = 250, g = new Map(); this.gridC = C;
    for (let i = 0; i < this.N; i += 4) { const key = gk(Math.floor(this.PX[i] / C), Math.floor(this.PZ[i] / C)); if (!g.has(key)) g.set(key, []); g.get(key).push(i); }
    this.grid = g;
  }
  // --- queries ---
  frame(s, out = {}) {
    s = clamp(s, 0, this.L - 0.001); const f = s / DS, i = Math.min(this.N - 2, Math.floor(f)), t = f - i;
    out.x = this.PX[i] + (this.PX[i + 1] - this.PX[i]) * t; out.z = this.PZ[i] + (this.PZ[i + 1] - this.PZ[i]) * t; out.y = this.PY[i] + (this.PY[i + 1] - this.PY[i]) * t;
    let tx = this.TX[i] + (this.TX[i + 1] - this.TX[i]) * t, tz = this.TZ[i] + (this.TZ[i + 1] - this.TZ[i]) * t; const l = Math.hypot(tx, tz) || 1;
    out.tx = tx / l; out.tz = tz / l; return out;
  }
  pos(s, lat, dy = 0, out = {}) { const f = this.frame(s, _F); out.x = f.x - f.tz * lat; out.z = f.z + f.tx * lat; out.y = f.y + dy; return out; }
  heading(s) { const f = this.frame(s, _F); return Math.atan2(-f.tz, f.tx); } // yaw zodat lokale +x langs +s wijst
  elev(s) { return this.frame(s, _F).y; }
  grade(s) { return (this.elev(s + 10) - this.elev(s - 10)) / 20; }
  radiusAt(s) { return this.radius[clamp(Math.floor(s / LB), 0, this.radius.length - 1)]; }
  curveSign(s) { let da = this.heading(clamp(s + 20, 0, this.L)) - this.heading(clamp(s - 20, 0, this.L)); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; return Math.sign(da); }
  lineLimit(s) { return this.limLine[clamp(Math.floor(s / LB), 0, this.limLine.length - 1)]; }
  lzbLimit(s) { return this.limLzb[clamp(Math.floor(s / LB), 0, this.limLzb.length - 1)]; }
  // dichtstbijzijnde s (en laterale afstand) voor een wereldpunt
  nearestS(x, z, force = false) { const r = this.nearest(x, z, force ? 40 : 6); return r ? r.s : 0; }
  nearest(x, z, maxRing = 6) {
    const C = this.gridC, cx = Math.floor(x / C), cz = Math.floor(z / C); let best = -1, bd = 1e18;
    for (let ring = 0; ring <= maxRing && best < 0; ring++) {
      for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
        const l = this.grid.get(gk(cx + a, cz + b)); if (!l) continue;
        for (const i of l) { const d = (this.PX[i] - x) ** 2 + (this.PZ[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0 && ring < maxRing) { // één extra ring voor correctheid
        for (let a = -ring - 1; a <= ring + 1; a++) for (let b = -ring - 1; b <= ring + 1; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== ring + 1) continue; const l = this.grid.get(gk(cx + a, cz + b)); if (!l) continue; for (const i of l) { const d = (this.PX[i] - x) ** 2 + (this.PZ[i] - z) ** 2; if (d < bd) { bd = d; best = i; } } }
      }
    }
    if (best < 0) return null;
    let bi = best; for (let i = Math.max(0, best - 4); i <= Math.min(this.N - 1, best + 4); i++) { const d = (this.PX[i] - x) ** 2 + (this.PZ[i] - z) ** 2; if (d <= bd) { bd = d; bi = i; } }
    const tx = this.TX[bi], tz = this.TZ[bi], dx = x - this.PX[bi], dz = z - this.PZ[bi];
    const along = dx * tx + dz * tz; const s = clamp(bi * DS + along, 0, this.L); const lat = -dx * tz + dz * tx;
    return { s, lat, dist: Math.abs(lat) };
  }
  stationAt(s, range = 600) { return this.stations.find(st => Math.abs(st.s - s) < range) || null; }
}
const _F = {};

// RC2+: stations die in OSM binnen een tunnel/overkapping liggen maar in het spel een betreedbaar stationsgebouw naast de sporen hebben.
// VEREENVOUDIGING (gedocumenteerd in docs/STATIONS-RC2.md): de tunnel wordt over de perronlengte + 40 m aan beide kanten opengeknipt,
// zodat sporen, perrons en het gebouw daglicht krijgen en vanuit de lucht zichtbaar zijn. In werkelijkheid liggen de perrons van
// Brussel-Centraal onder het Horta-gebouw en een plaat (Noord-Zuidverbinding) en ligt Lille-Europe onder een betonnen overkapping.
export const OPEN_STATIONS = new Set(['brussel-centraal', 'lille-europe']);
export function openStations(tunnels, stations, sOf) {
  let out = tunnels;
  for (const st of stations) { const k = String(st.id || '').split(':').pop(); if (!OPEN_STATIONS.has(k) || st.lat == null) continue;
    const sc = sOf(st); if (sc == null) continue; const h = (st.platformLen || 300) / 2 + 40, a = sc - h, b = sc + h; const next = [];
    for (const t of out) { if (t.s1 <= a || t.s0 >= b) { next.push(t); continue; } if (t.s0 < a - 8) next.push({ ...t, s1: a, openCut: k }); if (t.s1 > b + 8) next.push({ ...t, s0: b, openCut: k }); }
    out = next; }
  return out.sort((p, q) => p.s0 - q.s0);
}

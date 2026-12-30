// 9.3 Showcase-steden: stadsdata (Overture Maps / OSM, zie tools/import/overture_city.py) laden en projecteren
// op het vlak van de actieve route (route.project), met een ruimtelijk raster van CELL meter.
export const CELL = 160;
export const CITY_IDS = ['oostende', 'brugge', 'gent', 'brussel', 'antwerpen', 'luik'];
// bbox in lon/lat (gelijk aan tools/import/overture_city.py) om zonder download te weten of een route een stad raakt
export const CITY_BBOX = {
  oostende: [2.875, 51.195, 2.960, 51.245], brugge: [3.195, 51.190, 3.250, 51.225], gent: [3.690, 51.025, 3.745, 51.065],
  brussel: [4.330, 50.825, 4.395, 50.870], antwerpen: [4.385, 51.200, 4.435, 51.235], luik: [5.555, 50.615, 5.600, 50.655],
};

function decode(flat, proj) { const out = []; let a = 0, b = 0; for (let i = 0; i + 1 < flat.length; i += 2) { a += flat[i]; b += flat[i + 1]; out.push(proj(b / 1e6, a / 1e6)); } return out; }
const key = (gx, gz) => gx + ',' + gz;
export function polyArea(P) { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return a / 2; }
export function pointInPoly(x, z, P) { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }
export function distToSeg(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz; let t = L2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t)); const x = ax + dx * t, z = az + dz * t; return { d: Math.hypot(px - x, pz - z), t, x, z }; }

// 9.3: brugdek – lineair tussen de hoogten aan beide uiteinden, met een aanloop van 8 m (geen trede aan de brugkop).
// Gedeeld door de weergave (streets.js) en de loopvloer (cityWalk.js), zodat wat je ziet en waar je loopt gelijk is.
export function bridgeDeckY(r, s, H) { if (!r._bL) { let L = 0; for (let i = 1; i < r.P.length; i++) L += Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1]); r._bL = L || 1; r._ya = H(r.P[0][0], r.P[0][1]); r._yb = H(r.P[r.P.length - 1][0], r.P[r.P.length - 1][1]); }
  const L = r._bL, u = Math.max(0, Math.min(1, s / L)), ramp = Math.min(1, s / 8, (L - s) / 8); return r._ya + (r._yb - r._ya) * u + 0.11 + 0.49 * Math.max(0, ramp); }
export function alongRoad(r, x, z) { let best = null, acc = 0; for (let i = 0; i + 1 < r.P.length; i++) { const a = r.P[i], b = r.P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L); t = Math.max(0, Math.min(1, t)); const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (!best || d < best.d) best = { d, s: acc + L * t }; acc += L; } return best ? best.s : 0; }
// rijbaanbreedte (m) per wegklasse; voetpaden apart
export const ROAD_W = { motorway: 11, trunk: 9, primary: 8, secondary: 7, tertiary: 6.4, residential: 5.6, living_street: 5, unclassified: 5, service: 3.6, pedestrian: 6, footway: 2, path: 1.8, cycleway: 2, steps: 2.2, track: 3, unknown: 4, bridleway: 2 };
export const CAR_ROADS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified', 'service', 'unknown']);
export const SIDEWALK = { primary: 2.6, secondary: 2.4, tertiary: 2.2, residential: 1.9, unclassified: 1.6 };

export class CityData {
  constructor(id, raw, route) {
    this.id = id; this.license = raw.source; /* RC2 Memory Engine 2.0: de ruwe JSON wordt niet bewaard (alleen nodig tijdens de opbouw) */ const proj = this.proj = (lat, lon) => route.project(lat, lon);
    this.grid = new Map(); const cellOf = (x, z) => { const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); let c = this.grid.get(k); if (!c) this.grid.set(k, c = { k, gx: Math.floor(x / CELL), gz: Math.floor(z / CELL), b: [], r: [], i: [], t: [], poly: [], p: [] }); return c; };
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity; const ext = (x, z) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; };
    // gebouwen
    this.buildings = [];
    for (const r of raw.buildings || []) {
      if (r.k !== 'P' || r.u) continue; const P = decode(r.g[0], proj); if (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.05) P.pop(); if (P.length < 3) continue;
      let a = polyArea(P); if (Math.abs(a) < 8) continue; if (a < 0) { P.reverse(); a = -a; }
      let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; ext(p[0], p[1]); } cx /= P.length; cz /= P.length;
      const b = { id: this.buildings.length, P, cx, cz, area: a, h: r.h || 0, mh: r.mh || 0, floors: r.f || 0, cls: r.c || '', roof: r.rs || '', roofH: r.rh || 0, name: r.n || '', fc: r.fc, fm: r.fm, rm: r.rm, rc: r.rc };
      this.buildings.push(b); cellOf(cx, cz).b.push(b);
    }
    // straten, spoor, tram; knooppunten tellen (connector → aantal segmenten) voor kruispunten
    this.roads = []; this.conn = new Map();
    for (const r of raw.segments || []) {
      if (r.k !== 'L') continue; const P = decode(r.g, proj); if (P.length < 2) continue; const t = r.t, c = r.c || 'unknown';
      const s = { id: this.roads.length, P, t, cls: c, sub: r.sc, name: r.n || '', one: r.one, bridge: !!r.b, tunnel: !!r.tu, cn: r.cn || [], w: t === 'rail' ? (c === 'tram' ? 2.6 : 3.4) : ROAD_W[c] ?? 4 };
      this.roads.push(s); for (const [id] of s.cn) if (id) { const L = this.conn.get(id) || []; L.push(s); this.conn.set(id, L); }
      for (const p of P) ext(p[0], p[1]);
      const m = P[Math.floor(P.length / 2)]; cellOf(m[0], m[1]).r.push(s);
    }
    // infrastructuur (punten) en lijnen/vlakken (hekken, pieren, perrons)
    this.infra = [];
    for (const r of raw.infrastructure || []) {
      if (r.k === 'T') { const [p] = decode(r.g, proj); const o = { x: p[0], z: p[1], s: r.s, c: r.c, n: r.n || '' }; this.infra.push(o); cellOf(o.x, o.z).i.push(o); }
      else if (r.k === 'L' || r.k === 'P') { const P = r.k === 'L' ? decode(r.g, proj) : decode(r.g[0], proj); if (P.length < 2) continue; const o = { line: P, poly: r.k === 'P', s: r.s, c: r.c, n: r.n || '' }; const m = P[Math.floor(P.length / 2)]; this.infra.push(o); cellOf(m[0], m[1]).i.push(o); }
    }
    // land (bomen, bomenrijen, strand, bos), landgebruik (parken, pleinen), water (zee: is_salt)
    this.trees = []; this.polys = [];
    const addPoly = (kind, r, sub) => { for (const ring0 of [r.g[0]]) { const P = decode(ring0, proj); if (P.length < 3) continue; const holes = (r.g.slice(1) || []).map(h => decode(h, proj)); let a = polyArea(P); if (a < 0) P.reverse(); a = Math.abs(a); let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
      const o = { kind, sub, P, holes, area: a, cx, cz, name: r.n || '' }; this.polys.push(o); // groot vlak: in elke cel die de bbox raakt
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } o.bb = [x0, z0, x1, z1];
      for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) cellOf((gx + 0.5) * CELL, (gz + 0.5) * CELL).poly.push(o); } };
    for (const r of raw.land || []) {
      if (r.k === 'T' && r.s === 'tree') { const [p] = decode(r.g, proj); const o = { x: p[0], z: p[1] }; this.trees.push(o); cellOf(o.x, o.z).t.push(o); }
      else if (r.k === 'L' && r.c === 'tree_row') { const P = decode(r.g, proj); for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); for (let d = 0; d < L; d += 9) { const o = { x: ax + (bx - ax) * d / L, z: az + (bz - az) * d / L, row: true }; this.trees.push(o); cellOf(o.x, o.z).t.push(o); } } }
      else if (r.k === 'P') addPoly(r.c === 'beach' || r.s === 'sand' ? 'sand' : r.s === 'forest' ? 'forest' : r.s === 'grass' || r.s === 'shrub' ? 'grass' : r.s === 'wetland' ? 'grass' : 'land', r, r.c);
    }
    for (const r of raw.land_use || []) if (r.k === 'P') { const k = /plaza|pedestrian/.test(r.c) ? 'plaza' : /park|village_green|grass|garden|playground|cemetery|golf/.test(r.c) || r.s === 'park' ? 'grass' : r.c === 'pitch' ? 'pitch' : null; if (k) addPoly(k, r, r.c); }
    for (const r of raw.water || []) if (r.k === 'P') addPoly(r.salt || r.s === 'ocean' || r.s === 'physical' ? 'sea' : 'water', r, r.c);
    // POI's: categorie + positie (namen worden niet als merk gebruikt; winkels krijgen fictieve namen)
    this.places = [];
    for (const r of raw.places || []) { if (r.k !== 'T') continue; const [p] = decode(r.g, proj); const o = { x: p[0], z: p[1], cat: r.cat || '', tax: r.tax || [], name: r.n || '' }; this.places.push(o); cellOf(o.x, o.z).p.push(o); }
    this.bounds = [minX, minZ, maxX, maxZ];
    this.assignShops();
  }
  // POI → gebouw (begane grond) zodat gevels een winkelpui of horecapui krijgen
  assignShops() {
    for (const p of this.places) { const kind = shopKind(p.cat, p.tax); if (!kind) continue; p.kind = kind;
      let best = null, bd = 14; for (const c of this.cellsAround(p.x, p.z, 1)) for (const b of c.b) { const d = Math.hypot(b.cx - p.x, b.cz - p.z); if (d > 60) continue; if (pointInPoly(p.x, p.z, b.P)) { best = b; bd = 0; break; } let e = Infinity; for (let i = 0, j = b.P.length - 1; i < b.P.length; j = i++) e = Math.min(e, distToSeg(p.x, p.z, b.P[j][0], b.P[j][1], b.P[i][0], b.P[i][1]).d); if (e < bd) { bd = e; best = b; } }
      if (best) { (best.shops ||= []).push(p); p.building = best; } }
  }
  cellsAround(x, z, r) { const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), out = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const c = this.grid.get(key(gx + i, gz + j)); if (c) out.push(c); } return out; }
  // gebied waar de stadslaag de bodem tekent: gebouwen/straten + zee- en strandvlakken (zee ligt buiten de gebouwengrens)
  groundRect() { let [a, b, c, d] = this.bounds; for (const p of this.polys) if (p.kind === 'sea' || p.kind === 'sand') { a = Math.min(a, p.bb[0]); b = Math.min(b, p.bb[1]); c = Math.max(c, p.bb[2]); d = Math.max(d, p.bb[3]); } return [a, b, c, d]; }
  contains(x, z, pad = 0) { const [a, b, c, d] = this.bounds; return x >= a - pad && x <= c + pad && z >= b - pad && z <= d + pad; }
  junction(id, self) { const L = this.conn.get(id); if (!L) return false; return L.some(s => s !== self && s.t === 'road' && CAR_ROADS.has(s.cls)); }
  stats() { const n = (o, f) => o.filter(f).length; return { buildings: this.buildings.length, roads: n(this.roads, r => r.t === 'road'), tram: n(this.roads, r => r.t === 'rail' && r.cls === 'tram'), infra: this.infra.length, trees: this.trees.length, polys: this.polys.length, places: this.places.length, shops: n(this.places, p => p.kind) }; }
}
// POI-categorie → soort pui (en interieur)
export function shopKind(cat, tax = []) {
  const c = (cat || '') + ' ' + tax.join(' ');
  if (/bakery|pastry|patisserie/.test(c)) return 'bakery';
  if (/supermarket|grocery|convenience|food_and_beverage_store/.test(c)) return 'grocery';
  if (/fashion|apparel|clothing|shoe|jewel/.test(c)) return 'fashion';
  if (/electronics|computer|mobile_phone|appliance/.test(c)) return 'electronics';
  if (/hotel|lodging|hostel|guest_house|bed_and_breakfast/.test(c)) return 'hotel';
  if (/cafe|coffee|tea_room/.test(c)) return 'cafe';
  if (/restaurant|eatery|bistro|brasserie|fast_food|pizza|seafood|ice_cream/.test(c)) return 'restaurant';
  if (/\bbar\b|pub|tavern|wine_bar|cocktail/.test(c)) return 'bar';
  if (/pharmacy|drug/.test(c)) return 'pharmacy';
  if (/book|stationery|newsagent|gift|souvenir|toy|sporting_goods|hardware|home_and_garden|florist|flower|optic|beauty|personal_care|shopping|store|shop/.test(c)) return 'shop';
  if (/bank|financial|credit_union|atm/.test(c)) return 'bank';
  return null;
}
// RC2 Memory Engine 2.0: de cache hield vroeger elke stad per route voor altijd vast (bij elke naadloze routeovergang een
// extra kopie). Nu: alleen steden van de laatste CACHE_ROUTES routes (huidige + vooraf geladen volgende route).
const CACHE = new Map(), CACHE_ROUTES = 2, recent = [];
export function dropCity(id, routeId) { CACHE.delete(id + routeId); }
export function cityCacheInfo() { return { entries: CACHE.size, routes: [...recent] }; }
export function releaseCities(keep = []) { for (const [k, c] of CACHE) if (!keep.includes(c.routeId)) CACHE.delete(k); for (let i = recent.length - 1; i >= 0; i--) if (!keep.includes(recent[i])) recent.splice(i, 1); }
export async function loadCity(id, route, base) {
  const i = recent.indexOf(route.id); if (i) { if (i > 0) recent.splice(i, 1); recent.unshift(route.id); if (recent.length > CACHE_ROUTES) releaseCities(recent.slice(0, CACHE_ROUTES)); }
  if (CACHE.has(id + route.id)) return CACHE.get(id + route.id);
  const t0 = performance.now(), url = new URL(`data/world/city/${id}.json`, base); const res = await fetch(url); const t1 = performance.now(); let raw = await res.json(); const t2 = performance.now(); const C = new CityData(id, raw, route); raw = null; C.routeId = route.id; CACHE.set(id + route.id, C);
  C.loadT = { fetch: Math.round(t1 - t0), json: Math.round(t2 - t1), build: Math.round(performance.now() - t2) }; return C; // 10.2 laadtijddiagnose
}
// 10.2 Instant Loading: welke steden mogen bij de start meteen slapen? pre = rects.json-item van de route (al gecontroleerd op
// projectiereferentie), start = {x, z} startpunt, R0 = afstand (m) tot de stadsrand waarbinnen een stad toch meteen laadt.
export function deferredCities(ids, pre, start, R0) {
  if (!pre || !start || !Number.isFinite(start.x) || !Number.isFinite(start.z)) return [];
  const d = (b) => Math.hypot(Math.max(b[0] - start.x, 0, start.x - b[2]), Math.max(b[1] - start.z, 0, start.z - b[3]));
  return ids.filter(id => pre[id]?.r?.length === 4 && pre[id]?.b?.length === 4 && d(pre[id].r) > R0);
}
// welke showcasestad ligt op (of naast) deze route? (lon/lat-bbox tegen de routepunten)
export function citiesForRoute(data) {
  const pts = []; const byid = Object.fromEntries((data.stations || []).map(s => [s.id, s]));
  for (const w of data.waypoints || []) { const p = w.station ? byid[w.station] || w : w; if (p && p.lon != null) pts.push([p.lon, p.lat]); }
  for (const s of data.stations || []) if (s.lon != null) pts.push([s.lon, s.lat]);
  return CITY_IDS.filter(id => { const [a, b, c, d] = CITY_BBOX[id]; return pts.some(([x, y]) => x >= a && x <= c && y >= b && y <= d); });
}

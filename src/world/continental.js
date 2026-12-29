// Continental World Engine (6.0) – één gemeenschappelijk geografisch coördinatensysteem over routegrenzen heen.
//
// Elke route in data/routes/ heeft zijn eigen lokale projectie (equirectangulair rond refLat/refLon). Hoogtedata (DEM),
// landgebruikraster en OSM-objecten (gebouwen, wegen, water) zijn in die lokale coördinaten opgeslagen.
// Dit module:
//   1. stelt uit meerdere routes één doorlopende reisroute samen (composeJourney): het spoor loopt over de
//      overgangsstations heen, zonder nieuwe route te laden of de trein te verplaatsen;
//   2. projecteert alle bronnen tijdens het spelen naar het gemeenschappelijke stelsel van de reis
//      (CompositeDem, CompositeLandCover, compositeFeatures), zonder de brondata te dupliceren.
// Puur (geen DOM/three): draait in de hoofdthread én in de terreinworker.
import { _t } from '../core/i18n.js';
import { DemGrid } from './dem.js';
import { LandCover } from './landcover.js';

const KX = 111320, KZ = 110540;
// affiene afbeelding gemeenschappelijk stelsel (M) -> bronstelsel (S); beide equirectangulair
export function affine(M, S) {
  const cm = Math.cos(M.refLat * Math.PI / 180), cs = Math.cos(S.refLat * Math.PI / 180);
  const ax = cs / cm, bx = (M.refLon - S.refLon) * cs * KX, bz = (S.refLat - M.refLat) * KZ;
  return { ax, bx, bz, toS: (x, z) => [ax * x + bx, z + bz], toM: (x, z) => [(x - bx) / ax, z - bz] };
}

// ------------------------------------------------------------------ reis samenstellen
// segs: [{ data, from?, to? }] in rijvolgorde; from/to = station-id in DIE route waar de reis het segment binnenkomt/verlaat.
export function composeJourney(segs, meta = {}) {
  if (segs.length < 2) throw new Error(_t('een reis heeft minstens twee routes nodig'));
  const gauge = segs[0].data.gauge || 1.435;
  for (const g of segs) { if (Math.abs((g.data.gauge || 1.435) - gauge) > 0.01) throw new Error(_t('spoorwijdte verschilt:') + ' ' + g.data.id); if (!g.data.exact) throw new Error(_t('alleen OSM-tracés (exact) zijn samenstelbaar:') + ' ' + g.data.id); }
  const refLat = segs.reduce((a, g) => a + g.data.refLat, 0) / segs.length, refLon = segs.reduce((a, g) => a + g.data.refLon, 0) / segs.length;
  const wps = [], stations = [], stIds = new Map(), speed = [], overrides = [], tunnels = [], bridges = [], countries = [], rivers = [], yards = [], sidings = [], crossovers = [], milestones = [], osmSwitches = [], lcs = [], villages = [], parts = [], segments = [];
  let prevJunction = null, trimCount = 0; // { id in gecombineerde lijst }
  segs.forEach((g, k) => {
    const d = g.data, W = d.waypoints, idx = (sid) => { const i = W.findIndex(w => w.station === sid); if (i < 0) throw new Error(_t('station {s} ligt niet op {r}', { s: sid, r: d.id })); return i; };
    let e = g.from ? idx(g.from) : null, x = g.to ? idx(g.to) : null;
    if (e === null) e = x > W.length / 2 ? 0 : W.length - 1; if (x === null) x = e < W.length / 2 ? W.length - 1 : 0;
    const fwd = x >= e, slice = fwd ? W.slice(e, x + 1) : W.slice(x, e + 1).reverse();
    const sById = Object.fromEntries(d.stations.map(s => [s.id, s]));
    // overgangszone: in een station liggen het aankomst- en vertrekspoor van twee routes vaak op verschillende perronsporen.
    // Binnen TRIM meter van het overgangsstation worden de niet-station-punten weggelaten; de spline verbindt dan vloeiend.
    const TRIM = meta.trim ?? 400, dist = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180) * KX, (a.lat - b.lat) * KZ);
    const jIn = k > 0 ? (slice[0].station ? sById[slice[0].station] : slice[0]) : null, jOut = k < segs.length - 1 ? (slice[slice.length - 1].station ? sById[slice[slice.length - 1].station] : slice[slice.length - 1]) : null;
    const trimmed = (w) => !w.station && w.lat != null && ((jIn && dist(w, jIn) < TRIM) || (jOut && dist(w, jOut) < TRIM));
    const local = new Map(); // station-id in bron -> id in reis
    slice.forEach((w, i) => {
      if (k > 0 && i === 0) { if (w.station) local.set(w.station, prevJunction); return; } // overgangsstation: al toegevoegd door het vorige segment
      if (w.station) { let id = w.station; if (stIds.has(id)) id = d.id + ':' + id; local.set(w.station, id); stIds.set(id, true); stations.push({ ...sById[w.station], id, seg: k }); wps.push({ ...w, station: id }); }
      else if (!trimmed(w)) wps.push(w); else trimCount++;
    });
    const last = slice[slice.length - 1]; prevJunction = last.station ? local.get(last.station) : null;
    if (k < segs.length - 1 && !prevJunction) throw new Error(_t('segment {s} eindigt niet op een station', { s: d.id }));
    segments.push({ id: d.id, name: d.name, country: d.country, protection: d.protection, electrification: d.electrification, fwd, until: k < segs.length - 1 ? prevJunction : null });
    // 10.1: gedocumenteerde vaste limieten (bv. Kanaaltunnel 160 km/h) gaan mee in de reis. Alleen zones met coördinaten (a/b):
    // die worden op de samengestelde route opnieuw geprojecteerd; s0/s1 geldt in het bronstelsel en blijft weg. Vroeger vergeten,
    // waardoor Eurostar-reizen 300 km/h door de Kanaaltunnel toelieten.
    overrides.push(...(d.speedOverrides || []).filter(z => Array.isArray(z.a) && Array.isArray(z.b)).map(z => ({ a: z.a, b: z.b, kmh: z.kmh, lzb: z.lzb, why: z.why })));
    for (const p of d.speedProfile || []) { const a = local.get(p.from), b = local.get(p.to); if (a && b && a !== b) speed.push(fwd ? { ...p, from: a, to: b } : { ...p, from: b, to: a }); }
    const strip = (t) => { const o = { ...t, seg: k }; delete o.sa; delete o.sb; delete o.s; return o; }; // s-hints gelden in het bronstelsel: weg
    tunnels.push(...(d.tunnels || []).map(strip)); bridges.push(...(d.bridges || []).map(strip));
    // landsgrenzen: markering = "vanaf hier land cc" in rijrichting. Bij een omgekeerd segment wordt een grens het begin van het
    // VORIGE land; het segment begint in het land van zijn laatste markering. Eerste markering = begin van het gebruikte stuk.
    const C0 = (d.countries || []).map(strip), start = slice.find(w => w.lat != null) || slice[0], first = { lat: start.lat ?? sById[start.station]?.lat, lon: start.lon ?? sById[start.station]?.lon };
    if (fwd) { const c = C0.map((c, i) => i === 0 ? { ...c, ...first, keep: true } : c); if (!c.length) c.push({ cc: d.country, ...first, keep: true, seg: k }); countries.push(...c); }
    else { const c = [{ cc: C0.length ? C0[C0.length - 1].cc : d.country, ...first, keep: true, seg: k }]; for (let i = C0.length - 1; i >= 1; i--) c.push({ ...C0[i], cc: C0[i - 1].cc }); countries.push(...c); }
    rivers.push(...(d.rivers || [])); yards.push(...(d.yards || [])); sidings.push(...(d.sidings || [])); crossovers.push(...(d.crossovers || [])); milestones.push(...(d.milestones || [])); osmSwitches.push(...(d.osmSwitches || [])); lcs.push(...(d.levelCrossings || [])); villages.push(...(d.villages || []));
    parts.push({ id: d.id, refLat: d.refLat, refLon: d.refLon, dem: d.dem || null });
  });
  const ids = segs.map(g => g.data.id), uniq = (a) => [...new Set(a.filter(Boolean))];
  return {
    id: meta.id || 'reis:' + ids.join('+'), name: meta.name || segs.map(g => g.data.name).join(' · '), kbs: uniq(segs.map(g => g.data.kbs)).join(' / '),
    country: segs[0].data.country, countries, exact: true, gauge, rack: segs.find(g => g.data.rack)?.data.rack || null,
    electrification: uniq(segs.map(g => g.data.electrification)).join(' / '), protection: uniq(segs.map(g => g.data.protection)).join(' / '),
    refLat, refLon, composite: true, segments,
    note: _t('Doorlopende reis samengesteld uit {ids} (Continental World Engine 6.0).', { ids: ids.join(', ') }) + ' ' + routeNote(segs[0].data.note),
    provenance: { composedFrom: ids, junctionBlendM: meta.trim ?? 400, junctionPointsInterpolated: trimCount, sources: segs.map(g => g.data.provenance || null) },
    waypoints: wps, stations, speedProfile: speed, speedOverrides: overrides.length ? overrides : undefined, rivers, yards, sidings, crossovers, milestones, osmSwitches, levelCrossings: lcs, villages: uniq(villages), tunnels, bridges,
    dem: { composite: true, parts },
  };
}
// 10.1: productcode van de doorgaande lijn volgens de trein die ze rijdt (vroeger altijd 'EC', ook voor Eurostar, TGV en ICE).
// Alleen voor de doorgaande lijn; de segmentlijnen houden hun eigen product uit de routedienstregeling.
export function throughProduct(train, countries = []) {
  const id = String(train?.id || ''), fam = String(train?.family || '');
  if (id === 'eurostar' || fam === 'velaro_e320') return { product: 'EST', label: 'Eurostar' };
  if (fam.startsWith('tgv')) return { product: 'TGV', label: 'TGV' };
  if (id.startsWith('ice') || fam.startsWith('ice')) return { product: 'ICE', label: 'ICE' };
  if (id.includes('railjet')) return { product: 'RJ', label: 'Railjet' };
  if (train?.cat === 'regional') return countries.length && countries.every(c => c === 'BE') ? { product: 'IC', label: 'InterCity' } : { product: 'RE', label: 'Regional-Express' };
  return { product: 'EC', label: 'EuroCity' };
}
// dienstregeling van een reis: de lijnen van elk segment (haltes omgezet naar reis-id's) + één doorgaande lijn
export function composeTimetable(journey, tts, opts = {}) {
  const idOf = new Map(); for (const st of journey.stations) idOf.set(st.seg + ':' + (st.id.includes(':') ? st.id.split(':').pop() : st.id), st.id);
  const map = (k, sid) => idOf.get(k + ':' + sid) || (journey.stations.some(s => s.id === sid) ? sid : null);
  const lines = [];
  tts.forEach((tt, k) => { for (const L of (tt?.lines || [])) { const dirs = []; for (const d of L.dirs) { const mk = d.stops.map(s => map(k, s)), keep = mk.map((x, i) => x ? i : -1).filter(i => i >= 0), stops = keep.map(i => mk[i]); if (stops.length < 2) continue; const cd = journey.segments[k].fwd ? d.dir : -d.dir, n = journey.segments.length;
      // 9.7.1: een segmentlijn mag alleen aan de buitenrand van de reis van/naar de rand rijden. Aan een binnengrens (overgang
      // naar het volgende segment) begint/eindigt ze aan haar eerste/laatste halte; anders reed bv. een stoptrein
      // Amsterdam–Rotterdam door tot Brussel en liep het verkeer vast (gemeten: 64 vastgelopen treinen op 70, ook in 9.7).
      const inEntry = cd > 0 ? k > 0 : k < n - 1, inExit = cd > 0 ? k < n - 1 : k > 0, e = { ...d, dir: cd, stops }; if (d.trips && keep.length !== d.stops.length) e.trips = d.trips.map(tr => ({ ...tr, t: keep.map(i => tr.t[i]) })); // GTFS-tijden per halte mee filteren
      // haltes staan al in rijvolgorde: alleen de richting keert om (9.7.1-fix: de lijst werd ook omgekeerd)
      if (inEntry && e.start === 'edge') delete e.start; if (inExit) { if (e.end === 'edge') delete e.end; e.noCont = true; } dirs.push(e); } if (dirs.length) lines.push({ ...L, id: journey.segments[k].id + ':' + L.id, dirs }); } });
  const big = journey.stations.filter(s => s.layout === 'hbf' || s.cat >= 3 || journey.segments.some(g => g.until === s.id)).map(s => s.id);
  const P = throughProduct(opts.train, opts.countries); // 10.1: product van de trein die de reis rijdt (Eurostar is geen EuroCity)
  if (big.length >= 2 && (opts.trains || []).length) lines.unshift({ id: 'EC-reis', product: P.product, label: P.label /* productnaam, taalneutraal */, trains: opts.trains || [], every: 120, dwell: 120, freight: false, through: true,
    dirs: [{ dir: 1, first: '06:10', last: '20:10', stops: big, origin: journey.stations[0].name, dest: journey.stations[journey.stations.length - 1].name, num: 9100 }, { dir: -1, first: '06:40', last: '20:40', stops: big.slice().reverse(), origin: journey.stations[journey.stations.length - 1].name, dest: journey.stations[0].name, num: 9101 }] });
  return { routeId: journey.id, note: _t('Samengestelde dienstregeling (segmentlijnen + doorgaande lijn). Gegenereerd, geen officiële dienstregeling.'), lines };
}

// ------------------------------------------------------------------ eigenaar per plek (welk segment levert de data)
// De reisroute R (routeCore.Route) bepaalt per cel van 500 m welk segment het dichtst bij ligt; zo komt een gebouw of
// rastercel nooit dubbel (uit twee overlappende bronnen) in beeld.
export class Ownership {
  constructor(R) { this.R = R; this.cell = 500; this.cache = new Map(); this.bounds = null; }
  segAtS(s) { if (!this.bounds) { const R = this.R; this.bounds = R.data.segments.map(g => g.until ? (R.stationById[g.until]?.s ?? Infinity) : Infinity); } for (let i = 0; i < this.bounds.length; i++) if (s <= this.bounds[i]) return i; return this.bounds.length - 1; }
  at(x, z) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell), k = cx * 1000003 + cz; let o = this.cache.get(k);
    if (o === undefined) { const n = this.R.nearest((cx + 0.5) * this.cell, (cz + 0.5) * this.cell, 48); o = n ? this.segAtS(n.s) : -1; this.cache.set(k, o); if (this.cache.size > 400000) this.cache.clear(); }
    return o;
  }
}

// ------------------------------------------------------------------ hoogte
export class CompositeDem {
  constructor(desc, R) { this.R = R; this.parts = desc.parts.map(p => ({ id: p.id, grid: p.dem ? new DemGrid(p.dem) : null, aff: affine(R.data, p) })); this.own = new Ownership(R); }
  _q(fn, x, z) {
    const o = this.own.at(x, z), order = o >= 0 ? [o, ...this.parts.keys()] : [...this.parts.keys()];
    for (const i of order) { const p = this.parts[i]; if (!p.grid) continue; const [sx, sz] = p.aff.toS(x, z); const h = p.grid[fn](sx, sz); if (h !== null) return h; }
    return null;
  }
  fine(x, z) { return this._q('fine', x, z); }
  coarse(x, z) { return this._q('coarse', x, z); }
  at(x, z) { const a = this.fine(x, z); return a !== null ? a : this.coarse(x, z); }
}

// ------------------------------------------------------------------ landgebruik
// desc: { composite: true, parts: [{ id, refLat, refLon, buf }] } (serialiseerbaar naar de worker)
export class CompositeLandCover {
  constructor(desc, R) {
    this.R = R; this.own = new Ownership(R); this.parts = desc.parts.map(p => ({ id: p.id, lc: p.buf ? (p.buf instanceof LandCover ? p.buf : new LandCover(p.buf)) : null, aff: affine(R.data, p) }));
    const first = this.parts.find(p => p.lc)?.lc; this.C = first ? first.C : 8; this.T = first ? first.T : 512; this.N = this.T / this.C;
    this.head = { tiles: { length: this.parts.reduce((a, p) => a + (p.lc ? p.lc.head.tiles.length : 0), 0) } }; this.source = first?.source || '';
    this._k = null; this._p = null;
  }
  _part(x, z) { // tegelcache: eigenaar per 500-m-cel
    const k = Math.floor(x / 500) * 1000003 + Math.floor(z / 500); if (k === this._k) return this._p;
    const o = this.own.at(x, z); let p = o >= 0 ? this.parts[o] : null; if (!p || !p.lc) p = this.parts.find(q => q.lc && q.lc.has(...q.aff.toS(x, z))) || null;
    this._k = k; this._p = p; return p;
  }
  at(x, z) { const p = this._part(x, z); if (!p) return 0; const [sx, sz] = p.aff.toS(x, z); return p.lc.at(sx, sz); }
  variant(x, z) { const p = this._part(x, z); if (!p) return 0; const [sx, sz] = p.aff.toS(x, z); return p.lc.variant(sx, sz); }
  has(x, z) { const p = this._part(x, z); if (!p) return false; const [sx, sz] = p.aff.toS(x, z); return p.lc.has(sx, sz); }
  share(x, z, r, set) { let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (set.has(this.at(x + i * r, z + j * r))) n++; return n / 9; }
}

// ------------------------------------------------------------------ OSM-objecten (gebouwen, wegen, water)
// Geeft een object met dezelfde vorm als een .feat-bestand ({ tile, unit, tiles }) waarvan de tegels op aanvraag uit de
// bronnen worden opgebouwd en naar het gemeenschappelijke stelsel geprojecteerd.
export function compositeFeatures(parts, R) {
  const own = new Ownership(R); const P = parts.filter(p => p.feat).map(p => ({ ...p, aff: affine(R.data, p) }));
  if (!P.length) return null; const T = P[0].feat.tile, u = P[0].feat.unit, built = new Map();
  const tr = (pts, a) => { const o = new Array(pts.length); for (let i = 0; i < pts.length; i += 2) { const [x, z] = a.toM(pts[i] * u, pts[i + 1] * u); o[i] = x / u; o[i + 1] = z / u; } return o; };
  const cen = (pts) => { let x = 0, z = 0; const n = pts.length / 2; for (let i = 0; i < pts.length; i += 2) { x += pts[i]; z += pts[i + 1]; } return [x / n * u, z / n * u]; };
  const build = (key) => {
    const [i, j] = key.split(',').map(Number), x0 = i * T, z0 = j * T, x1 = x0 + T, z1 = z0 + T, out = { b: [], r: [], w: [] }; let any = false;
    P.forEach((p) => {
      const pi = parts.indexOf(parts.find(q => q.id === p.id)); const c = [p.aff.toS(x0, z0), p.aff.toS(x1, z1)], pad = 260;
      const tx0 = Math.floor((Math.min(c[0][0], c[1][0]) - pad) / T), tx1 = Math.floor((Math.max(c[0][0], c[1][0]) + pad) / T), tz0 = Math.floor((Math.min(c[0][1], c[1][1]) - pad) / T), tz1 = Math.floor((Math.max(c[0][1], c[1][1]) + pad) / T);
      for (let a = tx0; a <= tx1; a++) for (let b = tz0; b <= tz1; b++) {
        const t = p.feat.tiles[a + ',' + b]; if (!t) continue;
        const take = (pts) => { const q = tr(pts, p.aff); const [cx, cz] = cen(q); return cx >= x0 && cx < x1 && cz >= z0 && cz < z1 && own.at(cx, cz) === pi ? q : null; };
        for (const f of t.b || []) { const q = take(f[0]); if (q) { const g = f.slice(); g[0] = q; out.b.push(g); any = true; } }
        for (const key2 of ['r', 'w']) for (const f of t[key2] || []) { const q = take(f[f.length - 1]); if (q) { const g = f.slice(); g[g.length - 1] = q; out[key2].push(g); any = true; } }
      }
    });
    return any ? out : null;
  };
  const tiles = new Proxy({}, { get(_, key) { if (typeof key !== 'string' || !/^-?\d+,-?\d+$/.test(key)) return undefined; if (!built.has(key)) { built.set(key, build(key)); if (built.size > 3000) built.delete(built.keys().next().value); } return built.get(key) || undefined; } });
  return { tile: T, unit: u, source: P[0].feat.source, composite: true, tiles };
}

// regio (boomsoorten, gevelstijl) per plek: in een reis volgt die het segment
export function routeKeyAt(R, x, z) { if (!R.data.composite) return R.id; const o = R._own || (R._own = new Ownership(R)); const i = o.at(x, z); return R.data.segments[Math.max(0, i)]?.id || R.id; }
// regio-sleutel + breedtegraad bij booglengte s (voor regionOf)
export function regionAtS(R, s) { const f = R.frame(Math.max(0, Math.min(R.L - 1, s)), {}); const lat = R.unproject ? R.unproject(f.x, f.z)[0] : (R.stations[0]?.lat || 50); return [routeKeyAt(R, f.x, f.z), lat]; }

// RC2: de standaard-bronvermelding in elke routedataset (Nederlands) wordt in de taal van de speler getoond
const NOTE_RE = /^Tracé, stations, bruggen en tunnels uit OpenStreetMap \(© OSM-bijdragers, ODbL, via Overture Maps ([\w.-]+)\)\. Hoogtes uit Terrarium-DEM \(zoom (\d+)\)\. Sporenindeling, seinen, perrons, gebouwen en snelheden zijn procedureel\/benaderd\.$/;
export function routeNote(note) {
  const m = NOTE_RE.exec(note || ''); if (!m) return note ? _t(note) : '';
  return _t('Tracé, stations, bruggen en tunnels uit OpenStreetMap (© OSM-bijdragers, ODbL, via Overture Maps {v}). Hoogtes uit Terrarium-DEM (zoom {z}). Sporenindeling, seinen, perrons, gebouwen en snelheden zijn procedureel/benaderd.', { v: m[1], z: m[2] });
}

// Stap 2 van de geografische pipeline: zet data/world/corridor/<route>.json (OSM via Overture) om naar
//  1. data/world/lc/<route>.lc.gz   – landgebruikraster in wereldcoördinaten (tegels 512 m, cellen 8 m, 2 bytes: klasse + perceel-variant)
//  2. data/world/lc/<route>.feat.gz – gebouwvoetafdrukken (±650 m), wegen (±900 m) en waterlijnen per tegel, in decimeter
// Gebruik: node tools/import/landcover_raster.mjs [route ...]   (zonder argument: alle routes met corridordata)
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url';
import { Route } from '../../src/world/routeCore.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TILE = 512, CELL = 8, N = TILE / CELL;
// klassen (zie ook src/world/landcover.js)
export const LC = { none: 0, farmland: 1, meadow: 2, forest: 3, residential: 6, industrial: 7, water: 8, wetland: 9, orchard: 10, scrub: 11, sand: 12, rock: 13, park: 14, railway: 15, road: 16, cemetery: 17, snow: 18, farmyard: 19, construction: 20, vineyard: 21, garden: 22, sport: 23, paved: 25, moss: 26 };
const COVER = { forest: 'forest', shrub: 'scrub', crop: 'farmland', urban: 'residential', barren: 'rock', wetland: 'wetland', moss: 'moss', snow: 'snow', grass: 'meadow' };
function useClass(sub, cls) {
  switch (sub) {
    case 'agriculture': return { farmland: 'farmland', meadow: 'meadow', farmyard: 'farmyard', orchard: 'orchard', vineyard: 'vineyard', greenhouse_horticulture: 'farmyard' }[cls] || 'meadow';
    case 'managed': return 'meadow';
    case 'horticulture': return { garden: 'garden', flowerbed: 'park', orchard: 'orchard', vineyard: 'vineyard', allotments: 'garden' }[cls] || 'farmyard';
    case 'residential': return cls === 'garages' ? 'paved' : 'residential';
    case 'developed': return 'industrial';
    case 'construction': case 'resource_extraction': case 'landfill': return 'construction';
    case 'park': case 'golf': case 'campground': return 'park';
    case 'recreation': return cls === 'pitch' || cls === 'track' ? 'sport' : 'park';
    case 'cemetery': return 'cemetery';
    case 'education': case 'medical': case 'religious': case 'entertainment': case 'public': return 'paved';
    case 'pedestrian': return 'paved';
    case 'transportation': return cls === 'railway' ? 'railway' : 'paved';
    case 'military': return null; case 'protected': return null; case 'winter_sports': return null;
    default: return null;
  }
}
const ROADW = { motorway: 26, trunk: 20, primary: 12, secondary: 9, tertiary: 7, residential: 6, living_street: 5, unclassified: 5, service: 4, track: 3, cycleway: 2.5, path: 1.5, footway: 1.5, pedestrian: 4, bridleway: 2, steps: 0, unknown: 4 };
const STREAMW = { river: 22, canal: 14, stream: 3, ditch: 1.8, drain: 1.8, moat: 8 };
function dec(flat) { const out = []; let x = 0, y = 0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; out.push([x * 1e-6, y * 1e-6]); } return out; }

export function rasterize(id) {
  const route = new Route(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes', id + '.json'), 'utf8')));
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/world/corridor', id + '.json'), 'utf8'));
  const proj = (p) => { const [x, z] = route.project(p[1], p[0]); return [x, z]; };
  // tegels binnen 1650 m van het spoor
  const tiles = new Map(), key = (tx, tz) => tx + ',' + tz, F = {};
  for (let s = 0; s <= route.L; s += 60) { route.frame(s, F); for (let lat = -1650; lat <= 1650; lat += 120) { const x = F.x - F.tz * lat, z = F.z + F.tx * lat; const k = key(Math.floor(x / TILE), Math.floor(z / TILE)); if (!tiles.has(k)) tiles.set(k, { cls: new Uint8Array(N * N), v: new Uint8Array(N * N), feat: { b: [], r: [], w: [] } }); } }
  const T = (tx, tz) => tiles.get(key(tx, tz));
  const setCell = (gx, gz, c, v) => { const t = T(Math.floor(gx / N), Math.floor(gz / N)); if (!t) return; const i = (((gz % N) + N) % N) * N + (((gx % N) + N) % N); t.cls[i] = c; t.v[i] = v; };
  // scanline-vulling van een polygoon (wereldcoördinaten) op celmiddens
  function fill(ring, c, v) {
    let minz = Infinity, maxz = -Infinity; for (const p of ring) { minz = Math.min(minz, p[1]); maxz = Math.max(maxz, p[1]); }
    for (let gz = Math.floor(minz / CELL); gz <= Math.floor(maxz / CELL); gz++) {
      const zc = (gz + 0.5) * CELL, xs = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > zc) !== (b[1] > zc)) xs.push(a[0] + (zc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let gx = Math.ceil(xs[k] / CELL - 0.5); gx <= Math.floor(xs[k + 1] / CELL - 0.5); gx++) setCell(gx, gz, c, v);
    }
  }
  function stroke(line, w, c, v) { // lijn met breedte
    const r = Math.max(w / 2, CELL * 0.45);
    for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1]; const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (CELL / 2)));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) for (let gz = Math.floor((z - r) / CELL); gz <= Math.floor((z + r) / CELL); gz++) if (Math.hypot((gx + 0.5) * CELL - x, (gz + 0.5) * CELL - z) <= r + CELL * 0.35) setCell(gx, gz, c, v); } }
  }
  const closed = (flat) => { let sx = 0, sy = 0; for (let i = 2; i < flat.length; i += 2) { sx += flat[i]; sy += flat[i + 1]; } return Math.abs(sx) < 2 && Math.abs(sy) < 2 && flat.length >= 8; };
  let pid = 0; const vh = () => { pid = (pid * 1103515245 + 12345) >>> 0; return (pid >>> 16) & 255; };
  const stats = {};
  // 1. landbedekking (grof) → 2. landgebruik (fijner, overschrijft) → 3. water → 4. wegen
  for (const [g, sub] of C.land_cover || []) { const k = COVER[sub]; if (!k) continue; const v = vh(); for (const r of g) fill(dec(r).map(proj), LC[k], v); stats[k] = (stats[k] || 0) + 1; }
  const lu = (C.land_use || []).map(f => ({ f, k: useClass(f[1], f[2]) })).filter(o => o.k);
  // grote vlakken eerst, kleine (tuinen, sportvelden) erover
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };
  const luP = lu.map(o => { const rings = o.f[0].map(r => dec(r).map(proj)); return { k: o.k, rings, a: area(rings[0]) }; }).sort((p, q) => q.a - p.a);
  for (const o of luP) { const v = vh(); for (const r of o.rings) if (r.length >= 3) fill(r, LC[o.k], v); stats[o.k] = (stats[o.k] || 0) + 1; }
  for (const [g, sub, cls, name] of C.water || []) {
    if (sub === 'human_made' && cls === 'swimming_pool') continue;
    for (const r of g) { const P = dec(r).map(proj);
      if (closed(r) && sub !== 'stream') { fill(P, LC.water, 0); stats.waterPoly = (stats.waterPoly || 0) + 1; }
      else { const w = STREAMW[cls] || STREAMW[sub] || 3; stroke(P, w, LC.water, 1); addLine('w', P, [w, cls]); stats.waterLine = (stats.waterLine || 0) + 1; } }
  }
  function addLine(kind, P, meta, maxLat = 900) { // lijn opdelen per tegel (punten in dm, relatief aan tegelhoek niet nodig)
    let cur = null, curKey = null;
    for (const p of P) { const k = key(Math.floor(p[0] / TILE), Math.floor(p[1] / TILE)); const t = tiles.get(k);
      if (k !== curKey) { if (cur && cur.length > 1) tiles.get(curKey)?.feat[kind].push([...meta, cur.flat()]); const prev = cur && cur[cur.length - 1]; cur = prev ? [prev] : []; curKey = k; }
      cur.push([Math.round(p[0] * 10), Math.round(p[1] * 10)]); }
    if (cur && cur.length > 1) tiles.get(curKey)?.feat[kind].push([...meta, cur.flat()]);
  }
  for (const [g, cls, br, tu] of C.roads || []) { const w = ROADW[cls] ?? 4; if (!w) continue;
    for (const r of g) { const P = dec(r).map(proj); if (!br && !tu && w >= 3) stroke(P, w * 0.9, LC.road, cls === 'track' ? 1 : w >= 12 ? 2 : 0);
      const mid = P[Math.floor(P.length / 2)], nr = route.nearest(mid[0], mid[1], 40); if (nr && nr.dist < 900 && w >= 2.5) addLine('r', P, [cls, br ? 1 : 0, tu ? 1 : 0]); }
    stats.road = (stats.road || 0) + 1; }
  // gebouwen binnen 650 m
  let nb = 0;
  for (const [ring, h, fl, cls, roof, fac, roofMat] of C.buildings || []) {
    const P = dec(ring).map(proj); if (P.length < 4) continue; let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
    const nr = route.nearest(cx, cz, 40); if (!nr || nr.dist > 650) continue;
    const t = tiles.get(key(Math.floor(cx / TILE), Math.floor(cz / TILE))); if (!t) continue;
    const pts = P.slice(0, -1).map(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)]).flat();
    t.feat.b.push([pts, h == null ? 0 : Math.round(h * 10) / 10, fl || 0, cls || '', roof || '', roofMat || '', fac || '']); nb++;
  }
  stats.buildings = nb;
  // uitvoer
  const keys = [...tiles.keys()]; const head = { route: id, tile: TILE, cell: CELL, source: C.source, tiles: keys };
  const body = Buffer.alloc(keys.length * N * N * 2); keys.forEach((k, i) => { const t = tiles.get(k); body.set(t.cls, i * N * N * 2); body.set(t.v, i * N * N * 2 + N * N); });
  const hb = Buffer.from(JSON.stringify(head)); const len = Buffer.alloc(4); len.writeUInt32LE(hb.length);
  const od = path.join(ROOT, 'data/world/lc'); fs.mkdirSync(od, { recursive: true });
  fs.writeFileSync(path.join(od, id + '.lc.gz'), zlib.gzipSync(Buffer.concat([len, hb, body]), { level: 9 }));
  const feat = { route: id, tile: TILE, unit: 0.1, source: C.source, tiles: {} }; for (const k of keys) { const f = tiles.get(k).feat; if (f.b.length || f.r.length || f.w.length) feat.tiles[k] = f; }
  fs.writeFileSync(path.join(od, id + '.feat.gz'), zlib.gzipSync(JSON.stringify(feat), { level: 9 }));
  return { id, tiles: keys.length, lcKB: Math.round(fs.statSync(path.join(od, id + '.lc.gz')).size / 1024), featKB: Math.round(fs.statSync(path.join(od, id + '.feat.gz')).size / 1024), stats };
}
if (process.argv[1] && process.argv[1].endsWith('landcover_raster.mjs')) {
  let ids = process.argv.slice(2); if (!ids.length) ids = fs.readdirSync(path.join(ROOT, 'data/world/corridor')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
  for (const id of ids) { const t0 = Date.now(); const r = rasterize(id); console.log(JSON.stringify(r), ((Date.now() - t0) / 1000).toFixed(0) + 's'); }
}

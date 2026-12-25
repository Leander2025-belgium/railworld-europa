// 9.3 Reality World Engine 3.0 – straten en bodem van een stadscel (echte OSM/Overture-geometrie):
//   rijbanen (asfalt, gescand), verhoogde voetpaden (+0,14 m) met boordstenen, afgekapt op kruispunten,
//   rode fietspaden, voetpaden/pleinen in klinkers, middenlijnen en kantstrepen, zebrapaden op echte OSM-oversteekplaatsen,
//   tramsporen (meterspoor Kusttram) in de straat, gras/strand/pleinen/sportvelden als echte vlakken, en de Noordzee.
import * as THREE from 'three';
import { cityAssets } from './cityAssets.js';
import { CELL, CAR_ROADS, SIDEWALK, distToSeg, pointInPoly as pip, bridgeDeckY } from './cityData.js';

const Y = { ground: 0.05, poly: 0.07, foot: 0.09, bike: 0.1, road: 0.11, mark: 0.125, walk: 0.25, rail: 0.13 };
let SEA = null; export const SEA_T = { value: 0 };
function seaMat() {
  if (SEA) return SEA; const A = cityAssets();
  SEA = new THREE.MeshStandardMaterial({ color: 0x3d5552, roughness: 0.08, metalness: 0.0, envMapIntensity: 1.5, transparent: true, opacity: 0.95 });
  const nm = A.waterNormal; if (nm) { SEA.normalMap = nm; SEA.normalScale.set(0.35, 0.35); }
  SEA.userData.water = true; SEA.polygonOffset = true; SEA.polygonOffsetFactor = -1; SEA.polygonOffsetUnits = -2;
  SEA.onBeforeCompile = (sh) => { sh.uniforms.uT = SEA_T; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv = position.xz * 0.045 + vec2(uT * 0.011, uT * 0.006);\n#endif')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wpS = modelMatrix * vec4(position, 1.0); transformed.y += 0.18 * sin(wpS.x * 0.05 + uT * 0.9) * sin(wpS.z * 0.043 + uT * 0.7) + 0.08 * sin(wpS.x * 0.17 - uT * 1.7);'); };
  return SEA;
}
const groundMats = {};
function gmat(kind) { // vlakken: polygonOffset zodat ze altijd boven het (grovere) routeterrein liggen
  if (groundMats[kind]) return groundMats[kind]; const A = cityAssets();
  const base = kind === 'sand' ? A.sand : kind === 'plaza' ? A.paving : kind === 'pitch' ? A.pitch : kind === 'forest' ? A.forestFloor : A.grass;
  const m = base.clone(); m.userData = { ...base.userData }; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; if (base.customProgramCacheKey) m.customProgramCacheKey = base.customProgramCacheKey; if (base.onBeforeCompile) m.onBeforeCompile = base.onBeforeCompile;
  return groundMats[kind] = m;
}
// ---------------------------------------------------------------- polygoon knippen (Sutherland–Hodgman) op een rechthoek
function clip(P, x0, z0, x1, z1) {
  let out = P; const edges = [[p => p[0] >= x0, (a, b) => it(a, b, 0, x0)], [p => p[0] <= x1, (a, b) => it(a, b, 0, x1)], [p => p[1] >= z0, (a, b) => it(a, b, 1, z0)], [p => p[1] <= z1, (a, b) => it(a, b, 1, z1)]];
  for (const [ins, cut] of edges) { const inp = out; out = []; if (!inp.length) break; for (let i = 0; i < inp.length; i++) { const a = inp[(i + inp.length - 1) % inp.length], b = inp[i]; if (ins(b)) { if (!ins(a)) out.push(cut(a, b)); out.push(b); } else if (ins(a)) out.push(cut(a, b)); } }
  return out;
}
function it(a, b, k, v) { const t = (v - a[k]) / (b[k] - a[k]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
const area2 = (P) => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return a / 2; };
// vlak in stukken van 20 m knippen en draperen op het terrein
function drapePoly(acc, mat, poly, cx0, cz0, H, lift, step = 20, skip = null) {
  let n = 0;
  for (let x = cx0; x < cx0 + CELL - 1e-6; x += step) for (let z = cz0; z < cz0 + CELL - 1e-6; z += step) {
    if (x > poly.bb[2] || x + step < poly.bb[0] || z > poly.bb[3] || z + step < poly.bb[1]) continue;
    const o = clip(poly.P, x, z, x + step, z + step); if (o.length < 3 || Math.abs(area2(o)) < 0.05) continue;
    const holes = (poly.holes || []).map(h => clip(h, x, z, x + step, z + step)).filter(h => h.length >= 3 && Math.abs(area2(h)) > 0.05);
    const v2 = o.map(p => new THREE.Vector2(p[0], p[1])), h2 = holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))); let tris; try { tris = THREE.ShapeUtils.triangulateShape(v2, h2); } catch (e) { continue; }
    const all = v2.concat(...h2); for (const [i, j, k] of tris) { const a = all[i], b = all[j], c = all[k]; if (skip && skip((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3)) continue; acc.triO(mat, [a.x, H(a.x, a.y) + lift, a.y], [b.x, H(b.x, b.y) + lift, b.y], [c.x, H(c.x, c.y) + lift, c.y], [0, 1, 0]); n++; }
  }
  return n;
}
// ---------------------------------------------------------------- linten langs polylijnen
function resample(P, maxStep = 8) { const out = [{ x: P[0][0], z: P[0][1], s: 0 }]; let s = 0;
  for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az); if (L < 1e-3) continue; const n = Math.max(1, Math.ceil(L / maxStep)); for (let k = 1; k <= n; k++) out.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, s: s + L * k / n }); s += L; }
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; out[i].tx = (b.x - a.x) / L; out[i].tz = (b.z - a.z) / L; }
  out.L = s; return out; }
// strook van lat a tot lat b (links positief), alleen waar keep(punt) waar is
function strip(acc, mat, R, a, b, yOf, keep) {
  for (let i = 0; i + 1 < R.length; i++) { const p = R[i], q = R[i + 1]; if (keep && (!keep(p) || !keep(q))) continue;
    const P = (r, l) => { const x = r.x - r.tz * l, z = r.z + r.tx * l; return [x, yOf(r, x, z), z]; };
    acc.quadO(mat, P(p, a), P(q, a), P(q, b), P(p, b), [0, 1, 0]); }
}
function curbFace(acc, mat, R, l, yLo, yHi, keep, outSign) {
  for (let i = 0; i + 1 < R.length; i++) { const p = R[i], q = R[i + 1]; if (keep && (!keep(p) || !keep(q))) continue;
    const P = (r, y) => [r.x - r.tz * l, y(r), r.z + r.tx * l];
    acc.quadO(mat, P(p, yLo), P(q, yLo), P(q, yHi), P(p, yHi), [-p.tz * outSign, 0, p.tx * outSign]); }
}

// ---------------------------------------------------------------- cel bouwen
export function buildStreets(acc, city, cell, ctx, lod) {
  const A = cityAssets(), H = ctx.H, x0 = cell.gx * CELL, z0 = cell.gz * CELL; const out = { roads: 0, polys: 0, sea: 0 };
  // vlakken: zee, strand, gras, pleinen, sportvelden
  for (const poly of cell.poly) {
    if (poly.kind === 'sea' || poly.kind === 'sand') continue; // zee en strand: globale mesh voor de hele kust (buildSea)
    if (poly.kind === 'water') { out.polys += drapePoly(acc, seaMat(), poly, x0, z0, (x, z) => H(x, z) - 0.35, 0, 20); continue; }
    if (poly.kind === 'land') continue; const lift = poly.kind === 'plaza' ? Y.foot : poly.kind === 'sand' ? Y.ground : Y.poly;
    out.polys += drapePoly(acc, gmat(poly.kind), poly, x0, z0, (x, z) => Math.max(H(x, z), ctx.seaY + 0.25), lift, lod ? 40 : 20, ctx.inCorridor && poly.kind !== 'plaza' ? (x, z) => ctx.inCorridor(x, z, 0) : null); // 10.0: geen gras/velden over spoorcorridor en stationsplein (echte OSM-pleinen blijven)
  }
  // wegen in deze cel (toegewezen op middelpunt)
  for (const r of cell.r) {
    if (r.tunnel) continue; const keep = (p) => !ctx.inCorridor(p.x, p.z, r.w / 2 + 2);
    if (r.t === 'rail') { if (r.cls === 'tram') { tramTrack(acc, A, r, H, keep); out.roads++; } continue; }
    if (r.t !== 'road') continue; const R = resample(r.P, lod ? 16 : 6); if (R.length < 2) continue;
    let yOf = (p, x, z) => H(x, z); if (r.bridge) yOf = (p) => bridgeDeckY(r, p.s * (r._bL || R.L) / R.L, H) - Y.road; /* 9.3: zelfde dek als de loopvloer */
    const car = CAR_ROADS.has(r.cls) && r.cls !== 'unknown', w = r.w;
    if (r.cls === 'cycleway') { strip(acc, A.bike, R, -w / 2, w / 2, (p, x, z) => yOf(p, x, z) + Y.bike, keep); out.roads++; continue; }
    if (!car) { strip(acc, r.cls === 'pedestrian' ? A.cobble : A.paving, R, -w / 2, w / 2, (p, x, z) => yOf(p, x, z) + Y.foot, keep); out.roads++; continue; }
    strip(acc, A.asphalt, R, -w / 2, w / 2, (p, x, z) => yOf(p, x, z) + Y.road, keep); out.roads++;
    if (lod) continue;
    // markeringen: onderbroken middenlijn (tweerichting), kantstrepen op hoofdwegen
    const major = /primary|secondary|trunk/.test(r.cls);
    if (w >= 5.6 && !r.one) for (let i = 0; i + 1 < R.length; i++) { const p = R[i]; if (Math.floor(p.s / 4.5) % 2) continue; if (!keep(p)) continue; strip(acc, A.marking, [p, R[i + 1]], -0.06, 0.06, (q, x, z) => yOf(q, x, z) + Y.mark); }
    if (major) for (const l of [w / 2 - 0.35, -w / 2 + 0.35]) strip(acc, A.marking, R, l - 0.06, l + 0.06, (q, x, z) => yOf(q, x, z) + Y.mark, keep);
    // voetpaden met boordsteen, onderbroken op kruispunten (gedeelde knooppunten met andere autowegen)
    const sw = SIDEWALK[r.cls]; if (!sw || r.bridge) continue; const cuts = [];
    for (const [id, at] of r.cn) if (id && city.junction(id, r)) cuts.push((at ?? 0) * R.L);
    const keepW = (p) => keep(p) && !cuts.some(c => Math.abs(p.s - c) < 7.5) && !ctx.inBuilding(p.x, p.z);
    for (const side of [1, -1]) { const a = side * w / 2, b = side * (w / 2 + sw);
      strip(acc, A.paving, R, Math.min(a, b), Math.max(a, b), (p, x, z) => yOf(p, x, z) + Y.walk, keepW);
      curbFace(acc, A.curb, R, a, (p) => yOf(p, p.x, p.z) + Y.road, (p) => yOf(p, p.x, p.z) + Y.walk, keepW, -side);
      strip(acc, A.curb, R, Math.min(a, a + side * 0.16), Math.max(a, a + side * 0.16), (p, x, z) => yOf(p, x, z) + Y.walk + 0.004, keepW); }
  }
  // zebrapaden op echte oversteekplaatsen (OSM highway=crossing); verkeerslichten/haaientanden: zie furniture.js
  if (!lod) for (const o of cell.i) { if (o.c !== 'crossing' || o.line) continue; const best = ctx.nearestRoad(o.x, o.z, 9); if (!best) continue;
    const { r, tx, tz } = best, w = r.w + 0.4, nx = -tz, nz = tx, y = H(o.x, o.z) + Y.mark;
    for (let k = -w / 2 + 0.25; k < w / 2 - 0.25; k += 1.0) { const cx = o.x + nx * k, cz = o.z + nz * k; const P = (u, v) => [cx + tx * u + nx * v, y, cz + tz * u + nz * v]; acc.quadO(A.marking, P(-1.5, -0.25), P(1.5, -0.25), P(1.5, 0.25), P(-1.5, 0.25), [0, 1, 0]); } }
  return out;
}
// meterspoor (Kusttram): twee groefrails in de bestrating + spoorbaan
function tramTrack(acc, A, r, H, keep) {
  const R = resample(r.P, 5), g = 1.0 + 0.067; // spoorwijdte 1000 mm + kopbreedte
  strip(acc, A.cobble, R, -1.45, 1.45, (p, x, z) => H(x, z) + Y.road + 0.002, keep);
  for (const s of [-g / 2, g / 2]) { strip(acc, A.railTop, R, s - 0.035, s + 0.035, (p, x, z) => H(x, z) + Y.rail, keep); }
}
// ---------------------------------------------------------------- eigen bodem (exacte hoogte; het routeterrein ligt hier lager, zie TerrainCore.cityDip)
// materiaal per vak uit het echte landgebruik (OSM-landcover): verhard/weg/industrie → klinkers, wonen → klinkers in het centrum, elders tuin/gras
const LCP = new Set([7, 15, 16, 20, 25]), LCG = new Set([1, 2, 3, 9, 10, 11, 14, 17, 19, 21, 22, 23, 26]);
export function buildGround(acc, city, cell, ctx, lod, lc, T) {
  const A = cityAssets(), H = ctx.H, x0 = cell.gx * CELL, z0 = cell.gz * CELL, st = lod ? 20 : 8; let n = 0;
  const sea = cell.poly.filter(p => p.kind === 'sea' || p.kind === 'water').map(p => clip(p.P, x0 - 1, z0 - 1, x0 + CELL + 1, z0 + CELL + 1)).filter(P => P.length >= 3);
  const inSea = (x, z) => sea.some(P => pip(x, z, P)); const nearRail = ctx.nearRail(x0 + CELL / 2, z0 + CELL / 2, CELL); // spoorcorridor/station: alleen dan per vak de terreindaling nagaan
  for (let x = x0; x < x0 + CELL - 1e-6; x += st) for (let z = z0; z < z0 + CELL - 1e-6; z += st) {
    const cx = x + st / 2, cz = z + st / 2; if ((nearRail ? T.cityDip(cx, cz) : 1) < 0.35 || (sea.length && inSea(cx, cz))) continue; const k = lc && lc.has(cx, cz) ? lc.at(cx, cz) : 0;
    if (k === 8) { const lowW = ctx.coastal && H(cx, cz) < ctx.seaY + 3.5, P = (a, b) => [a, lowW ? ctx.seaY : H(a, b) - 0.3, b]; acc.quadO(seaMat(), P(x, z), P(x + st, z), P(x + st, z + st), P(x, z + st), [0, 1, 0]); continue; } // water volgens landgebruik (zee buiten het zeevlak, havendokken)
    const mat = k === 12 ? A.sand : LCP.has(k) || (k === 6 && ctx.oldTown(cx, cz)) || k === 0 ? A.ground : LCG.has(k) ? A.grass : A.garden;
    const P = (a, b) => [a, H(a, b) + 0.02, b]; acc.quadO(mat, P(x, z), P(x + st, z), P(x + st, z + st), P(x, z + st), [0, 1, 0]); n++; }
  return n;
}
// ---------------------------------------------------------------- zee: één mesh over alle zeevlakken van de stad (ook buiten het cellenbereik zichtbaar)
export function buildSea(acc, city, H) { let n = 0; const S = 320;
  // strand: ook globaal (anders ligt er buiten het cellenbereik een strook verlaagd routeterrein tussen dijk en zee)
  if (H) { const sy = (x, z) => Math.max(H(x, z), city.seaY + 0.25) + Y.ground; for (const poly of city.polys) { if (poly.kind !== 'sand') continue; for (let x = Math.floor(poly.bb[0] / S) * S; x < poly.bb[2]; x += S) for (let z = Math.floor(poly.bb[1] / S) * S; z < poly.bb[3]; z += S) n += drapePolyRect(acc, gmat('sand'), poly, x, z, S, sy); } }
  for (const poly of city.polys) { if (poly.kind !== 'sea') continue; for (let x = Math.floor(poly.bb[0] / S) * S; x < poly.bb[2]; x += S) for (let z = Math.floor(poly.bb[1] / S) * S; z < poly.bb[3]; z += S) n += drapePolyRect(acc, seaMat(), poly, x, z, S, city.seaY); }
  return n; }
function drapePolyRect(acc, mat, poly, x, z, S, y) { const o = clip(poly.P, x, z, x + S, z + S); if (o.length < 3 || Math.abs(area2(o)) < 1) return 0; const holes = (poly.holes || []).map(h => clip(h, x, z, x + S, z + S)).filter(h => h.length >= 3);
  // in stukken van 40 m (golven per hoekpunt in de vertexshader)
  let n = 0; for (let a = x; a < x + S; a += 40) for (let b = z; b < z + S; b += 40) { const q = clip(o, a, b, a + 40, b + 40); if (q.length < 3 || Math.abs(area2(q)) < 0.05) continue; const hs = holes.map(h => clip(h, a, b, a + 40, b + 40)).filter(h => h.length >= 3 && Math.abs(area2(h)) > 0.05);
    const v2 = q.map(p => new THREE.Vector2(p[0], p[1])), h2 = hs.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))); let tris; try { tris = THREE.ShapeUtils.triangulateShape(v2, h2); } catch (e) { continue; } const all = v2.concat(...h2);
    const Y_ = typeof y === 'function' ? y : () => y; for (const [i, j, k] of tris) { acc.triO(mat, [all[i].x, Y_(all[i].x, all[i].y), all[i].y], [all[j].x, Y_(all[j].x, all[j].y), all[j].y], [all[k].x, Y_(all[k].x, all[k].y), all[k].y], [0, 1, 0]); n++; } }
  return n; }
// ---------------------------------------------------------------- dichtstbijzijnde rijbaan (voor zebra's, lantaarns, verkeerslichten)
export function nearestRoadIn(city, x, z, maxD) {
  let best = null, bd = maxD; for (const c of city.cellsAround(x, z, 1)) for (const r of c.r) { if (r.t !== 'road' || !CAR_ROADS.has(r.cls)) continue;
    for (let i = 0; i + 1 < r.P.length; i++) { const q = distToSeg(x, z, r.P[i][0], r.P[i][1], r.P[i + 1][0], r.P[i + 1][1]); if (q.d < bd) { bd = q.d; const L = Math.hypot(r.P[i + 1][0] - r.P[i][0], r.P[i + 1][1] - r.P[i][1]) || 1; best = { r, d: q.d, x: q.x, z: q.z, tx: (r.P[i + 1][0] - r.P[i][0]) / L, tz: (r.P[i + 1][1] - r.P[i][1]) / L }; } } }
  return best;
}

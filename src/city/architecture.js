// 9.3 Reality World Engine 3.0 – gedetailleerde gebouwen uit echte OSM-voetafdrukken.
// Per gevel: traveeën en verdiepingen, muurvlakken met echte openingen, raam-/deur-/puimodules (cityAssets.js),
// plint, verdiepingsbanden, kroonlijst, scheimuren zonder ramen (gedeelde gevels van rijhuizen), winkelpuien op straatgevels
// met POI's, balkons (zeezijde/appartementen), zadeldaken met overstek, dakkapellen, schoorstenen, dakgoten en regenpijpen.
// Hoogte/verdiepingen: OSM waar bekend, anders afgeleid uit klasse, oppervlak, afstand tot zee en centrum (gemarkeerd als benadering).
import { _t } from '../core/i18n.js';
import * as THREE from 'three';
import { F32 } from '../core/f32buf.js';
import { cityAssets, CITY_NIGHT, ROOM_VARIANTS, SHOP_KINDS } from './cityAssets.js';
import { pointInPoly } from './cityData.js';

const nrm = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; };
export const CITY_STYLE = {
  oostende: { center: [51.2297, 2.9186], house: ['brickRed', 'brickBrown', 'brickYellow', 'plasterWhite', 'plasterCream', 'plasterWhite', 'brickDark', 'plasterGrey', 'plasterBlue', 'plasterRose'], aptSea: ['plasterWhite', 'plasterWhite', 'plasterCream', 'modern', 'plasterGrey', 'plasterWhite'], apt: ['brickYellow', 'brickBrown', 'plasterWhite', 'modern', 'plasterCream'], seaTall: [8, 14] },
  brugge: { center: [51.2089, 3.2242], house: ['brickRed', 'brickRed', 'brickBrown', 'brickDark', 'brickYellow', 'plasterWhite'], aptSea: ['brickBrown'], apt: ['brickRed', 'brickBrown', 'brickYellow'], seaTall: [4, 6] },
  gent: { center: [51.0543, 3.7174], house: ['brickRed', 'brickBrown', 'stone', 'plasterWhite', 'brickDark', 'plasterCream'], aptSea: ['brickBrown'], apt: ['brickYellow', 'modern', 'plasterWhite', 'brickBrown'], seaTall: [4, 6] },
  brussel: { center: [50.8467, 4.3525], house: ['plasterWhite', 'plasterCream', 'stone', 'brickRed', 'plasterGrey', 'brickBrown'], aptSea: ['modern'], apt: ['stone', 'modern', 'plasterWhite', 'brickYellow'], seaTall: [5, 8] },
  antwerpen: { center: [51.2194, 4.4025], house: ['brickRed', 'plasterWhite', 'stone', 'brickBrown', 'plasterCream'], aptSea: ['modern'], apt: ['brickYellow', 'modern', 'stone', 'plasterWhite'], seaTall: [5, 8] },
  luik: { center: [50.6451, 5.5734], house: ['brickRed', 'brickDark', 'stone', 'plasterWhite', 'brickBrown'], aptSea: ['modern'], apt: ['stone', 'modern', 'brickBrown'], seaTall: [5, 8] },
};

// ---------------------------------------------------------------- accumulator
// Alles wordt per materiaal tot één statische mesh samengevoegd (modules worden ingebakken, geen instancing):
// een stadscel kost zo enkele tientallen draw calls i.p.v. honderden. Optioneel:
//   remap(mat) → { mat, col } : LOD1 vervangt materialen door één vertexkleurmateriaal
//   sub(k)                    : deelcel-markering; de mesh kan per deelcel verborgen worden (geometry groups)
const WHITE = [1, 1, 1], _c = new THREE.Color(), _PM = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
const flatCache = new WeakMap();
function flat(geo) { let f = flatCache.get(geo); if (f) return f; const g = geo.index ? geo.toNonIndexed() : geo; f = { p: g.attributes.position.array, n: g.attributes.normal.array, uv: g.attributes.uv ? g.attributes.uv.array : null }; flatCache.set(geo, f); return f; }
// RC2 Memory Engine 2.0: groeiende Float32Array-buffers i.p.v. JS-arrays met push (8 → 4 bytes per waarde, geen
// herhaald kopiëren van steeds grotere arrays; de uitvoer is bit-identiek, want die werd toch al naar Float32 omgezet)
export class Acc {
  constructor(bx, bz, remap = null) { this.bx = bx; this.bz = bz; this.geo = new Map(); this.count = 0; this.remap = remap; this.k = 0; this.col = WHITE; }
  sub(k) { this.k = k; }
  G(mat) { let col = this.col; if (this.remap) { const r = this.remap(mat); mat = r.mat; col = r.col; } let a = this.geo.get(mat); if (!a) this.geo.set(mat, a = { p: new F32(), n: new F32(), uv: new F32(1024), c: mat.vertexColors ? new F32() : null, seg: [] }); const nv = a.p.length / 3; if (!a.seg.length || a.seg[a.seg.length - 1][0] !== this.k) a.seg.push([this.k, nv]); a.col = col; return a; }
  v(A, x, y, z, nx, ny, nz, u, w) { A.p.push3(x - this.bx, y, z - this.bz); A.n.push3(nx, ny, nz); A.uv.push2(u, w); if (A.c) A.c.push3(A.col[0], A.col[1], A.col[2]); }
  quad(mat, a, b, c, d, uvs = null) { const A = this.G(mat); const n = nrm(a, b, d), l = Math.hypot(n[0], n[1], n[2]) || 1; const U = uvs || Q_UV; const P = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) { const q = P[i]; this.v(A, q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l, U[i][0], U[i][1]); } this.count += 2; }
  quadO(mat, a, b, c, d, h, uvs) { const n = nrm(a, b, d); if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) this.quad(mat, a, d, c, b, uvs && [uvs[0], uvs[3], uvs[2], uvs[1]]); else this.quad(mat, a, b, c, d, uvs); }
  triO(mat, a, b, c, h) { const n = nrm(a, b, c); if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) this.tri(mat, a, c, b); else this.tri(mat, a, b, c); }
  tri(mat, a, b, c) { const A = this.G(mat); const n = nrm(a, b, c), l = Math.hypot(n[0], n[1], n[2]) || 1; for (const q of [a, b, c]) this.v(A, q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l, 0, 0); this.count++; }
  ledge(mat, F, u0, u1, y0, y1, out) { const P = (u, y, o) => [F.ax + F.tx * u + F.nx * o, y, F.az + F.tz * u + F.nz * o];
    this.quad(mat, P(u0, y0, out), P(u1, y0, out), P(u1, y1, out), P(u0, y1, out)); this.quad(mat, P(u0, y1, out), P(u1, y1, out), P(u1, y1, 0), P(u0, y1, 0)); this.quad(mat, P(u0, y0, 0), P(u1, y0, 0), P(u1, y0, out), P(u0, y0, out)); }
  // module langs een gevel: lokale x = gevelrichting, y = omhoog, z = naar buiten
  put(key, geo, mat, F, u, y, dz = 0, color = null) { const m = _PM; m[0] = F.tx; m[2] = F.tz; m[8] = F.nx; m[10] = F.nz; m[12] = F.ax + F.tx * u + F.nx * dz; m[13] = y; m[14] = F.az + F.tz * u + F.nz * dz; this.putM(key, geo, mat, m, color); } /* RC2: hergebruikte matrix (putM leest ze meteen) */
  // module met een (orthonormale) matrix in kolomvolgorde, wereldcoördinaten; ingebakken in de mesh van mat
  putM(key, geo, mat, m, color = null) { if (!geo) return; const f = flat(geo), A = this.G(mat); if (color != null && A.c) { _c.set(color); A.col = [_c.r, _c.g, _c.b]; }
    const p = f.p, n = f.n, uv = f.uv; for (let i = 0, j = 0; i < p.length; i += 3, j += 2) { const x = p[i], y = p[i + 1], z = p[i + 2], nx = n[i], ny = n[i + 1], nz = n[i + 2];
      this.v(A, m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz, uv ? uv[j] : 0, uv ? uv[j + 1] : 0); }
    this.count += p.length / 9; }
  build(group) {
    const out = [];
    for (const [mat, a] of this.geo) { if (!a.p.length) continue; const g = new THREE.BufferGeometry(); const nv = a.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(a.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.n.done(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(a.uv.done(), 2)); if (a.c) g.setAttribute('color', new THREE.BufferAttribute(a.c.done(), 3));
      g.computeBoundingSphere(); g.userData.owned = true; g.userData.seg = a.seg.map(([k, s], i) => [k, s, i + 1 < a.seg.length ? a.seg[i + 1][1] : nv]);
      const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent && !mat.userData.noShadow; m.receiveShadow = true; m.name = 'city'; if (mat.transparent) m.renderOrder = 3; group.add(m); out.push(m); }
    return out;
  }
}
// deelcellen verbergen (LOD1-blok waarin een LOD0-cel staat): draw-bereiken via geometry groups
export function setSubVisible(mesh, hidden) {
  const g = mesh.geometry, seg = g.userData.seg; if (!seg) return; g.clearGroups(); if (!hidden || !hidden.size) { mesh.visible = true; if (Array.isArray(mesh.material)) mesh.material = mesh.material[0]; return; }
  if (!Array.isArray(mesh.material)) mesh.material = [mesh.material]; let cur = null;
  for (const [k, s, e] of seg) { if (hidden.has(k)) continue; if (cur && cur.e === s) cur.e = e; else { if (cur) g.addGroup(cur.s, cur.e - cur.s, 0); cur = { s, e }; } }
  if (cur) g.addGroup(cur.s, cur.e - cur.s, 0); mesh.visible = g.groups.length > 0;
}
const Q_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

// ---------------------------------------------------------------- profiel (afgeleide eigenschappen)
export function profile(b, city, ctx) {
  if (b.prof) return b.prof; const S = CITY_STYLE[city.id] || CITY_STYLE.oostende, r = hash(b.id * 2654435761 + 7), r2 = hash(b.id * 40503 + 11), cls = b.cls;
  const seaD = ctx.seaDist(b), cenD = ctx.centerDist(b), small = b.area < 28 || /shed|garage|carport|hut|kiosk|allotment|bunker|stable/.test(cls), canopy = cls === 'roof';
  const ind = /industrial|warehouse|factory|hangar|farm_auxiliary/.test(cls) || (b.area > 1500 && !cls && cenD > 1500 && seaD > 300);
  const retail = /retail|commercial|supermarket|office/.test(cls) || (b.area > 700 && !ind && !/apartments|church/.test(cls));
  const apt = /apartments|hotel|residential/.test(cls) || (b.floors >= 5) || (b.h >= 15) || (!cls && b.area > 260 && cenD < 2500);
  const church = /church|cathedral|chapel/.test(cls), pub = /school|hospital|public|civic|government|university|college|townhall/.test(cls);
  let floors = b.floors || (b.h > 0 ? Math.max(1, Math.round((b.h - 0.6) / 3.05)) : 0), kind;
  if (canopy) kind = 'canopy'; else if (small) kind = 'small'; else if (church) kind = 'church'; else if (ind) kind = 'ind'; else if (retail) kind = 'retail'; else if (apt) kind = 'apt'; else if (pub) kind = 'pub'; else kind = 'house';
  if (!floors) floors = kind === 'apt' ? (seaD < 140 ? S.seaTall[0] + Math.floor(r * (S.seaTall[1] - S.seaTall[0] + 1)) : seaD < 400 ? 5 + Math.floor(r * 4) : 3 + Math.floor(r * 3))
    : kind === 'house' ? (cenD < 1300 ? 3 + (r < 0.45 ? 1 : 0) : 2 + (b.area > 130 && r < 0.4 ? 1 : 0)) : kind === 'retail' ? 1 + (r < 0.5 ? 1 : 0) : kind === 'pub' ? 3 : kind === 'ind' ? 1 : kind === 'church' ? 1 : 1;
  const style = kind === 'ind' ? 'metal' : kind === 'retail' ? (r2 < 0.6 ? 'modern' : 'brickYellow') : kind === 'church' ? 'stone' : kind === 'pub' ? (r2 < 0.5 ? 'brickYellow' : 'brickRed') : kind === 'apt' ? (seaD < 400 ? S.aptSea : S.apt)[Math.floor(r2 * (seaD < 400 ? S.aptSea : S.apt).length)] : S.house[Math.floor(r2 * S.house.length)];
  const gH = kind === 'ind' ? 6.5 : kind === 'church' ? Math.max(12, b.h || 14) : kind === 'retail' ? 4.2 : b.shops ? 3.9 : kind === 'small' || kind === 'canopy' ? 2.6 : 3.3, fH = kind === 'house' ? 3.0 : 3.05;
  let H = b.h > 0 ? Math.max(b.h, 2.4) : gH + (floors - 1) * fH; if (kind === 'ind' && !(b.h > 0)) H = 7 + r * 3; if (kind === 'church' && !(b.h > 0)) H = 15;
  const roofOsm = b.roof, rectish = ctx.rect(b);
  let roof = roofOsm === 'flat' ? 'flat' : /gabled|hipped|pyramidal|gambrel|mansard|saltbox/.test(roofOsm) && rectish ? 'gable' : (kind === 'house' || kind === 'church' || (kind === 'small' && r < 0.5)) && rectish && b.area < 600 ? 'gable' : 'flat';
  const win = kind === 'apt' ? (seaD < 200 ? 'wide' : r2 < 0.5 ? 'std' : 'wide') : kind === 'house' ? (cenD < 1600 ? 'tall' : 'std') : kind === 'retail' || kind === 'pub' ? 'band' : kind === 'church' ? 'tall' : 'std';
  const balcony = kind === 'apt' && (seaD < 250 || r < 0.45);
  return b.prof = { kind, floors, gH, fH, H, style, roof, win, balcony, seaD, cenD, r, r2, roofMat: kind === 'church' ? 'slate' : r < 0.55 ? 'tiles' : r < 0.85 ? 'tilesDark' : 'slate' };
}

// ---------------------------------------------------------------- gevels
function facades(b, ctx) {
  if (b.fac) return b.fac; const P = b.P, out = [];
  for (let i = 0; i < P.length; i++) { let [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length]; let L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
    let tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx; // rechtshandig: n = t × y
    const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, P)) { [ax, az, bx, bz] = [bx, bz, ax, az]; tx = -tx; tz = -tz; nx = -tz; nz = tx; }
    const F = { ax, az, bx, bz, tx, tz, nx, nz, L, mx, mz }; F.shared = ctx.sharedEdge(b, F); F.street = !F.shared && ctx.streetFacing(F); F.sea = !F.shared && ctx.seaFacing(F); out.push(F); }
  return b.fac = out;
}

// ---------------------------------------------------------------- gebouw LOD0
export function buildDetailed(acc, b, city, ctx) {
  const A = cityAssets(), pr = profile(b, city, ctx), F = facades(b, ctx); const y0 = ctx.baseY(b), top = y0 + pr.H, wallM = A.wall[pr.style], trim = A.trimMat(styleTrim(pr.style)), frameKey = styleFrame(pr.style), frameM = A.frame[frameKey];
  const parapet = pr.roof === 'flat' && pr.kind !== 'small' && pr.kind !== 'canopy' ? 0.7 : 0, wallTop = top + parapet;
  if (pr.kind === 'canopy') return canopy(acc, b, y0, A);
  const ground = y0 - 0.5; let n = 0;
  for (const f of F) {
    const openings = []; // [u0,u1,y0,y1]
    const isFront = f.street || f.sea, blank = f.shared || f.L < 1.7 || pr.kind === 'small';
    if (!blank) {
      // begane grond
      const shops = b.shops && isFront ? b.shops : null; const gTop = y0 + pr.gH;
      if (shops && pr.kind !== 'ind') { const nS = Math.max(1, Math.floor((f.L - 0.6) / 3.1)), sp = f.L / nS; const kindS = shops[0].kind || 'shop'; const ki = SHOP_KINDS.indexOf(kindS); const name = b.id % 3; /* 9.3: vast per gebouw (zelfde fictieve naam in RailPhone) */
        for (let k = 0; k < nS; k++) { const u = (k + 0.5) * sp; if (nS > 1 && k === nS - 1 && pr.floors > 1) { door(acc, A, f, u, y0, openings, frameM); continue; } shopfront(acc, A, f, u, y0 + 0.12, openings, ki < 0 ? 8 : ki, frameM); }
        if (!b.entr) { const u = 0.5 * sp; b.entr = [{ kind: kindS, name: A.signNames?.[kindS]?.[name] || A.signNames?.shop?.[0] || _t('Winkel'), place: shops[0].n || null, x: f.ax + f.tx * u + f.nx * 0.8, z: f.az + f.tz * u + f.nz * 0.8, y: y0, yaw: Math.atan2(-f.nz, -f.nx) }]; } // 9.3: ingang voor interactie (fictieve naam op het uithangbord)
        acc.put('signBack', A.mods.signBack, trim, f, Math.min(f.L / 2, 1.5 + 0.2), gTop - 0.75, 0); acc.put('sign' + kindS + name, A.mods.signs[kindS]?.[name] || A.mods.signs.shop[0], A.signM, f, Math.min(f.L / 2, 1.7), gTop - 0.75, 0.0);
        if (/bakery|cafe|restaurant|bar|fashion|grocery/.test(kindS)) for (let k = 0; k < nS; k++) { if (nS > 1 && k === nS - 1 && pr.floors > 1) continue; acc.put('awning', A.mods.awning, A.awning, f, (k + 0.5) * sp, y0 + 3.15, 0, AWN[(b.id + k) % AWN.length]); }
      } else if (pr.kind === 'ind') { if (isFront) { const u = f.L / 2; if (f.L > 6) { acc.quad(A.dark, P3(f, u - 2, y0, 0.03), P3(f, u + 2, y0, 0.03), P3(f, u + 2, y0 + 4.2, 0.03), P3(f, u - 2, y0 + 4.2, 0.03)); } } }
      else { // woning/app.: deur op de straatgevel, ramen elders
        const nb = Math.max(1, Math.floor((f.L - 0.4) / bayW(pr))), sp = f.L / nb; const doorBay = isFront ? (pr.kind === 'apt' ? Math.floor(nb / 2) : (b.id % 2 ? 0 : nb - 1)) : -1;
        for (let k = 0; k < nb; k++) { const u = (k + 0.5) * sp; if (k === doorBay) door(acc, A, f, u, y0, openings, frameM); else if (sp > 1.5) win(acc, A, f, u, y0 + 0.95, pr.win === 'band' ? 'std' : pr.win, openings, frameM, b.id * 31 + k); }
      }
      // verdiepingen
      const nb = Math.max(1, Math.floor((f.L - 0.4) / bayW(pr))), sp = f.L / nb;
      for (let fl = 1; fl < pr.floors; fl++) { const fy = y0 + pr.gH + (fl - 1) * pr.fH; if (fy + pr.fH > top + 0.05) break;
        if (pr.win === 'band' && f.L > 4) { const nB = Math.max(1, Math.floor(f.L / 3.0)), spB = f.L / nB; for (let k = 0; k < nB; k++) win(acc, A, f, (k + 0.5) * spB, fy + 0.95, 'band', openings, frameM, b.id * 17 + fl * 7 + k); continue; }
        for (let k = 0; k < nb; k++) { const u = (k + 0.5) * sp; if (sp < 1.5) continue;
          if (pr.balcony && isFront && sp >= 2.7) { win(acc, A, f, u, fy + 0.02, 'bdoor', openings, frameM, b.id * 13 + fl * 5 + k); acc.put('balcS', A.mods.balconySlab, A.trimMat(0xe8e6e0), f, u, fy + 0.02, 0); if (pr.seaD < 250 || (b.id & 1)) acc.put('balcG', A.mods.balconyGlass, A.balcGlass, f, u, fy + 0.02, 0); else acc.put('balcR', A.mods.balconyRail, A.dark, f, u, fy + 0.02, 0); }
          else win(acc, A, f, u, fy + 0.9, pr.win === 'wide' && sp < 2.6 ? 'std' : pr.win, openings, frameM, b.id * 13 + fl * 5 + k);
        }
        if (/brick|stone|plaster/.test(pr.style) && pr.kind !== 'apt') acc.ledge(trim, f, 0, f.L, fy - 0.12, fy + 0.04, 0.05); // verdiepingsband
      }
      if (pr.kind === 'church') for (let k = 0; k < Math.max(1, Math.floor(f.L / 4)); k++) win(acc, A, f, (k + 0.5) * f.L / Math.max(1, Math.floor(f.L / 4)), y0 + 3.5, 'tall', openings, frameM, k);
    }
    wallWithHoles(acc, wallM, f, ground, wallTop, openings);
    // plint, kroonlijst, dakgoot + regenpijp
    if (!f.shared && pr.kind !== 'small') { acc.ledge(A.plinth, f, 0, f.L, ground, y0 + 0.45, 0.03);
      if (pr.roof === 'flat') acc.ledge(trim, f, -0.05, f.L + 0.05, wallTop - 0.3, wallTop, 0.16);
      else { acc.ledge(trim, f, 0, f.L, top - 0.35, top - 0.05, 0.12); }
      if (isFront && pr.roof === 'gable' && f.L > 3) { const u = b.id % 2 ? 0.25 : f.L - 0.25; acc.quad(A.dark, P3(f, u - 0.05, y0, 0.12), P3(f, u + 0.05, y0, 0.12), P3(f, u + 0.05, top - 0.3, 0.12), P3(f, u - 0.05, top - 0.3, 0.12)); } }
    n++;
  }
  roofFor(acc, b, pr, F, y0, top, wallTop, A, ctx);
  return true;
}
const UP = [0, 1, 0], DOWN = [0, -1, 0];
const AWN = [0x8c1d1d, 0x1d4a8c, 0x2a6a3a, 0x3a3a3a, 0xb07a1a, 0x6a2a5a, 0xd8d0c0, 0x8a5a2a];
const P3 = (f, u, y, o = 0) => [f.ax + f.tx * u + f.nx * o, y, f.az + f.tz * u + f.nz * o];
function styleTrim(st) { return { brickRed: 0xeee8dc, brickBrown: 0xe6e0d2, brickYellow: 0xffffff, brickDark: 0xd8d2c6, plasterWhite: 0xffffff, plasterCream: 0xf7f2e6, plasterGrey: 0xeeeae2, plasterBlue: 0xffffff, plasterRose: 0xffffff, stone: 0xece5d6, modern: 0x8c9196, metal: 0x6d747a }[st] ?? 0xeeeeee; }
function styleFrame(st) { return /modern|metal|plasterGrey|stone|brickDark/.test(st) ? 'dark' : st === 'brickBrown' ? 'wood' : 'white'; }
function bayW(pr) { return pr.win === 'tall' ? 2.15 : pr.win === 'wide' ? 3.1 : pr.kind === 'apt' ? 2.9 : 2.6; }
const CURT = [0xf4efe4, 0xd8c8b0, 0xb8c4cc, 0xe6d6d0, 0x8a9aa6, 0xffffff, 0xcab89a];
function win(acc, A, f, u, y, type, openings, frameM, seed) {
  const m = A.mods[type], w = m.w, h = m.h; if (u - w / 2 < 0.25 || u + w / 2 > f.L - 0.25) return; openings.push([u - w / 2, u + w / 2, y, y + h]);
  acc.put('rv' + type, m.reveal, A.trimMat(0xe9e5dc), f, u, y); acc.put('fr' + type + frameM.uuid, m.frame, frameM, f, u, y); acc.put('gl' + type, m.glass, A.glass, f, u, y);
  const v = hashI(seed) % ROOM_VARIANTS, lit = (hashI(seed * 7 + 3) % 100) < 42; acc.put('rm' + type + v + (lit ? 'L' : ''), m.rooms[v], lit ? A.roomLit : A.room, f, u, y);
  if (m.curtains && hashI(seed * 3) % 3) acc.put('cu' + type, m.curtains, A.curtain, f, u, y, 0, CURT[hashI(seed * 5) % CURT.length]);
}
function door(acc, A, f, u, y, openings, frameM) { const m = A.mods.door; if (u - m.w / 2 < 0.2 || u + m.w / 2 > f.L - 0.2) return; openings.push([u - m.w / 2, u + m.w / 2, y, y + m.h]); acc.put('rvdoor', m.reveal, A.trimMat(0xe9e5dc), f, u, y); acc.put('frdoor' + frameM.uuid, m.frame, frameM, f, u, y); acc.put('dl', m.doorLeaf, A.door, f, u, y); }
function shopfront(acc, A, f, u, y, openings, ki, frameM) { const m = A.mods.shop; if (u - m.w / 2 < 0.15 || u + m.w / 2 > f.L - 0.15) return; openings.push([u - m.w / 2, u + m.w / 2, y, y + m.h]);
  acc.put('rvshop', m.reveal, A.trimMat(0x3a3e42), f, u, y); acc.put('frshop', m.frame, A.frame.dark, f, u, y); acc.put('glshop', m.glass, A.shopGlass, f, u, y); acc.put('rmshop' + ki, m.rooms[ki], A.shopM, f, u, y); }
const hashI = (n) => Math.floor(hash(n | 0) * 1e9);
// muurvlak met rechthoekige openingen (gesorteerd op u, niet-overlappend)
function wallWithHoles(acc, mat, f, y0, y1, ops) {
  const W = (u0, u1, a, b) => { if (u1 - u0 < 1e-3 || b - a < 1e-3) return; acc.quad(mat, P3(f, u0, a), P3(f, u1, a), P3(f, u1, b), P3(f, u0, b)); };
  if (!ops.length) return W(0, f.L, y0, y1);
  // per horizontale band tussen alle verschillende y-grenzen
  const ys = [...new Set([y0, y1, ...ops.flatMap(o => [o[2], o[3]])].filter(y => y >= y0 && y <= y1))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < ys.length; i++) { const a = ys[i], b = ys[i + 1], mid = (a + b) / 2; const holes = ops.filter(o => o[2] <= mid && o[3] >= mid).sort((p, q) => p[0] - q[0]); let u = 0; for (const o of holes) { W(u, Math.max(u, o[0]), a, b); u = Math.max(u, o[1]); } W(u, f.L, a, b); }
}
// ---------------------------------------------------------------- daken
function roofFor(acc, b, pr, F, y0, top, wallTop, A, ctx) {
  const roofM = pr.roofMat === 'slate' ? A.roofSlate : pr.roofMat === 'tilesDark' ? A.roofTilesDark : A.roofTiles;
  if (pr.roof === 'gable') { const o = ctx.obb(b); if (o) return gable(acc, b, pr, o, top, roofM, A, F); }
  // plat dak: dakvlak (driehoeken uit de voetafdruk), opstand binnenzijde, installaties
  const pts = b.P.map(([x, z]) => new THREE.Vector2(x, z)); let tris; try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { tris = []; }
  for (const [i, j, k] of tris) acc.triO(A.roofFlat, [pts[i].x, top, pts[i].y], [pts[j].x, top, pts[j].y], [pts[k].x, top, pts[k].y], UP);
  if (pr.roof === 'flat' && wallTop > top) for (const f of F) acc.quad(A.trimMat(0xb8b4aa), P3(f, f.L, top, -0.25), P3(f, 0, top, -0.25), P3(f, 0, wallTop, -0.25), P3(f, f.L, wallTop, -0.25));
  if (b.area > 250 && pr.kind !== 'small') { const r = hash(b.id + 99); for (let k = 0; k < 1 + Math.floor(r * 3); k++) { const x = b.cx + (hash(b.id * 3 + k) - 0.5) * Math.sqrt(b.area) * 0.4, z = b.cz + (hash(b.id * 5 + k) - 0.5) * Math.sqrt(b.area) * 0.4; if (!pointInPoly(x, z, b.P)) continue; boxW(acc, A.steel, x, top, z, 1.6, 1.1, 1.2); } }
}
function boxW(acc, mat, x, y, z, w, h, d) { const X0 = x - w / 2, X1 = x + w / 2, Z0 = z - d / 2, Z1 = z + d / 2, Y1 = y + h;
  acc.quad(mat, [X0, y, Z1], [X1, y, Z1], [X1, Y1, Z1], [X0, Y1, Z1]); acc.quad(mat, [X1, y, Z0], [X0, y, Z0], [X0, Y1, Z0], [X1, Y1, Z0]); acc.quad(mat, [X1, y, Z1], [X1, y, Z0], [X1, Y1, Z0], [X1, Y1, Z1]); acc.quad(mat, [X0, y, Z0], [X0, y, Z1], [X0, Y1, Z1], [X0, Y1, Z0]); acc.quad(mat, [X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0]); }
// zadeldak op de georiënteerde rechthoek: nok evenwijdig aan de straatgevel (rijhuizen) of de lange as
function gable(acc, b, pr, o, top, roofM, A, F) {
  const { cx, cz, ux, uz, hu, hv } = o; // u = nokrichting, v = dwars; halve maten
  const vx = -uz, vz = ux, pitch = pr.kind === 'church' ? 0.95 : 0.85; const rise = Math.min(hv * Math.tan(pitch), pr.kind === 'church' ? 12 : 5.5), ov = 0.35, ovEnd = 0.12;
  const P = (a, c, y) => [cx + ux * a + vx * c, y, cz + uz * a + vz * c];
  const eave = top - ov * Math.tan(pitch) * 0.6, ridge = top + rise;
  // twee dakvlakken (bovenzijde) + onderzijde overstek
  const vm = [-vx, 0, -vz], vp = [vx, 0, vz];
  acc.quadO(roofM, P(-hu - ovEnd, -hv - ov, eave), P(hu + ovEnd, -hv - ov, eave), P(hu + ovEnd, 0, ridge), P(-hu - ovEnd, 0, ridge), [vm[0], 1, vm[2]]);
  acc.quadO(roofM, P(hu + ovEnd, hv + ov, eave), P(-hu - ovEnd, hv + ov, eave), P(-hu - ovEnd, 0, ridge), P(hu + ovEnd, 0, ridge), [vp[0], 1, vp[2]]);
  const sof = A.trimMat(0xd8d2c6);
  acc.quadO(sof, P(hu + ovEnd, -hv - ov, eave), P(-hu - ovEnd, -hv - ov, eave), P(-hu - ovEnd, -hv, top), P(hu + ovEnd, -hv, top), DOWN);
  acc.quadO(sof, P(-hu - ovEnd, hv + ov, eave), P(hu + ovEnd, hv + ov, eave), P(hu + ovEnd, hv, top), P(-hu - ovEnd, hv, top), DOWN);
  // geveltoppen (muurmateriaal) en windveren
  const wallM = A.wall[pr.style]; acc.triO(wallM, P(-hu, -hv, top), P(-hu, hv, top), P(-hu, 0, ridge), [-ux, 0, -uz]); acc.triO(wallM, P(hu, hv, top), P(hu, -hv, top), P(hu, 0, ridge), [ux, 0, uz]);
  for (const e of [-1, 1]) for (const s of [-1, 1]) acc.quadO(sof, P(e * (hu + ovEnd), s * (hv + ov), eave), P(e * (hu + ovEnd), 0, ridge), P(e * (hu + ovEnd), 0, ridge + 0.22), P(e * (hu + ovEnd), s * (hv + ov), eave + 0.22), [e * ux, 0, e * uz]);
  // nokpannen, dakgoten
  acc.quadO(A.roofTilesDark, P(-hu - ovEnd, -0.14, ridge - 0.06), P(hu + ovEnd, -0.14, ridge - 0.06), P(hu + ovEnd, 0, ridge + 0.06), P(-hu - ovEnd, 0, ridge + 0.06), [vm[0], 1, vm[2]]);
  acc.quadO(A.roofTilesDark, P(-hu - ovEnd, 0.14, ridge - 0.06), P(hu + ovEnd, 0.14, ridge - 0.06), P(hu + ovEnd, 0, ridge + 0.06), P(-hu - ovEnd, 0, ridge + 0.06), [vp[0], 1, vp[2]]);
  for (const s of [-1, 1]) { const o = [s * vx, 0, s * vz]; acc.quadO(A.dark, P(-hu - ovEnd, s * (hv + ov + 0.14), eave - 0.14), P(hu + ovEnd, s * (hv + ov + 0.14), eave - 0.14), P(hu + ovEnd, s * (hv + ov + 0.14), eave + 0.02), P(-hu - ovEnd, s * (hv + ov + 0.14), eave + 0.02), o);
    acc.quadO(A.dark, P(-hu - ovEnd, s * (hv + ov), eave - 0.14), P(hu + ovEnd, s * (hv + ov), eave - 0.14), P(hu + ovEnd, s * (hv + ov + 0.14), eave - 0.14), P(-hu - ovEnd, s * (hv + ov + 0.14), eave - 0.14), DOWN); }
  // dakkapellen op het vlak aan de straatzijde, schoorsteen op de nok
  const nD = hu * 2 > 5.5 && pr.kind === 'house' && hash(b.id + 5) < 0.55 ? Math.max(1, Math.floor(hu * 2 / 4.5)) : 0; const side = o.streetSide || -1;
  for (let k = 0; k < nD; k++) { const a = -hu + (k + 0.5) * (2 * hu / nD), c = side * hv * 0.45, y = top + rise * 0.55 - 0.6; const nx = vx * side, nz = vz * side; const x = cx + ux * a + vx * c, z = cz + uz * a + vz * c; const tx = ux * side, tz = uz * side; // rechtshandig: t × y = n
    acc.putM('dorm' + roofM.uuid, A.mods.dormer, roofM, [tx, 0, tz, 0, 0, 1, 0, 0, nx, 0, nz, 0, x, y, z, 1]); acc.putM('dormW', A.mods.small.glass, A.glass, [tx, 0, tz, 0, 0, 1, 0, 0, nx, 0, nz, 0, x + nx * 0.06, y + 0.35, z + nz * 0.06, 1]); }
  if (hash(b.id + 3) < 0.8) { const a = (hash(b.id) < 0.5 ? -1 : 1) * hu * 0.8; const x = cx + ux * a, z = cz + uz * a; acc.putM('chim', A.mods.chimney, A.wall.brickDark, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, ridge - 0.9, z, 1]); }
}
function canopy(acc, b, y0, A) { const t = y0 + 3.0; const pts = b.P.map(([x, z]) => new THREE.Vector2(x, z)); let tris = []; try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { /* ongeldige veelhoek */ }
  for (const [i, j, k] of tris) { acc.triO(A.steel, [pts[i].x, t, pts[i].y], [pts[j].x, t, pts[j].y], [pts[k].x, t, pts[k].y], UP); acc.triO(A.steel, [pts[i].x, t - 0.05, pts[i].y], [pts[j].x, t - 0.05, pts[j].y], [pts[k].x, t - 0.05, pts[k].y], DOWN); }
  for (const [x, z] of b.P) boxW(acc, A.steel, x, y0, z, 0.15, 3.0, 0.15); return true; }

// ---------------------------------------------------------------- LOD1: gevelatlas (12 stijlen × 5 raamtypes, tegel = 2 traveeën × 2 verdiepingen)
// en één vertexkleurmateriaal voor daken, straten en vlakken → een LOD1-blok van 320 m kost ±3 draw calls.
export const L1COL = { plasterWhite: '#e9e5dc', plasterCream: '#e0d2b0', plasterGrey: '#bdbab2', plasterBlue: '#bccad0', plasterRose: '#d9c0b4', brickRed: '#9a5a44', brickBrown: '#7c6256', brickYellow: '#c8ad7c', brickDark: '#5e504a', stone: '#cbc2b0', modern: '#a9adb0', metal: '#959ca2' };
const L1STY = Object.keys(L1COL), L1WT = ['std', 'tall', 'wide', 'band', 'blank'], TPX = 128, NT = 8;
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS; const S = TPX * NT, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), e = document.createElement('canvas'); e.width = e.height = S; const ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S); const rnd = mulb(93);
  L1STY.forEach((st, si) => L1WT.forEach((wt, wi) => { const idx = si * L1WT.length + wi, tx = (idx % NT) * TPX, ty = Math.floor(idx / NT) * TPX;
    g.fillStyle = L1COL[st]; g.fillRect(tx, ty, TPX, TPX);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + rnd() * 0.05})`; g.fillRect(tx + rnd() * TPX, ty + rnd() * TPX, 2 + rnd() * 5, 1 + rnd() * 2); }
    if (/brick/.test(st)) { g.fillStyle = 'rgba(0,0,0,0.07)'; for (let y = 0; y < TPX; y += 3) g.fillRect(tx, ty + y, TPX, 1); }
    if (wt === 'blank') return; const [w, h] = wt === 'band' ? [60, 25] : wt === 'wide' ? [50, 34] : wt === 'tall' ? [24, 45] : [29, 33];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = tx + i * 64 + (64 - w) / 2, yb = ty + TPX - j * 64 - 19, y = yb - h;
      g.fillStyle = 'rgba(240,236,228,0.95)'; g.fillRect(x - 2, y - 2, w + 4, h + 5); g.fillStyle = rnd() < 0.5 ? '#25313b' : '#33404b'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(190,210,225,0.22)'; g.fillRect(x, y, w * 0.45, h);
      if (rnd() < 0.45) { const t = rnd(); ge.fillStyle = `rgb(255,${190 + t * 40 | 0},${120 + t * 70 | 0})`; ge.fillRect(x, y, w, h); } } }));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const te = new THREE.CanvasTexture(e); te.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: 0xffffff, emissiveMap: te, emissiveIntensity: 1.2 * CITY_NIGHT.f }); mat.userData.keep = true;
  const flatM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }); flatM.userData.keep = true;
  return ATLAS = { mat, flatM };
}
function tileUV(style, wt, tu, tv) { const si = Math.max(0, L1STY.indexOf(style)), wi = Math.max(0, L1WT.indexOf(wt)), idx = si * L1WT.length + wi; const u0 = (idx % NT + 2 / TPX) / NT, v1 = 1 - (Math.floor(idx / NT) + 2 / TPX) / NT, du = (1 - 4 / TPX) / NT;
  return [[u0, v1 - du], [u0 + du * tu, v1 - du], [u0 + du * tu, v1 - du + du * tv], [u0, v1 - du + du * tv]]; }
function mulb(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const _l1c = new THREE.Color();
export function l1Remap() { const { flatM } = atlas(); const cache = new Map();
  return (mat) => { if (mat.userData.keep || mat.userData.water) return { mat, col: WHITE }; let col = cache.get(mat); if (!col) { const h = mat.userData.l1 ?? (mat.color ? mat.color.getHex() : 0xbbbbbb); _l1c.set(h); col = [_l1c.r, _l1c.g, _l1c.b]; cache.set(mat, col); } return { mat: flatM, col }; }; }
export function buildSimple(acc, b, city, ctx) {
  const A = cityAssets(), pr = profile(b, city, ctx); if (pr.kind === 'canopy') return canopy(acc, b, ctx.baseY(b), A);
  const y0 = ctx.baseY(b), top = y0 + pr.H, wt = top + (pr.roof === 'flat' && pr.kind !== 'small' ? 0.7 : 0), { mat } = atlas(), bw = bayW(pr), fH = pr.fH, F = facades(b, ctx);
  const winT = pr.win === 'band' ? 'band' : pr.win === 'wide' ? 'wide' : pr.win === 'tall' ? 'tall' : 'std';
  for (const f of F) { const blank = f.shared || pr.kind === 'small' || f.L < 1.7, wtyp = blank ? 'blank' : winT; const nb = Math.max(1, Math.round(f.L / bw)), bwA = f.L / nb;
    acc.quad(mat, P3(f, 0, y0 - 0.5), P3(f, f.L, y0 - 0.5), P3(f, f.L, y0), P3(f, 0, y0), tileUV(pr.style, 'blank', Math.min(1, f.L / 8), 0.08));
    for (let i = 0; i < nb; i += 2) { const u0 = i * bwA, u1 = Math.min(f.L, (i + 2) * bwA);
      for (let ya = y0; ya < wt - 0.01; ya += 2 * fH) { const yb = Math.min(wt, ya + 2 * fH); acc.quad(mat, P3(f, u0, ya), P3(f, u1, ya), P3(f, u1, yb), P3(f, u0, yb), tileUV(pr.style, wtyp, (u1 - u0) / (2 * bwA), (yb - ya) / (2 * fH))); } } }
  roofFor(acc, b, pr, F, y0, top, wt, A, ctx); return true;
}
export function setLod1Night(f) { if (ATLAS) ATLAS.mat.emissiveIntensity = 1.2 * f; }

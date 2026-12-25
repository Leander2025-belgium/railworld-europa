// 10.0 Premium Oostende – stationsomgeving: busstation (echte haltelocaties), taxistandplaats, fietsenstallingen, pleininrichting,
// Kusttramhaltes (echte perronpunten uit de stadsdata) en haven met schepen.
// BRONNEN / EERLIJKHEID:
//  - Bushaltes: de stop_position-punten 'Oostende Station' uit de Overture/OSM-stadsdata (data/world/city/oostende.json), omgerekend naar
//    het stationsstelsel (o = meter voorbij de stootjukken, q = meter dwars, positief = noordzijde). Het meest westelijke punt valt in ons
//    (GESCHATTE) hoekpaviljoen en is weggelaten. De rijbanen, het keerlus-eiland en de perronbreedte zijn GESCHAT.
//  - Geen echte dienstregeling (De Lijn-GTFS niet bereikbaar): bussen rijden een BENADERD patroon, zonder lijnnummers of merknamen.
//  - Taxistandplaats, fietsenstallingen, pleinmeubilair, scheepsbewegingen: GESCHAT/illustratief; generieke voertuigen en schepen.
//  - Kusttramhaltes en waterlijnen komen uit de stadsdata wanneer die geladen is (luie opbouw); zonder stadsdata worden ze overgeslagen.
import * as THREE from 'three';
import { colorMat, emissiveMat, mat } from '../rendering/materials.js';
import { vehicleModel, vehicleMaterial, VEHICLE_TYPES } from '../world/roadTraffic.js';
import { lampMat100, addPools } from './light100.js';
import { ORIGIN } from '../world/origin.js';

// stop_position 'Oostende Station' (OSM) in (o, q); de busvoorkant stopt hier
export const BUS_BAYS = [[-11, 50], [-18, 51], [-24, 52], [-31, 53], [-37, 54], [-44, 55], [-50, 56], [-57, 57], [-63, 58], [-70, 59]];
export const lineQ = (o) => 47 + (8 - o) * 12 / 78;           // haltelijn (lineaire benadering van de OSM-punten, max. afwijking < 0,5 m)
const stopQ = (o) => lineQ(o) - 1.6, thrQ = (o) => lineQ(o) - 4.8; // middellijn haltestrook / doorgaande strook
const ARC = { o: -2, q: 57.75, r: 9.75 };                          // keerlus rond het perroneiland (westkant)
const USED = [0, 2, 4, 6, 8];                                      // om de andere halte: 13 m tussen bussen van 12 m

// polylijnen (o,q) voor bus k: aanrijden via de noordelijke weg + keerlus, halte, vertrekken naar het oosten
export function busPaths(k) {
  const ob = BUS_BAYS[USED[k % USED.length]][0] + 5; // middelpunt van de bus (12 m, voorkant op de stop_position)
  const arc = []; for (let i = 0; i <= 14; i++) { const t = Math.PI * i / 14; arc.push([ARC.o + ARC.r * Math.sin(t), ARC.q + ARC.r * Math.cos(t)]); }
  const IN = [[-240, 67.5], [-60, 67.5], [-6, 67.5], ...arc]; if (ob < -20) IN.push([-9, thrQ(-9)], [ob + 15, thrQ(ob + 15)]); IN.push([ob + 4, stopQ(ob + 4)], [ob, stopQ(ob)]);
  const OUT = [[ob, stopQ(ob)], [ob - 4, stopQ(ob - 4)], [ob - 13, thrQ(ob - 13)], [-240, thrQ(-240)]];
  return { IN, OUT, bay: ob };
}
// dienstpatroon (BENADERING): periode 420 s, bussen 84 s na elkaar; aanrijden 45 s, halteren 120–209 s, vertrekken 35 s
export function busState(t, k) {
  const P = 420, f = ((t + k * 84) % P + P) % P, D = 120 + (k * 37) % 90;
  if (f < 45) return { phase: 'in', u: f / 45 }; if (f < 45 + D) return { phase: 'dwell', u: (f - 45) / D, left: 45 + D - f };
  if (f < 80 + D) return { phase: 'out', u: (f - 45 - D) / 35 }; return { phase: 'off', u: 0 };
}
// punt op een polylijn op fractie s (0..1 van de lengte) + richting
export function along(P, s) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const d = Math.max(0, Math.min(1, s)) * L[L.length - 1]; let i = 1; while (i < P.length - 1 && L[i] < d) i++;
  const a = P[i - 1], b = P[i], t = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1); return { o: a[0] + (b[0] - a[0]) * t, q: a[1] + (b[1] - a[1]) * t, do: b[0] - a[0], dq: b[1] - a[1], len: L[L.length - 1] };
}
// taxistandplaats (GESCHAT): 4 plaatsen; om de 80 s vertrekt de voorste, de rij schuift op en achteraan sluit een nieuwe aan
export function taxiState(t) {
  const P = 80, n = Math.floor(t / P), f = (t - n * P) / P; return { n, f };
}
// punt in een veelhoek (stadsdata, wereld-xz)
function inPoly(P, x, z) { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) ins = !ins; } return ins; }
export function inWater(city, x, z) { for (const p of city.polys) { if (p.kind !== 'water' && p.kind !== 'sea') continue; if (x < p.bb[0] || x > p.bb[2] || z < p.bb[1] || z > p.bb[3]) continue; if (inPoly(p.P, x, z) && !p.holes.some(h => inPoly(h, x, z))) return true; } return false; }

export function buildOostendeSquare(sv, B, { side, L, gy, PH, qN }) {
  const P = (o, q) => [side * (L / 2 + o), -side * q], yawOf = (dO, dQ) => { const dx = side * dO, dz = -side * dQ; return Math.atan2(-dz, dx); };
  const off = (m) => m; // grondvlakken: gedeelde materialen (een kloon van een gescand materiaal verliest zijn textuurnodes → zwart) // vlakken net boven het terrein: geen z-fighting
  const asph = off(mat('asphalt')), pave = mat('paving'), conc = mat('concrete'), kerb = colorMat(0xb9b6ae, 0.8), white = off(colorMat(0xf1f1ee, 0.6)), yellow = off(colorMat(0xe8c534, 0.6)),
    steel = colorMat(0x6f777d, 0.45, 0.6), dark = colorMat(0x2b2f33, 0.5, 0.4), glass = mat('glass'), wood = colorMat(0x8a6a4a, 0.6), green = colorMat(0x3f6b3a, 0.85);
  const lamp = lampMat100(emissiveMat(0xffe6bf, 1.2).clone()), pools = [];
  // strook tussen twee (o,q)-randfuncties als driehoeksband op hoogte y
  const band = (m, o0, o1, qa, qb, y, n = 24) => { const pos = [], uv = []; for (let i = 0; i < n; i++) { const a = o0 + (o1 - o0) * i / n, b = o0 + (o1 - o0) * (i + 1) / n;
      const c = [[a, qa(a)], [b, qa(b)], [b, qb(b)], [a, qb(a)]].map(([o, q]) => P(o, q)); const ny = (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]) - (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]); // y van (c1-c0)×(c2-c0)
      for (const k of ny >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(c[k][0], y, c[k][1]); uv.push(c[k][0] / 3, c[k][1] / 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); B.add(m, g); };
  const lampPost = (o, q, h = 6) => { const [x, z] = P(o, q); B.cyl(steel, x, gy + h / 2, z, 0.07, 0.1, h, 8); B.box(steel, x, gy + h - 0.05, z, 0.9, 0.08, 0.12); B.box(lamp, x, gy + h - 0.14, z, 0.7, 0.06, 0.24); pools.push({ x, y: gy, z, r: h * 0.75 }); };
  const flo = (o0, o1, q0, q1, y) => { const [xa, za] = P(o0, q0), [xb, zb] = P(o1, q1); sv.floor(xa, xb, za, zb, y); };

  // ---------------- busstation: rijbanen (noordweg, keerlus, haltestrook + doorgaande strook), perroneiland, abri's ----------------
  const yA = gy + 0.07, oE = -235;
  band(asph, -2, oE, (o) => 65.6, (o) => 69.4, yA, 30);
  band(asph, -2, oE, (o) => thrQ(o) - 1.8, (o) => lineQ(o) + 0.15, yA, 30);
  { const pos = []; const ring = (r, t) => P(ARC.o + r * Math.sin(t), ARC.q + r * Math.cos(t)); for (let i = 0; i < 28; i++) { const t0 = Math.PI * i / 28, t1 = Math.PI * (i + 1) / 28; const c = [ring(ARC.r - 1.9, t0), ring(ARC.r + 1.9, t0), ring(ARC.r + 1.9, t1), ring(ARC.r - 1.9, t1)];
      const ny = (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]) - (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]); for (const k of ny >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(c[k][0], yA, c[k][1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); B.add(asph, g); }
  // perroneiland: tussen haltelijn en noordweg, 15 cm hoog met boordsteen; vloer voor de speler per stuk van 6,5 m
  const pq0 = (o) => lineQ(o) + 0.15, pq1 = (o) => 65.4; band(pave, -2.5, -78, pq0, pq1, gy + 0.15, 30); band(kerb, -2.5, -78, (o) => pq0(o) - 0.02, (o) => pq0(o) + 0.25, gy + 0.16, 30);
  for (let o = -2.5; o > -78; o -= 6.5) { const o1 = Math.max(-78, o - 6.5); flo(o, o1, Math.max(pq0(o), pq0(o1)), 65.4, gy + 0.15); }
  for (let o = -2; o > oE; o -= 12) { const o1 = Math.max(oE, o - 12); flo(o, o1, thrQ(o1) - 1.8, Math.min(lineQ(o), lineQ(o1)), gy); flo(o, o1, 65.6, 69.4, gy); }
  { const [xa, za] = P(ARC.o - 2, ARC.q - ARC.r - 2), [xb, zb] = P(ARC.o + ARC.r + 2, ARC.q + ARC.r + 2); sv.floor(xa, xb, za, zb, gy); }
  // markeringen: haltevakken (geel) en zebrapad naar het kopperron (west)
  for (const [ob] of BUS_BAYS) { band(yellow, ob + 0.3, ob - 0.3 + 6.0, (o) => lineQ(o) - 0.35, (o) => lineQ(o) - 0.2, yA + 0.01, 2); }
  for (let i = 0; i < 6; i++) band(white, 7.0 - i * 1.0, 6.5 - i * 1.0, (o) => 45.4, (o) => 50.2, yA + 0.01, 1); // zebrapad over de keerlus
  // abri's met bank, zijpaneel met (fictieve) affiche en halteteken; om de andere halte
  BUS_BAYS.forEach(([ob], i) => { const q = lineQ(ob) + 3.2, oc = ob + 2.5, [x, z] = P(oc, q), yaw = yawOf(-1, 0);
    // halteteken (generiek pictogram, geen merk) + nummer van het haltevak (spelnummering)
    { const [px, pz] = P(ob, lineQ(ob) + 0.7); B.cyl(steel, px, gy + 1.6, pz, 0.04, 0.04, 3.2, 6); sv.sign('BUS ' + (i + 1), px, gy + 2.85, pz, yawOf(0, -1), 0.9, 0.55, { bg: '#ffffff', fg: '#1b3d8f', border: '#1b3d8f' }); }
    if (i % 2) return;
    B.box(dark, x, gy + 2.55, z, 4.4, 0.1, 1.9, yaw); for (const e of [-1, 1]) { const [cx, cz] = P(oc + e * 2.1, q + 0.8); B.box(steel, cx, gy + 1.3, cz, 0.08, 2.5, 0.08); }
    { const [cx, cz] = P(oc, q + 0.85); B.box(glass, cx, gy + 1.35, cz, 0.05, 2.2, 4.2, yaw + Math.PI / 2); } { const [cx, cz] = P(oc - 2.1, q + 0.1); B.box(glass, cx, gy + 1.35, cz, 1.4, 2.2, 0.05, yaw + Math.PI / 2); }
    { const [bx, bz] = P(oc, q + 0.45); B.box(wood, bx, gy + 0.6, bz, 0.45, 0.06, 2.6, yaw + Math.PI / 2); const st = { x: bx, z: bz, y: gy + 0.15, face: 1, no: 0, yaw: yawOf(0, -1) }; st.stand = { x: bx + Math.cos(st.yaw) * 0.7, z: bz + Math.sin(st.yaw) * 0.7 }; sv.inter.push({ kind: 'seat', seat: st, x: bx, y: gy + 0.15, z: bz }); }
    B.box(lamp, x, gy + 2.47, z, 3.6, 0.04, 0.3, yaw); });
  { const [x, z] = P(-6, 62); sv.board(x, gy + 2.6, z, yawOf(0, -1), 3.2, 'board', false); sv.sign('Busstation · geen officiële dienstregeling (benadering)', x, gy + 1.55, z, yawOf(0, -1), 3.2, 0.32, { bg: '#1b3d8f', fg: '#ffffff', border: '#ffffff' }); B.cyl(steel, x, gy + 1.3, z, 0.06, 0.06, 2.6, 6); }
  for (let o = -6; o > -78; o -= 13) lampPost(o, 63.5, 6.5);
  for (let o = -10; o > oE; o -= 26) lampPost(o, thrQ(o) - 2.3, 8);
  sv.node('busStation', ...(() => { const [x, z] = P(-30, 60); return [x, gy + 0.15, z]; })());
  // trap van het kopperron (noordkant) naar het busstation + leuningen; doorgang in de eindwand van het dwarsperron
  { const qa = qN + 4, qb = qa + 2.6, n = 9, dz = PH - gy; for (let k = 0; k < n; k++) { const q0 = qa + (qb - qa) * k / n, q1 = qa + (qb - qa) * (k + 1) / n, top = PH - dz * (k + 1) / n; const [x0, z0] = P(1, q0), [x1, z1] = P(8, q1); B.box(pave, (x0 + x1) / 2, (gy + top) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), top - gy, Math.abs(z1 - z0)); }
    { const [x0, z0] = P(1, qa), [x1, z1] = P(8, qb); sv.ramp(z0, z1, Math.min(x0, x1), Math.max(x0, x1), PH, gy, 'z'); /* as 'z': a/b langs z */ const f = sv.floors[sv.floors.length - 1]; f.x0 = Math.min(x0, x1); f.x1 = Math.max(x0, x1); f.z0 = Math.min(z0, z1); f.z1 = Math.max(z0, z1); f.ramp = { axis: 'z', a: z0, b: z1, ya: PH, yb: gy }; }
    for (const o of [0.9, 8.1]) { const [x0, z0] = P(o, qa), [x1, z1] = P(o, qb); B.beam(steel, [x0, PH + 0.95, z0], [x1, gy + 0.95, z1], 0.05); sv.block(x0 - 0.05, x0 + 0.05, z0, z1, gy, PH + 1.1, 'rail'); }
    flo(1, 8, qb, 50.0, gy);
    // eindwand van het dwarsperron (concourse.js) openen ter hoogte van de trap
    const zW = -side * (qN + 2), i = sv.blocks.findIndex(b => b.tag === 'wall' && Math.abs((side < 0 ? b.z1 : b.z0) - zW) < 0.3 && Math.abs(b.x1 - b.x0) > 8 && b.x1 - b.x0 < 11);
    if (i >= 0) { const b = sv.blocks[i]; sv.blocks.splice(i, 1); const [xo1] = P(1, 0), [xo8] = P(8, 0); const lo = Math.min(xo1, xo8), hi = Math.max(xo1, xo8); if (lo - b.x0 > 0.05) sv.blocks.push({ ...b, x1: lo }); if (b.x1 - hi > 0.05) sv.blocks.push({ ...b, x0: hi }); }
    const [sx, sz] = P(4.5, qa - 1); sv.sign('Bus · Kusttram →', sx, PH + 2.6, sz, yawOf(0, -1), 2.4, 0.4, { bg: '#1b3d8f', fg: '#ffffff', border: '#ffffff' }); }

  // ---------------- pleinbestrating (het landgebruiksraster tekent hier anders gras) ----------------
  band(off(mat('paving')), 36, 150, (o) => -58, (o) => 72, gy + 0.045, 10);
  band(off(mat('paving')), 9, -2, (o) => qN + 4, (o) => 72, gy + 0.045, 2); band(off(mat('paving')), -2, -80, (o) => lineQ(o), (o) => 72, gy + 0.045, 8);
  // ---------------- taxistandplaats (plein, noordzijde) ----------------
  band(asph, 42, 74, (o) => 29, (o) => 37.4, yA, 4); for (let i = 0; i < 4; i++) band(white, 44 + i * 5.6, 44.15 + i * 5.6, (o) => 29.2, (o) => 32.6, yA + 0.01, 1);
  { const [x, z] = P(70, 27.8); B.cyl(steel, x, gy + 1.5, z, 0.05, 0.05, 3, 6); sv.sign('TAXI', x, gy + 2.75, z, yawOf(1, 0), 1.0, 0.4, { bg: '#ffd200', fg: '#111111', border: '#111111' }); }
  // ---------------- fietsenstallingen (overdekt): plein zuidzijde + busstation oost ----------------
  const bikes = [];
  const stalling = (o0, q0, n, dirO = -1) => { const len = n * 0.7 + 1, [x, z] = P(o0 + dirO * len / 2, q0), yaw = yawOf(1, 0);
    B.box(colorMat(0x3b4a55, 0.5, 0.4), x, gy + 2.4, z, len, 0.08, 3.0, yaw); for (let k = 0; k <= Math.ceil(len / 6); k++) { const [cx, cz] = P(o0 + dirO * Math.min(len, k * 6), q0 - 1.3); B.box(steel, cx, gy + 1.2, cz, 0.08, 2.4, 0.08); }
    for (let k = 0; k < n; k++) { const [bx, bz] = P(o0 + dirO * (0.5 + k * 0.7), q0); bikes.push({ x: bx, z: bz, yaw: yaw + Math.PI / 2, c: k }); const [rx, rz] = P(o0 + dirO * (0.5 + k * 0.7), q0 + 0.75); B.box(steel, rx, gy + 0.35, rz, 0.04, 0.7, 0.6, yaw); } };
  stalling(46, -24, 26, 1); stalling(46, -28.5, 26, 1); stalling(-80, 62, 22, -1);
  if (bikes.length) { const wheel = new THREE.TorusGeometry(0.33, 0.025, 6, 16); const fr = new THREE.BoxGeometry(1.05, 0.04, 0.04); fr.translate(0, 0.62, 0); const fr2 = new THREE.BoxGeometry(0.04, 0.55, 0.04); fr2.translate(-0.15, 0.6, 0); const bar = new THREE.BoxGeometry(0.04, 0.04, 0.5); bar.translate(0.42, 0.95, 0);
    const parts = []; for (const e of [-1, 1]) { const w = wheel.clone(); w.translate(e * 0.52, 0.34, 0); parts.push(w); }
    const mk = (geos, m) => { const im = new THREE.InstancedMesh(geos, m, bikes.length); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color(); bikes.forEach((b, i) => { Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw); M.compose(new THREE.Vector3(b.x, gy, b.z), Q, S); im.setMatrixAt(i, M); }); im.castShadow = false; im.receiveShadow = false; sv.group.add(im); return im; };
    const wheels = new THREE.BufferGeometry(); { const a = parts[0], b = parts[1]; const pa = a.toNonIndexed(), pb = b.toNonIndexed(); const pos = new Float32Array(pa.attributes.position.count * 3 + pb.attributes.position.count * 3); pos.set(pa.attributes.position.array, 0); pos.set(pb.attributes.position.array, pa.attributes.position.array.length); wheels.setAttribute('position', new THREE.BufferAttribute(pos, 3)); wheels.computeVertexNormals(); }
    mk(wheels, colorMat(0x18191b, 0.7)); const frames = [fr, fr2, bar].map(g => g.toNonIndexed()); const fp = new Float32Array(frames.reduce((s, g) => s + g.attributes.position.array.length, 0)); let off = 0; for (const g of frames) { fp.set(g.attributes.position.array, off); off += g.attributes.position.array.length; }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.computeVertexNormals(); const fim = mk(fg, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 }));
    const pal = [0x1d3557, 0x7e1b1b, 0x2d5a3e, 0x222222, 0xc8c4b8, 0x0b6e99, 0x8a6d3b]; bikes.forEach((b, i) => fim.setColorAt(i, new THREE.Color(pal[(i * 7 + (i >> 2)) % pal.length]))); fim.instanceColor.needsUpdate = true; }
  // ---------------- plein: lantaarns, banken, plantenbakken, paaltjes ----------------
  for (const o of [52, 80, 108]) for (let q = -56; q <= 56; q += 28) lampPost(o, q, 7);
  for (const [o, q] of [[60, -8], [60, 8], [88, -14], [88, 14], [100, 0]]) { const [x, z] = P(o, q); B.box(conc, x, gy + 0.35, z, 3.2, 0.7, 3.2); B.box(green, x, gy + 0.85, z, 2.8, 0.4, 2.8); B.cyl(colorMat(0x5a4632, 0.9), x, gy + 1.9, z, 0.12, 0.16, 2.2, 8); B.add(green, new THREE.IcosahedronGeometry(1.6, 1).translate(x, gy + 3.6, z)); sv.block(x - 1.6, x + 1.6, z - 1.6, z + 1.6, gy, gy + 1, 'planter');
    for (const e of [-1, 1]) { const [bx, bz] = P(o + e * 2.6, q); B.box(wood, bx, gy + 0.45, bz, 0.5, 0.06, 2.2); const st = { x: bx, z: bz, y: gy, face: 1, no: 0, yaw: yawOf(e, 0) }; st.stand = { x: bx + Math.cos(st.yaw) * 0.7, z: bz + Math.sin(st.yaw) * 0.7 }; sv.inter.push({ kind: 'seat', seat: st, x: bx, y: gy, z: bz }); } }
  for (let q = -20; q <= 20; q += 2.5) { if (Math.abs(q) < 8.5) continue; const [x, z] = P(42.6, q); B.cyl(dark, x, gy + 0.45, z, 0.09, 0.09, 0.9, 8); }
  if (pools.length) addPools(sv.group, pools);

  // ---------------- dynamisch: bussen en taxi's ----------------
  const busT = VEHICLE_TYPES.find(v => v.bus), taxiT = VEHICLE_TYPES.find(v => v.id === 'sedan'), vm = vehicleMaterial();
  const buses = USED.map((_, k) => { const m = new THREE.Mesh(vehicleModel(busT, k % 2 ? '#e8c534' : '#f2f2f0').g, vm); m.visible = false; m.castShadow = true; sv.group.add(m); return { m, paths: busPaths(k) }; });
  const taxiMat = vm, signM = emissiveMat(0xffe7a0, 1.0); const taxis = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(vehicleModel(taxiT, ['#1d1d1f', '#e9e9e7', '#24467a', '#3a3d42', '#6b6e72'][i]).g, taxiMat); const s = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.28), signM); s.position.set(-0.2, 1.75, 0); m.add(s); m.visible = false; sv.group.add(m); taxis.push(m); }
  const place = (m, o, q, dO, dQ) => { const [x, z] = P(o, q); m.position.set(x, gy + 0.02, z); m.rotation.y = yawOf(dO, dQ); m.visible = true; };
  const SLOT = (i) => 66 - i * 5.6, QT = 31; const TAXI_IN = [[150, 35.5], [46, 35.5]]; for (let k = 1; k <= 10; k++) { const th = Math.PI * k / 10; TAXI_IN.push([46 - 2.25 * Math.sin(th), 33.25 + 2.25 * Math.cos(th)]); } TAXI_IN.push([SLOT(3), QT]);
  const state = { buses, taxis, bikes: bikes.length, last: -1 };
  (sv.updaters = sv.updaters || []).push((dt, game) => {
    const t = game.time ?? 0; if (Math.abs(t - state.last) < 0.04) return; state.last = t;
    buses.forEach((b, k) => { const s = busState(t, k); if (s.phase === 'off') { b.m.visible = false; return; }
      let a; if (s.phase === 'in') a = along(b.paths.IN, 1 - (1 - s.u) * (1 - s.u)); else if (s.phase === 'out') a = along(b.paths.OUT, s.u * s.u); else a = along(b.paths.IN, 1);
      place(b.m, a.o, a.q, a.do, a.dq); });
    const { n, f } = taxiState(t); taxis.forEach(m => { m.visible = false; });
    // id van de taxi op plaats i: n - i (voorste vertrekt bij f < 0.3; bij f 0.3–0.55 schuift de rij op; vanaf 0.55 komt er achteraan een nieuwe aan)
    for (let i = 0; i < 4; i++) { const m = taxis[(n + i) % 5]; let o = SLOT(i), q = QT;
      if (i === 0 && f < 0.3) { const u = f / 0.3; o = SLOT(0) + 80 * u * u; } else if (i === 0) continue; // vertrokken
      else if (f >= 0.3) { const u = Math.min(1, (f - 0.3) / 0.25); o = SLOT(i) + (SLOT(i - 1) - SLOT(i)) * (u * u * (3 - 2 * u)); }
      place(m, o, q, 1, 0); }
    if (f >= 0.55) { const m = taxis[(n + 4) % 5], u = Math.min(1, (f - 0.55) / 0.35), a = along(TAXI_IN, 1 - (1 - u) * (1 - u)); place(m, a.o, a.q, a.do, a.dq); }
  });
  sv.oostendeSquare = state;
  // ---------------- lui: haven (schepen) + Kusttramhaltes uit de stadsdata ----------------
  let lazyDone = false; sv.updaters.push((dt, game) => { if (lazyDone) return; const city = game.world?.city?.cities?.find(c => c.id === 'oostende'); if (!city) return; lazyDone = true;
    try { buildHarbour(sv, city, P, yawOf, state); } catch (e) { console.warn('oostende haven', e); } });
  return state;
}

// ---------------------------------------------------------------- haven: schepen (generiek, GESCHATTE bewegingen) + tramhaltes
function hullGeo(l, w, h) { const s = new THREE.Shape(); s.moveTo(-l / 2, -w / 2); s.lineTo(l / 2 - w * 0.9, -w / 2); s.quadraticCurveTo(l / 2, -w / 2, l / 2, 0); s.quadraticCurveTo(l / 2, w / 2, l / 2 - w * 0.9, w / 2); s.lineTo(-l / 2, w / 2); s.lineTo(-l / 2, -w / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }); g.rotateX(Math.PI / 2); g.translate(0, h * 0.35, 0); return g; } // romp: deels onder water
function shipModel(kind) {
  const grp = new THREE.Group(), add = (g, m) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; grp.add(mesh); return mesh; };
  const C = { tug: [0xb3261e, 22, 8, 3.2], work: [0xe0a818, 26, 8, 3], coaster: [0x1f4e79, 80, 13, 6], yacht: [0xf3f3f0, 11, 3.6, 1.6], tall: [0xf0efe9, 56, 10, 6], launch: [0x2a6fb5, 14, 4.2, 1.8] }[kind];
  const [col, l, w, h] = C; add(hullGeo(l, w, h), colorMat(col, 0.5, 0.2)); const sup = colorMat(0xf2f2ee, 0.5), darkM = colorMat(0x22262a, 0.5, 0.3), deck = colorMat(0x8a6a4a, 0.7);
  const B = (sx, sy, sz, x, y, z, m) => add(new THREE.BoxGeometry(sx, sy, sz), m).position.set(x, y, z);
  if (kind === 'tug') { B(7, 2.6, 5.4, -1, h * 0.35 + 1.3, 0, sup); B(4, 1.8, 4.4, -1.5, h * 0.35 + 3.5, 0, sup); B(1.2, 2.5, 1.2, -3.5, h * 0.35 + 5, 0, darkM); }
  else if (kind === 'work') { B(6, 2.6, 6, -l / 2 + 4, h * 0.35 + 1.3, 0, sup); B(12, 0.6, 7, 4, h * 0.35 + 0.3, 0, darkM); add(new THREE.CylinderGeometry(0.25, 0.25, 9, 6), darkM).position.set(2, h * 0.35 + 4.8, 0); }
  else if (kind === 'coaster') { B(10, 7, 11, -l / 2 + 7, h * 0.35 + 3.5, 0, sup); B(52, 2.2, 11.5, 8, h * 0.35 + 1.1, 0, colorMat(0x8c2f1d, 0.6)); B(2, 3, 2, -l / 2 + 6, h * 0.35 + 8.5, 0, darkM); }
  else if (kind === 'yacht') { B(3.5, 1.2, 2.6, -1, h * 0.35 + 0.6, 0, sup); add(new THREE.CylinderGeometry(0.06, 0.08, 13, 6), sup).position.set(1, h * 0.35 + 6.5, 0); }
  else if (kind === 'launch') { B(5, 2.0, 3.6, -1, h * 0.35 + 1.0, 0, sup); B(5.4, 0.1, 3.9, -1, h * 0.35 + 2.05, 0, colorMat(0x2a6fb5, 0.5)); }
  else if (kind === 'tall') { B(l * 0.85, 0.3, w * 0.9, 0, h * 0.35 + 0.15, 0, deck); for (const [mx, mh] of [[16, 38], [0, 42], [-16, 36]]) { add(new THREE.CylinderGeometry(0.3, 0.45, mh, 8), deck).position.set(mx, h * 0.35 + mh / 2, 0);
      for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.12, 0.12, 14 - k * 2.5, 6).rotateX(Math.PI / 2), deck).position.set(mx, h * 0.35 + mh * (0.38 + k * 0.17), 0); }
    add(new THREE.CylinderGeometry(0.12, 0.12, 18, 6).rotateZ(Math.PI / 2.4), deck).position.set(l / 2 + 5, h * 0.35 + 4, 0); B(9, 2.4, 6, -l / 2 + 8, h * 0.35 + 1.4, 0, colorMat(0xe9e3d3, 0.6)); }
  const nav = emissiveMat(0xfff1c8, 1.6); add(new THREE.SphereGeometry(0.18, 6, 4), nav).position.set(l / 2 - 1, h * 0.35 + 3, 0); return grp;
}
function buildHarbour(sv, city, P, yawOf, state) {
  sv.group.updateMatrixWorld(true); const V = THREE.Vector3, inv = new THREE.Matrix4().copy(sv.group.matrixWorld).invert();
  const toWorld = (o, q) => { const [x, z] = P(o, q); const v = new V(x, 0, z).applyMatrix4(sv.group.matrixWorld); return [v.x + ORIGIN.x, v.z + ORIGIN.z]; };
  const waterY = new V(0, city.seaY, 0).applyMatrix4(inv).y; const wet = (o, q) => { const [x, z] = toWorld(o, q); return inWater(city, x, z); };
  const g = new THREE.Group(); g.name = 'oostendeHarbour'; sv.group.add(g); const moving = [];
  const put = (m, o, q, dO, dQ) => { const [x, z] = P(o, q); m.position.set(x, waterY, z); m.rotation.y = yawOf(dO, dQ); };
  // varende schepen op gesloten ellipsen (alleen wanneer de hele baan op het water ligt)
  for (const [kind, co, cq, a, b, v, ph] of [['tug', 150, -170, 170, 45, 3.0, 0], ['work', 60, -125, 110, 22, 2.2, 0.4], ['coaster', 260, -200, 200, 40, 2.5, 0.75], ['launch', 380, 8, 70, 7, 3.5, 0.2]]) {
    let ok = true; for (let k = 0; k < 32 && ok; k++) { const t = 2 * Math.PI * k / 32; ok = wet(co + a * Math.cos(t), cq + b * Math.sin(t)); } if (!ok) continue;
    const m = shipModel(kind); g.add(m); const per = 2 * Math.PI * Math.sqrt((a * a + b * b) / 2) / v; moving.push({ m, co, cq, a, b, per, ph }); }
  // afgemeerde jachten in de jachthaven en een groot zeilschip aan de kade (generiek model, positie GESCHAT)
  let yachts = 0; for (let o = 350; o <= 480 && yachts < 30; o += 9) for (const q of [-12, 0, 12]) { if (!wet(o, q) || !wet(o + 6, q) || !wet(o - 6, q)) continue; const m = shipModel('yacht'); put(m, o, q, 0, 1); m.rotation.y += (o * 13 % 7) * 0.02; g.add(m); yachts++; }
  if ([0, 30, -30].every(d => wet(230 + d, 28) && wet(230 + d, 33) && wet(230 + d, 23))) { const m = shipModel('tall'); put(m, 230, 28, 1, 0); g.add(m); }
  state.harbour = { moving: moving.length, yachts };
  sv.updaters.push((dt, game) => { const t = game.time ?? 0; for (const s of moving) { const th = 2 * Math.PI * ((t / s.per + s.ph) % 1); const o = s.co + s.a * Math.cos(th), q = s.cq + s.b * Math.sin(th); put(s.m, o, q, -s.a * Math.sin(th), s.b * Math.cos(th)); s.m.position.y += Math.sin(t * 0.9 + s.ph * 9) * 0.08; } });
  // Kusttramhaltes 'Oostende Station': echte perronpunten (OSM) naast een tramspoor → abri + haltebord
  const trams = city.roads.filter(r => r.t === 'rail' && r.cls === 'tram'); let stops = 0; const B2 = [];
  for (const i of city.infra) { if (i.line || i.c !== 'platform' || !/oostende station/i.test(i.n)) continue; let best = null;
    for (const r of trams) for (let k = 1; k < r.P.length; k++) { const [ax, az] = r.P[k - 1], [bx, bz] = r.P[k], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((i.x - ax) * dx + (i.z - az) * dz) / L2)); const d = Math.hypot(ax + dx * t - i.x, az + dz * t - i.z); if (d < 12 && (!best || d < best.d)) best = { d, dx, dz }; }
    if (!best) continue; const p = new V(i.x - ORIGIN.x, 0, i.z - ORIGIN.z).applyMatrix4(inv), dir = new V(best.dx, 0, best.dz).transformDirection(inv); const yaw = Math.atan2(-dir.z, dir.x);
    const shelter = new THREE.Group(); shelter.position.set(p.x, 0, p.z); shelter.rotation.y = yaw; g.add(shelter); const steel = colorMat(0x6f777d, 0.45, 0.6);
    const yb = new V(0, Math.max(sv.W?.terrain?.height?.(i.x, i.z) ?? 0, city.seaY + 0.5), 0).applyMatrix4(inv).y;
    for (const [sx, sy, sz, x, y, m] of [[5, 0.1, 2, 0, 2.6, colorMat(0x2b2f33, 0.5, 0.4)], [5, 2.3, 0.05, 0, 1.3, mat('glass')], [0.08, 2.6, 0.08, -2.4, 1.3, steel], [0.08, 2.6, 0.08, 2.4, 1.3, steel]]) { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); me.position.set(x, yb + y, -0.8); shelter.add(me); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), steel); pole.position.set(3, yb + 1.5, 0); shelter.add(pole);
    sv.sign('TRAM · Oostende Station', p.x + 3 * Math.cos(yaw), yb + 2.7, p.z - 3 * Math.sin(yaw) + 0.04, yaw, 1.6, 0.42, { bg: '#ffffff', fg: '#1b3d8f', border: '#1b3d8f' }); stops++; B2.push(shelter); }
  state.tramStops = stops;
}

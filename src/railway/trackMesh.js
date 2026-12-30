// Spoorinfrastructuur per chunk: ballastbed, dwarsliggers, rails, wissels, kabelgoten, bovenleiding,
// seinen per land (Ks/Zs3 in DE, ÖBB, Signal L, NMBS, ProRail, SNCF-cible, Banedanmark), voorseinen, PZB-magneten/krokodillen/balises, Lf 6/Lf 7-borden, hectometerpaaltjes, geluidsschermen.
import { DIST_CULL } from '../rendering/distCull.js';
import { buildShadowProxies } from '../rendering/shadowProxy.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweep, PROFILE, Batch } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { canvasTexture, textTexture } from '../rendering/textures.js';
import { smooth, clamp } from '../core/util.js';
import { nationalRules } from '../signalling/protection.js';
import { MAIN_LAT, sidingLat, crossoverLat } from '../world/routeCore.js';
import { canopyOf } from '../stations/stations.js';
import { ocsSupports, supportsIn, OCS } from './ocs.js';
import { landmarkFor, headSide } from '../stations/landmarks.js';

const F = {};
export function trackLatFn(tr) {
  const d = tr.dir, m = d * MAIN_LAT;
  return (s) => { const u = d * s, a = d * tr.sA, b = d * tr.sB, c = d * tr.sC, e = d * tr.sD; const k = u < b ? smooth(a, b, u) : u > c ? 1 - smooth(c, e, u) : 1; return m + (tr.lat - m) * k; };
}
// 9.0: wisselgeometrie: wisselliggers van de tong tot voorbij het puntstuk, wisselstangen, puntstuk (hartstuk) en geleiderails.
// lf = laterale ligging van het afbuigende spoor, m = ligging van het hoofdspoor, sw = wisselbegin (tong), dirn = richting naar het afbuigende spoor.
const _T = {};
export function turnout(B, R, base, lf, m, sw, dirn, blades = null) {
  const hg = R.halfGauge, sg = Math.sign(lf(sw + dirn * 40) - m) || 1, steel = mat('rail'), bearer = colorMat(0x8f8a82, 0.92), dark = colorMat(0x3a3b3e, 0.5, 0.7);
  let sF = null, sE = sw; for (let d = 0.5; d < 120; d += 0.5) { const s = sw + dirn * d, off = Math.abs(lf(s) - m); if (sF === null && off >= 2 * hg) sF = s; if (off >= 2 * hg + 2.2) { sE = s; break; } sE = s; }
  if (sF === null) return 0;
  const yaw = R.heading(sw);
  // wisselliggers (lang, over beide sporen), elke 0,62 m
  for (let d = -1.2; d <= Math.abs(sE - sw); d += 0.62) { const s = sw + dirn * d, l = lf(s), c = (m + l) / 2, w = Math.abs(l - m) + 2.7; R.pos(s, c, -0.215, _T); B.box(bearer, _T.x - base.x, _T.y, _T.z - base.z, 0.26, 0.13, w, R.heading(s)); }
  // wisselstangen bij de tongpunt
  for (const d of [0.5, 1.3]) { R.pos(sw + dirn * d, m, -0.11, _T); B.box(dark, _T.x - base.x, _T.y, _T.z - base.z, 0.07, 0.05, 2 * hg + 0.3, yaw); }
  // tongen: smalle, taps toelopende rails tegen de hoofdspoorstaaf (12 m)
  // 9.0 tongen: rechte tong (kant sg, tegen de rechte buitenstaaf) en gebogen tong (kant -sg, volgt het afbuigende spoor), 12 m, taps.
  // Met `blades` (stationswissels) worden het aparte meshes die om de hiel draaien (omlopen); anders vast in de rechtdoorstand (zijsporen).
  const TH = 0.115, LEN = 12, tipLat = (curved, s) => curved ? lf(s) - sg * (hg - 0.04) : m + sg * (hg - 0.04);
  for (const curved of [false, true]) {
    const heel = R.pos(sw + dirn * LEN, tipLat(curved, sw + dirn * LEN), -0.07, {}), Bb = blades ? new Batch() : B, ox = blades ? heel.x : base.x, oz = blades ? heel.z : base.z, oy = blades ? heel.y : 0;
    const fixedOpen = !blades && curved ? TH : 0; // rechtdoor: gebogen tong ligt open (naar sg)
    for (let k = 0; k < 6; k++) { const a = sw + dirn * k * 2, b = sw + dirn * (k + 1) * 2, oa = fixedOpen * (1 - k / 6), ob = fixedOpen * (1 - (k + 1) / 6);
      const pa = R.pos(a, tipLat(curved, a) + sg * oa, -0.07, {}), pb = R.pos(b, tipLat(curved, b) + sg * ob, -0.07, {}); Bb.beam(steel, [pa.x - ox, pa.y - oy, pa.z - oz], [pb.x - ox, pb.y - oy, pb.z - oz], 0.12, 0.03 + 0.012 * k); }
    if (blades) { const piv = new THREE.Group(); piv.position.set(heel.x - base.x, heel.y, heel.z - base.z); Bb.build(piv); blades.group.add(piv);
      // draaihoek waarbij de tongpunt TH zijwaarts beweegt: punt r t.o.v. de hiel verplaatst bij rotatie a over (r.z, -r.x)·a
      const tip = R.pos(sw, tipLat(curved, sw), -0.07, {}), rx = tip.x - heel.x, rz = tip.z - heel.z;
      const r2 = rx * rx + rz * rz, dir = curved ? sg : -sg; /* open richting: gebogen tong opent naar sg, rechte naar -sg */
      const LATV = R.pos(sw, 1, 0, {}), L0 = R.pos(sw, 0, 0, {}), lx = LATV.x - L0.x, lz = LATV.z - L0.z; // echte +lat-richting uit de route
      piv.userData.aOpen = TH * dir * (rz * lx - rx * lz) / r2; piv.userData.curved = curved; blades.list.push(piv); }
  }
  // puntstuk: V-vormig hartstuk waar de binnenste afbuigende staaf de hoofdspoorstaaf kruist
  const pf = R.pos(sF, m + sg * hg, -0.06, {}), pa = R.pos(sF - dirn * 2.2, m + sg * hg, -0.06, {}), pb = R.pos(sF + dirn * 1.4, lf(sF + dirn * 1.4) - sg * hg, -0.06, {});
  B.beam(dark, [pa.x - base.x, pa.y, pa.z - base.z], [pf.x - base.x, pf.y, pf.z - base.z], 0.16, 0.12); B.beam(dark, [pf.x - base.x, pf.y, pf.z - base.z], [pb.x - base.x, pb.y, pb.z - base.z], 0.16, 0.12);
  R.pos(sF, m + sg * hg, -0.13, _T); B.box(bearer, _T.x - base.x, _T.y, _T.z - base.z, 3.6, 0.06, 0.5, yaw);
  // geleiderails tegenover het puntstuk (aan de binnenkant van de tegenoverliggende staven)
  for (const [l, a] of [[m - sg * (hg - 0.07), sF], [lf(sF) + sg * (hg - 0.07), sF]]) { const p0 = R.pos(a - dirn * 2.4, l, -0.06, {}), p1 = R.pos(a + dirn * 2.4, l, -0.06, {}); B.beam(steel, [p0.x - base.x, p0.y, p0.z - base.z], [p1.x - base.x, p1.y, p1.z - base.z], 0.11, 0.05); }
  return 1;
}
const LAMP = {
  red: [emissiveMat(0xff2010, 6), colorMat(0x2a0605, 0.3)], green: [emissiveMat(0x20ff70, 5), colorMat(0x05200c, 0.3)],
  yellow: [emissiveMat(0xffc010, 6), colorMat(0x2a2005, 0.3)], white: [emissiveMat(0xffffff, 5), colorMat(0x222222, 0.3)]
};
const lampGeo = new THREE.CircleGeometry(0.085, 16);
// nationale bovenleidingstijl: mastkleur/-vorm, isolatoren, portaalfrequentie; DC = dubbele rijdraad (3 kV BE / 1,5 kV NL)
const CAT = { DE: { mast: 0xa4aaad, metal: 0.45, ins: 'brown' }, AT: { mast: 0x9aa3a6, metal: 0.45, ins: 'brown' }, CH: { mast: 0x8f979a, metal: 0.4, ins: 'white' },
  BE: { mast: 0x7f8788, metal: 0.35, ins: 'white', portal: 0.5 }, LU: { mast: 0x8c9396, metal: 0.4, ins: 'white' }, NL: { mast: 0x9ba3a5, metal: 0.4, ins: 'brown', portal: 1, tube: true }, DK: { mast: 0x6f7475, metal: 0.3, ins: 'grey' } };
const DC = { BE: true, NL: true };
const INS = { brown: colorMat(0x5a3420, 0.4), white: colorMat(0xe8e6df, 0.3), grey: colorMat(0x8a9094, 0.5) };
export const WIRE_LINE_FAR = 600; let WLM = null; const wireLineMat = () => WLM || (WLM = new THREE.LineBasicMaterial({ color: 0x3b2f27 })); // gedeeld, nooit vrijgeven
let zs3Tex = {};
function zs3Texture(v) { if (!zs3Tex[v]) zs3Tex[v] = textTexture(String(v / 10), { w: 64, h: 64, bg: '#000', fg: '#fff', size: 52 }); return zs3Tex[v]; }

let SLP = null;
function sleeperGeo(hg) { // ligger B70-achtig (taps), onderlegplaten + Pandrol-achtige klemmen per spoorstaaf
  const key = hg.toFixed(4); if (SLP && SLP.key === key) return SLP;
  const parts = []; const sl = new THREE.BoxGeometry(0.26, 0.2, 2.6); const p = sl.attributes.position; for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0 && Math.abs(p.getZ(i)) < 0.5) p.setX(i, p.getX(i) * 0.75); } sl.computeVertexNormals(); parts.push([sl, 0]);
  for (const sd of [-1, 1]) { const pad = new THREE.BoxGeometry(0.2, 0.012, 0.19); pad.translate(0, 0.106, sd * hg); parts.push([pad, 1]); for (const o of [-0.1, 0.1]) { const c = new THREE.BoxGeometry(0.05, 0.045, 0.06); c.translate(0, 0.125, sd * hg + o); parts.push([c, 1]); } }
  const g0 = mergeGeometries(parts.filter(x => x[1] === 0).map(x => x[0])), g1 = mergeGeometries(parts.filter(x => x[1] === 1).map(x => x[0])); g0.userData.shared = g1.userData.shared = true;
  SLP = { key, g0, g1 }; return SLP;
}
// 10.2: dwarsliggers in blokken van ~150 m (250 stuks per spoor) i.p.v. één InstancedMesh per baanvak: frustum culling werkt per
// blok, en voorbij SLEEPER_FAR (× profielfactor, zie renderer) worden blokken verborgen – daar is een ligger < 1 pixel breed en
// gaf hij alleen flikkering (meting 10.1: 120 000 driehoeken per baanvak tot 1,6 km ver). Ballast en spoorstaven blijven.
export const SLEEPER_FAR = 450, SLEEPER_BLOCK = 250;
function sleepers3D(R, base, group, lats, s0, s1) {
  const G = sleeperGeo(R.halfGauge - 0.0325), n = Math.floor((s1 - s0) / 0.6); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const mA = mat('concrete'), mB = colorMat(0x1e1f21, 0.6, 0.4);
  for (let b0 = 0; b0 < n; b0 += SLEEPER_BLOCK) { const b1 = Math.min(n, b0 + SLEEPER_BLOCK), cnt = (b1 - b0) * lats.length;
    const a = new THREE.InstancedMesh(G.g0, mA, cnt), b = new THREE.InstancedMesh(G.g1, mB, cnt); let k = 0;
    for (const lt of lats) for (let i = b0; i < b1; i++) { const s = s0 + (i + 0.5) * 0.6; const q = R.pos(s, lt, -0.27, {}); P.set(q.x - base.x, q.y, q.z - base.z); Q.setFromAxisAngle(up, R.heading(s)); M.compose(P, Q, S); a.setMatrixAt(k, M); b.setMatrixAt(k, M); k++; }
    for (const m of [a, b]) { m.count = k; m.receiveShadow = true; m.castShadow = false; m.name = 'sleepers'; m.computeBoundingSphere(); group.add(m); DIST_CULL.add(m, SLEEPER_FAR); } }
}
// 9.4 F15: kopstations met een kopgebouw (Oostende, Antwerpen-Centraal, Frankfurt Hbf, ...): de routegeometrie loopt vaak nog
// honderden meters door voorbij het kopgebouw (uitloop in de brongegevens). Daar ligt in werkelijkheid geen spoor: het spoor
// eindigt aan stootjukken vóór het gebouw, en het stationsplein ligt erachter. Geeft het bebouwbare s-venster [m0, m1] terug.
export function trackWindow(W) {
  const R = W.route; if (R._trackWin) return R._trackWin; let m0 = -Infinity, m1 = Infinity;
  for (const st of W.infra.stations) { const lm = landmarkFor(st); if (!lm || !lm.terminus) continue; const h = headSide(st, R); if (!h) continue;
    if (h < 0) m0 = Math.max(m0, st.s - st.platLen / 2 - 6); else m1 = Math.min(m1, st.s + st.platLen / 2 + 6); }
  return (R._trackWin = [m0, m1]);
}
function bufferStop(B, R, base, lat, s, dir) { // stootjuk: stalen bok met rood-wit bord, dir = richting waarin het spoor ophoudt
  const yaw = R.heading(s), steel = colorMat(0x3d4246, 0.55, 0.6);
  for (const o of [-R.halfGauge, R.halfGauge]) { const a = R.pos(s - dir * 2.2, lat + o, 0.05, {}), b = R.pos(s, lat + o, 1.0, {}); B.beam(steel, [a.x - base.x, a.y, a.z - base.z], [b.x - base.x, b.y, b.z - base.z], 0.14); }
  const c = R.pos(s, lat, 0.95, {}); B.box(steel, c.x - base.x, c.y, c.z - base.z, 0.3, 0.35, 2.2, yaw);
  for (let i = 0; i < 4; i++) { const q = R.pos(s + dir * 0.17, lat - 0.75 + i * 0.5, 0.95, {}); B.box(colorMat(i % 2 ? 0xf2f2f2 : 0xc8211b, 0.5), q.x - base.x, q.y, q.z - base.z, 0.03, 0.3, 0.5, yaw); }
}
export function buildTrackChunk(W, ch, group, dyn) {
  const R = W.route, inf = W.infra, base = { x: ch.bx, z: ch.bz };
  const [m0, m1] = trackWindow(W), s0 = Math.max(ch.s0, m0), s1 = Math.min(ch.s1, m1), B = new Batch(), Bn = new Batch();
  if (s1 - s0 < 0.5) return;
  for (const [cut, dir] of [[m0, -1], [m1, 1]]) if (cut >= ch.s0 && cut < ch.s1) { const lats = [2.25, -2.25]; for (const st of inf.stations) for (const tr of st.tracks || []) { if (tr.main) continue; const a = Math.min(tr.sA, tr.sD), b = Math.max(tr.sA, tr.sD); if (cut > a && cut < b) lats.push(trackLatFn(tr)(cut)); } for (const l of lats) bufferStop(B, R, base, l, cut, dir); }
  const ins = s => s >= s0 - 0.01 && s <= s1 + 0.01;
  // --- hoofdsporen ---
  B.add(mat('ballast'), sweep(R, base, PROFILE.ballastDouble, 0, s0, s1, 5, 1.6, { uScale: 8 }));
  // 3D-betondwarsliggers met bevestigingsklemmen (instanced), ballast in de vakken net onder de liggerbovenkant
  for (const lt of [2.25, -2.25]) B.add(mat('ballast'), sweep(R, base, [[-1.45, -0.205], [1.45, -0.205]], lt, s0, s1, 5, 1.6, { uScale: 2 }));
  sleepers3D(R, base, group, [2.25, -2.25], s0, s1);
  for (const o of [2.25 - R.halfGauge, 2.25 + R.halfGauge, -2.25 - R.halfGauge, -2.25 + R.halfGauge]) { B.add(mat('rail'), sweep(R, base, PROFILE.rail, o, s0, s1, 5, 10)); B.add(mat('railHead'), sweep(R, base, PROFILE.railHead, o, s0, s1, 5, 10)); }
  for (const o of [5.3, -5.3]) B.add(mat('concrete'), sweep(R, base, PROFILE.duct, o, s0, s1, 10, 4));
  // --- stationssporen + wissels ---
  const electrified = [{ lat: 2.25, from: s0, to: s1 }, { lat: -2.25, from: s0, to: s1 }];
  for (const st of inf.stations) {
    if (st.s + st.platLen / 2 + st.maxTrans + 80 < s0 || st.s - st.platLen / 2 - st.maxTrans - 80 > s1) continue;
    for (const tr of st.tracks) {
      if (tr.main) continue;
      const a = Math.min(tr.sA, tr.sD), b = Math.max(tr.sA, tr.sD); const lo = Math.max(a, s0), hi = Math.min(b, s1); if (hi <= lo) continue;
      const lf = trackLatFn(tr);
      B.add(mat('ballast'), sweep(R, base, PROFILE.ballastSingle, lf, lo, hi, 4, 1.6, { uScale: 3 }));
      B.add(mat('sleepers'), sweep(R, base, PROFILE.sleepers, lf, lo, hi, 4, 0.6));
      for (const o of [-R.halfGauge, R.halfGauge]) { B.add(mat('rail'), sweep(R, base, PROFILE.rail, s => lf(s) + o, lo, hi, 4, 10)); B.add(mat('railHead'), sweep(R, base, PROFILE.railHead, s => lf(s) + o, lo, hi, 4, 10)); }
      electrified.push({ lat: lf, from: lo, to: hi, station: true });
      // wisselaandrijving + puntstuk
      for (const [sw, to] of [[tr.sA, tr.sB], [tr.sD, tr.sC]]) if (sw >= s0 && sw < s1) { const bl = { group: new THREE.Group(), list: [] }; if (turnout(B, R, base, lf, tr.dir * MAIN_LAT, sw, Math.sign(to - sw), bl)) { group.add(bl.group); dyn.points?.push({ st, tr, sw, k: 0, blades: bl.list }); } }
      for (const sw of [tr.sA, tr.sD]) if (ins(sw)) { R.pos(sw, tr.dir * (MAIN_LAT + 1.6), 0, F); const yaw = R.heading(sw); B.box(colorMat(0x5c6066, 0.6, 0.5), F.x - base.x, F.y - 0.05, F.z - base.z, 1.4, 0.35, 0.5, yaw); }
    }
  }
  // --- emplacement Maschen (zichtbaar rangeerterrein) ---
  for (const y of R.yards) {
    const half = y.length / 2, lo = Math.max(y.s - half, s0), hi = Math.min(y.s + half, s1); if (hi <= lo) continue;
    const n = y.tracks, sd = y.side;
    for (let i = 0; i < n; i++) {
      const lat = sd * (24 + i * 5); const fade = s => clamp(Math.min(s - (y.s - half), (y.s + half) - s) / 60, 0, 1);
      B.add(mat('ballast'), sweep(R, base, PROFILE.ballastSingle, lat, lo, hi, 10, 4));
      B.add(mat('sleepers'), sweep(R, base, PROFILE.sleepers, lat, lo, hi, 10, 0.65));
      for (const o of [-R.halfGauge, R.halfGauge]) B.add(mat('rail'), sweep(R, base, PROFILE.rail, lat + o, lo, hi, 10, 10));
      dyn.yardTracks.push({ lat, lo, hi, kind: y.kind, i });
    }
  }
  // --- 9.0: echte zij-, opstel- en emplacementsporen (OSM via Overture; tools/routegen/sidings.mjs) ---
  for (const sd of R.sidings || []) {
    if (sd.s1 < s0 || sd.s0 > s1) continue; const lo = Math.max(sd.s0, s0), hi = Math.min(sd.s1, s1); if (hi - lo < 1) continue;
    const lf = s => sidingLat(sd, s);
    B.add(mat('ballast'), sweep(R, base, PROFILE.ballastSingle, lf, lo, hi, 5, 1.6, { uScale: 3 }));
    B.add(mat('sleepers'), sweep(R, base, PROFILE.sleepers, lf, lo, hi, 5, 0.6));
    for (const o of [-R.halfGauge, R.halfGauge]) { B.add(mat('rail'), sweep(R, base, PROFILE.rail, s => lf(s) + o, lo, hi, 5, 10)); B.add(mat('railHead'), sweep(R, base, PROFILE.railHead, s => lf(s) + o, lo, hi, 5, 10)); }
    for (const [k, sw] of [[0, sd.s0], [1, sd.s1]]) if (sd.sw[k] && sw >= s0 && sw < s1) turnout(B, R, base, lf, sd.side * MAIN_LAT, sw, k ? -1 : 1);
    for (const [k, sw] of [[0, sd.s0], [1, sd.s1]]) if (sd.sw[k] && sw >= s0 && sw < s1) { R.pos(sw, sd.side * (MAIN_LAT + 1.7), 0, F); B.box(colorMat(0x5c6066, 0.6, 0.5), F.x - base.x, F.y - 0.05, F.z - base.z, 1.4, 0.35, 0.5, R.heading(sw)); } // wisselaandrijving
    // 10.0: lange parallelle sporen (echte 3e/4e sporen, bv. L50A Denderleeuw–Brussel) liggen tot ~21 m naast de hartlijn en zijn
    // op een geëlektrificeerde hoofdlijn ook bedraad (benadering: ≥ 500 m lang en ≤ 26 m) → portalen over alle sporen.
    const sdMax = Math.max(Math.abs(sidingLat(sd, lo)), Math.abs(sidingLat(sd, hi)));
    if (sdMax < 14 || (sd.s1 - sd.s0 >= 500 && sdMax <= 26)) electrified.push({ lat: lf, from: lo, to: hi, station: true, siding: true });
  }
  // --- 9.2: echte overloopwissels tussen de hoofdsporen (tools/routegen/crossovers.mjs) ---
  for (const x of R.crossovers || []) {
    if (x.s1 < s0 || x.s0 > s1) continue; const lo = Math.max(x.s0, s0), hi = Math.min(x.s1, s1); if (hi - lo < 1) continue;
    const lf = s => crossoverLat(x, s);
    for (const o of [-R.halfGauge, R.halfGauge]) { B.add(mat('rail'), sweep(R, base, PROFILE.rail, s => lf(s) + o, lo, hi, 2.5, 10)); B.add(mat('railHead'), sweep(R, base, PROFILE.railHead, s => lf(s) + o, lo, hi, 2.5, 10)); }
    const dn = Math.sign(x.sB - x.sA);
    if (x.sA >= s0 && x.sA < s1) turnout(B, R, base, lf, x.sideA * MAIN_LAT, x.sA, dn);
    if (x.sB >= s0 && x.sB < s1) turnout(B, R, base, lf, x.sideB * MAIN_LAT, x.sB, -dn);
    for (const [ss, sd] of [[x.sA, x.sideA], [x.sB, x.sideB]]) if (ss >= s0 && ss < s1) { R.pos(ss, sd * (MAIN_LAT + 1.7), 0, F); B.box(colorMat(0x5c6066, 0.6, 0.5), F.x - base.x, F.y - 0.05, F.z - base.z, 1.4, 0.35, 0.5, R.heading(ss)); } // wisselaandrijvingen
  }
  // --- 9.8: echte OSM-wissels (railway=switch): aandrijving naast het wisselpunt (elektrisch) of een handwisselbok (ter plaatse bediend) ---
  for (const w of R.osmSwitches || []) { if (w.s < s0 || w.s >= s1) continue; if ((R.crossovers || []).some(x => Math.abs(x.sA - w.s) < 20 || Math.abs(x.sB - w.s) < 20)) continue;
    const sd = Math.sign(w.off) || 1, hd = R.heading(w.s); R.pos(w.s, w.off + sd * 1.7, 0, F);
    if (w.local || w.electric === false) { B.box(colorMat(0x2c2f33, 0.7), F.x - base.x, F.y + 0.05, F.z - base.z, 0.5, 0.3, 0.35, hd); B.box(colorMat(0xd23a2a, 0.5), F.x - base.x, F.y + 0.45, F.z - base.z, 0.06, 0.7, 0.06, hd); }
    else B.box(colorMat(0x5c6066, 0.6, 0.5), F.x - base.x, F.y - 0.05, F.z - base.z, 1.4, 0.35, 0.5, hd);
    if (w.type === 'double_slip' || w.type === 'single_slip') { R.pos(w.s + 12, w.off + sd * 1.7, 0, F); B.box(colorMat(0x5c6066, 0.6, 0.5), F.x - base.x, F.y - 0.05, F.z - base.z, 1.4, 0.35, 0.5, hd); } // kruiswissel: tweede aandrijving
  }
  // --- bovenleiding ---
  const span = 55; // (alleen nog voor de portaalafwisseling) – 9.7.1: steunpunten uit ocs.js
  const SUP = ocsSupports(R), supIdx = supportsIn(R, s0, s1);
  const wires = new Batch(), wireLines = [];
  const latsAt = (s) => { const L = [2.25, -2.25]; for (const e of electrified) if (e.station && s >= e.from && s <= e.to) L.push(e.lat(s)); return L; };
  for (const si of supIdx) { const s = SUP.s[si]; if (s >= s1) continue; const odd = si % 2;
    const inHall = inf.stations.some(st => st.layout === 'hbf' && Math.abs(st.s - s) < 220 && canopyOf(st) === 'hall'); // 9.4 F15: Oostende (hbf zonder overkapte hal) kreeg anders draden zonder masten
    const lats = latsAt(s); const maxL = Math.max(...lats), minL = Math.min(...lats); R.frame(s, F); const yaw = R.heading(s);
    const wide = maxL - minL > 6;
    const cc = (R.countryAt && R.countryAt(s)) || 'DE', CS = CAT[cc] || CAT.DE; const mm = colorMat(CS.mast, 0.55, CS.metal);
    const mastAt = (lat, h) => { // H-profielmast (twee flenzen + lijf) of buismast, op betonnen voet
      if (CS.tube) { R.pos(s, lat, 0, F); B.box(mm, F.x - base.x, F.y - 0.5 + h / 2, F.z - base.z, 0.26, h, 0.26, yaw); }
      else { for (const o of [-0.11, 0.11]) { R.pos(s + o, lat, 0, F); B.box(mm, F.x - base.x, F.y - 0.5 + h / 2, F.z - base.z, 0.025, h, 0.24, yaw); } R.pos(s, lat, 0, F); B.box(mm, F.x - base.x, F.y - 0.5 + h / 2, F.z - base.z, 0.22, h, 0.025, yaw); }
      R.pos(s, lat, 0, F); B.box(mat('concrete'), F.x - base.x, F.y - 0.6, F.z - base.z, 0.8, 0.5, 0.8, yaw); };
    const insul = (l, y) => { const p = R.pos(s, l, y, {}); B.box(INS[CS.ins], p.x - base.x, p.y, p.z - base.z, 0.11, 0.11, 0.42, yaw); };
    if (inHall) continue;
    if (R.tunnelAt?.(s)) { // tunnel: draagconstructie aan het gewelf in plaats van masten
      for (const l of lats) { const p = R.pos(s, l, 6.6, {}); B.box(mat('galv'), p.x - base.x, p.y + 0.3, p.z - base.z, 0.08, 0.6, 1.2, yaw); }
      continue;
    }
    const portal = wide || (CS.portal && (CS.portal >= 1 || odd === 0));
    if (portal) { // portaal over alle sporen (NL: jukken, BE: veel portieken)
      const l0 = minL - 3.2, l1 = maxL + 3.2; mastAt(l0, 8.6); mastAt(l1, 8.6);
      const pa = R.pos(s, l0, 8.0, {}), pb = R.pos(s, l1, 8.0, {});
      B.beam(mat('galv'), [pa.x - base.x, pa.y, pa.z - base.z], [pb.x - base.x, pb.y, pb.z - base.z], 0.45, 0.25);
      for (const l of lats) { const p = R.pos(s, l, 6.85, {}); B.box(mat('galv'), p.x - base.x, p.y + 0.55, p.z - base.z, 0.06, 1.1, 0.06, yaw); insul(l, 7.55); }
    } else {
      for (const sg of [1, -1]) { const ml = sg * 5.6; mastAt(ml, 8.0); const a = R.pos(s, ml, 7.0, {}), b = R.pos(s, sg * 1.6, 7.0, {}); B.beam(mat('galv'), [a.x - base.x, a.y, a.z - base.z], [b.x - base.x, b.y, b.z - base.z], 0.09); const c = R.pos(s, ml, 5.6, {}), d = R.pos(s, sg * 2.25 + SUP.d[si], 5.6, {}); B.beam(mat('galv'), [c.x - base.x, c.y, c.z - base.z], [d.x - base.x, d.y, d.z - base.z], 0.06); B.beam(mat('galv'), [c.x - base.x, c.y, c.z - base.z], [b.x - base.x, b.y, b.z - base.z], 0.05); insul(ml - sg * 0.5, 7.0); insul(ml - sg * 0.5, 5.6); }
    }
  }
  // 9.7.1 Overhead line 4.0: rijdraad recht tussen de steunpunten (koorde), zigzag/boogafwijking uit ocs.js; draagkabel met
  // doorhang en hangers; aan het begin/einde van een stationsspoor eindigt de draad op dat spoor.
  for (const e of electrified) {
    const lf = typeof e.lat === 'function' ? e.lat : () => e.lat; const lo = Math.max(e.from, s0), hi = Math.min(e.to, s1);
    const pts = [], mes = [], p2 = []; const dc = (ss) => DC[(R.countryAt && R.countryAt(ss)) || 'DE'];
    const seg = (sa, sb, da, db) => { if (sb - sa < 0.5) return; const A = R.pos(sa, lf(sa) + da, OCS.contactH, {}), B2 = R.pos(sb, lf(sb) + db, OCS.contactH, {});
      const MA = R.pos(sa, lf(sa) + da * 0.3, OCS.messengerH, {}), MB = R.pos(sb, lf(sb) + db * 0.3, OCS.messengerH, {}); const n = Math.max(2, Math.round((sb - sa) / 6));
      const c0 = pts.length; for (let k = 0; k <= n; k++) { const t = k / n, sag = OCS.sag * (1 - Math.pow(2 * t - 1, 2)) * Math.min(1, (sb - sa) / 50);
        if (k > 0 || !c0) { pts.push([A.x + (B2.x - A.x) * t - base.x, A.y + (B2.y - A.y) * t, A.z + (B2.z - A.z) * t - base.z]); mes.push([MA.x + (MB.x - MA.x) * t - base.x, MA.y + (MB.y - MA.y) * t - sag, MA.z + (MB.z - MA.z) * t - base.z]);
          if (dc((sa + sb) / 2)) { const o = R.pos(sa + (sb - sa) * t, 0.04, 0, {}), o0 = R.pos(sa + (sb - sa) * t, 0, 0, {}); const q = pts[pts.length - 1]; p2.push([q[0] + o.x - o0.x, q[1], q[2] + o.z - o0.z]); } } } };
    // velden: steunpunten van dit stuk (+ het eerste erna); begrensd tot het geëlektrificeerde spoordeel
    let prev = null; const list = supIdx.map(i => [SUP.s[i], SUP.d[i]]); if (e.station && e.from > s0) list.unshift([lo, null]); if (e.station && e.to < s1) list.push([hi, null]);
    list.sort((a, b) => a[0] - b[0]);
    const dAt = (ss) => { let k = 0; while (k + 1 < SUP.s.length && SUP.s[k + 1] <= ss) k++; const sa = SUP.s[k], sb = SUP.s[Math.min(SUP.s.length - 1, k + 1)]; const t = sb > sa ? (ss - sa) / (sb - sa) : 0; return SUP.d[k] + ((SUP.d[k + 1] ?? SUP.d[k]) - SUP.d[k]) * t; };
    const f0 = e.station ? e.from : -Infinity, f1 = e.station ? e.to : Infinity; // hoofdsporen lopen door over de stukgrens
    for (const [ss, dd] of list) { const sC = Math.max(f0, Math.min(f1, ss)); const d = dd == null || sC !== ss ? dAt(sC) : dd; if (prev && sC > prev[0]) seg(prev[0], sC, prev[1], d); prev = [sC, d]; if (ss >= f1) break; }
    for (let i = 1; i < pts.length; i++) { wires.beam(mat('wire'), pts[i - 1], pts[i], 0.014); wires.beam(mat('wire'), mes[i - 1], mes[i], 0.012); if (i % 2 === 0) wires.beam(mat('wire'), pts[i], mes[i], 0.006); }
    for (let i = 1; i < p2.length; i++) wires.beam(mat('wire'), p2[i - 1], p2[i], 0.013);
    // 9.4 F15: dezelfde draden ook als 1-pixellijnen (geen losse streepjes zonder anti-aliasing)
    for (let i = 1; i < pts.length; i++) wireLines.push(...pts[i - 1], ...pts[i], ...mes[i - 1], ...mes[i]);
  }

  wires.build(group, { cast: false, receive: false });
  if (wireLines.length) { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(wireLines, 3)); lg.computeBoundingSphere(); const ln = new THREE.LineSegments(lg, wireLineMat()); ln.name = 'catenaryLines'; ln.castShadow = ln.receiveShadow = false;
    /* RC2 eind: 1-pixellijnen worden niet dunner met de afstand: op 1 km lag de rijdraad als donkere streepjeslijn op de horizon. Per stuk een LOD:
       verder dan WIRE_LINE_FAR van het middelpunt geen lijnen (een draad van 12 mm is daar onzichtbaar). Geen extra tekenaanroepen. */
    const c = lg.boundingSphere.center.clone(); lg.translate(-c.x, -c.y, -c.z); lg.computeBoundingSphere(); const lod = new THREE.LOD(); lod.name = 'catenaryLinesLOD'; lod.position.copy(c);
    lod.addLevel(ln, 0); lod.addLevel(new THREE.Object3D(), WIRE_LINE_FAR); group.add(lod); }
  // --- hectometerpaaltjes ---
  const posts = inf.kmPosts.filter(k => ins(k.s));
  if (posts.length) {
    const tx = canvasTexture(128 * posts.length, 128, (g) => { posts.forEach((k, i) => { g.fillStyle = '#fff'; g.fillRect(i * 128, 0, 128, 128); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(i * 128 + 3, 3, 122, 122); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 58px Arial'; g.fillText(String(k.km), i * 128 + 64, 56); g.font = 'bold 46px Arial'; g.fillText(String(k.hm), i * 128 + 64, 108); }); });
    const m = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }); const geos = [];
    posts.forEach((k, i) => { const sd = k.side > 0 ? 1 : -1, p = R.pos(k.s, sd * 3.9, 0, {}); const yaw = R.heading(k.s) + (sd > 0 ? Math.PI : 0); // 9.8: OSM-palen aan hun echte spoorzijde B.box(colorMat(0x3a3a3a), p.x - base.x, p.y - 0.2, p.z - base.z, 0.08, 1.4, 0.08, yaw);
      const g = new THREE.PlaneGeometry(0.42, 0.42); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / posts.length); g.rotateY(-Math.PI / 2 + yaw + Math.PI); g.translate(p.x - base.x, p.y + 0.62, p.z - base.z); geos.push(g); });
    for (const g of geos) { const mm = new THREE.Mesh(g, m); group.add(mm); }
    dyn.disposables.push(tx, m);
  }
  // --- seinen ---
  for (const sg of inf.signals) { if (!ins(sg.s)) continue; buildSignal(W, sg, base, B, group, dyn); }
  // --- PZB-magneten ---
  for (const d of [1, -1]) for (const m of inf.magnets[d]) { if (!ins(m.s)) continue; const mcc = (R.countryAt && R.countryAt(m.s)) || 'DE';
    if (mcc === 'NL') continue; // ATB: spoorstroomcodes, geen magneten
    if (mcc === 'BE' || mcc === 'LU') { if (m.hz !== 1000) continue; const q = R.pos(m.s, m.track ? m.track.lat : d * MAIN_LAT, -0.05, {}); B.box(colorMat(0x8a8f93, 0.35, 0.6), q.x - base.x, q.y, q.z - base.z, 3.6, 0.1, 0.16, R.heading(m.s)); B.box(colorMat(0x2a2b2d, 0.8), q.x - base.x, q.y - 0.07, q.z - base.z, 3.8, 0.06, 0.3, R.heading(m.s)); continue; } // krokodil (TBL/memor) tussen de sporen
    if (mcc === 'FR' || mcc === 'DK') { if (m.hz === 500) continue; const q = R.pos(m.s, m.track ? m.track.lat : d * MAIN_LAT, -0.1, {}); const hd = R.heading(m.s); // KVB-/ATC-balise midden in het spoor
      B.box(colorMat(mcc === 'FR' ? 0xd8c27a : 0xe0b020, 0.55), q.x - base.x, q.y, q.z - base.z, 0.36, 0.09, 0.52, hd); continue; }
    const lat = (m.track ? m.track.lat : d * MAIN_LAT) + d * 0.98; const p = R.pos(m.s, lat, -0.14, {}); B.box(m.hz === 2000 ? colorMat(0xd4a017, 0.6) : colorMat(0xe6c200, 0.6), p.x - base.x, p.y, p.z - base.z, 0.55, 0.16, 0.24, R.heading(m.s)); }
  // --- snelheidsborden (Lf 6 / Lf 7) ---
  for (const d of [1, -1]) for (const sgn of W.speedSigns[d]) { if (!ins(sgn.s)) continue; buildSpeedSign(W, sgn, d, base, B, group); }
  // --- geluidsschermen in bebouwing ---
  for (const nb of W.noiseBarriers) {
    const lo = Math.max(nb.s0, s0), hi = Math.min(nb.s1, s1); if (hi <= lo) continue;
    // 10.0: buiten de echte parallelle sporen blijven (vroeger vast op 7,6 m → door het 3e/4e spoor heen)
    const lat = (s) => nb.side * noiseBarrierLat(R, s, nb.side);
    Bn.add(mat('noiseWall100'), sweep(R, base, nb.side > 0 ? [[-0.12, -0.6], [-0.12, 2.6], [0.12, 2.6], [0.12, -0.6]] : [[0.12, -0.6], [0.12, 2.6], [-0.12, 2.6], [-0.12, -0.6]], lat, lo, hi, 4, 4, { uAlong: true }));
    for (let s = Math.ceil(lo / 4) * 4; s < hi; s += 4) { const p = R.pos(s, lat(s) - nb.side * 0.15, 1.1, {}); Bn.box(colorMat(0x5b6460, 0.55, 0.55), p.x - base.x, p.y, p.z - base.z, 0.16, 3.6, 0.16, R.heading(s)); } // HEA-staanders om de 4 m
  }
  buildShadowProxies(group, { meshes: B.build(group, { compact: true, free: true }), cell: 160 }); Bn.build(group); /* 10.1: statische spoorbatch → schaduwproxy's */
}
function buildSignal(W, sg, base, B, group, dyn) {
  const R = W.route; const d = sg.dir; const trLat = sg.kind === 'exit' ? sg.track.lat : d * MAIN_LAT;
  const lat = trLat + d * 2.35; const p = R.pos(sg.s, lat, 0, {}); const yaw = R.heading(sg.s) + (d > 0 ? 0 : Math.PI);
  const g = new THREE.Group(); g.position.set(p.x - base.x, p.y - 0.6, p.z - base.z); g.rotation.y = yaw; group.add(g);
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); g.add(me); return me; };
  const main = sg.kind !== 'distant';
  const H = main ? 5.4 : 3.6;
  add(new THREE.CylinderGeometry(0.09, 0.11, H, 10), mat('galv'), 0, H / 2, 0);
  add(new THREE.BoxGeometry(0.9, 0.08, 0.9), mat('concrete'), 0, 0.04, 0);
  const cc = (R.countryAt && R.countryAt(sg.s)) || 'DE'; const style = nationalRules(cc).style;
  const lamps = {};
  const L = (name, y, z = 0) => { const m = add(lampGeo, LAMP[name][1], -0.185, H - 0.2 + y, z); m.rotation.y = -Math.PI / 2; lamps[name] = lamps[name] || []; lamps[name].push(m); return m; };
  let zs3 = null;
  if (style === 'ks') { // Duitsland/Oostenrijk: Ks-scherm met mastschild en Zs3
    add(new THREE.BoxGeometry(0.12, main ? 1.25 : 0.9, 0.62), mat('black'), -0.12, H - 0.2, 0);
    if (main) { L('red', 0.32); L('green', 0.02); L('yellow', -0.28); L('white', -0.5, 0.18); L('white', -0.5, -0.18); } else { L('green', 0.18); L('yellow', -0.12); }
    if (main) { const ms = add(new THREE.PlaneGeometry(0.2, 0.8), new THREE.MeshStandardMaterial({ map: msTex() }), -0.11, 2.6, 0); ms.rotation.y = -Math.PI / 2; }
    else { const ne = add(new THREE.PlaneGeometry(0.6, 0.85), new THREE.MeshStandardMaterial({ map: ne2Tex() }), -0.11, 1.6, 0); ne.rotation.y = -Math.PI / 2; }
    if (main) { zs3 = add(new THREE.PlaneGeometry(0.38, 0.38), new THREE.MeshBasicMaterial({ color: 0x050505 }), -0.19, H + 0.62, 0); zs3.rotation.y = -Math.PI / 2; add(new THREE.BoxGeometry(0.1, 0.45, 0.45), mat('black'), -0.12, H + 0.62, 0); }
  } else if (style === 'be') { // België/Luxemburg: zwart scherm met witte rand, dubbel geel diagonaal, cijferbak bovenaan, identificatiebord
    add(new THREE.BoxGeometry(0.1, 1.15, 0.86), colorMat(0xf2f2f2, 0.6), -0.11, H - 0.2, 0); add(new THREE.BoxGeometry(0.11, 1.05, 0.76), mat('black'), -0.12, H - 0.2, 0);
    L('green', 0.3, -0.16); L('red', 0.02, 0); L('yellow', 0.3, 0.16); L('yellow', -0.3, -0.16); L('white', -0.3, 0.16);
    zs3 = add(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ color: 0x050505 }), -0.19, H + 0.58, 0); zs3.rotation.y = -Math.PI / 2; add(new THREE.BoxGeometry(0.1, 0.42, 0.42), mat('black'), -0.12, H + 0.58, 0);
    const id = add(new THREE.PlaneGeometry(0.36, 0.22), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.1, 0); id.rotation.y = -Math.PI / 2;
  } else if (style === 'nl') { // Nederland: verticale lampen rood-geel-groen in zwart scherm, wit-rood nummerbord
    add(new THREE.BoxGeometry(0.12, 1.0, 0.36), mat('black'), -0.12, H - 0.25, 0); add(new THREE.BoxGeometry(0.02, 1.08, 0.5), colorMat(0x111111, 0.7), -0.06, H - 0.25, 0);
    L('red', 0.28); L('yellow', 0.0); L('green', -0.28); if (main) L('white', -0.52);
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.15, 0); id.rotation.y = -Math.PI / 2;
  } else if (style === 'fr') { // Frankrijk: hoge 'cible' (zwart, witte rand), twee rode lampen bovenaan = carré, onderste rode = sémaphore,
    // geel = avertissement, groen = voie libre; wit œilleton; onder het scherm een plaque (damier bij carré, wit met nummer bij sémaphore)
    const hh = main ? 1.55 : 0.95; add(new THREE.BoxGeometry(0.1, hh + 0.1, 0.62), colorMat(0xf2f2f2, 0.6), -0.11, H - 0.25, 0); add(new THREE.BoxGeometry(0.11, hh, 0.52), mat('black'), -0.12, H - 0.25, 0);
    if (main) { L('red', 0.45, -0.12); L('red', 0.45, 0.12); L('yellow', 0.15); L('green', -0.13); L('red', -0.41); const oe = add(new THREE.CircleGeometry(0.035, 10), colorMat(0xdedede, 0.4), -0.185, H - 0.2 - 0.66, 0); oe.rotation.y = -Math.PI / 2; }
    else { L('yellow', 0.18); L('green', -0.12); }
    const carre = sg.kind === 'exit' || sg.kind === 'entry'; const pl = add(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: carre && main ? damierTex() : idTex(sg, cc, dyn) }), -0.11, H - 0.25 - hh / 2 - 0.35, 0); pl.rotation.y = -Math.PI / 2;
  } else if (style === 'at') { // Oostenrijk (ÖBB-lichtsein, vereenvoudigd): groen boven rood boven geel; 'Frei mit …' = groen + geel; geen Zs3
    add(new THREE.BoxGeometry(0.12, main ? 1.05 : 0.7, 0.44), mat('black'), -0.12, H - 0.2, 0); add(new THREE.BoxGeometry(0.02, main ? 1.13 : 0.78, 0.56), colorMat(0x111111, 0.7), -0.06, H - 0.2, 0);
    if (main) { L('green', 0.3); L('red', 0.02); L('yellow', -0.28); } else { L('yellow', 0.14, -0.1); L('green', -0.14, 0.1); }
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.05, 0); id.rotation.y = -Math.PI / 2;
  } else if (style === 'dk') { // Denemarken (vereenvoudigd): smal zwart scherm, rood – groen – geel – groen; twee groen = snelheidsbeperking
    add(new THREE.BoxGeometry(0.12, main ? 1.3 : 0.8, 0.36), mat('black'), -0.12, H - 0.2, 0); add(new THREE.BoxGeometry(0.02, 0.06, 0.6), colorMat(0xf2f2f2, 0.6), -0.1, H - 0.2 + (main ? 0.7 : 0.45), 0);
    if (main) { L('red', 0.42); L('green', 0.14); L('yellow', -0.14); L('green', -0.42); } else { L('yellow', 0.14); L('green', -0.14); }
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.2, 0); id.rotation.y = -Math.PI / 2;
  } else if (style === 'gb') { // 9.2 Groot-Brittannië: 4-standen kleurlichtsein (van boven: geel, groen, geel, rood) met hoge zwarte achterplaat
    add(new THREE.BoxGeometry(0.12, 1.3, 0.42), mat('black'), -0.12, H - 0.25, 0); add(new THREE.BoxGeometry(0.02, 1.42, 0.62), colorMat(0x111111, 0.7), -0.06, H - 0.25, 0);
    if (main) { L('yellow', 0.39); L('green', 0.13); L('yellow', -0.13); L('red', -0.39); } else { L('yellow', 0.13); L('green', -0.13); }
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.2, 0); id.rotation.y = -Math.PI / 2;
  } else if (style === 'osjd') { // 9.2 Polen/Tsjechië/Hongarije (vereenvoudigd): verticaal groen – geel – rood – geel – wit op zwart scherm
    add(new THREE.BoxGeometry(0.12, 1.45, 0.4), mat('black'), -0.12, H - 0.3, 0); add(new THREE.BoxGeometry(0.02, 1.55, 0.56), colorMat(0xf2f2f2, 0.6), -0.06, H - 0.3, 0);
    if (main) { L('green', 0.52); L('yellow', 0.26); L('red', 0.0); L('yellow', -0.26); L('white', -0.52); } else { L('green', 0.13); L('yellow', -0.13); }
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.35, 0); id.rotation.y = -Math.PI / 2;
  } else if (style === 'it' || style === 'se') { // 9.2 Italië/Spanje/Zweden (vereenvoudigd): verticale lampen op rechthoekig zwart scherm met witte rand
    add(new THREE.BoxGeometry(0.1, 1.15, 0.6), colorMat(0xf2f2f2, 0.6), -0.11, H - 0.2, 0); add(new THREE.BoxGeometry(0.11, 1.05, 0.5), mat('black'), -0.12, H - 0.2, 0);
    if (style === 'se') { if (main) { L('green', 0.33); L('red', 0.1); L('green', -0.13); L('white', -0.36); } else { L('green', 0.13); L('white', -0.13); } }
    else if (main) { L('green', 0.3); L('yellow', 0.02); L('red', -0.28); } else { L('green', 0.13); L('yellow', -0.13); }
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.1, 0); id.rotation.y = -Math.PI / 2;
  } else { // Zwitserland (Signal L): zwart scherm met witte omranding; tweede groen = Fahrbegriff (snelheid)
    add(new THREE.BoxGeometry(0.1, 1.3, 0.66), colorMat(0xf2f2f2, 0.6), -0.11, H - 0.2, 0); add(new THREE.BoxGeometry(0.11, 1.2, 0.56), mat('black'), -0.12, H - 0.2, 0);
    L('green', 0.4); L('red', 0.12); L('yellow', -0.16); L('green', -0.44);
    const id = add(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ map: idTex(sg, cc, dyn) }), -0.11, H - 1.15, 0); id.rotation.y = -Math.PI / 2;
  }
  // (2e groene lamp bij CH = snelheidsbeeld; bij BE: witte lamp = 'Zs1'-equivalent)
  const cs = style; if (style === 'fr') g.userData.carre = sg.kind === 'exit' || sg.kind === 'entry';
  // nummerbord
  dyn.signals.push({ sg, lamps, zs3, state: '', style: cs, carre: !!g.userData.carre });
}
let _ms, _ne2; const _id = {};
let _dam; function damierTex() { if (!_dam) _dam = canvasTexture(64, 64, (g) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 16, j * 16, 16, 16); } }); return _dam; }
// 9.5 §24: nummerbordtexturen per sein worden geteld per chunk en vrijgegeven als de laatste chunk die ze gebruikt verdwijnt
// (voorheen bleef elke textuur voor altijd in de cache: één 128×80-textuur per sein langs de hele route)
function idTex(sg, cc, dyn) { const k = cc + (sg.name || sg.id || ''); if (!_id[k]) { const lbl = String(sg.name || sg.id || '').replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase() || 'A'; _id[k] = { n: 0, t: canvasTexture(128, 80, (g) => { g.fillStyle = cc === 'NL' ? '#fff' : '#fff'; g.fillRect(0, 0, 128, 80); if (cc === 'NL') { g.fillStyle = '#c8102e'; g.fillRect(0, 0, 128, 10); g.fillRect(0, 70, 128, 10); } g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(2, 2, 124, 76); g.fillStyle = '#111'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lbl, 64, 42); }) }; } const e = _id[k]; e.n++; if (dyn?.disposables) dyn.disposables.push({ dispose() { if (--e.n <= 0) { e.t.dispose(); if (_id[k] === e) delete _id[k]; } } }); return e.t; }
function msTex() { if (!_ms) _ms = canvasTexture(32, 128, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 128); g.fillStyle = '#c8102e'; g.fillRect(0, 43, 32, 42); }); return _ms; }
function ne2Tex() { if (!_ne2) _ne2 = canvasTexture(96, 128, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 128); g.fillStyle = '#111'; for (const y of [10, 66]) { g.beginPath(); g.moveTo(48, y); g.lineTo(88, y + 50); g.lineTo(8, y + 50); g.closePath(); g.fill(); } }); return _ne2; }
// seinbeeld weergeven (aangeroepen elke frame voor zichtbare seinen)
export function updateSignalVisual(e, t) {
  const sg = e.sg; const blink = Math.floor(t * 1.6) % 2 === 0;
  const on = { red: false, green: false, yellow: false, white: false };
  const a = sg.aspect;
  if (sg.kind === 'distant') { if (a === 'Ks2') on.yellow = true; else on.green = !sg.speed || blink; }
  else if (a === 'Hp0') on.red = true; else if (a === 'Zs1') { on.red = e.style !== 'fr' || blink; on.white = blink; on.permissive = true; } else if (a === 'Ks2') on.yellow = true; else on.green = true;
  if (e.style === 'se' && sg.kind === 'distant') { on.white = on.yellow; on.yellow = false; } // SE-voorsein: knipperend wit = verwacht stop (benaderd: wit)
  const key = JSON.stringify(on) + (sg.speed || 0) + (sg.pre ? 'p' : '');
  if (key === e.state) return; e.state = key;
  for (const n in e.lamps) e.lamps[n].forEach((m, i) => { let lit = on[n];
    if ((e.style === 'ch' || e.style === 'dk') && n === 'green' && i === 1) lit = on.green && !!sg.speed; // tweede groen = snelheidsbeeld
    if (e.style === 'se' && n === 'green' && i === 1 && sg.kind !== 'distant') lit = on.green && !!sg.speed; // SE: twee groen = 'kör 40'
    if (e.style === 'gb' && sg.kind !== 'distant') { if (n === 'yellow') lit = (a === 'Ks2' && i === 1) || (a === 'Ks1' && !!sg.pre); if (n === 'green') lit = on.green && !sg.pre; } // GB: Y = onderste geel, YY = beide
    if (e.style === 'osjd' && n === 'yellow') lit = on.yellow && i === 0;
    if (e.style === 'at' && n === 'yellow' && on.green && sg.speed) lit = true; // 'Frei mit …': groen + geel
    if (e.style === 'fr' && n === 'red' && sg.kind !== 'distant') lit = on.red && (i < 2 ? e.carre && !on.permissive : !e.carre || on.permissive); // carré (2×rood) of sémaphore (1×rood)
    m.material = LAMP[n][lit ? 0 : 1]; });
  if (e.zs3) { if (sg.speed && a !== 'Hp0') { e.zs3.material = new THREE.MeshBasicMaterial({ map: zs3Texture(sg.speed), toneMapped: false }); } else e.zs3.material = new THREE.MeshBasicMaterial({ color: 0x050505 }); }
}
const signTex = {};
function speedTex(v, kind, cc = 'DE') {
  if (cc === 'FR' || cc === 'DK' || cc === 'CH') { const k = cc + kind + v; if (!signTex[k]) signTex[k] = canvasTexture(128, 128, (g) => { g.clearRect(0, 0, 128, 128);
      // FR: TIV à distance (aankondiging) = wit paneel met gele rand; exécution = wit paneel. DK/CH: aankondiging geel, uitvoering wit (benaderd).
      g.fillStyle = kind === 'lf6' && cc !== 'FR' ? '#f2c200' : '#fff'; g.fillRect(12, 8, 104, 112); g.strokeStyle = kind === 'lf6' && cc === 'FR' ? '#e0b000' : '#111'; g.lineWidth = kind === 'lf6' && cc === 'FR' ? 12 : 6; g.strokeRect(12, 8, 104, 112);
      g.fillStyle = '#111'; g.font = 'bold 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (cc === 'FR') g.font = 'bold 50px Arial'; g.fillText(String(cc === 'FR' ? v : v / 10), 64, 66); }); return signTex[k]; }
  if (cc === 'BE' || cc === 'LU' || cc === 'NL') { const k = cc + kind + v; if (!signTex[k]) signTex[k] = canvasTexture(128, 128, (g) => { g.clearRect(0, 0, 128, 128);
      if (kind === 'lf6') { g.fillStyle = '#f2c200'; g.beginPath(); if (cc === 'NL') { g.moveTo(64, 124); g.lineTo(4, 8); g.lineTo(124, 8); } else { g.moveTo(64, 2); g.lineTo(126, 64); g.lineTo(64, 126); g.lineTo(2, 64); } g.closePath(); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 5; g.stroke(); }
      else { g.fillStyle = cc === 'NL' ? '#f2c200' : '#fff'; g.fillRect(10, 14, 108, 100); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(10, 14, 108, 100); }
      g.fillStyle = '#111'; g.font = 'bold 60px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v / 10), 64, kind === 'lf6' && cc === 'NL' ? 46 : 66); }); return signTex[k]; }
  const k = kind + v; if (!signTex[k]) signTex[k] = kind === 'lf7' ? textTexture(String(v / 10), { w: 96, h: 128, bg: '#fff', fg: '#111', size: 84, border: '#111', bw: 8 }) : canvasTexture(128, 112, (g) => { g.fillStyle = '#f2c200'; g.beginPath(); g.moveTo(64, 108); g.lineTo(4, 4); g.lineTo(124, 4); g.closePath(); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#111'; g.font = 'bold 56px Arial'; g.textAlign = 'center'; g.fillText(String(v / 10), 64, 62); }); return signTex[k]; }
function buildSpeedSign(W, sgn, d, base, B, group) {
  const R = W.route; const p = R.pos(sgn.s, d * (MAIN_LAT + 2.9), 0, {}); const yaw = R.heading(sgn.s) + (d > 0 ? 0 : Math.PI);
  const g = new THREE.Group(); g.position.set(p.x - base.x, p.y - 0.6, p.z - base.z); g.rotation.y = yaw; group.add(g);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), mat('galv')); pole.position.y = 1.6; g.add(pole);
  const pl = new THREE.Mesh(/BE|LU|NL|FR|DK|CH/.test((R.countryAt && R.countryAt(sgn.s)) || '') ? new THREE.PlaneGeometry(0.7, 0.7) : sgn.kind === 'lf7' ? new THREE.PlaneGeometry(0.55, 0.72) : new THREE.PlaneGeometry(0.7, 0.62), new THREE.MeshStandardMaterial({ map: speedTex(sgn.v, sgn.kind, (R.countryAt && R.countryAt(sgn.s)) || 'DE'), roughness: 0.5, transparent: /BE|LU|NL/.test((R.countryAt && R.countryAt(sgn.s)) || ''), alphaTest: 0.3 })); pl.position.set(-0.07, 3.3, 0); pl.rotation.y = -Math.PI / 2; g.add(pl);
}
// 10.0: laterale afstand van een geluidsscherm: 7,6 m, of 3,4 m buiten het verste echte zijspoor aan die kant
export function noiseBarrierLat(R, s, side) {
  let m = 7.6; for (const sd of R.sidings || []) { if (sd.side !== side || s < sd.s0 - 40 || s > sd.s1 + 40) continue;
    const l = Math.abs(sidingLat(sd, Math.min(sd.s1, Math.max(sd.s0, s)))), w = 1 - Math.max(0, sd.s0 - s, s - sd.s1) / 40; // 40 m schuine overgang
    m = Math.max(m, 7.6 + Math.max(0, l + 3.4 - 7.6) * w); }
  return m;
}
// statische lijsten: snelheidsborden en geluidsschermen
export function prepareStatic(W) {
  const R = W.route; W.speedSigns = { 1: [], [-1]: [] };
  for (const d of [1, -1]) for (const p of W.drops[d + ':0']) { if (p.v >= 160) continue; W.speedSigns[d].push({ s: p.s, v: p.v, kind: 'lf7' }); const s6 = p.s - d * 1000; if (s6 > 50 && s6 < R.L - 50) W.speedSigns[d].push({ s: s6, v: p.v, kind: 'lf6' }); }
  W.noiseBarriers = [];
  for (const st of W.infra.stations) { if (!st.passenger || st.cat < 2) continue; for (const side of [1, -1]) { const L = st.layout === 'hbf' ? 2600 : 1400; for (const [a, b] of [[st.s - L, st.s - st.platLen / 2 - st.maxTrans - 80], [st.s + st.platLen / 2 + st.maxTrans + 80, st.s + L]]) if (b > a) W.noiseBarriers.push({ s0: Math.max(30, a), s1: Math.min(R.L - 30, b), side }); } }
}

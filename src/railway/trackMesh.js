// Spoorinfrastructuur per chunk: ballastbed, dwarsliggers, rails, wissels, kabelgoten, bovenleiding,
// Ks-seinen (met Zs3/Zs1), voorseinen met Ne 2, PZB-magneten, Lf 6/Lf 7-borden, hectometerpaaltjes, geluidsschermen.
import * as THREE from 'three';
import { sweep, PROFILE, Batch } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { canvasTexture, textTexture } from '../rendering/textures.js';
import { smooth, clamp } from '../core/util.js';
import { MAIN_LAT } from '../world/routeCore.js';

const F = {};
export function trackLatFn(tr) {
  const d = tr.dir, m = d * MAIN_LAT;
  return (s) => { const u = d * s, a = d * tr.sA, b = d * tr.sB, c = d * tr.sC, e = d * tr.sD; const k = u < b ? smooth(a, b, u) : u > c ? 1 - smooth(c, e, u) : 1; return m + (tr.lat - m) * k; };
}
const LAMP = {
  red: [emissiveMat(0xff2010, 6), colorMat(0x2a0605, 0.3)], green: [emissiveMat(0x20ff70, 5), colorMat(0x05200c, 0.3)],
  yellow: [emissiveMat(0xffc010, 6), colorMat(0x2a2005, 0.3)], white: [emissiveMat(0xffffff, 5), colorMat(0x222222, 0.3)]
};
const lampGeo = new THREE.CircleGeometry(0.085, 16);
let zs3Tex = {};
function zs3Texture(v) { if (!zs3Tex[v]) zs3Tex[v] = textTexture(String(v / 10), { w: 64, h: 64, bg: '#000', fg: '#fff', size: 52 }); return zs3Tex[v]; }

export function buildTrackChunk(W, ch, group, dyn) {
  const R = W.route, inf = W.infra, base = { x: ch.bx, z: ch.bz };
  const s0 = ch.s0, s1 = ch.s1, B = new Batch(), Bn = new Batch();
  const ins = s => s >= s0 - 0.01 && s <= s1 + 0.01;
  // --- hoofdsporen ---
  B.add(mat('ballast'), sweep(R, base, PROFILE.ballastDouble, 0, s0, s1, 5, 1.6, { uScale: 8 }));
  B.add(mat('sleepers'), sweep(R, base, PROFILE.sleepers, 2.25, s0, s1, 5, 0.6));
  B.add(mat('sleepers'), sweep(R, base, PROFILE.sleepers, -2.25, s0, s1, 5, 0.6));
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
  // --- bovenleiding ---
  const span = 55, first = Math.ceil(s0 / span) * span;
  const wires = new Batch();
  const latsAt = (s) => { const L = [2.25, -2.25]; for (const e of electrified) if (e.station && s >= e.from && s <= e.to) L.push(e.lat(s)); return L; };
  for (let s = first; s < s1; s += span) {
    const inHall = inf.stations.some(st => st.layout === 'hbf' && Math.abs(st.s - s) < 220);
    const lats = latsAt(s); const maxL = Math.max(...lats), minL = Math.min(...lats); R.frame(s, F); const yaw = R.heading(s);
    const wide = maxL - minL > 6;
    const mastAt = (lat, h) => { R.pos(s, lat, 0, F); B.box(mat('galv'), F.x - base.x, F.y - 0.5 + h / 2, F.z - base.z, 0.32, h, 0.32, yaw); B.box(mat('concrete'), F.x - base.x, F.y - 0.6, F.z - base.z, 0.8, 0.5, 0.8, yaw); };
    if (inHall) continue;
    if (R.tunnelAt?.(s)) { // tunnel: draagconstructie aan het gewelf in plaats van masten
      for (const l of lats) { const p = R.pos(s, l, 6.6, {}); B.box(mat('galv'), p.x - base.x, p.y + 0.3, p.z - base.z, 0.08, 0.6, 1.2, yaw); }
      continue;
    }
    if (wide) { // portaal over alle sporen
      const l0 = minL - 3.2, l1 = maxL + 3.2; mastAt(l0, 8.6); mastAt(l1, 8.6);
      const pa = R.pos(s, l0, 8.0, {}), pb = R.pos(s, l1, 8.0, {});
      B.beam(mat('galv'), [pa.x - base.x, pa.y, pa.z - base.z], [pb.x - base.x, pb.y, pb.z - base.z], 0.45, 0.25);
      for (const l of lats) { const p = R.pos(s, l, 6.85, {}); B.box(mat('galv'), p.x - base.x, p.y + 0.55, p.z - base.z, 0.06, 1.1, 0.06, yaw); }
    } else {
      for (const sg of [1, -1]) { const ml = sg * 5.6; mastAt(ml, 8.0); const a = R.pos(s, ml, 7.0, {}), b = R.pos(s, sg * 1.6, 7.0, {}); B.beam(mat('galv'), [a.x - base.x, a.y, a.z - base.z], [b.x - base.x, b.y, b.z - base.z], 0.09); const c = R.pos(s, ml, 5.6, {}), d = R.pos(s, sg * 2.25 + (Math.round(s / span) % 2 ? 0.3 : -0.3), 5.6, {}); B.beam(mat('galv'), [c.x - base.x, c.y, c.z - base.z], [d.x - base.x, d.y, d.z - base.z], 0.06); B.beam(mat('galv'), [c.x - base.x, c.y, c.z - base.z], [b.x - base.x, b.y, b.z - base.z], 0.05); }
    }
  }
  // rijdraad (zigzag) + draagkabel (doorhang) + hangers
  for (const e of electrified) {
    const lf = typeof e.lat === 'function' ? e.lat : () => e.lat; const lo = Math.max(e.from, s0), hi = Math.min(e.to, s1);
    const pts = [], mes = [];
    for (let s = lo; s <= hi + 0.01; s += 5.5) {
      const ph = (s / span); const zig = (Math.abs(((ph % 2) + 2) % 2 - 1) * 2 - 1) * 0.3; const sag = 0.55 * (1 - Math.pow(2 * ((ph % 1 + 1) % 1) - 1, 2));
      const c = R.pos(s, lf(s) + zig, 5.55, {}), m = R.pos(s, lf(s) + zig * 0.3, 6.85 - sag, {});
      pts.push([c.x - base.x, c.y, c.z - base.z]); mes.push([m.x - base.x, m.y, m.z - base.z]);
    }
    for (let i = 1; i < pts.length; i++) { wires.beam(mat('wire'), pts[i - 1], pts[i], 0.014); wires.beam(mat('wire'), mes[i - 1], mes[i], 0.012); if (i % 2 === 0) wires.beam(mat('wire'), pts[i], mes[i], 0.006); }
  }
  wires.build(group, { cast: false, receive: false });
  // --- hectometerpaaltjes ---
  const posts = inf.kmPosts.filter(k => ins(k.s));
  if (posts.length) {
    const tx = canvasTexture(128 * posts.length, 128, (g) => { posts.forEach((k, i) => { g.fillStyle = '#fff'; g.fillRect(i * 128, 0, 128, 128); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(i * 128 + 3, 3, 122, 122); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 58px Arial'; g.fillText(String(k.km), i * 128 + 64, 56); g.font = 'bold 46px Arial'; g.fillText(String(k.hm), i * 128 + 64, 108); }); });
    const m = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }); const geos = [];
    posts.forEach((k, i) => { const p = R.pos(k.s, -3.9, 0, {}); const yaw = R.heading(k.s); B.box(colorMat(0x3a3a3a), p.x - base.x, p.y - 0.2, p.z - base.z, 0.08, 1.4, 0.08, yaw);
      const g = new THREE.PlaneGeometry(0.42, 0.42); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / posts.length); g.rotateY(-Math.PI / 2 + yaw + Math.PI); g.translate(p.x - base.x, p.y + 0.62, p.z - base.z); geos.push(g); });
    for (const g of geos) { const mm = new THREE.Mesh(g, m); group.add(mm); }
    dyn.disposables.push(tx, m);
  }
  // --- seinen ---
  for (const sg of inf.signals) { if (!ins(sg.s)) continue; buildSignal(W, sg, base, B, group, dyn); }
  // --- PZB-magneten ---
  for (const d of [1, -1]) for (const m of inf.magnets[d]) { if (!ins(m.s)) continue; const lat = (m.track ? m.track.lat : d * MAIN_LAT) + d * 0.98; const p = R.pos(m.s, lat, -0.14, {}); B.box(m.hz === 2000 ? colorMat(0xd4a017, 0.6) : colorMat(0xe6c200, 0.6), p.x - base.x, p.y, p.z - base.z, 0.55, 0.16, 0.24, R.heading(m.s)); }
  // --- snelheidsborden (Lf 6 / Lf 7) ---
  for (const d of [1, -1]) for (const sgn of W.speedSigns[d]) { if (!ins(sgn.s)) continue; buildSpeedSign(W, sgn, d, base, B, group); }
  // --- geluidsschermen in bebouwing ---
  for (const nb of W.noiseBarriers) {
    const lo = Math.max(nb.s0, s0), hi = Math.min(nb.s1, s1); if (hi <= lo) continue;
    const lat = nb.side * 7.6; Bn.add(mat('noiseWall'), sweep(R, base, nb.side > 0 ? [[-0.12, -0.6], [-0.12, 2.6], [0.12, 2.6], [0.12, -0.6]] : [[0.12, -0.6], [0.12, 2.6], [-0.12, 2.6], [-0.12, -0.6]], lat, lo, hi, 8, 4, { uAlong: true }));
    for (let s = Math.ceil(lo / 5) * 5; s < hi; s += 5) { const p = R.pos(s, lat - nb.side * 0.15, 1.1, {}); Bn.box(colorMat(0x45504a, 0.6, 0.5), p.x - base.x, p.y, p.z - base.z, 0.18, 3.6, 0.18, R.heading(s)); }
  }
  B.build(group); Bn.build(group);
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
  // schermbord
  const sh = add(new THREE.BoxGeometry(0.12, main ? 1.25 : 0.9, 0.62), mat('black'), -0.12, H - 0.2, 0);
  const lamps = {};
  const L = (name, y, z = 0) => { const m = add(lampGeo, LAMP[name][1], -0.185, H - 0.2 + y, z); m.rotation.y = -Math.PI / 2; lamps[name] = lamps[name] || []; lamps[name].push(m); };
  if (main) { L('red', 0.32); L('green', 0.02); L('yellow', -0.28); L('white', -0.5, 0.18); L('white', -0.5, -0.18); }
  else { L('green', 0.18); L('yellow', -0.12); }
  // mastschild (wit-rood-wit) of Ne 2 voorsignaaltafel
  if (main) { const ms = add(new THREE.PlaneGeometry(0.2, 0.8), new THREE.MeshStandardMaterial({ map: msTex() }), -0.11, 2.6, 0); ms.rotation.y = -Math.PI / 2; }
  else { const ne = add(new THREE.PlaneGeometry(0.6, 0.85), new THREE.MeshStandardMaterial({ map: ne2Tex() }), -0.11, 1.6, 0); ne.rotation.y = -Math.PI / 2; }
  // Zs3-snelheidsaanwijzer
  let zs3 = null; if (main) { zs3 = add(new THREE.PlaneGeometry(0.38, 0.38), new THREE.MeshBasicMaterial({ color: 0x050505 }), -0.19, H + 0.62, 0); zs3.rotation.y = -Math.PI / 2; add(new THREE.BoxGeometry(0.1, 0.45, 0.45), mat('black'), -0.12, H + 0.62, 0); }
  // nummerbord
  dyn.signals.push({ sg, lamps, zs3, state: '' });
}
let _ms, _ne2;
function msTex() { if (!_ms) _ms = canvasTexture(32, 128, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 128); g.fillStyle = '#c8102e'; g.fillRect(0, 43, 32, 42); }); return _ms; }
function ne2Tex() { if (!_ne2) _ne2 = canvasTexture(96, 128, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 128); g.fillStyle = '#111'; for (const y of [10, 66]) { g.beginPath(); g.moveTo(48, y); g.lineTo(88, y + 50); g.lineTo(8, y + 50); g.closePath(); g.fill(); } }); return _ne2; }
// seinbeeld weergeven (aangeroepen elke frame voor zichtbare seinen)
export function updateSignalVisual(e, t) {
  const sg = e.sg; const blink = Math.floor(t * 1.6) % 2 === 0;
  const on = { red: false, green: false, yellow: false, white: false };
  const a = sg.aspect;
  if (sg.kind === 'distant') { if (a === 'Ks2') on.yellow = true; else on.green = !sg.speed || blink; }
  else if (a === 'Hp0') on.red = true; else if (a === 'Zs1') { on.red = true; on.white = blink; } else if (a === 'Ks2') on.yellow = true; else on.green = true;
  const key = JSON.stringify(on) + (sg.speed || 0);
  if (key === e.state) return; e.state = key;
  for (const n in e.lamps) for (const m of e.lamps[n]) m.material = LAMP[n][on[n] ? 0 : 1];
  if (e.zs3) { if (sg.speed && a !== 'Hp0') { e.zs3.material = new THREE.MeshBasicMaterial({ map: zs3Texture(sg.speed), toneMapped: false }); } else e.zs3.material = new THREE.MeshBasicMaterial({ color: 0x050505 }); }
}
const signTex = {};
function speedTex(v, kind) { const k = kind + v; if (!signTex[k]) signTex[k] = kind === 'lf7' ? textTexture(String(v / 10), { w: 96, h: 128, bg: '#fff', fg: '#111', size: 84, border: '#111', bw: 8 }) : canvasTexture(128, 112, (g) => { g.fillStyle = '#f2c200'; g.beginPath(); g.moveTo(64, 108); g.lineTo(4, 4); g.lineTo(124, 4); g.closePath(); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#111'; g.font = 'bold 56px Arial'; g.textAlign = 'center'; g.fillText(String(v / 10), 64, 62); }); return signTex[k]; }
function buildSpeedSign(W, sgn, d, base, B, group) {
  const R = W.route; const p = R.pos(sgn.s, d * (MAIN_LAT + 2.9), 0, {}); const yaw = R.heading(sgn.s) + (d > 0 ? 0 : Math.PI);
  const g = new THREE.Group(); g.position.set(p.x - base.x, p.y - 0.6, p.z - base.z); g.rotation.y = yaw; group.add(g);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), mat('galv')); pole.position.y = 1.6; g.add(pole);
  const pl = new THREE.Mesh(sgn.kind === 'lf7' ? new THREE.PlaneGeometry(0.55, 0.72) : new THREE.PlaneGeometry(0.7, 0.62), new THREE.MeshStandardMaterial({ map: speedTex(sgn.v, sgn.kind), roughness: 0.5 })); pl.position.set(-0.07, 3.3, 0); pl.rotation.y = -Math.PI / 2; g.add(pl);
}
// statische lijsten: snelheidsborden en geluidsschermen
export function prepareStatic(W) {
  const R = W.route; W.speedSigns = { 1: [], [-1]: [] };
  for (const d of [1, -1]) for (const p of W.drops[d + ':0']) { if (p.v >= 160) continue; W.speedSigns[d].push({ s: p.s, v: p.v, kind: 'lf7' }); const s6 = p.s - d * 1000; if (s6 > 50 && s6 < R.L - 50) W.speedSigns[d].push({ s: s6, v: p.v, kind: 'lf6' }); }
  W.noiseBarriers = [];
  for (const st of W.infra.stations) { if (!st.passenger || st.cat < 2) continue; for (const side of [1, -1]) { const L = st.layout === 'hbf' ? 2600 : 1400; for (const [a, b] of [[st.s - L, st.s - st.platLen / 2 - st.maxTrans - 80], [st.s + st.platLen / 2 + st.maxTrans + 80, st.s + L]]) if (b > a) W.noiseBarriers.push({ s0: Math.max(30, a), s1: Math.min(R.L - 30, b), side }); } }
}

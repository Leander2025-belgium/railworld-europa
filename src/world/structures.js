// Tunnel- en brug-engine voor echte kunstwerken (posities en lengtes uit OSM; vorm per type procedureel).
// Tunnel: buis (gewelf + wanden) langs het spoor, portalen met vleugelmuren, tunnelverlichting, nisjes en nooduitgang-borden.
// Brug: type gekozen uit lengte en hoogte boven het (DEM-)maaiveld: stenen boogviaduct, betonnen liggerbrug, stalen vakwerk of boogbrug.
import * as THREE from 'three';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { clamp, hash2 } from '../core/util.js';

const P = (R, s, lat, dy, base) => { const p = R.pos(s, lat, dy, {}); return [p.x - base.x, p.y, p.z - base.z]; };
// 9.0: tunnelwand met textuur (betonnoise, ringvoegen om de 10 m, vochtstrepen) en roet naar de kruin toe (vertexkleuren)
let _tubeMat = null;
const TUBE_MAT = () => { if (_tubeMat) return _tubeMat; if (typeof document === 'undefined') return (_tubeMat = colorMat(0x6b6760, 0.92));
  const W = 256, c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d'); g.fillStyle = '#8a857c'; g.fillRect(0, 0, W, W);
  let r = 12345; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4000; i++) { const k = 0.82 + rnd() * 0.3; g.fillStyle = `rgba(${Math.round(120 * k)},${Math.round(116 * k)},${Math.round(108 * k)},0.35)`; g.fillRect(rnd() * W, rnd() * W, 2 + rnd() * 5, 2 + rnd() * 5); }
  for (let i = 0; i < 14; i++) { const x = rnd() * W; const gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, 'rgba(40,38,34,0.0)'); gr.addColorStop(0.5, 'rgba(40,38,34,0.22)'); gr.addColorStop(1, 'rgba(40,38,34,0)'); g.fillStyle = gr; g.fillRect(x, rnd() * W * 0.5, 2 + rnd() * 4, W * (0.3 + rnd() * 0.5)); }
  g.fillStyle = 'rgba(25,24,22,0.85)'; g.fillRect(0, 0, W, 3); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 3, W, 2); // ringvoeg
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_tubeMat = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.94, metalness: 0 })); };
let _glowMat = null;
const GLOW_MAT = () => { if (_glowMat) return _glowMat; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,236,190,0.9)'); gr.addColorStop(0.3, 'rgba(255,220,160,0.3)'); gr.addColorStop(1, 'rgba(255,210,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (_glowMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); };
const LIGHT_MAT = () => emissiveMat(0xfff0c8, 2.2);
// 9.7.1 vluchtweg: nooduitgangen (dwarsverbinding/schacht) om de 500 m vanaf het portaal (TSI SRT: ≤ 500 m bij nieuwe tunnels; oudere
// tunnels hebben in werkelijkheid vaak grotere afstanden – OSM geeft die niet, daarom één vaste regel) en de portalen zelf.
export function tunnelExits(t) { const L = t.s1 - t.s0, n = Math.floor((L - 100) / 500), out = [];
  for (let i = 1; i <= n; i++) out.push(t.s0 + i * 500); return out; }
// dichtstbijzijnde uitgang voor een vluchtwegbord op positie s: richting (+1 = met de kilometrering mee) en afstand in m
export function escapeTo(t, s) { let best = null; for (const e of [t.s0, ...tunnelExits(t), t.s1]) { const d = Math.abs(e - s); if (!best || d < best.dist) best = { dir: e >= s ? 1 : -1, dist: d, exit: e, portal: e === t.s0 || e === t.s1 }; } return best; }
const _sign = new Map();
// groen bord: pijl + loopfiguur (vereenvoudigd) + afstand; per (richting, afgeronde afstand) één textuur
const SIGN_MAT = (dir, dist) => { const k = dir + ':' + dist; if (_sign.has(k)) return _sign.get(k);
  let m; if (typeof document === 'undefined') m = emissiveMat(0x18c060, 1.4); else {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#0b8a3e'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(4, 4, 248, 88);
    g.fillStyle = '#fff'; g.save(); g.translate(dir > 0 ? 200 : 56, 48); g.scale(dir > 0 ? 1 : -1, 1); g.beginPath(); g.moveTo(-26, -9); g.lineTo(4, -9); g.lineTo(4, -24); g.lineTo(32, 0); g.lineTo(4, 24); g.lineTo(4, 9); g.lineTo(-26, 9); g.closePath(); g.fill(); g.restore();
    g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(dist + ' m', 128, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); }
  _sign.set(k, m); return m; };

// tunnelbuis als één doorlopende geometrie (normaal naar binnen) voor het deel [a,b] van de tunnel binnen deze chunk
function tubeGeo(R, a, b, base, half, H) {
  // doorsnede: wanden tot 4,2 m, daarna gewelf; lat-offsets t.o.v. de as van beide sporen
  const prof = []; const ws = 4.2;
  prof.push([-half, -0.6], [-half, ws]);
  for (let i = 1; i < 10; i++) { const t = Math.PI - i / 10 * Math.PI; prof.push([Math.cos(t) * half, ws + Math.sin(t) * (H - ws)]); }
  prof.push([half, ws], [half, -0.6]);
  const step = 6, n = Math.max(2, Math.ceil((b - a) / step) + 1), P2 = prof.length, pos = [], idx = [], uv = [], col = [];
  const F = {};
  for (let k = 0; k < n; k++) { const s = a + (b - a) * k / (n - 1); R.frame(s, F); for (let j = 0; j < P2; j++) { const [lat, y] = prof[j]; pos.push(F.x - F.tz * lat - base.x, F.y + y, F.z + F.tx * lat - base.z); uv.push(j / (P2 - 1) * 6, s / 10); const h = clamp((y - 1) / (H - 1), 0, 1), k = 1 - 0.55 * h * h - (y < 0.8 ? 0.25 : 0); col.push(k, k * 0.98, k * 0.95); } }
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < P2 - 1; j++) { const p = k * P2 + j, q = p + P2; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function portal(R, s, dir, base, B, half, H, name) {
  const yaw = R.heading(s), F = R.frame(s, {}); const w = half * 2 + 7;
  // gevel: twee pijlers + bovenbalk boven de opening, vleugelmuren schuin naar buiten
  const c = (lat, dy) => P(R, s, lat, dy, base);
  const conc = mat('concrete'), stone = colorMat(0x8c8478, 0.95);
  const m = R.data.country === 'CH' || R.data.country === 'AT' ? stone : conc;
  for (const sg of [-1, 1]) { const p = c(sg * (half + 1.8), 0); B.box(m, p[0], p[1] + H / 2 + 1, p[2], 1.6, H + 4, 3.6, yaw); }
  const top = c(0, H + 1.8); B.box(m, top[0], top[1], top[2], w, 3.6, 3.6, yaw);
  for (const sg of [-1, 1]) { const a = P(R, s, sg * (half + 2.5), 0, base), b2 = P(R, s - dir * 14, sg * (half + 9), 0, base); B.beam(m, [a[0], a[1] + 3, a[2]], [b2[0], b2[1] + 1.2, b2[2]], 4.5, 1.2); }
  return { name, s };
}
export function buildTunnels(W, ch, group, dyn) {
  const R = W.route; if (!R.tunnels || !R.tunnels.length) return; const base = { x: ch.bx, z: ch.bz };
  const tubes = []; const lights = []; const B = dyn._B;
  for (const t of R.tunnels) {
    const a = Math.max(t.s0, ch.s0), b = Math.min(t.s1, ch.s1); if (a >= b) continue;
    const single = R.gauge < 1.2 || (t.len < 0 ? false : false); const half = R.gauge < 1.2 ? 2.9 : 5.4, H = R.gauge < 1.2 ? 5.6 : 7.4;
    tubes.push(tubeGeo(R, a, b, base, half, H));
    // tunnelverlichting en nisjes om de 25 m, nooduitgangsbord om de 500 m
    for (let s = Math.ceil(a / 25) * 25; s < b; s += 25) { const p = P(R, s, -half + 0.15, 3.0, base); p[3] = R.heading(s); lights.push(p); if (Math.round(s) % 500 === 0) { const q = P(R, s, half - 0.1, 2.2, base); B.box(emissiveMat(0x18c060, 1.6), q[0], q[1], q[2], 0.05, 0.3, 0.6, R.heading(s)); } }
    // 9.0: dienstpaden met leuning aan beide kanten, vluchtnissen om de 50 m (afwisselend links/rechts)
    for (const sg of [-1, 1]) { const lw = sg * (half - 0.55); for (let x = a; x < b; x += 12) { const e = Math.min(b, x + 12); B.beam(mat('concrete'), P(R, x, lw, 0.05, base), P(R, e, lw, 0.05, base), 0.7, 1.0); B.beam(mat('galv'), P(R, x, sg * (half - 0.15), 1.45, base), P(R, e, sg * (half - 0.15), 1.45, base), 0.05, 0.05); } }
    for (let s = Math.ceil(a / 50) * 50; s < b; s += 50) { const sg = Math.round(s / 50) % 2 ? 1 : -1, q = P(R, s, sg * (half - 0.02), 1.6, base); B.box(colorMat(0x1c1b19, 0.95), q[0], q[1], q[2], 1.6, 2.2, 0.08, R.heading(s)); if (Math.round(s) % 250 === 0) { const w = P(R, s + 1.4, sg * (half - 0.05), 2.9, base); B.box(emissiveMat(0xf2f2f2, 1.2), w[0], w[1], w[2], 0.5, 0.35, 0.04, R.heading(s)); } }
    // 9.7.1 kabelgoten aan beide zijden (betonnen trog met dekplaten, naast het dienstpad), oriëntatieverlichting op leuninghoogte,
    // nooduitgangen met deur en verlicht bord, vluchtwegborden om de 50 m met pijl en afstand naar de dichtstbijzijnde uitgang
    for (const sg of [-1, 1]) { const lt = sg * (half - 1.15); for (let x = a; x < b; x += 12) { const e = Math.min(b, x + 12); B.beam(mat('concrete'), P(R, x, lt, 0.2, base), P(R, e, lt, 0.2, base), 0.42, 0.5); B.beam(mat('concreteDark'), P(R, x, lt, 0.44, base), P(R, e - 0.05, lt, 0.44, base), 0.06, 0.52); } }
    // kabelbundel aan de wand – 9.7.1: in stukken van 12 m (vroeger één rechte balk van a tot b: sneed in bochten dwars door de buis)
    for (let x = a; x < b; x += 12) { const e = Math.min(b, x + 12); B.beam(mat('dark'), P(R, x, -half + 0.3, 0.6, base), P(R, e, -half + 0.3, 0.6, base), 0.35, 0.25); }
    for (let s = Math.ceil(a / 25) * 25 + 12.5; s < b; s += 25) for (const sg of [-1, 1]) { const q = P(R, s, sg * (half - 0.2), 1.0, base); B.box(emissiveMat(0xfff4dc, 1.3), q[0], q[1], q[2], 0.06, 0.08, 0.35, R.heading(s)); }
    for (const ex of tunnelExits(t)) { if (ex < a || ex >= b) continue; const sg = Math.round(ex / 500) % 2 ? 1 : -1, yaw = R.heading(ex);
      const fr = P(R, ex, sg * (half - 0.04), 1.25, base); B.box(colorMat(0xd8d4c8, 0.6), fr[0], fr[1], fr[2], 0.14, 2.6, 1.6, yaw); const dr = P(R, ex, sg * (half - 0.1), 1.2, base); B.box(colorMat(0x3d6b4a, 0.5), dr[0], dr[1], dr[2], 0.06, 2.3, 1.2, yaw);
      const sg2 = P(R, ex, sg * (half - 0.12), 2.75, base); B.box(emissiveMat(0x18d060, 2.0), sg2[0], sg2[1], sg2[2], 0.04, 0.3, 0.8, yaw); }
    for (let s = Math.ceil(a / 50) * 50 + 25; s < b; s += 50) { const E = escapeTo(t, s); if (!E || E.dist < 20) continue; const dist = Math.max(50, Math.round(E.dist / 50) * 50);
      for (const sg of [-1, 1]) { const q = P(R, s, sg * (half - 0.06), 1.9, base); const g = new THREE.PlaneGeometry(0.75, 0.28); g.rotateY(R.heading(s) + (sg > 0 ? -Math.PI / 2 : Math.PI / 2)); g.translate(q[0], q[1], q[2]);
        // vanaf de rechterwand bekeken loopt de +s-richting naar rechts, vanaf de linkerwand naar links
        B.add(SIGN_MAT(sg > 0 ? E.dir : -E.dir, dist), g); } }
    if (t.s0 >= ch.s0 && t.s0 < ch.s1) portal(R, t.s0, 1, base, B, half, H, t.name);
    if (t.s1 >= ch.s0 && t.s1 < ch.s1) portal(R, t.s1, -1, base, B, half, H, t.name);
  }
  if (tubes.length) { const tm = TUBE_MAT(); tm.side = THREE.DoubleSide; for (const g of tubes) { const m = new THREE.Mesh(g, tm); m.receiveShadow = false; group.add(m); dyn.disposables.push(g); } }
  if (lights.length && typeof document !== 'undefined') { const geo = new THREE.PlaneGeometry(3.2, 2.2); const im = new THREE.InstancedMesh(geo, GLOW_MAT(), lights.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    lights.forEach((p, i) => { q.setFromEuler(new THREE.Euler(0, p[3] ?? 0, 0)); M.compose(v.set(p[0], p[1], p[2]), q, one); im.setMatrixAt(i, M); }); im.name = 'tunnelGlow'; group.add(im); dyn.disposables.push(geo); }
  if (lights.length) { const geo = new THREE.BoxGeometry(0.12, 0.12, 1.2); const im = new THREE.InstancedMesh(geo, LIGHT_MAT(), lights.length); const M = new THREE.Matrix4(); lights.forEach((p, i) => { M.makeTranslation(p[0], p[1], p[2]); im.setMatrixAt(i, M); }); group.add(im); dyn.disposables.push(geo); }
}
// ---- bruggen ----
function groundAt(W, s, lat) { const p = W.route.pos(s, lat, 0, {}); return W.terrain.height(p.x, p.z); }
export function buildBridges(W, ch, group, dyn) {
  const R = W.route; if (!R.bridges || !R.bridges.length) return; const base = { x: ch.bx, z: ch.bz }, B = dyn._B;
  const narrow = R.gauge < 1.2, half = narrow ? 2.6 : 6.3;
  for (const br of R.bridges) {
    const a = Math.max(br.s0, ch.s0), b = Math.min(br.s1, ch.s1); if (a >= b) continue; const L = br.s1 - br.s0;
    // hoogte boven maaiveld (DEM onder het dek, gemeten naast de as zodat de dijk zelf niet meetelt)
    let hmax = 0; for (let s = br.s0; s <= br.s1; s += Math.max(4, L / 12)) hmax = Math.max(hmax, R.elev(s) - Math.min(groundAt(W, s, 18), groundAt(W, s, -18), br.ground ?? 1e9));
    const atStation = W.infra.stations.some(st => Math.abs(st.s - (br.s0 + br.s1) / 2) < st.platLen / 2 + L / 2 + 30);
    // type: stenen boog (smalspoor/bergen), stalen vakwerk alleen voor middellange vrije overspanningen, anders betonnen ligger (stadsviaducten, stations, lange aanbruggen)
    const type = narrow || (hmax > 18 && L < 400 && (R.data.country === 'CH' || R.data.country === 'AT')) ? 'arch' : !atStation && L > 120 && L < 700 && hmax < 25 ? 'truss' : L > 60 ? 'beam' : 'short';
    const stone = colorMat(narrow ? 0x8a8174 : 0x9c958a, 0.95), conc = mat('concreteDark'), steel = mat('steelGreen');
    // dek
    const ds = 10; for (let s = a; s < b; s += ds) { const e = Math.min(b, s + ds); B.beam(type === 'arch' ? stone : conc, P(R, s, 0, -0.9, base), P(R, e, 0, -0.9, base), 1.4, half * 2 + 0.4); }
    // 9.7.1 randbalken (beton) resp. borstwering (steen) met leuning, kabelgoot op het dek aan beide zijden
    for (const sg of [-1, 1]) { const ex = sg * (half + 0.05);
      for (let s = a; s < b; s += ds) { const e = Math.min(b, s + ds); B.beam(type === 'arch' ? stone : mat('concrete'), P(R, s, ex, type === 'arch' ? 0.25 : 0.05, base), P(R, e, ex, type === 'arch' ? 0.25 : 0.05, base), type === 'arch' ? 1.0 : 0.6, 0.5);
        B.beam(mat('concrete'), P(R, s, sg * (half - 0.75), -0.05, base), P(R, e, sg * (half - 0.75), -0.05, base), 0.3, 0.45);
        if (type !== 'arch') B.beam(mat('galv'), P(R, s, sg * (half + 0.15), 1.1, base), P(R, e, sg * (half + 0.15), 1.1, base), 0.06, 0.06); } } // leuning per 10 m (vroeger één koorde over de hele brug)
    // pijlers/bogen
    const span = type === 'arch' ? clamp(L / Math.max(1, Math.round(L / 20)), 12, 26) : type === 'truss' ? 60 : type === 'beam' ? 35 : L;
    for (let s = br.s0 + span; s < br.s1 - 2; s += span) {
      if (s < ch.s0 || s >= ch.s1) continue; const top = R.elev(s) - 1.6, gnd = Math.min(groundAt(W, s, 0), groundAt(W, s, 4), groundAt(W, s, -4)) - 1; const h = top - gnd; if (h < 1.5) continue;
      const p = P(R, s, 0, 0, base), yaw = R.heading(s); const w = type === 'arch' ? 2.4 + h * 0.03 : 3;
      B.box(type === 'arch' ? stone : conc, p[0], gnd + h / 2, p[2], w, h, half * 2 * (type === 'arch' ? 0.9 : 0.7), yaw);
    }
    if (type === 'arch') { // halfronde bogen tussen de pijlers
      for (let s0 = br.s0; s0 < br.s1 - 1; s0 += span) { const s1 = Math.min(br.s1, s0 + span); if (s1 < ch.s0 || s0 >= ch.s1) continue; const N = 8, r = (s1 - s0) / 2, sm = (s0 + s1) / 2, top = R.elev(sm) - 1.6;
        let prev = null; for (let i = 0; i <= N; i++) { const t = Math.PI - i / N * Math.PI; const s = sm + Math.cos(t) * r * 0.92, y = top - r * 0.92 + Math.sin(t) * r * 0.92 - 0.8; const q = P(R, s, 0, 0, base); q[1] = y; if (prev) B.beam(stone, prev, q, 1.1, half * 2 * 0.9); prev = q; } }
    } else if (type === 'truss') {
      for (const sg of [-1, 1]) { const lat = sg * (half - 0.2); for (let s = a; s < b; s += 10) { const e = Math.min(b, s + 10); B.beam(steel, P(R, s, lat, 7.5, base), P(R, e, lat, 7.5, base), 0.5); B.beam(steel, P(R, s, lat, -0.2, base), P(R, e, lat, -0.2, base), 0.6); B.beam(steel, P(R, s, lat, -0.2, base), P(R, e, lat, 7.5, base), 0.3); B.beam(steel, P(R, s, lat, 0, base), P(R, s, lat, 7.5, base), 0.3); } }
      for (let s = a; s < b; s += 10) B.beam(steel, P(R, s, -(half - 0.2), 7.5, base), P(R, s, half - 0.2, 7.5, base), 0.25);
    }
    // landhoofden
    for (const se of [br.s0, br.s1]) if (se >= ch.s0 && se < ch.s1) { const p = P(R, se, 0, 0, base); const gnd = groundAt(W, se, 0); const h = Math.max(2, R.elev(se) - gnd + 2); B.box(type === 'arch' ? stone : mat('concrete'), p[0], R.elev(se) - 0.8 - h / 2, p[2], 4, h, half * 2 + 2, R.heading(se)); }
  }
}

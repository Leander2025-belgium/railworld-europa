// 10.0 Premium Belgium: betreedbare stationshal in de landmarkgebouwen van doorgaande stations (Gent-Sint-Pieters,
// Brussel-Zuid, Brugge). Tot 9.8 waren die gebouwen alleen een buitenkant: de speler liep er dwars doorheen (de vloer van het
// stationsplein liep onder het gebouw door) en de trap uit de onderdoorgang kwam binnen in een dichte doos uit.
// Nu: binnenwanden (de buitendoos is van binnen onzichtbaar), plafond, stenen vloer met trapgat voor de onderdoorgang,
// deuren aan perron- en pleinzijde, loketten met bediende ruimte, automaten, groot vertrekbord, wachtzaal, betreedbare winkels,
// info, sanitair en verlichting. Muren zijn 'blocks' zodat de speler alleen door de deuren kan.
// Indeling is een eigen, geloofwaardige opstelling (geen bouwtekeningen); zie docs/PREMIUM-BELGIUM-10.0.md.
import * as THREE from 'three';
import { colorMat, emissiveMat, mat } from '../rendering/materials.js';
import { canvasTexture } from '../rendering/textures.js';

// natuursteenvloer (zelf getekend): tegels van 0,6 m in twee tinten met voegen en lichte vlekken; 1 textuurherhaling = 2,4 m
const FLOORS = new Map();
function floorMat(base) {
  if (FLOORS.has(base)) return FLOORS.get(base);
  const c = new THREE.Color(base), hex = (k) => '#' + c.clone().multiplyScalar(k).getHexString();
  const t = canvasTexture(256, 256, (g, w, h) => { const n = 4, q = w / n; let r = 7;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = hex((i + j) % 2 ? 0.86 : 1.0); g.fillRect(i * q, j * q, q, q);
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rnd() * 0.04})`; g.beginPath(); g.arc(i * q + rnd() * q, j * q + rnd() * q, 2 + rnd() * 9, 0, 7); g.fill(); } }
    g.strokeStyle = hex(0.55); g.lineWidth = 2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * q, 0); g.lineTo(i * q, h); g.stroke(); g.beginPath(); g.moveTo(0, i * q); g.lineTo(w, i * q); g.stroke(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0.0 }); FLOORS.set(base, m); return m;
}


// stations met betreedbare hal: gebouwdiepte/-lengte, zodat het terrein onder gebouw en plein vlak gelegd wordt (world.terrainStations)
export const HALL100 = { 'gent-sint-pieters': { len: 130, dep: 20 }, 'brussel-zuid': { len: 220, dep: 34 }, 'brugge': { len: 110, dep: 18 } };

const TXT = {
  nl: { counters: 'Loketten', wait: 'Wachtzaal', info: 'Info', tracks: 'Sporen  ›', exit: 'Uitgang', wc: 'WC' },
  bi: { counters: 'Loketten · Guichets', wait: 'Wachtzaal · Salle d’attente', info: 'Info', tracks: 'Sporen · Voies  ›', exit: 'Uitgang · Sortie', wc: 'WC' },
};

export function buildHall100(B, sv, A) {
  const { cx, cz, len, dep } = A, s = A.s || 1, gy = A.gy ?? -0.7, Hc = A.ceil ?? 7.5, T = TXT[A.lang] || TXT.nl;
  // a = langs de gevel (wereld-x), d = naar buiten (weg van de sporen): wereld-z = cz + s*d
  const W = (a, d) => [cx + a, cz + s * d];
  const box = (m, a0, a1, d0, d1, y0, y1, solid, tag) => { const [xa, za] = W(a0, d0), [xb, zb] = W(a1, d1);
    B.box(m, (xa + xb) / 2, (y0 + y1) / 2, (za + zb) / 2, Math.abs(xb - xa), y1 - y0, Math.abs(zb - za)); if (solid) sv.block(xa, xb, za, zb, y0, y1, tag); };
  const yawIn = s > 0 ? Math.PI : 0;              // lokale +z wijst van de pleingevel naar binnen (naar de sporen)
  const yawOut = s > 0 ? 0 : Math.PI;             // lokale +z wijst van de spoorgevel naar binnen (naar het plein)
  const wallM = colorMat(A.wall ?? 0xe6dfd2, 0.85), floorM = colorMat(A.floor ?? 0xb9b2a6, 0.45, 0.05), ceilM = colorMat(0xf1eee8, 0.9), wood = colorMat(0x7a5a3c, 0.55),
    dark = colorMat(0x23272c, 0.5, 0.4), glass = mat('glass'), accent = colorMat(A.accent ?? 0x0a3b8c, 0.5, 0.2), lamp = emissiveMat(0xfff2d8, 1.5);
  const a0 = -len / 2 + 0.4, a1 = len / 2 - 0.4, dIn = -dep / 2 + 0.4, dOut = dep / 2 - 0.4, door = 3.5;
  // trapgat van de onderdoorgang (komt van de spoorzijde het gebouw in)
  let hole = null; const u = sv.underpass, hs = sv.nodes?.hallStair;
  if (u && hs) { const sx0 = (u.x0 + u.x1) / 2 + 1.5 - cx, sx1 = sx0 + 3, zs = s > 0 ? sv.bz - 1 : sv.bz + 1, dTop = (zs + s * 7 - cz) * s;
    if (dTop > dIn && sx0 > a0 && sx1 < a1) hole = { a0: sx0 - 0.1, a1: sx1 + 0.1, d1: dTop }; }
  // vloer (met trapgat) en plafond; vloer als losse vlakken met wereldgeschaalde UV's (textuur herhaalt per 2,4 m)
  const fm = floorMat(A.floor ?? 0xb9b2a6);
  const plane = (pa0, pa1, pd0, pd1) => { const [xa, za] = W(pa0, pd0), [xb, zb] = W(pa1, pd1), w = Math.abs(xb - xa), d = Math.abs(zb - za); if (w < 0.05 || d < 0.05) return;
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2.4, uv.getY(i) * d / 2.4);
    const m = new THREE.Mesh(g, fm); m.position.set((xa + xb) / 2, gy + 0.08, (za + zb) / 2); m.receiveShadow = true; sv.group.add(m); };
  const under = (pa0, pa1, pd0, pd1) => box(colorMat(0x6d6a64, 0.9), pa0, pa1, pd0, pd1, gy + 0.0, gy + 0.075); // onderlaag (geen doorkijk naar terrein)
  if (hole) { for (const r of [[a0, hole.a0, dIn, dOut], [hole.a1, a1, dIn, dOut], [hole.a0, hole.a1, hole.d1, dOut]]) { plane(...r); under(...r); }
    for (const a of [hole.a0 - 0.05, hole.a1 + 0.05]) { box(colorMat(0x9aa1a6, 0.4, 0.7), a - 0.03, a + 0.03, dIn, hole.d1, gy + 0.95, gy + 1.0); const [xa, za] = W(a - 0.05, dIn), [xb, zb] = W(a + 0.05, hole.d1); sv.block(xa, xb, za, zb, gy, gy + 1.1, 'rail'); }
  } else { plane(a0, a1, dIn, dOut); under(a0, a1, dIn, dOut); }
  box(ceilM, a0, a1, dIn, dOut, gy + Hc, gy + Hc + 0.25);
  // binnenwanden met deuren: pleinzijde drie deuren, spoorzijde middendeur + trapgat; kopse wanden dicht
  const doorsOut = [0, -len / 4, len / 4], doorsIn = [0];
  const wallRun = (d, gaps) => { const g = gaps.slice().sort((p, q) => p[0] - q[0]); let a = a0; const dd = d > 0 ? [d, d + 0.25] : [d - 0.25, d];
    for (const [ga, gb] of g) { if (ga > a) box(wallM, a, ga, dd[0], dd[1], gy, gy + Hc, true, 'wall'); box(wallM, ga, gb, dd[0], dd[1], gy + 3.0, gy + Hc); a = Math.max(a, gb); }
    if (a < a1) box(wallM, a, a1, dd[0], dd[1], gy, gy + Hc, true, 'wall'); };
  wallRun(dOut, doorsOut.map(a => [a - door / 2, a + door / 2]));
  wallRun(dIn, [...doorsIn.map(a => [a - door / 2, a + door / 2]), ...(hole ? [[hole.a0, hole.a1]] : [])]);
  for (const a of [a0, a1]) box(wallM, a - 0.12, a + 0.12, dIn, dOut, gy, gy + Hc, true, 'wall');
  for (const a of doorsOut) { box(glass, a - door / 2, a + door / 2, dOut + 0.05, dOut + 0.12, gy + 2.6, gy + 3.0); box(dark, a - door / 2 - 0.1, a + door / 2 + 0.1, dOut, dOut + 0.25, gy + 3.0, gy + 3.15); }
  // toren/portaal vóór de middendeur (Gent): doorgang als donkere poort aan beide torenzijden
  if (A.porch) { const { d0, w } = A.porch; for (const d of [d0 - w / 2 - 0.04, d0 + w / 2 + 0.04]) box(dark, -door / 2, door / 2, d - 0.02, d + 0.02, gy, gy + 3.2);
    box(colorMat(0x5a5650, 0.8), -door / 2 - 0.3, door / 2 + 0.3, d0 - w / 2 - 0.1, d0 - w / 2 - 0.05, gy + 3.2, gy + 3.6); }
  // dragende kernen die in de hal staan (bv. de hoektoren van Gent): botsblok + lambrisering
  for (const pl of A.pillars || []) { const h = pl.w / 2; box(wood, pl.a - h - 0.03, pl.a + h + 0.03, pl.d - h - 0.03, pl.d + h + 0.03, gy, gy + 1.1); const [xa, za] = W(pl.a - h, pl.d - h), [xb, zb] = W(pl.a + h, pl.d + h); sv.block(xa, xb, za, zb, gy, gy + Hc, 'wall'); }
  // plint en lambrisering
  for (const d of [dIn + 0.02, dOut - 0.02]) box(wood, a0, a1, d - 0.03, d + 0.03, gy, gy + 1.1);
  // --- linkervleugel: loketten (balie, glazen afscheiding, bediende ruimte erachter) ---
  let kA = A.countersAt ?? -len / 2 + 4; const kL = Math.min(18, len / 4);
  if (hole && kA < hole.a1 + 1 && kA + kL > hole.a0 - 1) kA = hole.a1 + 1.5; // nooit over het trapgat van de onderdoorgang
  const kB = kA + kL, kd = dIn + 3.2, n = Math.max(3, Math.round((kB - kA) / 3.2));
  box(wood, kA, kB, kd - 0.4, kd + 0.4, gy, gy + 1.1, true, 'counter'); box(colorMat(0xd9d4c8, 0.3), kA, kB, kd - 0.45, kd + 0.45, gy + 1.1, gy + 1.16);
  box(glass, kA, kB, kd - 0.05, kd + 0.05, gy + 1.16, gy + 2.6); box(dark, kA, kB, kd - 0.1, kd + 0.1, gy + 2.6, gy + 3.1);
  for (let i = 0; i <= n; i++) { const a = kA + (kB - kA) * i / n; box(dark, a - 0.04, a + 0.04, kd - 0.1, kd + 0.1, gy + 1.16, gy + 2.6); }
  for (let i = 0; i < n; i++) { const a = kA + (kB - kA) * (i + 0.5) / n; box(colorMat(0x1b1f24, 0.4), a - 0.3, a + 0.3, kd - 0.7, kd - 0.3, gy + 1.16, gy + 1.5); // schermpje van de bediende
    box(colorMat(0x3a3f46, 0.7), a - 0.25, a + 0.25, kd - 1.4, kd - 0.95, gy, gy + 0.9); // stoel bediende
    const [x, z] = W(a, kd + 1.0); sv.inter.push({ kind: 'ticket', x, y: gy, z }); }
  { const [xa, za] = W(kA, dIn), [xb, zb] = W(kB, kd - 0.4); sv.block(xa, xb, za, zb, gy, gy + 3, 'staff'); }
  { const [x, z] = W((kA + kB) / 2, kd + 0.12); sv.sign(T.counters, x, gy + 2.85, z, yawOut, Math.min(9, kB - kA - 1), 0.42); }
  // automaten naast de loketten
  let mA = A.machinesAt ?? kB + 2; if (hole && mA < hole.a1 + 1 && mA + 6.4 > hole.a0 - 1) mA = hole.a1 + 1.5; if (Math.abs(mA + 3.2) < 3.2 + door / 2 + 0.6) mA = door / 2 + 1; // niet over trapgat of middendeur
  { for (let k = 0; k < 4; k++) { const [x, z] = W(mA + k * 1.6, dIn + 0.7); sv.ticketMachine(x, gy, z, yawOut); } }
  // info-balie (midden-links) en wc (kopse wand rechts)
  { const ia = -len / 2 + Math.min(30, len * 0.3); box(accent, ia - 1.6, ia + 1.6, -0.6, 0.6, gy, gy + 1.05, true, 'counter'); box(colorMat(0xeeeeee, 0.3), ia - 1.65, ia + 1.65, -0.65, 0.65, gy + 1.05, gy + 1.1);
    const [x, z] = W(ia, 0); sv.sign(T.info, x, gy + 2.6, z, yawIn, 1.6, 0.5, { bg: '#ffffff', fg: '#0a3b8c', border: '#0a3b8c' }); }
  { const wa = a1 - 4; box(colorMat(0xdedad2, 0.8), wa - 2.5, wa + 2.5, dIn + 0.3, dIn + 0.5, gy, gy + 2.8, true, 'wall'); const [x, z] = W(wa, dIn + 0.55); sv.sign(T.wc, x, gy + 3.1, z, yawOut, 0.8, 0.5);
    sv.inter.push({ kind: 'wc', x, y: gy, z: z + s * 0.8 }); }
  // --- midden: groot vertrekbord boven de deur naar de sporen + richtingborden ---
  { const [x, z] = W(0, dIn + 0.3); sv.board(x, gy + Math.min(Hc - 1.6, 5.2), z, yawOut, 7); sv.node('boardSpot', x, gy, z + s * 6); }
  { const [x, z] = W(0, dIn + 0.32); sv.sign(T.tracks, x - 0, gy + 3.25, z, yawOut, 3.2, 0.42, { bg: '#ffd200', fg: '#111', border: '#111' }); }
  { const [x, z] = W(0, dOut - 0.32); sv.sign(T.exit, x, gy + 3.35, z, yawIn, 3.0, 0.42, { bg: '#2e7d32', fg: '#fff', border: '#fff' }); }
  // --- rechtervleugel: wachtzaal (glazen afscheiding) en winkels aan de pleingevel ---
  const wA = len / 4 + door, wB = Math.min(a1 - 9, wA + 16), wd0 = dIn + 1.5, wd1 = Math.min(dOut - 6.5, wd0 + 7);
  if (wB - wA > 6 && wd1 - wd0 > 3) {
    for (const d of [wd1]) { box(glass, wA, (wA + wB) / 2 - 1, d, d + 0.06, gy, gy + 2.6, true, 'wall'); box(glass, (wA + wB) / 2 + 1, wB, d, d + 0.06, gy, gy + 2.6, true, 'wall'); }
    box(glass, wA - 0.06, wA, wd0 - 1.1, wd1, gy, gy + 2.6, true, 'wall');
    for (let a = wA + 1.5; a < wB - 1; a += 2.6) for (const d of [wd0 + 1.2, wd0 + 3.6]) if (d < wd1 - 0.8) { box(wood, a - 1.0, a + 1.0, d - 0.25, d + 0.25, gy + 0.42, gy + 0.5, true, 'bench'); box(wood, a - 1.0, a + 1.0, d + 0.23, d + 0.27, gy + 0.5, gy + 0.95); box(dark, a - 0.05, a + 0.05, d - 0.2, d + 0.2, gy, gy + 0.42); }
    const [x, z] = W((wA + wB) / 2, wd1 + 0.1); sv.sign(T.wait, x, gy + 2.95, z, yawIn, 4.2, 0.42); sv.node('waitroom', x, gy, z - s * 3);
  }
  const shops = A.shops || ['Bakkerij', 'Koffiebar', 'Krantenwinkel'];
  shops.forEach((nm, i) => { const a = len / 4 + door / 2 + 6 + i * 8.6; if (a + 4 > a1) return; const [x, z] = W(a, dOut - 5.4); sv.shop(nm, x, gy, z, yawIn, { D: 4.8, H: 3.4 }); });
  // verlichting: lichtpanelen in een raster
  for (let a = a0 + 4; a < a1 - 2; a += 6) for (const d of [dIn + dep * 0.25, dOut - dep * 0.25]) box(lamp, a - 1.4, a + 1.4, d - 0.25, d + 0.25, gy + Hc - 0.06, gy + Hc - 0.01);
  // knopen voor looproutes en reizigers
  { const [x, z] = W(0, 0); sv.node('hall', x, gy, z); } { const [x, z] = W(mA + 2.4, dIn + 2); sv.node('machines', x, gy, z); }
  { const [x, z] = W((kA + kB) / 2, kd + 2); sv.node('counters', x, gy, z); }
  return { hole, counters: n, shops: shops.length };
}

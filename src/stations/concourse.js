// 8.0 (P1): Grand Station - betreedbare kopse hal (dwarsperron) met galerij op een tweede niveau voor de grote kopstations
// (Antwerpen-Centraal, Frankfurt (Main) Hbf, Oostende, Luik-Guillemins als eindpunt). Twee roltrappen (op/af), een glazen lift, winkelbalies met
// openingsuren (gameplay/shops.js), banken en een groot vertrekbord. Lokaal stelsel van StationView: x langs het spoor.
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { extent, endSide, LANDMARK_ALIAS } from './landmarks.js';

const PH = 0.76;
export const CONCOURSE = {
  'antwerpen-centraal': { gy: 4.6, shops: ['Bakkerij', 'Koffiebar', 'Boekhandel', 'Chocolatier'], floor: 0xcfc6b4, rail: 0x2f3a3c },
  'frankfurt-main-hbf': { gy: 4.6, shell: true, shops: ['Bäckerei', 'Kaffeebar', 'Buchhandlung', 'Apotheke'], floor: 0xc9c4ba, rail: 0x3a3f44 },
  'liege-guillemins': { gy: 4.6, shops: ['Boulangerie', 'Café', 'Librairie', 'Pharmacie'], floor: 0xe4e4e0, rail: 0xdcdedf }, // kopse hal alleen waar Guillemins eindpunt is (Gouvy – Luik)
  'oostende': { gy: 4.2, realHall: true, shops: ['Bakkerij', 'Koffiebar', 'Krantenwinkel'], floor: 0xd2ccbe, rail: 0x2c5a6e },
};
export function buildConcourse(sv) {
  const id = String(sv.st.id || '').split(':').pop(), C = CONCOURSE[id] || CONCOURSE[LANDMARK_ALIAS[id]]; if (!C) return null; // 9.0: ook via alias (frankfurt-main-hauptbahnhof)
  const st = sv.st, R = sv.W.route, side = endSide(st, R); if (!side) return null;
  const B = sv.B, L = st.platLen, { z0, z1 } = extent(st), zA = z0 - 2, zB = z1 + 2, zc = (zA + zB) / 2, GY = PH + C.gy;
  const X = (d) => side * (L / 2 + d); const xr = (a, b) => [Math.min(X(a), X(b)), Math.max(X(a), X(b))];
  const floorM = colorMat(C.floor, 0.55), railM = colorMat(C.rail, 0.4, 0.6), glass = mat('glass'), wood = colorMat(0x7a5a3c, 0.6);
  const box = (m, a, b, y0, y1, za, zb, solid = false, tag) => { const [x0, x1] = xr(a, b); B.box(m, (x0 + x1) / 2, (y0 + y1) / 2, (za + zb) / 2, x1 - x0, y1 - y0, zb - za); if (solid) sv.block(x0, x1, za, zb, y0, y1, tag); };
  const floor = (a, b, za, zb, y, ex) => { const [x0, x1] = xr(a, b); sv.floor(x0, x1, za, zb, y, ex); };
  // --- dwarsperron (niveau 0) tussen de stootjukken en de gevel ---
  box(floorM, -0.05, 9.8, PH - 0.12, PH - 0.01, zA, zB); floor(-0.05, 9.8, zA, zB, PH);
  // binnengevel met 8.1-hoofdingang (10 m breed) naar de ontvangsthal en het stationsplein (vroeger een gesloten wand)
  const gevel = colorMat(0xb9b2a2, 0.8), dA = zc - 5, dB = zc + 5;
  // 10.0 realHall (Oostende): geen binnengevel/ontvangsthal/trap – de betreedbare hal in het stationsgebouw (hall100) sluit rechtstreeks aan op het dwarsperron
  if (!C.realHall) { box(gevel, 9.8, 10.0, PH, GY + 3.2, zA, dA, true, 'wall'); box(gevel, 9.8, 10.0, PH, GY + 3.2, dB, zB, true, 'wall'); box(gevel, 9.8, 10.0, PH + 4, GY + 3.2, dA, dB); }
  // ontvangsthal (PH) tot x = L/2 + 24, brede trap naar het plein (maaiveld -0,7) en het plein zelf
  /* RC2 eind: kopgebouw is een betreedbare schil (C.shell, Frankfurt; landmarks.js bouwt het na deze hal): de zijwanden van de ontvangsthal vallen weg (stonden als grijs blok van 14 × 6 m in de hal); vloer, trap en plein blijven (looproutes) */
  const shell = !C.realHall && !!C.shell;
  if (!C.realHall) { box(floorM, 10.0, 24, PH - 0.12, PH - 0.01, zc - 14, zc + 14); floor(10.0, 24, zc - 14, zc + 14, PH);
  if (!shell) for (const zz of [zc - 14, zc + 14]) box(gevel, 10, 24, PH, PH + 6, zz - 0.1, zz + 0.1, true, 'wall');
  { const n = 8; for (let k = 0; k < n; k++) box(floorM, 24 + k * 3.5 / n, 24 + (k + 1) * 3.5 / n, -0.82, PH - 0.12 - (PH + 0.7) * (k + 1) / n, zc - 8, zc + 8); const [x0r, x1r] = xr(24, 27.5); sv.ramp(side > 0 ? x0r : x1r, side > 0 ? x1r : x0r, zc - 8, zc + 8, PH, -0.7); }
  floor(27.5, 140, zA - 60, zB + 60, -0.7, { plaza: true }); sv.node('plazaFront', X(40), -0.7, zc); }
  else { floor(42, 140, zA - 60, zB + 60, -0.7, { plaza: true }); sv.node('plazaFront', X(46), -0.7, zc); }
  box(railM, -0.05, 0.25, PH, PH + 1.0, zA, zB); // stootjukken-lijn: lage borstwering waar geen perron is
  for (const p of st.platforms) { const a = Math.max(zA, p.lat0 + 0.2), b = Math.min(zB, p.lat1 - 0.2); if (b > a) box(floorM, -0.06, 0.26, PH - 0.12, PH - 0.01, a, b); }
  // blokkade tussen de perrons (sporen eindigen hier): geen doorgang naar het spoor
  let prev = zA; for (const p of [...st.platforms].sort((a, b) => a.lat0 - b.lat0)) { if (p.lat0 - prev > 0.3) { const [x0, x1] = xr(-0.05, 0.25); sv.block(x0, x1, prev, p.lat0, PH - 1, PH + 1.1, 'buffer'); } prev = p.lat1; }
  if (zB - prev > 0.3) { const [x0, x1] = xr(-0.05, 0.25); sv.block(x0, x1, prev, zB, PH - 1, PH + 1.1, 'buffer'); }
  for (const z of [zA, zB]) { const [x0, x1] = xr(-0.05, 9.8); sv.block(x0, x1, z - 0.2, z, PH - 1, GY + 3, 'wall'); }
  // --- galerij (niveau 1) langs de gevel ---
  const g0 = 6.4, g1 = 9.8; box(floorM, g0, g1, GY - 0.25, GY - 0.01, zA, zB); floor(g0, g1, zA, zB, GY); box(railM, g0 - 0.05, g1, GY - 0.55, GY - 0.25, zA, zB);
  for (let z = zA + 3; z < zB - 2; z += 9) { box(railM, g0 + 0.1, g0 + 0.5, PH, GY - 0.25, z - 0.2, z + 0.2, true, 'column'); }
  // roltrappen langs z tegen de gevel: op (zuid -> galerij) en af (galerij -> noord)
  // roltrappen langs z in twee rijstroken naast elkaar tegen de gevel: op (stroom 1, stijgt naar +z) en af (stroom 2, daalt naar +z)
  const run = (GY - PH) / Math.tan(30 * Math.PI / 180), za0 = zc - run / 2, za1 = zc + run / 2;
  const lanes = [[8.35, 9.55, PH, GY], [7.0, 8.2, GY, PH]];
  for (const [a, b, ya, yb] of lanes) { const [x0, x1] = xr(a, b); sv.vert.addEscalator({ axis: 'z', a0: za0, a1: za1, c0: x0, c1: x1, ya, yb, dir: 1, group: sv.group });
    // vide in de galerij boven de roltrap (behalve de aankomstzone bovenaan) + glazen borstwering langs de vide
    const hz0 = ya < yb ? za0 - 0.3 : za0 + 0.6, hz1 = ya < yb ? za1 - 0.6 : za1 + 0.3; sv.holes.push({ x0: x0 - 0.05, x1: x1 + 0.05, z0: hz0, z1: hz1, levelMin: GY - 1 });
    for (const xe of [a - 0.1, b + 0.05]) { const [r0, r1] = xr(xe, xe + 0.06); sv.block(r0, r1, hz0, hz1, GY, GY + 1.1, 'rail'); box(glass, xe, xe + 0.06, GY, GY + 1.05, hz0, hz1); } }
  const up0 = za0, dn1 = za1;
  // borstwering langs de galerijrand (open waar de roltrappen aankomen niet nodig: die lopen langs de gevel)
  { const [x0, x1] = xr(g0 - 0.05, g0 + 0.05); sv.block(x0, x1, zA, zB, GY, GY + 1.1, 'rail'); box(glass, g0 - 0.05, g0 + 0.05, GY, GY + 1.0, zA, zB); box(railM, g0 - 0.07, g0 + 0.07, GY + 1.0, GY + 1.08, zA, zB); }
  // lift tussen dwarsperron en galerij (deur naar de gevel; korte brug naar de galerij)
  const lz = zc + (zB - zc) * 0.55; const [lx0, lx1] = xr(4.9, 6.3);
  sv.vert.addLift({ x0: lx0, x1: lx1, z0: lz - 0.8, z1: lz + 0.8, levels: [PH, GY], door: side > 0 ? 'x+' : 'x-', group: sv.group });
  box(floorM, 6.3, g0, GY - 0.25, GY - 0.01, lz - 0.8, lz + 0.8); floor(6.3, g0 + 0.05, lz - 0.8, lz + 0.8, GY);
  // winkelbalies op de galerij (koop via de winkel-UI met openingsuren)
  // vrije stukken galerij buiten de roltrappen en de lift
  const free = [[zA + 1.5, up0 - 1.5], [dn1 + 1.5, zB - 1.5]].filter(([a, b]) => b - a > 3.2); const slots = []; for (const [a, b] of free) for (let z = a + 1.6; z <= b - 1.6; z += 3.4) slots.push({ z, y: GY, x0: 9.0, x1: 9.75, ix: 8.3 });
  // te weinig plaats op de galerij: kiosk-eilanden op het dwarsperron
  for (let z = zA + 2.5; slots.length < C.shops.length && z < zB - 2.5; z += 5) if (Math.abs(z - (zc + (zB - zc) * 0.55)) > 2) slots.push({ z, y: PH, x0: 1.4, x1: 2.1, ix: 2.9 });
  C.shops.slice(0, slots.length).forEach((name, i) => { const { z, y: SY, x0: kx0, x1: kx1, ix: kix } = slots[i];
    box(wood, kx0, kx1, SY, SY + 1.05, z - 1.4, z + 1.4, true, 'counter'); box(colorMat(0x1b1d20, 0.4), kx1 - 0.15, kx1, SY + 1.3, SY + 2.6, z - 1.5, z + 1.5);
    B.box(emissiveMat(0xfff1d0, 0.9), X(kx1 - 0.07), SY + 2.75, z, 0.04, 0.35, 2.6);
    const [ix] = xr(kix, kix); sv.inter.push({ kind: 'shop', name, x: ix, y: SY, z }); });
  // banken op het dwarsperron en een groot vertrekbord boven de doorgang
  for (let z = zA + 3; z < zB - 3; z += 6) { box(wood, 3.2, 3.7, PH + 0.42, PH + 0.48, z - 1, z + 1, true, 'bench'); box(railM, 3.35, 3.55, PH, PH + 0.42, z - 0.05, z + 0.05); }
  // 9.6.2: echte vertrek- en aankomstborden op een staand portaal boven het dwarsperron, naar de perrons gericht (onder elke kapconstructie;
  // het vroegere oranje lichtvlak hing achter de galerij boven de overkapping en was onzichtbaar)
  if (!sv.board) B.box(emissiveMat(0xffa21f, 0.5), X(9.66), GY + 4.4, zc, 0.03, 1.6, 7.4);
  else { const yb = PH + 5.0, xb = 2.6; /* vóór de banken (3,2 m) */ for (const dz of [-3.95, 0, 3.95]) box(railM, xb + 0.05, xb + 0.25, PH, yb + 0.95, zc + dz - 0.1, zc + dz + 0.1, true, 'column');
    box(railM, xb + 0.05, xb + 0.25, yb + 0.95, yb + 1.1, zc - 4.05, zc + 4.05);
    sv.board(X(xb), yb, zc - 1.95, -side * Math.PI / 2, 3.7, 'board', false); sv.board(X(xb), yb, zc + 1.95, -side * Math.PI / 2, 3.7, 'arrivals', false); }
  { const [bx] = xr(5, 5); sv.inter.push({ kind: 'board', x: bx, y: PH, z: zc }); }
  sv.node('concourse', X(4), PH, zc); sv.node('gallery', X(8), GY, zc);
  sv.concourse = { side, GY, zA, zB, zc, x: (d) => X(d) };
  return sv.concourse;
}

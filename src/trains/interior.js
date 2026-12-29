// Doorloopbare treininterieurs: meshes + botsingsboxen + vloeren (incl. trappen) + interactiepunten, in lokale rijtuigcoördinaten.
import { buildM7Interior } from './interiorM7.js';
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { canvasTexture } from '../rendering/textures.js';
import { mulberry } from '../core/util.js';
import { kitReady, addKitSeats, addKitRacks, addKitCeiling, addKitFrames, seatKind } from './interiorKit.js';

const M = {};
const m = (k, o) => M[k] || (M[k] = new THREE.MeshStandardMaterial(o));
const SEAT = { ice2nd: 0x7d1d28, ice1st: 0x5b5f66, ic2nd: 0x2f4f7a, ic1st: 0x6a2a2a, regio: 0x3f6a8a, sbahn: 0x8a2a2a, dosto: 0x355e8a, dosto1: 0x6a2a2a, restaurant: 0x8a1f2b, bistro: 0x8a1f2b, old: 0x6a4a2a, sleeper: 0x445c7a, couchette: 0x445c7a };
export const INTERIOR_LIGHT = { v: 1 };
export function buildInterior(T, train, carIndex, opts = {}) {
  const type = T.interior; if (!type) return null;
  if (T.glb && /^m7/.test(T.code) && T.glb.windows) return buildM7Interior(T, train, carIndex); // 6.0: vernieuwd M7-interieur (sluit aan op het GLB-exterieur)
  const g = new THREE.Group(); g.name = 'interior'; const B = new Batch();
  const rnd = mulberry(carIndex * 977 + 13);
  const L = T.L, W = T.W, by = T.by, hw = W / 2 - 0.16;
  const fy = by + (T.deck2 ? 0.2 : 0.2), ceil = by + T.H - 0.28;
  const x0 = (T.xr != null ? Math.max(T.xr, -L / 2) : -L / 2) + 0.55, x1 = (T.xf != null ? Math.min(T.xf, L / 2) : L / 2) - 0.55;
  const isLead = !!T.def.noseF; const cabX = isLead ? x1 - 2.6 : null;
  const wallM = m('wall' + type, { color: type === 'old' ? 0x8a6040 : 0xe7e4dc, roughness: 0.8, emissive: 0x262624 });
  const floorM = m('floor', { color: 0x3b4250, roughness: 0.95, emissive: 0x08090b });
  const ceilM = m('ceil', { color: 0xf3f3f1, roughness: 0.7, emissive: 0x4a4a48 });
  const seatM = m('seat' + type, { color: SEAT[type] || 0x445566, roughness: 0.9, emissive: new THREE.Color(SEAT[type] || 0x445566).multiplyScalar(0.18) });
  const darkM = m('idark', { color: 0x2a2d32, roughness: 0.6, metalness: 0.3 });
  const metalM = m('imetal', { color: 0xc7ccd1, roughness: 0.3, metalness: 0.8 });
  const glassM = m('iglass', { color: 0x9ec4dd, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
  const tableM = m('table', { color: 0x9a8a72, roughness: 0.6 });
  const lightM = m('ilight', { color: 0xffffff, emissive: 0xfff6e4, emissiveIntensity: 1.6 });
  const KITON = kitReady() && opts.kit !== false, kitSeats = [], kitRacks = [], kitCeil = [], kitFrames = []; // 10.0 Train Experience 5.0: Blender-interieurkit
  const col = [], floors = [], inter = [], seats = []; const block = (cx, cz, sx, sz, y0 = fy, y1 = ceil, tag) => { col.push({ x0: cx - sx / 2, x1: cx + sx / 2, z0: cz - sz / 2, z1: cz + sz / 2, y0, y1, tag }); };
  const decks = T.deck2 ? [{ y: fy, top: by + 2.05, lo: true }, { y: by + 2.25, top: ceil, lo: false }] : [{ y: fy, top: ceil }];
  const vest = T.deck2 ? (T.def.vest ?? 6.6) : 0; // dubbeldeks: einde-portalen boven draaistellen (10.1: per rijtuig, TGV Duplex 3 m)
  /* 10.1 Train Experience 7.0: indeling per rijtuig uit de treindata (data/trains.json → interiorPlan[rijtuigindex] = { first: 'half'|'all', wc: true }).
     Aanwezigheid van 1e klas en toiletten volgt de echte trein; de exacte plaats in het rijtuig is schematisch (zie docs/TRAINS-10.1.md). */
  const plan = (train?.interiorPlan || {})[carIndex] || {}; const firstAll = plan.first === 'all' || type === 'dosto1', firstHalf = plan.first === 'half';
  const firstSide = type === 'regio' || type === 'sbahn' ? -1 : 1; /* enkeldeks: helft weg van toilet en cabine */ const isFirstX = (x) => firstAll || (firstHalf && x * firstSide > 0);
  // --- vloer/plafond/wanden ---
  const winY0 = (d) => d.y + 0.72, winY1 = (d) => Math.min(d.top - 0.28, d.y + 1.7);
  for (const d of decks) {
    const a = T.deck2 ? -L / 2 + vest + 0.4 : x0, b = T.deck2 ? L / 2 - vest - 0.4 : x1;
    if (T.deck2 && !d.lo) { // 8.1: bovenvloer met open trapgaten (trap: 2,6 m lang, z 0,35..hw)
      B.box(floorM, (a + b) / 2, d.y - 0.03, 0, b - a - 5.2, 0.06, hw * 2);
      for (const e of [1, -1]) { const xc = e * ((b - a) / 2 - 1.3); B.box(floorM, xc, d.y - 0.03, (-hw + 0.35) / 2, 2.6, 0.06, hw + 0.35); }
    } else B.box(floorM, (a + b) / 2, d.y - 0.03, 0, b - a, 0.06, hw * 2);
    if (!T.deck2 || !d.lo) B.box(ceilM, (a + b) / 2, d.top + 0.03, 0, b - a, 0.06, hw * 2);
    if (KITON && (!T.deck2 || !d.lo)) for (let x = a + 0.5; x < b; x += 1) kitCeil.push({ x: Math.min(x, b - 0.5), y: d.top - 0.005, hw: hw - 0.02 });
    /* 10.1: benedendek van dubbeldeksrijtuigen (TGV Duplex, M7, Dosto, VIRM, …) met de Blender-kit: vroeger geen plafond en geen
       lichtlijnen; je zag de donkere onderkant van de bovenvloer. Nu een vlak plafond (de gebogen kitmodule zakt 0,22 m aan de
       zijkanten en past niet onder de bovenvloer) met twee lichtlijnen. Boven de trappen (z 0,35..hw aan beide uiteinden) blijft
       het plafond open, net als de bovenvloer. Plafond 2,05–2,11 m boven de bodem, bovenvloer vanaf 2,19 m: geen overlapping. */
    if (KITON && T.deck2 && d.lo) {
      const span = b - a - 5.2, cy = d.top + 0.03;
      B.box(ceilM, (a + b) / 2, cy, 0, span, 0.06, hw * 2);
      for (const e of [1, -1]) { const xc = (a + b) / 2 + e * ((b - a) / 2 - 1.3); B.box(ceilM, xc, cy, (-hw + 0.35) / 2, 2.6, 0.06, hw + 0.35); }
      for (const sd of [1, -1]) B.box(lightM, (a + b) / 2, d.top - 0.005, sd * 0.42, span - 0.4, 0.012, 0.12);
    }
    for (const sd of [1, -1]) {
      B.box(wallM, (a + b) / 2, (d.y + winY0(d)) / 2, sd * hw, b - a, winY0(d) - d.y, 0.06);
      B.box(wallM, (a + b) / 2, (winY1(d) + d.top) / 2, sd * hw, b - a, d.top - winY1(d), 0.06);
      for (let x = a; x <= b + 0.01; x += 1.9) B.box(wallM, x, (winY0(d) + winY1(d)) / 2, sd * hw, 0.3, winY1(d) - winY0(d), 0.08);
      if (KITON) for (let x = a; x + 1.9 <= b + 0.01; x += 1.9) kitFrames.push({ x: x + 0.95, y: (winY0(d) + winY1(d)) / 2, z: sd * (hw - 0.03), side: sd, w: 1.54, h: winY1(d) - winY0(d) - 0.06 });
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(b - a, winY1(d) - winY0(d)), glassM); gl.position.set((a + b) / 2, (winY0(d) + winY1(d)) / 2, sd * (hw + 0.03)); g.add(gl);
      if (d.top - d.y > 2 && KITON) { for (let x = a + 0.5; x < b - 0.2; x += 1) kitRacks.push({ x: Math.min(x, b - 0.5), y: winY1(d) + 0.12, z: sd * (hw - 0.02), side: sd }); }
      else if (d.top - d.y > 2) B.box(m('rack', { color: 0xbfc6cc, roughness: 0.4, metalness: 0.5, transparent: true, opacity: 0.85 }), (a + b) / 2, winY1(d) + 0.15, sd * (hw - 0.25), b - a, 0.03, 0.42);
      block((a + b) / 2, sd * (hw + 0.05), b - a, 0.2);
    }
    if (!KITON) for (const sd of [1, -1]) B.box(lightM, (a + b) / 2, d.top - 0.005, sd * 0.5, b - a, 0.01, 0.14);
    floors.push({ x0: a, x1: b, z0: -hw, z1: hw, y: d.y, deck: d.lo ? 0 : 1 });
  }
  if (T.deck2) { // portalen + trappen
    for (const e of [1, -1]) {
      const va = e > 0 ? L / 2 - vest - 0.4 : -L / 2 + 0.55, vb = e > 0 ? L / 2 - 0.55 : -L / 2 + vest + 0.4, vy = by + 0.2;
      B.box(floorM, (va + vb) / 2, vy - 0.03, 0, vb - va, 0.06, hw * 2); B.box(ceilM, (va + vb) / 2, by + T.H - 0.3, 0, vb - va, 0.06, hw * 2);
      for (const sd of [1, -1]) { B.box(wallM, (va + vb) / 2, (vy + T.H + by) / 2 - 0.15, sd * hw, vb - va, T.H - 0.5, 0.06); block((va + vb) / 2, sd * (hw + 0.05), vb - va, 0.2); }
      floors.push({ x0: va, x1: vb, z0: -hw, z1: hw, y: vy, deck: 0 });
      // trap naar boven: langs de wand, 2,4 m
      const s0 = e > 0 ? L / 2 - vest - 0.4 : -L / 2 + vest + 0.4, s1 = s0 - e * 2.6;
      const zs0 = 0.35, zs1 = hw - 0.05; // 8.1: trap iets naar buiten → gangpad benedendek 0,58 m breed (was 0,38 m)
      for (let k = 0; k < 9; k++) { const x = s0 - e * (k + 0.5) * 2.6 / 9; const y = vy + (by + 2.25 - vy) * (k + 1) / 9; B.box(floorM, x, y - 0.05, (zs0 + zs1) / 2, 2.6 / 9, 0.1, zs1 - zs0); }
      floors.push({ x0: Math.min(s0, s1), x1: Math.max(s0, s1), z0: zs0, z1: zs1, ramp: { axis: 'x', a: s0, b: s1, ya: vy, yb: by + 2.25 }, deck: 1 });
      // trapgat in de bovenvloer blokkeren voor de benedenverdieping (scheidingswand)
      B.box(wallM, (s0 + s1) / 2, (vy + by + 2.1) / 2, zs0 - 0.03, 2.6, by + 2.1 - vy, 0.05);
      col.push({ x0: Math.min(s0, s1), x1: Math.max(s0, s1), z0: zs0 - 0.08, z1: zs0, y0: vy, y1: by + 2.0, tag: 'stairwall' });
      // scheiding portaal/benedendek met doorgang
      B.box(wallM, s0 + e * 0.02, (vy + by + 2.05) / 2, -(hw + 0.62) / 2, 0.06, by + 2.05 - vy, hw - 0.62); // 8.1: doorgang 0,69 m (was 0,32 m: onbegaanbaar)
      col.push({ x0: s0 - 0.04, x1: s0 + 0.04, z0: -hw, z1: -0.62, y0: vy, y1: by + 2.0 });
    }
  }
  // --- eindwanden met tussendeur ---
  const endDoors = [];
  for (const [x, e] of [[x0 - 0.1, -1], [x1 + 0.1, 1]]) {
    const ey = T.deck2 ? by + 0.2 : fy, eh = (T.deck2 ? T.H - 0.5 : ceil - fy);
    if (isLead && e > 0) { // cabinewand (lounge: glazen wand)
      const glassWall = T.def.lounge; B.box(glassWall ? m('lounge', { color: 0x203040, transparent: true, opacity: 0.35, roughness: 0.05 }) : wallM, cabX + 0.05, ey + eh / 2, 0, 0.08, eh, hw * 2);
      block(cabX + 0.05, 0, 0.12, hw * 2, ey, ey + eh, 'cab'); continue;
    }
    for (const sd of [1, -1]) { B.box(wallM, x, ey + eh / 2, sd * (hw + 0.45) / 2, 0.08, eh, hw - 0.45); block(x, sd * (hw + 0.45) / 2, 0.12, hw - 0.45, ey, ey + eh); }
    const dm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 0.9), m('edoor', { color: 0x9fb6c6, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.3 })); dm.position.set(x, ey + 1.0, 0); g.add(dm);
    endDoors.push({ m: dm, x, e, open: 0, y: ey });
  }
  // --- inrichting per type ---
  const zones = []; let seatNo = 11 + carIndex * 0;
  const rowSeats = (xa, xb, pitch, layout, face, cls, yb) => {
    // layout: aantal stoelen links/rechts van het gangpad, bv [2,2] of [1,2]
    const zsL = layout[0] === 1 ? [-(hw - 0.4)] : [-(hw - 0.33), -(hw - 0.82)], zsR = layout[1] === 1 ? [hw - 0.4] : [hw - 0.82, hw - 0.33];
    for (let x = xa; x < xb; x += pitch) { const f = face === 0 ? (x < (xa + xb) / 2 ? 1 : -1) : face; for (const z of [...zsL, ...zsR]) addSeat(x, z, f, cls, yb ?? fy); }
  };
  const addSeat = (x, z, f, cls, yb = fy) => { // zonder opgegeven hoogte: vloer van dit rijtuig (v4-fout: NaN in restaurant- en coupérijtuigen)
    const w = cls === 1 ? 0.6 : 0.47;
    if (KITON) kitSeats.push({ x, y: yb, z, f, kind: seatKind(type, cls), color: SEAT[type] || 0x445566, w: cls === 1 ? 1.05 : 1 });
    else { B.box(seatM, x, yb + 0.45, z, 0.5, 0.12, w); B.box(seatM, x - f * 0.25, yb + 0.85, z, 0.1, 0.72, w); B.box(darkM, x, yb + 0.22, z, 0.3, 0.44, 0.1);
    B.box(m('hrest', { color: 0xeeeeee, roughness: 0.9 }), x - f * 0.26, yb + 1.15, z, 0.08, 0.14, w * 0.6); }
    seats.push({ x, z, face: f, cls, y: yb, no: seatNo++, occupied: false });
    col.push({ x0: x - 0.3, x1: x + 0.3, z0: z - w / 2, z1: z + w / 2, y0: yb, y1: yb + 1.2, tag: 'seat' });
  };
  const table = (x, z, w, yb = fy) => { B.box(tableM, x, yb + 0.72, z, 0.6, 0.04, w); B.box(darkM, x, yb + 0.36, z, 0.08, 0.72, 0.08); col.push({ x0: x - 0.3, x1: x + 0.3, z0: z - w / 2, z1: z + w / 2, y0: yb, y1: yb + 0.8, tag: 'table' }); };
  const fyBase = fy; const toilet = (xa, side, ty) => { const fy = ty ?? fyBase; // toiletruimte 1,6 m lang aan zijde 'side' (10.1: optioneel eigen vloerhoogte, bv. portaal dubbeldeks)
    const xb = xa + 1.6, zc = side * (hw - 0.75);
    B.box(wallM, (xa + xb) / 2, fy + 1.05, side * 0.05 * 0 + side * (0.1 - 0.06), 1.6, 2.1, 0.06);
    B.box(wallM, xa, fy + 1.05, zc, 0.06, 2.1, 1.5); B.box(wallM, xb, fy + 1.05, zc, 0.06, 2.1, 1.5);
    B.box(m('wc', { color: 0xf5f5f5, roughness: 0.3 }), (xa + xb) / 2 + 0.4, fy + 0.25, zc + side * 0.3, 0.5, 0.45, 0.4); B.box(metalM, (xa + xb) / 2 - 0.4, fy + 0.8, zc + side * 0.5, 0.4, 0.15, 0.3);
    col.push({ x0: xa, x1: xb, z0: Math.min(side * 0.04, side * 0.1), z1: Math.max(side * 0.04, side * 0.1), y0: fy, y1: fy + 2.1, tag: 'wcwall' });
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.78), m('wcdoor', { color: 0xb0b8c0, roughness: 0.4, metalness: 0.3 })); door.position.set(xa + 0.8, fy + 1.0, side * 0.08); door.rotation.y = Math.PI / 2; g.add(door);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: wcTex() })); sign.position.set(xa + 0.8, fy + 2.15, side * 0.05); sign.rotation.y = side > 0 ? Math.PI : 0; g.add(sign);
    inter.push({ kind: 'toilet', x: xa + 0.8, z: side * 0.3, y: fy, door, side, open: false, col: { x0: xa + 0.35, x1: xa + 1.25, z0: Math.min(side * 0.02, side * 0.12), z1: Math.max(side * 0.02, side * 0.12), y0: fy, y1: fy + 2.1, tag: 'wcdoor' } });
    col.push(inter[inter.length - 1].col);
    zones.push({ kind: 'toilet', x0: xa, x1: xb, side });
  };
  const sign = (txt, x, y, z, rotY, w = 1.2, color = '#16406b') => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.2), new THREE.MeshBasicMaterial({ map: canvasTexture(384, 64, (c) => { c.fillStyle = color; c.fillRect(0, 0, 384, 64); c.fillStyle = '#fff'; c.font = 'bold 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 192, 34); }) })); p.position.set(x, y, z); p.rotation.y = rotY; g.add(p); };
  const counter = (xa, xb) => { B.box(m('counter', { color: 0x5a3a2a, roughness: 0.5 }), (xa + xb) / 2, fy + 0.55, hw - 0.4, xb - xa, 1.1, 0.7); B.box(metalM, (xa + xb) / 2, fy + 1.12, hw - 0.4, xb - xa, 0.04, 0.72); col.push({ x0: xa, x1: xb, z0: hw - 0.8, z1: hw, y0: fy, y1: fy + 1.2, tag: 'counter' }); inter.push({ kind: 'bistro', x: (xa + xb) / 2, z: hw - 1.0, y: fy }); };
  // ---- 8.0: vernieuwde interieurs ----
  const lampM = m('readlamp', { color: 0xfff6e0, emissive: 0xffe9c0, emissiveIntensity: 1.2 }), leatherM = m('leather1', { color: 0x3a3d44, roughness: 0.45, metalness: 0.05 }), clothM = m('cloth', { color: 0xf4f1ea, roughness: 0.9 }), woodM = m('iwood', { color: 0x8a6448, roughness: 0.5 });
  const firstClass = (xa, xb, wx = xa - 0.15) => { // tapijt, leren armleuningen, leeslampjes, glazen scheidingswand met schuifdeur
    B.box(m('carpet1', { color: 0x4a2f2f, roughness: 1 }), (xa + xb) / 2, fy + 0.003, 0, xb - xa, 0.01, hw * 2 - 0.1);
    for (const st of seats.filter(q => q.cls === 1)) { if (KITON) { B.box(lampM, st.x - st.face * 0.1, ceil - 0.08, Math.sign(st.z || 1) * (hw - 0.45), 0.12, 0.02, 0.12); continue; } for (const sd of [-1, 1]) B.box(leatherM, st.x, st.y + 0.62, st.z + sd * 0.33, 0.46, 0.06, 0.07); B.box(lampM, st.x - st.face * 0.1, ceil - 0.08, Math.sign(st.z || 1) * (hw - 0.45), 0.12, 0.02, 0.12); B.box(leatherM, st.x - st.face * 0.29, st.y + 0.85, st.z, 0.04, 0.6, 0.5); }
    B.box(glassM, wx, (fy + ceil) / 2, -(hw / 2 + 0.25), 0.03, ceil - fy, hw - 0.5); B.box(glassM, wx, (fy + ceil) / 2, hw / 2 + 0.25, 0.03, ceil - fy, hw - 0.5); B.box(metalM, wx, ceil - 0.05, 0, 0.06, 0.06, hw * 2);
    sign('1', wx + 0.03, ceil - 0.25, 0, Math.PI / 2, 0.3, '#b8902a'); };
  const dining = (ca, cb, full) => { // tafelkleden, tafellampjes, koelvitrine, barkrukken, menubord
    for (const c of col.filter(q => q.tag === 'table')) { const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2; B.box(clothM, cx, fy + 0.745, cz, 0.66, 0.01, c.z1 - c.z0 + 0.06); B.box(lampM, cx, fy + 0.86, cz, 0.06, 0.16, 0.06); B.box(woodM, cx, fy + 0.77, cz, 0.12, 0.02, 0.12); }
    const fx = (ca + cb) / 2; B.box(glassM, fx, fy + 1.55, hw - 0.4, (cb - ca) * 0.5, 0.7, 0.6); B.box(lampM, fx, fy + 1.88, hw - 0.4, (cb - ca) * 0.5, 0.02, 0.5); for (let k = 0; k < 4; k++) B.box(m('bottle' + (k % 3), { color: [0x2f7a3a, 0xc8a020, 0x9a1f2b][k % 3], roughness: 0.3 }), fx - (cb - ca) * 0.2 + k * (cb - ca) * 0.13, fy + 1.35, hw - 0.4, 0.07, 0.24, 0.07);
    for (let x = ca + 0.5; x < cb - 0.3; x += 0.8) { B.box(darkM, x, fy + 0.4, hw - 1.05, 0.05, 0.8, 0.05); B.box(m('stool', { color: 0x7a1f28, roughness: 0.6 }), x, fy + 0.8, hw - 1.05, 0.34, 0.06, 0.34); col.push({ x0: x - 0.15, x1: x + 0.15, z0: hw - 1.2, z1: hw - 0.9, y0: fy, y1: fy + 0.85, tag: 'stool' }); }
    const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.42), new THREE.MeshBasicMaterial({ map: canvasTexture(512, 216, (c) => { c.fillStyle = '#1b1b1b'; c.fillRect(0, 0, 512, 216); c.fillStyle = '#f0d8a0'; c.font = 'bold 30px Arial'; c.fillText(full ? 'MENU' : 'BISTRO', 18, 40); c.font = '22px Arial'; c.fillStyle = '#fff'; (full ? ['Ontbijt', 'Chili sin carne', 'Schnitzel', 'Salade', 'Dessert'] : ['Koffie', 'Soep', 'Croque', 'Frisdrank']).forEach((t, i) => c.fillText('• ' + t, 24, 78 + i * 28)); }), toneMapped: false }));
    menu.position.set(fx, ceil - 0.35, hw - 0.12); menu.rotation.y = Math.PI; g.add(menu); };
  const sleeperDetails = (x, comp, beds) => { // kussens, dekens, wastafel, ladder, rolgordijn en een bed om te slapen
    for (const yy of beds) { B.box(clothM, x + 0.35, yy + 0.16, -0.5, 0.36, 0.1, 0.6); B.box(m('blanket', { color: 0x2f4a6e, roughness: 1 }), x + comp / 2 + 0.25, yy + 0.13, -0.5, comp - 0.9, 0.05, 0.78); B.box(lampM, x + 0.12, yy + 0.45, -0.82, 0.05, 0.08, 0.1); }
    if (beds.length > 1) for (let k = 0; k < 5; k++) B.box(metalM, x + comp - 0.25, fy + 0.3 + k * 0.33, -0.05, 0.03, 0.03, 0.34);
    B.box(m('basin', { color: 0xf5f5f5, roughness: 0.3 }), x + comp - 0.35, fy + 0.85, -(hw - 0.3), 0.36, 0.12, 0.28); B.box(metalM, x + comp - 0.35, fy + 1.05, -(hw - 0.12), 0.04, 0.2, 0.04);
    B.box(m('blind', { color: 0x6a5a48, roughness: 0.9 }), x + comp / 2, ceil - 0.45, -(hw - 0.06), comp - 0.4, 0.5, 0.02);
    inter.push({ kind: 'bed', x: x + comp / 2, z: 0.15, y: fy, bedY: beds[0] + 0.2, bx: x + comp / 2, bz: -0.5 }); };
  const xa = x0 + 0.4, xb = (isLead ? cabX : x1) - 0.4;
  const doorXs = T.doors.filter(d => d.side > 0).map(d => d.x);
  const nearDoor = (x) => doorXs.some(dx => Math.abs(dx - x) < 1.3);
  switch (type) {
    case 'ice2nd': case 'ic2nd': case 'ice1st': case 'ic1st': {
      const first = /1st/.test(type); const pitch = first ? 1.05 : 0.93; const layout = first ? [1, 2] : [2, 2];
      let x = xa + 2.2; toilet(xa, -1); zones.push({ kind: first ? 'first' : 'second', x0: xa, x1: xb });
      if (carIndex % 3 === 1) { sign(first ? 'Ruhebereich' : 'Ruhebereich', (xa + xb) / 2, ceil - 0.2, 0, 0, 1.3, '#2a6b3a'); zones.push({ kind: 'quiet', x0: xa, x1: xb }); }
      if (carIndex % 4 === 2 && !first) { sign('Familienbereich', xa + 4, ceil - 0.2, 0, 0, 1.4, '#7a4a1a'); zones.push({ kind: 'family', x0: xa, x1: xa + 6 }); }
      while (x < xb - 0.6) { if (nearDoor(x)) { x += 1.6; continue; } const bay = Math.floor((x - xa) / pitch) % 7 === 3; if (bay) { const z = layout[1] === 2 ? hw - 0.57 : hw - 0.4; addSeat(x, -(hw - 0.33), 1, first ? 1 : 2, fy); addSeat(x, z + (layout[1] === 2 ? 0.24 : 0), 1, first ? 1 : 2, fy); if (layout[1] === 2) addSeat(x, hw - 0.82, 1, 2, fy); table(x + 0.75, z, 0.9); x += 1.5; for (const zz of (layout[1] === 2 ? [hw - 0.33, hw - 0.82] : [hw - 0.4])) addSeat(x, zz, -1, first ? 1 : 2, fy); addSeat(x, -(hw - 0.33), -1, first ? 1 : 2, fy); if (!first) addSeat(x, -(hw - 0.82), -1, 2, fy); x += pitch; continue; }
        rowSeats(x, x + 0.01, pitch, layout, 1, first ? 1 : 2); x += pitch; }
      if (first) firstClass(xa + 2.2, xb); // 8.0: vernieuwde 1e klasse
      break;
    }
    case 'restaurant': {
      counter(xb - 5, xb - 0.5); inter[inter.length - 1].kind = 'restaurant'; zones.push({ kind: 'restaurant', x0: xa, x1: xb }); dining(xa, xb, true);
      for (let x = xa + 1.2; x < xb - 6; x += 2.0) { table(x, -(hw - 0.45), 0.8); table(x, hw - 0.6, 1.1); for (const f of [-1, 1]) { addSeat(x - f * 0.65, -(hw - 0.4), f, 2); addSeat(x - f * 0.65, hw - 0.45, f, 2); addSeat(x - f * 0.65, hw - 0.95, f, 2); } }
      sign('Bordrestaurant', (xa + xb) / 2, ceil - 0.2, 0, 0, 1.5, '#8a1f2b'); break;
    }
    case 'bistro': {
      counter((xa + xb) / 2 - 2, (xa + xb) / 2 + 2); zones.push({ kind: 'bistro', x0: xa, x1: xb }); dining((xa + xb) / 2 - 2, (xa + xb) / 2 + 2, false);
      for (const x of [xa + 2, xa + 4, xb - 4, xb - 2]) { B.box(tableM, x, fy + 1.05, -(hw - 0.4), 0.7, 0.04, 0.5); B.box(darkM, x, fy + 0.52, -(hw - 0.4), 0.06, 1.04, 0.06); col.push({ x0: x - 0.35, x1: x + 0.35, z0: -hw, z1: -(hw - 0.65), y0: fy, y1: fy + 1.1 }); }
      sign('Bordbistro', (xa + xb) / 2, ceil - 0.2, 0, 0, 1.3, '#8a1f2b'); break;
    }
    case 'regio': case 'sbahn': {
      const sb = type === 'sbahn'; let x = xa + 0.8; zones.push({ kind: 'second', x0: firstHalf ? 0 : xa, x1: xb }); if (firstAll || firstHalf) zones.push({ kind: 'first', x0: xa, x1: firstAll ? xb : 0 });
      if (!sb && carIndex % 2 === 0 && !firstAll && !(firstHalf && isFirstX((doorXs.length ? doorXs[0] + 1.4 : xa + 2) + 1.5))) { // fiets/rolstoel (10.1: niet in de 1e klas)
        const fx = doorXs.length ? doorXs[0] + 1.4 : xa + 2; B.box(m('bike', { color: 0x2a6fb5, roughness: 0.6 }), fx + 1.5, fy + 0.005, hw - 0.6, 3, 0.01, 0.9); sign('🚲 ♿ Mehrzweckbereich', fx + 1.5, ceil - 0.2, 0, 0, 1.6, '#2a6fb5'); for (let k = 0; k < 3; k++) { B.box(metalM, fx + 0.5 + k, fy + 0.6, hw - 0.12, 0.06, 1.2, 0.2); } zones.push({ kind: 'bike', x0: fx, x1: fx + 3 }); zones.push({ kind: 'wheelchair', x0: fx, x1: fx + 3 }); }
      const wcX = !sb && (plan.wc ?? carIndex === 0) ? xb - 1.8 : null; if (wcX != null) toilet(wcX, 1); // 10.1: plan.wc uit de treindata, anders zoals vroeger in het eerste rijtuig
      while (x < (wcX != null ? wcX - 1.7 : xb - 1.2)) { // 8.1: geen zitbanken in/naast de toiletruimte (gangpad was 0,35 m) if (nearDoor(x) || zones.some(z => z.kind === 'bike' && x > z.x0 - 0.5 && x < z.x1 + 0.5)) { if (sb) { B.box(metalM, x, (fy + ceil) / 2, 0.45, 0.04, ceil - fy, 0.04); B.box(metalM, x, (fy + ceil) / 2, -0.45, 0.04, ceil - fy, 0.04); } x += 1.2; continue; }
        // vis-à-vis-banken
        for (const z of [-(hw - 0.33), -(hw - 0.82), hw - 0.82, hw - 0.33]) for (const [xs, f] of [[x, 1], [x + 1.55, -1]]) { const c1 = isFirstX(xs); if (c1 && z === -(hw - 0.82)) continue; addSeat(xs, c1 && z === -(hw - 0.33) ? -(hw - 0.45) : z, f, c1 ? 1 : 2, fy); } // 10.1: 1e klas 2+1
        x += 2.4; }
      if (firstAll || firstHalf) firstClass(xa + 0.3, firstAll ? xb - 0.3 : -0.2, firstAll ? xa + 0.15 : 0); // glazen scheidingswand op de klassengrens
      break;
    }
    case 'dosto': case 'dosto1': {
      if (!firstAll) zones.push({ kind: 'second', x0: firstHalf ? x0 : x0, x1: firstHalf ? 0 : x1 }); if (firstAll || firstHalf) zones.push({ kind: 'first', x0: firstAll ? x0 : 0, x1 });
      for (const d of decks) { const a = -L / 2 + vest + 1.0 + (d.lo ? 0 : 2.8), b = L / 2 - vest - 1.0 - (d.lo ? 0 : 2.8);
        for (let x = a; x < b - 1.2; x += 2.4) for (const z of [-(hw - 0.33), -(hw - 0.82), hw - 0.82, hw - 0.33]) { const free = (xs) => !(d.lo && z > 0 && Math.abs(xs) > L / 2 - vest - 3.0 - 0.35); /* 8.1: geen zetels in de trap naar boven */
          for (const [xs, f] of [[x, 1], [x + 1.55, -1]]) { if (!free(xs)) continue; const c1 = isFirstX(xs); if (c1 && z === -(hw - 0.82)) continue; /* 1e klas 2+1 */ addSeat(xs, c1 && z === -(hw - 0.33) ? -(hw - 0.45) : z, f, c1 ? 1 : 2, d.y); } }
        if (firstAll || firstHalf) { const fa = firstAll ? a : Math.max(a, 0.2); B.box(m('carpet1', { color: 0x4a2f2f, roughness: 1 }), (fa + b) / 2, d.y + 0.003, 0, b - fa, 0.01, hw * 2 - 0.1); sign('1', fa - 0.1, d.top - 0.25, 0, Math.PI / 2, 0.3, '#b8902a'); } }
      if (plan.wc) { // 10.1: toilet in het portaal (eind +x) op de portaalvloer, op een plaats zonder buitendeur
        const va = L / 2 - vest - 0.4 + 1.0 /* 1 m vrij achter trap en doorgang */, vb = L / 2 - 0.75, vy = by + 0.2; let done = false;
        for (const sd of [1, -1]) { for (let xa = va; xa + 1.6 <= vb && !done; xa += 0.1) { if (T.doors.some(dd => dd.side === sd && xa < dd.x + (dd.w || 1.3) / 2 + 0.2 && xa + 1.6 > dd.x - (dd.w || 1.3) / 2 - 0.2)) continue; toilet(xa, sd, vy); done = true; } if (done) break; } }
      break;
    }
    case 'sleeper': case 'couchette': case 'old': {
      // zijgang langs +z, coupés aan -z
      const corrZ = hw - 0.55; B.box(wallM, (xa + xb) / 2, (fy + ceil) / 2, corrZ - 0.55, xb - xa, ceil - fy, 0.06);
      const comp = type === 'old' ? 2.0 : 2.1;
      for (let x = xa; x < xb - comp + 0.01; x += comp) {
        B.box(wallM, x, (fy + ceil) / 2, -0.4, 0.06, ceil - fy, hw * 2 - 1.2); col.push({ x0: x - 0.04, x1: x + 0.04, z0: -hw, z1: corrZ - 0.6, y0: fy, y1: ceil });
        if (type === 'old') { for (const f of [1, -1]) { addSeat(x + (f > 0 ? 0.45 : comp - 0.45), -0.3, f, 2); addSeat(x + (f > 0 ? 0.45 : comp - 0.45), -0.85, f, 2); } }
        else { const beds = type === 'sleeper' ? [fy + 0.5, fy + 1.55] : [fy + 0.45, fy + 1.25, fy + 2.0]; for (const yy of beds) { B.box(m('bunk', { color: 0xe8e4dc, roughness: 0.9 }), x + comp / 2, yy, -0.5, comp - 0.2, 0.12, 0.8); B.box(seatM, x + comp / 2, yy + 0.08, -0.5, comp - 0.3, 0.06, 0.75); }
          sleeperDetails(x, comp, beds); }
        const dw = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.0, 0.04), m('compdoor', { color: 0x8aa0b0, transparent: true, opacity: 0.6 })); dw.position.set(x + comp / 2, fy + 1.0, corrZ - 0.55); g.add(dw);
        col.push({ x0: x, x1: x + comp, z0: corrZ - 0.62, z1: corrZ - 0.5, y0: fy, y1: ceil, tag: 'compwall' });
      }
      toilet(xb - 1.6, 1); zones.push({ kind: type === 'old' ? 'second' : type, x0: xa, x1: xb }); break;
    }
  }
  // stoelnummers op de bagagerekken
  const ns = seats.filter(s => Math.abs(s.z) > hw - 0.5);
  if (ns.length) { const tx = seatNumberTex(ns.map(s => s.no)); const per = 1 / ns.length; ns.forEach((s, i) => { const pg = new THREE.PlaneGeometry(0.22, 0.09); const uv = pg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) * per); const p = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tx })); p.position.set(s.x, s.y + 1.9, Math.sign(s.z) * (hw - 0.03)); p.rotation.y = s.z > 0 ? Math.PI : 0; g.add(p); }); }
  // stopcontacten
  for (const s of seats.filter((_, i) => i % 2 === 0)) B.box(darkM, s.x + 0.2, s.y + 0.3, Math.sign(s.z) * (hw - 0.05), 0.08, 0.06, 0.02);
  // informatieschermen
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 128; const st = new THREE.CanvasTexture(cv); st.colorSpace = THREE.SRGBColorSpace;
  const scrM = new THREE.MeshBasicMaterial({ map: st, toneMapped: false });
  for (const d of decks) for (const [x, ry] of [[xa + 0.3, Math.PI / 2], [xb - 0.3, -Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.24), scrM); p.position.set(x, d.top - 0.22, 0); p.rotation.y = ry; g.add(p); }
  B.build(g, { cast: false, receive: true });
  if (KITON) { addKitSeats(g, kitSeats); addKitRacks(g, kitRacks); addKitCeiling(g, kitCeil); addKitFrames(g, kitFrames); }
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  // 8.1: trapgat in de bovenvloer (anders blijft men boven 'zweven' en kan men de trap niet af)
  for (const r of floors) { if (!r.ramp) continue; const bot = Math.min(r.ramp.ya, r.ramp.yb), cut = { x0: r.x0 + 0.02, x1: r.x1 - 0.02, z0: r.z0 + 0.02, z1: r.z1 - 0.02 }; for (const f of floors) if (!f.ramp && f.y > bot + 0.3 && f.x0 < cut.x1 && f.x1 > cut.x0 && f.z0 < cut.z1 && f.z1 > cut.z0) (f.cuts ||= []).push(cut); }
  // 8.1: middenpad altijd begaanbaar (min. 0,62 m voor spelerstraal 0,28 m): zitblokken niet tot in het gangpad
  const AH = 0.31; for (const c of col) if (c.tag === 'seat' && c.z1 > -AH && c.z0 < AH) { if (c.z0 >= 0 || (c.z0 + c.z1) / 2 > 0) c.z0 = Math.max(c.z0, AH); else c.z1 = Math.min(c.z1, -AH); }
  return { group: g, col, floors, seats, inter, zones, endDoors, screen: { cv, ctx: cv.getContext('2d'), tex: st }, x0, x1, hw, fy, ceil, decks, isLead, cabX, type };
}
let _wc; function wcTex() { if (!_wc) _wc = canvasTexture(64, 64, (g) => { g.fillStyle = '#16406b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('WC', 32, 42); }); return _wc; }
function seatNumberTex(nums) { return canvasTexture(64 * nums.length, 26, (g) => { g.fillStyle = '#222'; g.fillRect(0, 0, 64 * nums.length, 26); g.fillStyle = '#fff'; g.font = 'bold 20px Arial'; g.textAlign = 'center'; nums.forEach((n, i) => g.fillText(String(n), i * 64 + 32, 20)); }); }
export function drawInteriorScreen(I, l1, l2) { const { ctx: c, cv, tex } = I.screen; c.fillStyle = '#05070a'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#ff9a1f'; c.font = 'bold 48px Arial'; c.textBaseline = 'middle'; c.fillText(l1, 18, 40); c.fillStyle = '#fff'; c.font = 'bold 36px Arial'; c.fillText(l2, 18, 96); tex.needsUpdate = true; }
// vloerhoogte op (x,z) nabij hoogte y
export function floorAt(I, x, z, y) {
  let best = null;
  for (const f of I.floors) {
    if (x < f.x0 - 0.01 || x > f.x1 + 0.01 || z < f.z0 - 0.01 || z > f.z1 + 0.01) continue;
    if (f.cuts && f.cuts.some(c => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1)) continue;
    let fy = f.y; if (f.ramp) { const t = Math.min(1, Math.max(0, (x - f.ramp.a) / (f.ramp.b - f.ramp.a))); fy = f.ramp.ya + (f.ramp.yb - f.ramp.ya) * t; }
    if (fy <= y + 0.5 && (best === null || fy > best)) best = fy;
  }
  return best;
}

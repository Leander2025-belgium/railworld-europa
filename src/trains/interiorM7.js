// Vernieuwd dubbeldeksinterieur NMBS M7 (6.0). Indeling volgens het rijtuigconcept van de M7:
//  - lage instapportalen bij de deuren (vloer op deurhoogte), met trap naar het bovendek en trap naar de tussenverdieping;
//  - benedendek en bovendek in het midden, tussenverdieping boven de draaistellen aan beide uiteinden;
//  - ramen en deuren vallen exact samen met het GLB-exterieur (posities uit de modelmetadata).
// Beide dekken, de portalen, de trappen en de tussenverdiepingen zijn beloopbaar (floors met hellingen voor trappen).
// Exacte stoelindeling, kleuren en materialen zijn een geloofwaardige reconstructie (geen officiële plannen).
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { canvasTexture } from '../rendering/textures.js';
import { pbrMaterial, applyInteriorUV, boxUV } from './interiorPBR.js';
import { kitReady, addKitSeats } from './interiorKit.js';

const MC = {}; const m = (k, o) => MC[k] || (MC[k] = new THREE.MeshStandardMaterial(o));
// 9.6: gescande PBR-materialen (zitstof, vloer, leder; CC0 Poly Haven) – zonder fototexturen dezelfde kleur zonder kaarten
const pm = (k, name, o) => MC[k] || (MC[k] = pbrMaterial(name, o));
// stoel als samengestelde geometrie (eenmalig), daarna instanced per rijtuig
let SEAT = null;
function seatParts() {
  if (SEAT) return SEAT; const sh = new THREE.Shape(); // zijprofiel van de rugleuning (licht gebogen, met hoofdsteun)
  sh.moveTo(0, 0); sh.lineTo(0.09, 0); sh.quadraticCurveTo(0.05, 0.35, 0.1, 0.72); sh.lineTo(0.06, 0.78); sh.quadraticCurveTo(-0.02, 0.4, -0.02, 0.05); sh.lineTo(0, 0);
  const back = new THREE.ExtrudeGeometry(sh, { depth: 0.44, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 8 }); back.translate(0, 0, -0.22); back.translate(-0.24, 0.46, 0);
  const cushion = new THREE.BoxGeometry(0.46, 0.1, 0.45, 2, 1, 2); cushion.translate(0, 0.44, 0); { const p = cushion.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.45) p.setY(i, p.getY(i) + 0.012 * Math.cos(p.getZ(i) * 6)); cushion.computeVertexNormals(); }
  const shell = new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-0.05, 0); s.quadraticCurveTo(-0.08, 0.4, -0.02, 0.8); s.lineTo(0.02, 0.8); s.quadraticCurveTo(-0.03, 0.4, 0, 0.02); s.lineTo(-0.05, 0); return s; })(), { depth: 0.47, bevelEnabled: false, curveSegments: 8 }); shell.translate(-0.27, 0.42, -0.235);
  const head = new THREE.BoxGeometry(0.05, 0.16, 0.3); head.translate(-0.165, 1.12, 0); head.rotateZ(0); const handle = new THREE.TorusGeometry(0.06, 0.012, 6, 14, Math.PI); handle.rotateY(Math.PI / 2); handle.translate(-0.3, 1.24, 0.1);
  const leg = new THREE.CylinderGeometry(0.025, 0.035, 0.4, 8); leg.translate(0, 0.2, 0); const arm = new THREE.BoxGeometry(0.42, 0.04, 0.05); arm.translate(-0.02, 0.66, 0.245);
  SEAT = { cushion, back, shell, head, handle, leg, arm }; for (const g of [cushion, back, head]) boxUV(g, 0.27); for (const g of Object.values(SEAT)) g.userData.shared = true; return SEAT;
}
const signTex = {}; function sign(txt, bg) { const k = txt + bg; if (!signTex[k]) signTex[k] = canvasTexture(512, 96, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 50); }); return signTex[k]; }

export function buildM7Interior(T, train, carIndex) {
  const g = new THREE.Group(); g.name = 'interior'; const B = new Batch();
  const L = T.L, W = T.W, by = T.by, H = T.H, hw = W / 2 - 0.17; const first = T.code.startsWith('m7a'), ctrl = T.code.startsWith('m7ctrl');
  // niveaus afgestemd op de ramen van het GLB-model (beneden by+0,78…1,62, boven by+2,45…3,3) en het dak (by+H): stahoogte beneden 1,78 m, boven 1,88 m
  const yL = by + 0.2, yU = by + 2.05, yM = by + 0.98, topL = by + 1.98, topU = by + H - 0.12, topM = by + H - 0.14;
  const vest0 = 6.3, vest1 = 9.0; const doors = (T.doors || []).filter(d => d.side > 0).map(d => d.x);
  const isLead = ctrl, nl = T.glb?.noseStartX != null ? L / 2 - T.glb.noseStartX : 2.9, cabX = isLead ? L / 2 - nl - 0.35 : null;
  const x0 = -L / 2 + 0.55, x1 = isLead ? cabX - 0.1 : L / 2 - 0.55;
  // materialen (NMBS-tinten: antraciet, blauw, geel accent)
  const wallM = m('m7wall', { color: 0xe2e5e8, roughness: 0.75, emissive: 0x202124 }), dadoM = m('m7dado', { color: 0xb4bcc6, roughness: 0.6, metalness: 0.05, emissive: 0x121418 }), wallLow = m('m7wallLow', { color: 0x4a5260, roughness: 0.6, emissive: 0x0c0e12 });
  const floorM = pm('m7floor', 'floorLino', { color: 0x3a4048, useDiff: false, roughness: 1, emissive: 0x08090b, normalScale: 1.2 }), vestFloor = pm('m7vfloor', 'floorLino', { color: 0x6c7076, useDiff: false, roughness: 1, emissive: 0x101112, normalScale: 2, scale: 0.5 });
  const ceilM = m('m7ceil', { color: 0xf4f4f2, roughness: 0.7, emissive: 0x4a4a48 }), lightM = m('m7light', { color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.7 });
  const yellow = m('m7yellow', { color: 0xf6c400, roughness: 0.5, emissive: 0x3a2e00 }), steel = m('m7steel', { color: 0xc9ced3, roughness: 0.28, metalness: 0.85 }), dark = m('m7dark', { color: 0x24272c, roughness: 0.6, metalness: 0.2 });
  const glassP = m('m7glassP', { color: 0xbcd3df, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
  const fab = first ? pm('m7fab1', 'seatFabric', { color: 0x8a92a2, emissive: 0x0a0b0d, normalScale: 1.4 }) : pm('m7fab2', 'seatFabric', { color: 0x5292f4, emissive: 0x06101e, normalScale: 1.4 }), shellM = m('m7shell', { color: 0x8c939b, roughness: 0.45, emissive: 0x15171a }), headM = first ? pm('m7head1', 'leather', { color: 0xe8e0d0, emissive: 0x2a2a2a }) : m('m7head', { color: 0xe4e6ea, roughness: 0.9, emissive: 0x2a2a2a });
  const col = [], floors = [], seats = [], inter = [], zones = [], endDoors = [], seatX = [];
  const block = (xa, xb, za, zb, ya, yb, tag) => col.push({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb), y0: ya, y1: yb, tag });
  // ---------- ramen uit het GLB-model (zelfde posities als buiten) ----------
  const wins = (T.glb?.windows || []).map(([a, b, c, d]) => ({ x0: a, x1: b, y0: c, y1: d }));
  // wand langs één zijde tussen xa..xb van ya tot yb, met openingen voor ramen; zijwand op z = side*hz
  const wall = (xa, xb, ya, yb, side, hz, mat = wallM, tilt = 0) => {
    const ws = wins.filter(w => w.x1 > xa && w.x0 < xb && w.y1 > ya + 0.05 && w.y0 < yb - 0.05).sort((p, q) => p.x0 - q.x0);
    const put = (a, b, c, d, mt = mat) => { if (b - a < 0.01 || d - c < 0.01) return; const z = side * (hz - tilt * ((c + d) / 2 - ya)); B.box(mt, (a + b) / 2, (c + d) / 2, z, b - a, d - c, 0.05); };
    if (!ws.length) { put(xa, xb, ya, yb); return; }
    const wy0 = Math.max(ya, Math.min(...ws.map(w => w.y0))) - 0.04, wy1 = Math.min(yb, Math.max(...ws.map(w => w.y1))) + 0.04;
    put(xa, xb, ya, wy0, mat === wallM ? dadoM : mat); /* 9.6: lambrisering onder de ramen */ put(xa, xb, wy1, yb); let x = xa; for (const w of ws) { put(x, Math.max(x, w.x0 - 0.05), wy0, wy1); x = Math.min(xb, w.x1 + 0.05); } put(x, xb, wy0, wy1);
    for (const w of ws) { const z = side * (hz - 0.005); for (const [a, b, c, d] of [[w.x0 - 0.05, w.x1 + 0.05, w.y0 - 0.05, w.y0 - 0.01], [w.x0 - 0.05, w.x1 + 0.05, w.y1 + 0.01, w.y1 + 0.05]]) B.box(dark, (a + b) / 2, (c + d) / 2, z, b - a, d - c, 0.06); // raamomlijsting
      B.box(m('m7sill', { color: 0xcfd3d7, roughness: 0.5 }), (w.x0 + w.x1) / 2, w.y0 - 0.03, side * (hz - 0.07), w.x1 - w.x0 + 0.1, 0.02, 0.14); }
    block(xa, xb, side * (hz - 0.02), side * (hz + 0.2), ya, yb);
  };
  const ceiling = (xa, xb, y, lights = true) => { B.box(ceilM, (xa + xb) / 2, y + 0.03, 0, xb - xa, 0.05, hw * 2); if (lights) for (const sd of [1, -1]) B.box(lightM, (xa + xb) / 2, y - 0.002, sd * (hw - 0.45), xb - xa - 0.2, 0.012, 0.06); };
  const floor = (xa, xb, y, mat = floorM, za = -hw, zb = hw, deck = 0) => { B.box(mat, (xa + xb) / 2, y - 0.03, (za + zb) / 2, xb - xa, 0.06, zb - za); floors.push({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: za, z1: zb, y, deck }); };
  // trap langs x (van xa op hoogte ya naar xb op hoogte yb) tussen za..zb, met gele trapneuzen en leuning
  const stair = (xa, xb, ya, yb, za, zb, deck) => { const n = Math.max(3, Math.round(Math.abs(yb - ya) / 0.19)), dx = (xb - xa) / n;
    for (let k = 0; k < n; k++) { const x = xa + dx * (k + 0.5), y = ya + (yb - ya) * (k + 1) / n; B.box(vestFloor, x, y - 0.04, (za + zb) / 2, Math.abs(dx), 0.08, zb - za); B.box(yellow, x + dx / 2 - Math.sign(dx) * 0.02, y - 0.005, (za + zb) / 2, 0.04, 0.012, zb - za); B.box(wallLow, x, (ya + y) / 2 - 0.05, (za + zb) / 2, Math.abs(dx), y - ya, zb - za - 0.02); }
    floors.push({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: za, z1: zb, ramp: { axis: 'x', a: xa, b: xb, ya, yb }, deck });
    for (const z of [za + 0.04, zb - 0.04]) { const p0 = new THREE.Vector3(xa, ya + 0.9, z), p1 = new THREE.Vector3(xb, yb + 0.9, z); const len = p0.distanceTo(p1); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 8), steel); r.position.copy(p0).add(p1).multiplyScalar(0.5); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()); g.add(r); } };
  // ---------- stoelen (instanced) ----------
  const seatTf = []; const addSeat = (x, z, f, y, cls) => { seatTf.push({ x, z, f, y }); seats.push({ x, z, face: f, cls, y, no: 11 + seats.length, occupied: false }); block(x - 0.3, x + 0.3, z - 0.24, z + 0.24, y, y + 1.2, 'seat'); };
  const rows = (xa, xb, y, za, zb, pitch = first ? 1.05 : 0.88, layout = first ? [2, 1] : [2, 2], allowL = true, allowR = true) => { const zsL = layout[0] === 1 ? [-(hw - 0.42)] : [-(hw - 0.34), -(hw - 0.82)], zsR = layout[1] === 1 ? [hw - 0.42] : [hw - 0.82, hw - 0.34];
    const n = Math.floor((xb - xa) / pitch); const off = (xb - xa - n * pitch) / 2; const mid = (xa + xb) / 2;
    for (let i = 0; i < n; i++) { const x = xa + off + pitch * (i + 0.5); const f = x < mid ? 1 : -1; for (const z of [...(allowL ? zsL : []), ...(allowR ? zsR : [])]) if (z >= za && z <= zb) addSeat(x, z, f, y, first ? 1 : 2); }
    if (first) for (const z of [-(hw - 0.58), hw - 0.42]) { B.box(m('m7table', { color: 0x9a8f80, roughness: 0.5 }), mid, y + 0.72, z, 0.55, 0.03, layout[z < 0 ? 0 : 1] === 1 ? 0.42 : 0.9); B.box(steel, mid, y + 0.36, z, 0.05, 0.72, 0.05); } };
  // ---------- indeling ----------
  const ends = [[-1, x0, -vest1], [1, vest1, x1]];
  for (const [e, a, b] of ends) { if (b - a < 0.8) continue; // tussenverdieping boven de draaistellen
    floor(Math.min(a, b), Math.max(a, b), yM); ceiling(Math.min(a, b), Math.max(a, b), topM); for (const sd of [1, -1]) wall(Math.min(a, b), Math.max(a, b), yM, topM, sd, hw);
    rows(Math.min(a, b) + 0.35, Math.max(a, b) - 0.3, yM, -hw, hw);
    for (const sd of [1, -1]) B.box(m('m7rack', { color: 0xbfc6cc, roughness: 0.35, metalness: 0.6, transparent: true, opacity: 0.85 }), (a + b) / 2, topM - 0.32, sd * (hw - 0.24), Math.abs(b - a) - 0.4, 0.025, 0.4); }
  for (const e of [1, -1]) { // instapportaal (deurniveau) met trappen naar tussenverdieping en bovendek
    const va = e * vest0, vb = e * vest1; floor(Math.min(va, vb), Math.max(va, vb), yL, vestFloor); B.box(ceilM, (va + vb) / 2, topU + 0.03, 0, Math.abs(vb - va), 0.05, hw * 2);
    for (const sd of [1, -1]) { const dx = doors.find(x => Math.sign(x) === e); // wand met deuropening
      const da = dx - 0.68, db = dx + 0.68; for (const [p, q] of [[Math.min(va, vb), da], [db, Math.max(va, vb)]]) if (q > p) { B.box(wallM, (p + q) / 2, (yL + topU) / 2, sd * hw, q - p, topU - yL, 0.05); block(p, q, sd * (hw - 0.02), sd * (hw + 0.2), yL, topU); }
      B.box(wallM, dx, yL + 2.15 + (topU - yL - 2.15) / 2, sd * hw, 1.36, topU - yL - 2.15, 0.05);
      for (const z of [sd * (hw - 0.12)]) for (const xx of [da - 0.06, db + 0.06]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 8), steel); pole.position.set(xx, yL + 1.0, z); g.add(pole); } // haltestangen bij de deur
      B.box(yellow, dx, yL + 0.003, sd * (hw - 0.08), 1.3, 0.006, 0.12); } // gele markering instapdrempel
    // trap naar de tussenverdieping (naar buiten), midden in de breedte
    stair(e * (vest1 - 0.8), e * vest1, yL, yM, -0.55, 0.55, 0); for (const sd of [1, -1]) { B.box(wallLow, e * (vest1 - 0.4), (yL + yM) / 2, sd * 0.85, 0.8, yM - yL, 0.6); block(e * (vest1 - 0.8), e * vest1, sd * 0.57, sd * hw, yL, yM + 0.05); }
    // trap naar het bovendek (naar binnen) langs +z
    stair(e * vest0, e * (vest0 - 2.6), yL, yU, 0.2, hw - 0.05, 1);
    B.box(wallLow, e * (vest0 - 1.3), (yL + yU) / 2 - 0.1, 0.17, 2.6, yU - yL - 0.2, 0.04); block(e * vest0, e * (vest0 - 2.6), 0.13, 0.21, yL, yU - 0.2, 'stairwall');
    // glazen scheiding portaal/benedendek met doorgang aan -z
    const sep = new THREE.Mesh(new THREE.PlaneGeometry(hw - 0.55, topL - yL), glassP); sep.rotation.y = Math.PI / 2; sep.position.set(e * vest0, (yL + topL) / 2, -(hw + 0.55) / 2); g.add(sep); block(e * vest0 - 0.03, e * vest0 + 0.03, -hw, -0.55, yL, topL, 'glass');
    // informatiescherm boven de deur naar het benedendek en pictogrammen
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.13), new THREE.MeshBasicMaterial({ map: sign(first ? '1' : '2', first ? '#c9a400' : '#1f4f8f') })); sg.position.set(e * (vest0 + 0.03), topL - 0.12, -hw / 2); sg.rotation.y = e > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(sg);
    const sg2 = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.13), new THREE.MeshBasicMaterial({ map: sign('▲ ' + (first ? '1' : '2'), '#2a2f36') })); sg2.position.set(e * (vest0 - 0.2), yU + 1.0, hw / 2 + 0.1); sg2.rotation.y = e > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(sg2);
  }
  // benedendek: vloer op deurhoogte; onder de trappen (+z, |x| > vest0-2.6) alleen de -z-zijde
  const lx = vest0 - 2.6; floor(-vest0, vest0, yL, floorM, -hw, hw, 0); ceiling(-vest0, vest0, topL);
  for (const sd of [1, -1]) wall(-vest0, vest0, yL, topL, sd, hw);
  rows(-lx + 0.2, lx - 0.2, yL, -hw, hw); for (const e of [1, -1]) rows(Math.min(e * lx, e * (vest0 - 0.2)), Math.max(e * lx, e * (vest0 - 0.2)), yL, -hw, 0, undefined, [1, 1], true, false); /* 9.2: onder de trap één zitplaats aan het raam → gangpad 0,7 m (was 0,3 m: onbegaanbaar) */
  for (const e of [1, -1]) { block(Math.min(e * lx, e * vest0), Math.max(e * lx, e * vest0), 0.13, hw, yL, topL - 0.05, 'stair-under');
    // 9.3: de ruimte onder de trap blokkeert alleen wie op het benedendek loopt; wie vanuit het portaal de trap opgaat
    // (of al op de trap/het bovendek staat) mag erdoor — anders was het bovendek onbereikbaar
    col[col.length - 1].skip = p => Math.abs(p.x) >= vest0 - 0.3 || p.y > yL + 0.05; }
  // bovendek: wanden hellen naar binnen (dakwelving), trapgaten aan +z
  floor(-lx, lx, yU, floorM, -hw + 0.08, hw - 0.08, 1); for (const e of [1, -1]) floor(Math.min(e * lx, e * vest0), Math.max(e * lx, e * vest0), yU, floorM, -hw + 0.08, 0.1, 1);
  for (const sd of [1, -1]) wall(-vest0, vest0, yU, topU, sd, hw - 0.05, wallM, 0.12);
  B.box(ceilM, 0, topU + 0.03, 0, vest0 * 2, 0.05, hw * 1.2); for (const sd of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(vest0 * 2, 0.04, 0.5), ceilM); p.position.set(0, topU - 0.1, sd * (hw - 0.3)); p.rotation.x = sd * 0.45; g.add(p); B.box(lightM, 0, topU - 0.005, sd * 0.42, vest0 * 2 - 0.4, 0.012, 0.07); }
  rows(-lx + 0.2, lx - 0.2, yU, -hw, hw); for (const e of [1, -1]) rows(Math.min(e * lx, e * (vest0 - 0.2)), Math.max(e * lx, e * (vest0 - 0.2)), yU, -hw, 0, undefined, [1, 1], true, false); /* 9.3: naast het trapgat één zitplaats aan het raam → gangpad 0,84 m tot de balustrade (met de dubbele rij was het 0,37 m: onbereikbaar) */
  for (const e of [1, -1]) { // balustrade rond het trapgat op het bovendek
    B.box(glassP, e * (lx + 1.3), yU + 0.5, 0.15, 2.6, 1.0, 0.02); block(Math.min(e * lx, e * vest0), Math.max(e * lx, e * vest0), 0.1, 0.2, yU, yU + 1.0, 'rail');
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.6, 8), steel); rail.rotation.z = Math.PI / 2; rail.position.set(e * (lx + 1.3), yU + 1.02, 0.15); g.add(rail); }
  // multifunctionele ruimte in de stuurstand (rolstoel/fiets, klapstoelen) en PRM-toilet in het portaal
  if (ctrl) { const xa = -lx + 0.3, xb = -lx + 3.2; B.box(m('m7mfz', { color: 0x2a6fb5, roughness: 0.7 }), (xa + xb) / 2, yL + 0.003, hw - 0.6, xb - xa, 0.006, 0.9);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.16), new THREE.MeshBasicMaterial({ map: sign('♿  🚲', '#2a6fb5') })); s.position.set((xa + xb) / 2, topL - 0.15, hw - 0.04); s.rotation.y = Math.PI; g.add(s);
    for (const x of [xa + 0.4, xa + 1.0]) B.box(shellM, x, yL + 0.5, hw - 0.12, 0.42, 0.06, 0.2); zones.push({ kind: 'multi', x0: xa, x1: xb }); }
  if (carIndex % 2 === 0) { const xa = -vest1 + 0.1, xb = -vest1 + 1.75, zc = -(hw - 0.72); // toilet in het portaal
    B.box(wallM, (xa + xb) / 2, yL + 1.05, -0.15, xb - xa, 2.1, 0.05); B.box(wallM, xb, yL + 1.05, zc, 0.05, 2.1, 1.45);
    block(xa, xb, -0.2, -0.1, yL, yL + 2.1, 'wcwall'); block(xb - 0.03, xb + 0.03, -hw, -0.15, yL, yL + 2.1, 'wcwall');
    B.box(m('m7wc', { color: 0xf5f5f5, roughness: 0.3 }), xa + 0.45, yL + 0.25, zc - 0.2, 0.45, 0.42, 0.4);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.0, 0.05), m('m7wcdoor', { color: 0xb8bfc6, roughness: 0.4, metalness: 0.3 })); door.position.set((xa + xb) / 2 + 0.2, yL + 1.0, -0.15); g.add(door);
    inter.push({ kind: 'toilet', x: (xa + xb) / 2 + 0.2, z: -0.3, y: yL, door, side: -1, open: false, col: { x0: xa + 0.1, x1: xb - 0.1, z0: -0.2, z1: -0.1, y0: yL, y1: yL + 2.1, tag: 'wcdoor' } }); zones.push({ kind: 'toilet', x0: xa, x1: xb, side: -1 }); }
  zones.push({ kind: first ? 'first' : 'second', x0: x0, x1: x1 });
  // eindwanden met tussendeur (doorloop naar het volgende rijtuig op de tussenverdieping)
  for (const [x, e] of [[x0 - 0.1, -1], [x1 + 0.1, 1]]) { if (isLead && e > 0) { B.box(wallM, x, (yM + topM) / 2, 0, 0.08, topM - yM, hw * 2); block(x - 0.05, x + 0.05, -hw, hw, yM, topM, 'cab'); continue; }
    for (const sd of [1, -1]) { B.box(wallM, x, (yM + topM) / 2, sd * (hw + 0.45) / 2, 0.08, topM - yM, hw - 0.45); block(x - 0.05, x + 0.05, sd * 0.45, sd * hw, yM, topM); }
    const dm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 0.9), m('m7edoor', { color: 0x9fb6c6, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.3 })); dm.position.set(x, yM + 1.0, 0); g.add(dm); endDoors.push({ m: dm, x, e, open: 0, y: yM }); }
  // ---------- 9.6 details: bagagerekken, afvalbakjes, stopcontacten, kapstokken, plinten, plafondnaden ----------
  const rackM = m('m7rack2', { color: 0xaab2ba, roughness: 0.3, metalness: 0.75 }), rackGl = m('m7rackGl', { color: 0xc8d4dc, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 });
  const binM = m('m7bin', { color: 0x30343a, roughness: 0.55, metalness: 0.3 }), plugM = m('m7plug', { color: 0x15171a, roughness: 0.4 }), seamM = m('m7seam', { color: 0xc4c8cc, roughness: 0.6 });
  const details = (xa, xb, yF, yTop, hz, yr) => { if (xb - xa < 1) return;
    for (const sd of [1, -1]) {
      if (yr) { B.box(rackGl, (xa + xb) / 2, yr, sd * (hz - 0.2), xb - xa - 0.3, 0.02, 0.32); B.box(rackM, (xa + xb) / 2, yr + 0.012, sd * (hz - 0.36), xb - xa - 0.3, 0.035, 0.03); for (let x = xa + 0.4; x < xb - 0.2; x += 1.4) B.box(rackM, x, yr + 0.08, sd * (hz - 0.1), 0.03, 0.18, 0.18); }
      for (const w of wins) { if (w.x1 < xa || w.x0 > xb || w.y0 < yF || w.y0 > yTop) continue; const cx = (w.x0 + w.x1) / 2;
        B.box(binM, cx, w.y0 - 0.2, sd * (hz - 0.06), 0.24, 0.16, 0.07); B.box(plugM, cx + 0.32, w.y0 - 0.3, sd * (hz - 0.035), 0.07, 0.07, 0.02); B.box(steel, Math.min(xb - 0.1, w.x1 + 0.12), w.y1 - 0.06, sd * (hz - 0.05), 0.02, 0.08, 0.05); }
      B.box(wallLow, (xa + xb) / 2, yF + 0.05, sd * (hz - 0.03), xb - xa, 0.1, 0.02); }
    for (let x = xa + 1.2; x < xb - 0.2; x += 1.2) B.box(seamM, x, yTop - 0.004, 0, 0.02, 0.01, hz * 1.5); };
  details(-vest0, vest0, yL, topL, hw, topL - 0.17); details(-lx, lx, yU, topU, hw - 0.2, null); /* bovendek: geen rek (bagage onder/tussen de zetels) */
  for (const [, a, b] of ends) details(Math.min(a, b), Math.max(a, b), yM, topM, hw, null);
  // ---------- stoelen als InstancedMesh ----------
  if (kitReady()) addKitSeats(g, seatTf.map(s => ({ ...s, kind: first ? 'first' : 'reg', color: first ? 0x8a92a2 : 0x5292f4 }))); // 10.0: Blender-stoelen (M7: blauw 2e, grijs 1e klasse)
  else { const P = seatParts(); const parts = [[P.cushion, fab], [P.back, fab], [P.shell, shellM], [P.head, headM], [P.handle, steel], [P.leg, dark], [P.arm, dark]]; const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
  for (const [geo, mat] of parts) { const im = new THREE.InstancedMesh(geo, mat, seatTf.length); seatTf.forEach((s, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.f > 0 ? 0 : Math.PI); mt.compose(new THREE.Vector3(s.x, s.y, s.z), q, sc); im.setMatrixAt(i, mt); }); im.receiveShadow = true; g.add(im); } }
  // informatieschermen (zelfde API als het standaardinterieur)
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 128; const st = new THREE.CanvasTexture(cv); st.colorSpace = THREE.SRGBColorSpace; const scrM = new THREE.MeshBasicMaterial({ map: st, toneMapped: false });
  for (const [x, y, ry] of [[-lx + 0.05, topL - 0.2, Math.PI / 2], [lx - 0.05, topL - 0.2, -Math.PI / 2], [-lx + 0.05, topU - 0.25, Math.PI / 2], [lx - 0.05, topU - 0.25, -Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.2), scrM); p.position.set(x, y, -0.4); p.rotation.y = ry; g.add(p); }
  B.build(g, { cast: false, receive: true }); applyInteriorUV(g); g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const decks = [{ y: yL, top: topL, lo: true }, { y: yU, top: topU, lo: false }, { y: yM, top: topM, lo: false, mid: true }];
  { const AH = 0.27; for (const c of col) if (c.tag === 'seat' && c.z1 > -AH && c.z0 < AH) { if ((c.z0 + c.z1) / 2 > 0) c.z0 = Math.max(c.z0, AH); else c.z1 = Math.min(c.z1, -AH); } } // 9.2: botsing armleuning gangpadzijde iets in (zoals interior.js) → gangpad 0,54 m begaanbaar
  return { group: g, col, floors, seats, inter, zones, endDoors, screen: { cv, ctx: cv.getContext('2d'), tex: st }, x0, x1, hw, fy: yL, ceil: topU, decks, isLead, cabX, type: 'm7', m7: true };
}

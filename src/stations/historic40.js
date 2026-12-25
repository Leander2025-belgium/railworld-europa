// 9.3 Stations 4.0 – historische stationsgebouwen (Gent-Sint-Pieters, Antwerpen-Centraal): nieuwe, gedetailleerde modellen
// in plaats van de blokgebouwen van 7.0. Geloofwaardige reconstructies op basis van publiek bekende hoofdkenmerken; geen
// bouwtekeningen (zie LIMITATIONS). Eén parametrische bouwer, maar elk station krijgt zijn eigen samenstelling:
//  - Gent-Sint-Pieters (1912): baksteen met natuursteen, middenhal met groot rondboogvenster, hoge middentoren met
//    uurwerk en klokkenverdieping, lagere hoektorens met spitsen, leien schilddaken met dakkapellen.
//  - Antwerpen-Centraal (1905): natuursteen (licht en donker), middenpaviljoen met grote koepel en lantaarn, hoektorens
//    met koepeltjes, rijk geornamenteerde gevel met rondboogvensters, pilasters en balustrades.
// Ligging, perronvloer (kopstation) en looproute-knopen komen uit building() van 7.0 (op een weggegooide batch), zodat de
// bestaande looproutes exact blijven gelden.
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { colorMat } from '../rendering/materials.js';
import { canvasTexture } from '../rendering/textures.js';
import { interiorMats, clockMat, nameSign, nightMat } from './oostende40.js';
import { building, mansard } from './landmarks7.js';

const archGeo = (w, h, d, seg = 10) => { const s = new THREE.Shape(); const r = w / 2, hs = Math.max(0.01, h - r); s.moveTo(-r, 0); s.lineTo(-r, hs); s.absarc(0, hs, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: seg }); };

let HG = null; const HALLGLASS = () => HG || (HG = new THREE.MeshStandardMaterial({ color: 0xbfd6e0, roughness: 0.05, metalness: 0.15, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
export function buildHistoric40(B, sv, o) {
  const st = sv.st; const a0 = building(new Batch(), sv, o.anchor); // alleen anker, vloer en knopen
  const side = a0.side, cx = a0.cx, cz = a0.cz, s = sv.side || 1; const out = side ? [side, 0] : [0, s], al = side ? [0, 1] : [1, 0];
  const len = o.anchor.len, dep = o.anchor.dep, gy = -0.7;
  const P = (a, d) => [cx + al[0] * a + out[0] * d, cz + al[1] * a + out[1] * d];
  const bx = (m, a, d, y, la, dd, h) => { const [x, z] = P(a, d); if (al[0]) B.box(m, x, y, z, la, h, dd); else B.box(m, x, y, z, dd, h, la); };
  // 10.0: met betreedbare hal (hall100) worden sokkel en banden randen i.p.v. volle platen (anders hangen ze in de hal)
  const slab = (m, a, d, y, la, dd, h) => { if (!o.realHall) return bx(m, a, d, y, la, dd, h); const t = 0.7; for (const e of [1, -1]) { bx(m, a, d + e * (dd / 2 - t / 2), y, la, t, h); bx(m, a + e * (la / 2 - t / 2), d, y, t, dd, h); } };
  // 10.0: schil i.p.v. volle doos (betreedbare hal): gevels volle hoogte; kopse kant naar de hal (innerA) of beide kopsen (innerA null) pas boven het halplafond
  const shell = (m, am, L, D, Hs, innerA) => { const t = 0.5, ceil = o.realHallCeil ?? 7.6;
    for (const e of [1, -1]) bx(m, am, e * (D / 2 - t / 2), gy + Hs / 2, L, t, Hs);
    for (const end of [am - L / 2 + t / 2, am + L / 2 - t / 2]) { const inner = innerA === null || Math.abs(end - (innerA ?? 1e9)) < t;
      if (inner) bx(m, end, 0, gy + ceil + (Hs - ceil) / 2, t, D - 2 * t, Hs - ceil); else bx(m, end, 0, gy + Hs / 2, t, D - 2 * t, Hs); } };
  // geometrie in gevelstelsel (x = langs de gevel, z = naar buiten) → wereld
  const place = (g, a, d, y = 0) => { const yaw = Math.atan2(out[0], out[1]); g.rotateY(yaw); const [x, z] = P(a, d); g.translate(x, y, z); return g; };
  const wallM = o.brick ? colorMat(0x9c4f36, 0.9) : colorMat(o.wall ?? 0xd8ccb2, 0.85), stone = colorMat(o.stone ?? 0xe4dccb, 0.7), dark = colorMat(o.darkStone ?? 0x6e6a64, 0.8),
    roofM = colorMat(o.roofC ?? 0x3e4650, 0.6, 0.2), copper = colorMat(0x5f9c86, 0.5, 0.5), frame = colorMat(0x2d2a26, 0.6, 0.3), gold = colorMat(0xc9a24a, 0.35, 0.8);
  const IM = interiorMats(), hall = hallMat(o.hallTint);
  const H = o.h ?? 13, cw = o.centre.w, cH = o.centre.h;
  // ---- vleugels ----
  slab(dark, 0, 0, gy + 0.6, len + 0.8, dep + 0.8, 1.2); // sokkel
  for (const e of [1, -1]) { const w0 = e * (cw / 2), w1 = e * (len / 2), am = (w0 + w1) / 2, L = Math.abs(w1 - w0);
    if (o.realHall) shell(wallM, am, L, dep, H, e * (cw / 2)); else bx(wallM, am, 0, gy + H / 2, L, dep, H);
    for (const [y, t] of [[1.2, 0.3], [H * 0.47, 0.4], [H - 0.4, 0.8]]) slab(stone, am, 0, gy + y, L + 0.35, dep + 0.35, t);
    bx(stone, am, 0, gy + H + 0.1, L + 0.6, dep + 0.6, 0.25); B.add(roofM, place(mansard(0, gy + H, 0, L, dep, o.roofH ?? 6, 0.55), am, 0));
    // dakkapellen
    for (let a = Math.min(w0, w1) + 3; a <= Math.max(w0, w1) - 3; a += 5.2) for (const dsg of [1, -1]) { const d = dsg * (dep / 2 - 0.6);
      bx(stone, a, d, gy + H + 1.6, 1.6, 1.0, 2.0); bx(IM[1], a, d + dsg * 0.52, gy + H + 1.5, 1.0, 0.04, 1.3);
      const tg = new THREE.ConeGeometry(1.15, 1.0, 4); tg.rotateY(Math.PI / 4); place(tg, a, d, gy + H + 3.1); B.add(roofM, tg); }
    // hoekblokken (natuursteen) en pilasters, rondboogvensters (beneden) en rechte vensters (boven) met interieur
    for (const dsg of [1, -1]) { const dF = dsg * (dep / 2);
      for (const a of [w1 - e * 0.6]) bx(stone, a, dF, gy + H / 2, 1.2, 0.5, H);
      let k = 0; for (let a = Math.min(w0, w1) + 2.6; a <= Math.max(w0, w1) - 2.6; a += 4.2, k++) {
        bx(stone, a + 2.1, dF + dsg * 0.15, gy + H / 2, 0.55, 0.3, H - 1);
        const ar = archGeo(2.5, 4.0, 0.2); if (dsg < 0) ar.rotateY(Math.PI); B.add(stone, place(ar, a, dF - dsg * 0.15, gy + 1.4)); // omlijsting
        const ag = archGeo(2.0, 3.6, 0.06); if (dsg < 0) ag.rotateY(Math.PI); B.add(IM[k % 3], place(ag, a, dF + dsg * 0.07, gy + 1.6)); // venster met interieur
        bx(IM[(k + 1) % 3], a, dF + dsg * 0.04, gy + H * 0.47 + 2.2, 1.8, 0.04, 2.6); bx(frame, a, dF + dsg * 0.08, gy + H * 0.47 + 2.2, 0.08, 0.06, 2.6);
        bx(stone, a, dF + dsg * 0.18, gy + H * 0.47 + 0.75, 2.3, 0.35, 0.14); bx(stone, a, dF + dsg * 0.12, gy + H * 0.47 + 3.7, 2.3, 0.25, 0.3);
        if (o.balcony && k % 2 === 0) { bx(stone, a, dF + dsg * 0.6, gy + H * 0.47 + 0.85, 2.4, 1.0, 0.18); for (let i = -1; i <= 1; i += 0.25) { const [x, z] = P(a + i, dF + dsg * 1.0); B.cyl(stone, x, gy + H * 0.47 + 1.35, z, 0.06, 0.06, 0.8, 6); } bx(stone, a, dF + dsg * 1.0, gy + H * 0.47 + 1.8, 2.4, 0.15, 0.12); } } }
  }
  // ---- middenhal / middenpaviljoen ----
  const cd = dep + 4; if (o.realHall) shell(wallM, 0, cw, cd, cH, null); else bx(wallM, 0, 0, gy + cH / 2, cw, cd, cH); bx(stone, 0, 0, gy + cH - 0.4, cw + 0.6, cd + 0.6, 0.8); slab(dark, 0, 0, gy + 0.6, cw + 0.8, cd + 0.8, 1.2);
  for (const e of [1, -1]) bx(stone, e * (cw / 2 - 0.7), 0, gy + cH / 2, 1.4, cd + 0.4, cH); // hoekpilasters
  for (const dsg of [1, -1]) { const dF = dsg * (cd / 2);
    // groot rondboogvenster met hal erachter, omlijsting, stijlen
    const W = cw * 0.62, Hh = cH * 0.78; const og = archGeo(W + 1.4, Hh + 0.7, 0.32, 24); if (dsg < 0) og.rotateY(Math.PI); B.add(stone, place(og, 0, dF - dsg * 0.3, gy + 1.0));
    const hg = archGeo(W, Hh, 0.05, 24); if (dsg < 0) hg.rotateY(Math.PI); B.add(o.realHall ? HALLGLASS() : hall, place(hg, 0, dF + dsg * 0.05, gy + 1.2)); /* 10.0: echte hal → doorzichtig boogvenster */
    for (let i = 1; i < 6; i++) bx(frame, -W / 2 + i * W / 6, dF + dsg * 0.14, gy + 1.2 + (Hh - W / 2) / 2, 0.12, 0.12, Hh - W / 2);
    bx(frame, 0, dF + dsg * 0.14, gy + 1.2 + (Hh - W / 2), W, 0.12, 0.14); bx(frame, 0, dF + dsg * 0.14, gy + 1.2 + (Hh - W / 2) * 0.5, W, 0.12, 0.1);
    // naambord boven de ingang (alleen de plaatsnaam)
    { const [x, z] = P(0, dF + dsg * 0.35); const g = new THREE.PlaneGeometry(Math.min(cw * 0.8, 18), 1.6); g.rotateY(Math.atan2(out[0] * dsg, out[1] * dsg)); g.translate(x, gy + cH - 1.6, z); if (dsg > 0) B.add(nameSign(o.sign, '#2b2620', '#f1e6c8'), g); else g.dispose(); }
    // beelden/vazen op de balustrade
    for (const a of [-cw / 2 + 1, cw / 2 - 1]) { const [x, z] = P(a, dF); B.cyl(stone, x, gy + cH + 0.9, z, 0.35, 0.5, 1.8, 10); }
    for (let a = -cw / 2 + 1.5; a <= cw / 2 - 1.5; a += 0.6) { const [x, z] = P(a, dF); B.cyl(stone, x, gy + cH + 0.45, z, 0.1, 0.13, 0.8, 6); }
  }
  bx(stone, 0, 0, gy + cH + 0.95, cw + 0.4, cd + 0.4, 0.2);
  if (o.dome) { const D = o.dome; const dg = new THREE.SphereGeometry(D.r, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2); dg.scale(1, D.rise ?? 1.25, 1); const [x, z] = P(0, 0);
    B.cyl(stone, x, gy + cH + 2.2, z, D.r + 0.6, D.r + 0.8, 4.4, 32); for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; B.box(IM[i % 3], x + Math.cos(t) * (D.r + 0.82), gy + cH + 2.2, z + Math.sin(t) * (D.r + 0.82), 0.04 + Math.abs(Math.sin(t)) * 1.1, 2.2, 0.04 + Math.abs(Math.cos(t)) * 1.1); }
    dg.translate(x, gy + cH + 4.4, z); B.add(copper, dg);
    for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; B.beam(gold, [x + Math.cos(t) * D.r, gy + cH + 4.4, z + Math.sin(t) * D.r], [x + Math.cos(t) * 1.2, gy + cH + 4.4 + D.r * (D.rise ?? 1.25) - 0.2, z + Math.sin(t) * 1.2], 0.18); }
    const top = gy + cH + 4.4 + D.r * (D.rise ?? 1.25); B.cyl(stone, x, top + 1.2, z, 1.6, 1.8, 2.4, 16); for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; B.cyl(stone, x + Math.cos(t) * 1.7, top + 1.2, z + Math.sin(t) * 1.7, 0.12, 0.12, 2.4, 6); }
    const lg = new THREE.SphereGeometry(1.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); lg.translate(x, top + 2.4, z); B.add(copper, lg); B.cyl(gold, x, top + 4.6, z, 0.05, 0.25, 2.2, 8); }
  // ---- torens ----
  for (const t of o.towers || []) { const a = t.at * len / 2, tw = t.w, th = t.h, d0 = t.d ?? 0;
    bx(t.stoneBody ? stone : wallM, a, d0, gy + th / 2, tw, tw, th); bx(stone, a, d0, gy + th - 0.3, tw + 0.6, tw + 0.6, 0.6); bx(dark, a, d0, gy + 0.6, tw + 0.6, tw + 0.6, 1.2);
    for (const e of [1, -1]) for (const f of [1, -1]) bx(stone, a + e * (tw / 2 - 0.3), d0 + f * (tw / 2 - 0.3), gy + th / 2, 0.7, 0.7, th);
    // vensters per verdieping, klokkenverdieping met galmgaten, uurwerk op vier zijden
    for (let y = 3; y < th - 6; y += 4.2) for (const dsg of [1, -1]) bx(IM[(Math.round(y) + (dsg > 0 ? 0 : 1)) % 3], a, d0 + dsg * (tw / 2 + 0.03), gy + y + 1.2, tw * 0.3, 0.04, 2.0);
    if (t.clock) { for (const [ea, ed] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const [x, z] = P(a + ea * (tw / 2 + 0.06), d0 + ed * (tw / 2 + 0.06)); const cg = new THREE.CircleGeometry(tw * 0.32, 32);
        const nx = al[0] * ea + out[0] * ed, nz = al[1] * ea + out[1] * ed; cg.rotateY(Math.atan2(nx, nz)); cg.translate(x, gy + th - 3.2, z); B.add(clockMat(), cg); }
      for (const dsg of [1, -1]) for (const e of [-1, 1]) { const ag = archGeo(tw * 0.22, 2.6, 0.05); if (dsg < 0) ag.rotateY(Math.PI); B.add(frame, place(ag, a + e * tw * 0.18, d0 + dsg * (tw / 2 + 0.04), gy + th - 7.6)); } }
    if (t.spire) { const sg = new THREE.ConeGeometry(tw * 0.68, t.spire, 4); sg.rotateY(Math.PI / 4); const [x, z] = P(a, d0); sg.translate(x, gy + th + t.spire / 2, z); B.add(t.copperSpire ? copper : roofM, sg); B.cyl(gold, x, gy + th + t.spire + 0.8, z, 0.05, 0.12, 1.6, 6); }
    if (t.cupola) { const [x, z] = P(a, d0); const cg = new THREE.SphereGeometry(tw * 0.45, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); cg.scale(1, 1.4, 1); cg.translate(x, gy + th, z); B.add(copper, cg); B.cyl(gold, x, gy + th + tw * 0.63 + 0.8, z, 0.05, 0.15, 1.6, 6); }
  }
  // ---- plein: lantaarns, banken, bomen ----
  const dk = colorMat(0x26292c, 0.6, 0.4), green = colorMat(0x406b36, 0.9), trunk = colorMat(0x5a4532, 0.9), lamp = lampMat();
  for (let a = -len / 2 + 8; a <= len / 2 - 8; a += 16) { const [x, z] = P(a, dep / 2 + 10); B.cyl(dk, x, gy + 2.4, z, 0.08, 0.12, 4.8, 8); B.box(lamp, x, gy + 5.0, z, 0.5, 0.6, 0.5); B.box(dk, x, gy + 5.4, z, 0.7, 0.12, 0.7); }
  for (const a of [-len * 0.35, -len * 0.2, len * 0.2, len * 0.35]) { const [x, z] = P(a, dep / 2 + 18); B.cyl(trunk, x, gy + 1.8, z, 0.18, 0.25, 3.6, 8); const cr = new THREE.IcosahedronGeometry(2.6, 1); cr.scale(1, 1.1, 1); cr.translate(x, gy + 5.4, z); B.add(green, cr); }
  return a0;
}
let HALLS = new Map(), LAMP = null;
const lampMat = () => LAMP || (LAMP = nightMat(new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffe2a8, emissiveIntensity: 0.05 }), 0.05, 2.0));
function hallMat(tint = '#d9c9a6') { if (HALLS.has(tint)) return HALLS.get(tint);
  const tex = canvasTexture(256, 256, (g, w, h) => { // hal achter het grote boogvenster: gewelf, kroonluchters, vertrekbord, loketten
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a3128'); gr.addColorStop(0.25, tint); gr.addColorStop(0.72, tint); gr.addColorStop(0.74, '#6a5846'); gr.addColorStop(1, '#2e261f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,70,50,.6)'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(128, 250, 60 + i * 26, Math.PI, 0); g.stroke(); }
    g.fillStyle = 'rgba(255,238,190,.95)'; for (const x of [60, 128, 196]) { g.beginPath(); g.arc(x, 90, 9, 0, 7); g.fill(); }
    g.fillStyle = '#1b2f45'; g.fillRect(84, 130, 88, 30); g.fillStyle = '#ffd35a'; for (let r = 0; r < 4; r++) g.fillRect(90, 135 + r * 6, 60 + (r % 2) * 16, 3);
    g.fillStyle = '#4a3624'; for (let i = 0; i < 6; i++) g.fillRect(12 + i * 40, 196, 30, 12); });
  const m = nightMat(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.85 }), 0.06, 1.3); HALLS.set(tint, m); return m; }

// ---- Brussel-Zuid (modern): lang, vlak kantoor-/stationsblok met rastergevel, beglaasde inkomhal, luifel, tweetalig naambord ----
// Reconstructie op basis van publiek bekende hoofdkenmerken (naoorlogs stationsgebouw met kantoorverdiepingen boven de hal,
// lange rastergevel, vlak dak met technische opbouw). Geen bouwtekeningen.
export function buildModern40(B, sv, o) {
  const a0 = building(new Batch(), sv, o.anchor); const side = a0.side, cx = a0.cx, cz = a0.cz, s = sv.side || 1; const out = side ? [side, 0] : [0, s], al = side ? [0, 1] : [1, 0];
  const len = o.anchor.len, dep = o.anchor.dep, H = o.h ?? 22, gy = -0.7;
  const P = (a, d) => [cx + al[0] * a + out[0] * d, cz + al[1] * a + out[1] * d];
  const bx = (m, a, d, y, la, dd, h) => { const [x, z] = P(a, d); if (al[0]) B.box(m, x, y, z, la, h, dd); else B.box(m, x, y, z, dd, h, la); };
  const conc = colorMat(o.wall ?? 0xbdbab2, 0.8), band = colorMat(0x8d8f90, 0.7, 0.2), frame = colorMat(0x2a2e33, 0.5, 0.5), roofM = colorMat(0x5d6165, 0.9), steel = colorMat(0x9aa1a6, 0.45, 0.7);
  const IM = interiorMats(), hall = hallMat('#cfcac0'), glaze = colorMat(0x6f8796, 0.15, 0.5);
  const hallW = o.hallW ?? 46, hallH = 8.5;
  bx(conc, 0, 0, gy + hallH + (H - hallH) / 2, len, dep, H - hallH); // kantoorverdiepingen boven de hal
  for (const e of [1, -1]) bx(conc, e * (hallW / 2 + (len / 2 - hallW / 2) / 2), 0, gy + hallH / 2, len / 2 - hallW / 2, dep, hallH); // gesloten plint naast de hal
  bx(roofM, 0, 0, gy + H + 0.15, len - 1, dep - 1, 0.3); bx(band, 0, 0, gy + H + 0.5, len + 0.4, dep + 0.4, 0.6); bx(band, 0, 0, gy + hallH + 0.2, len + 0.6, dep + 0.6, 0.5);
  bx(colorMat(0x777c80, 0.7), -len * 0.2, 0, gy + H + 2, len * 0.25, dep * 0.4, 3); bx(colorMat(0x777c80, 0.7), len * 0.25, 0, gy + H + 1.6, len * 0.15, dep * 0.35, 2.2);
  // rastergevel: verdiepingen à 3,4 m, traveeën à 3,0 m, venster met interieur, lisenen en borstweringen
  for (const dsg of [1, -1]) { const dF = dsg * (dep / 2); let k = 0;
    for (let y = hallH + 0.9; y + 2 < H; y += 3.4) for (let a = -len / 2 + 2; a <= len / 2 - 2; a += 3.0, k++) { bx(IM[(k * 7 + Math.round(y)) % 3], a, dF + dsg * 0.04, gy + y + 1.0, 2.3, 0.04, 1.9); }
    for (let a = -len / 2 + 0.5; a <= len / 2; a += 3.0) bx(band, a, dF + dsg * 0.2, gy + hallH + (H - hallH) / 2, 0.35, 0.4, H - hallH - 0.6);
    for (let y = hallH + 0.9; y + 2 < H; y += 3.4) bx(band, 0, dF + dsg * 0.12, gy + y - 0.2, len, 0.25, 0.5);
    // beglaasde inkomhal met hal erachter, stijlen en luifel
    if (!o.realHall) bx(hall, 0, dF - dsg * 0.6, gy + hallH / 2, hallW - 1, 0.05, hallH - 0.6); /* 10.0: met betreedbare hal (hall100) geen geschilderde achterwand */ bx(o.realHall ? HALLGLASS() : glaze, 0, dF, gy + hallH / 2, hallW, 0.04, hallH - 0.4);
    for (let a = -hallW / 2; a <= hallW / 2 + 1e-6; a += hallW / 12) bx(frame, a, dF + dsg * 0.06, gy + hallH / 2, 0.14, 0.14, hallH - 0.4);
    bx(frame, 0, dF + dsg * 0.06, gy + 3.0, hallW, 0.14, 0.12);
    bx(colorMat(0xe1e2e2, 0.6), 0, dF + dsg * 3.5, gy + 4.6, hallW + 12, 7, 0.4); bx(steel, 0, dF + dsg * 7, gy + 4.45, hallW + 12.2, 0.12, 0.6);
    for (const a of [-hallW / 2 - 4, -hallW / 6, hallW / 6, hallW / 2 + 4]) { const [x, z] = P(a, dF + dsg * 6.4); B.cyl(steel, x, gy + 2.3, z, 0.15, 0.15, 4.6, 10); }
    // tweetalig naambord (alleen plaatsnamen) en uurwerk
    { const [x, z] = P(0, dF + dsg * 0.3); const g = new THREE.PlaneGeometry(26, 2.0); g.rotateY(Math.atan2(out[0] * dsg, out[1] * dsg)); g.translate(x, gy + hallH + 1.6, z); B.add(nameSign(o.sign, '#20262c', '#ffffff', 'bold 30px Helvetica, Arial, sans-serif'), g); }
    { const [x, z] = P(hallW / 2 + 6, dF + dsg * 0.3); const cg = new THREE.CircleGeometry(1.4, 32); cg.rotateY(Math.atan2(out[0] * dsg, out[1] * dsg)); cg.translate(x, gy + hallH + 1.6, z); B.add(clockMat(), cg); }
  }
  // kopgevels: blinde betonwand met verticale lichtstrook
  for (const e of [1, -1]) bx(IM[2], e * (len / 2 + 0.05), 0, gy + H / 2, 0.04, 2.2, H - 3);
  const dk = colorMat(0x26292c, 0.6, 0.4), lamp = lampMat();
  for (let a = -len / 2 + 10; a <= len / 2 - 10; a += 20) { const [x, z] = P(a, dep / 2 + 14); B.cyl(dk, x, gy + 3, z, 0.08, 0.12, 6, 8); B.box(lamp, x, gy + 6.1, z, 1.0, 0.18, 0.35); }
  return a0;
}

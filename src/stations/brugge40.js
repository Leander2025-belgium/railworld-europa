// 9.3 Stations 4.0 – Brugge: nieuw stationsgebouw (vervangt het eenvoudige blokgebouw van 7.0; de rode perronkap blijft).
// Geloofwaardige reconstructie op basis van publiek bekende hoofdkenmerken van het station (langgerekt, laag modernistisch
// gebouw langs de sporen met een hogere, sterk beglaasde middenhal, vleugels met lange raamregisters, een vlakke luifel
// boven de ingang aan het Stationsplein en zeer veel fietsenstallingen). Geen bouwtekeningen: maten en materialen zijn een
// orde-van-grootte-benadering (zie LIMITATIONS). Geen logo's of merktekens; alleen de plaatsnaam.
// Plaatsing en looproute-knopen (entrance/plaza) zijn identiek aan het 7.0-gebouw, zodat de bestaande looproutes gelden.
import * as THREE from 'three';
import { mat, colorMat } from '../rendering/materials.js';
import { canvasTexture } from '../rendering/textures.js';
import { interiorMats, clockMat, nameSign, nightMat } from './oostende40.js';

let HALLB = null;
function hallMat() { // middenhal van binnen: loketten, vertrekborden, trap naar de perrontunnel, hanglampen
  if (HALLB) return HALLB;
  const t = canvasTexture(256, 160, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2c2f33'); gr.addColorStop(0.15, '#d8d4ca'); gr.addColorStop(0.68, '#cfc9bb'); gr.addColorStop(0.7, '#5d5a55'); gr.addColorStop(1, '#3a3835'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,244,214,.95)'; for (let i = 0; i < 6; i++) { g.fillRect(14 + i * 42, 14, 20, 4); }
    g.fillStyle = '#16283b'; g.fillRect(70, 34, 116, 34); g.fillStyle = '#ffd35a'; for (let r = 0; r < 5; r++) g.fillRect(76, 38 + r * 6, 70 + (r % 2) * 30, 3);
    g.fillStyle = '#e9e5da'; for (let i = 0; i < 5; i++) g.fillRect(8 + i * 22, 80, 16, 22); g.fillStyle = '#2b5e8e'; g.fillRect(4, 72, 112, 6);
    g.fillStyle = '#4a4744'; g.beginPath(); g.moveTo(150, 112); g.lineTo(240, 112); g.lineTo(220, 96); g.lineTo(170, 96); g.fill();
    g.fillStyle = '#6d6a64'; for (let i = 0; i < 9; i++) g.fillRect(130 + i * 13, 98 + (i % 3) * 3, 5, 16);
  });
  return HALLB = nightMat(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.85 }), 0.06, 1.3);
}

let LAMPS = null; const lampMats = () => LAMPS || (LAMPS = [nightMat(new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff1cc, emissiveIntensity: 0.1 }), 0.1, 1.6), nightMat(new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffe9b8, emissiveIntensity: 0.05 }), 0.05, 2.2)]);
let GLZ = null;
// B = Batch van het station; anker volgens building() uit landmarks7 (doorgangsstation: gebouw naast de sporen)
export function buildBrugge40(B, sv, { z0, z1, gy = -0.7, len = 110, dep = 18, realHall = false }) {
  const s = sv.side || 1, cz = s > 0 ? z1 + 8 + dep / 2 : z0 - 8 - dep / 2, cx = 0, out = [0, s], al = [1, 0];
  const P = (a, d) => [cx + al[0] * a + out[0] * d, cz + al[1] * a + out[1] * d];
  const bx = (m, a, d, y, la, dd, h) => { const [x, z] = P(a, d); B.box(m, x, y, z, la, h, dd); };
  const brick = colorMat(0xc8ad80, 0.88), stone = colorMat(0xe3ddd0, 0.7), plinth = colorMat(0x4a4d50, 0.8), frame = colorMat(0x2c3034, 0.5, 0.4),
    coping = colorMat(0xb9b6ad, 0.6), roofM = colorMat(0x5b5f63, 0.9), steel = colorMat(0x9aa1a6, 0.45, 0.7), glaze = GLZ || (GLZ = nightMat(new THREE.MeshStandardMaterial({ color: 0x8fa9b8, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.35, emissive: 0xffe6b0, emissiveIntensity: 0 }), 0, 0.2));
  const IM = interiorMats(), hall = hallMat(); const lampM = lampMats();
  const wing = 15, H = 9.6, HH = 16.5, hd = dep + 4; // vleugels vanaf |a| = 15; middenhal 30 m breed, 16,5 m hoog, steekt 2 m uit
  // sokkel, vleugels, banden en dakrand
  // 10.0 realHall: betreedbare hal → schillen i.p.v. volle dozen (sokkel/banden als randstroken, vleugels als gevels)
  const ring = (m, a, d, y, la, dd, h, t = 0.7) => { if (!realHall) return bx(m, a, d, y, la, dd, h); for (const e of [1, -1]) { bx(m, a, e * (dd / 2 - t / 2), y, la, t, h); bx(m, a + e * (la / 2 - t / 2), d, y, t, dd - 2 * t, h); } };
  ring(plinth, 0, 0, gy + 0.4, len + 0.6, dep + 0.6, 0.8);
  for (const e of [1, -1]) { const a0 = e * wing, a1 = e * len / 2, am = (a0 + a1) / 2, L = Math.abs(a1 - a0);
    if (realHall) { for (const dd of [1, -1]) bx(brick, am, dd * (dep / 2 - 0.13), gy + 0.8 + (H - 0.8) / 2, L, 0.26, H - 0.8); bx(brick, a1 - e * 0.1, 0, gy + 0.8 + (H - 0.8) / 2, 0.2, dep - 0.5, H - 0.8); }
    else bx(brick, am, 0, gy + 0.8 + (H - 0.8) / 2, L, dep, H - 0.8);
    for (const [y, t] of [[1.0, 0.25], [4.7, 0.35], [H - 0.2, 0.5]]) ring(stone, am, 0, gy + y, L + 0.3, dep + 0.3, t, 0.65);
    bx(coping, am, 0, gy + H + 0.35, L + 0.5, dep + 0.5, 0.25); bx(roofM, am, 0, gy + H + 0.1, L - 0.8, dep - 0.8, 0.2);
    // technische opbouw en dakrand
    bx(colorMat(0x7d8287, 0.7), am, -dep * 0.15, gy + H + 1.1, L * 0.35, dep * 0.3, 1.6);
    // raamregisters aan straat- en spoorzijde: verlichte interieurs, kozijnen, middenstijl, dorpels
    for (const dsg of [1, -1]) { const d = dsg * (dep / 2 + 0.06); let k = 0;
      for (let a = Math.min(a0, a1) + 2.4; a <= Math.max(a0, a1) - 2.4; a += 3.6, k++) {
        for (const [y, hgt] of [[1.4, 2.7], [5.4, 2.2]]) { const yc = gy + y + hgt / 2;
          bx(IM[(k + (y > 3 ? 1 : 0)) % 3], a, d, yc, 2.6, 0.04, hgt);
          bx(frame, a, dsg * (dep / 2 + 0.1), yc, 0.08, 0.08, hgt); bx(frame, a, dsg * (dep / 2 + 0.1), yc + hgt / 2, 2.7, 0.1, 0.08); bx(frame, a - 1.33, dsg * (dep / 2 + 0.1), yc, 0.06, 0.1, hgt); bx(frame, a + 1.33, dsg * (dep / 2 + 0.1), yc, 0.06, 0.1, hgt);
          bx(stone, a, dsg * (dep / 2 + 0.2), gy + y - 0.06, 2.9, 0.35, 0.12); } }
      // lisenen tussen de raamregisters
      for (let a = Math.min(a0, a1) + 0.6; a <= Math.max(a0, a1) - 0.4; a += 3.6) bx(stone, a, dsg * (dep / 2 + 0.12), gy + 0.8 + (H - 1.6) / 2, 0.4, 0.25, H - 1.6); }
    // kopgevel van de vleugel: hoge smalle ramen
    for (const z of [-4, 0, 4]) bx(IM[2], a1 + e * 0.07, z, gy + 4.6, 0.04, 1.4, 6.5);
  }
  // middenhal: beglaasde gevels (vliesgevel met stijlen en regels) aan beide zijden, hal zichtbaar erachter
  ring(stone, 0, 0, gy + 0.4, 2 * wing + 0.6, hd + 0.6, 0.8, 2.7);
  for (const e of [1, -1]) { if (realHall) { const y0 = gy + 7.0; bx(stone, e * (wing - 0.6), 0, (y0 + gy + HH) / 2, 1.2, hd, gy + HH - y0); for (const dd of [1, -1]) bx(stone, e * (wing - 0.6), dd * (hd / 2 - 1.2), gy + 3.5, 1.2, 2.4, 7); } else bx(stone, e * (wing - 0.6), 0, gy + HH / 2, 1.2, hd, HH); } // zijwanden (natuursteen); echte hal: alleen boven het halplafond + in de gevelvlakken
  bx(roofM, 0, 0, gy + HH + 0.3, 2 * wing, hd, 0.6); bx(coping, 0, 0, gy + HH + 0.75, 2 * wing + 0.8, hd + 0.8, 0.35);
  for (const dsg of [1, -1]) { const d = dsg * (hd / 2);
    if (!realHall) bx(hall, 0, d - dsg * 0.4, gy + 0.8 + (HH - 1.6) / 2, 2 * wing - 2.4, 0.05, HH - 1.6);
    bx(glaze, 0, d, gy + 0.8 + (HH - 1.6) / 2, 2 * wing - 2.4, 0.04, HH - 1.6);
    for (let a = -wing + 1.2; a <= wing - 1.2 + 1e-6; a += (2 * wing - 2.4) / 10) bx(frame, a, d + dsg * 0.08, gy + 0.8 + (HH - 1.6) / 2, 0.12, 0.25, HH - 1.6);
    for (const y of [0.8, 3.6, 7.6, 11.6, HH - 0.8]) bx(frame, 0, d + dsg * 0.08, gy + y, 2 * wing - 2.4, 0.25, 0.14);
    // uurwerk boven de vliesgevel, naambord
    const [cxk, czk] = P(0, d + dsg * 0.2); const cg = new THREE.CircleGeometry(1.5, 32); if (dsg * s < 0) cg.rotateY(Math.PI); cg.translate(cxk, gy + HH - 2.4, czk); B.add(clockMat(), cg);
    B.cyl(frame, cxk, gy + HH - 2.4, czk - dsg * s * 0.05, 1.62, 1.62, 0.1, 32, 'z');
  }
  // naambord (alleen de plaatsnaam) en luifel boven de ingang aan het plein
  { const [x, z] = P(0, hd / 2 + 0.25); const g = new THREE.PlaneGeometry(16, 1.9); if (s < 0) g.rotateY(Math.PI); g.translate(x, gy + 6.9, z); B.add(nameSign('B R U G G E', '#1d3f6e', '#ffffff', 'bold 40px Helvetica, Arial, sans-serif'), g); }
  bx(colorMat(0xdfe1e2, 0.6), 0, hd / 2 + 4.2, gy + 5.4, 40, 8.4, 0.45); bx(steel, 0, hd / 2 + 8.4, gy + 5.2, 40.2, 0.15, 0.7);
  for (const a of [-18, -6, 6, 18]) B.cyl(steel, ...(([x, z]) => [x, gy + 2.7, z])(P(a, hd / 2 + 7.6)), 0.14, 0.14, 5.4, 12);
  for (let a = -18; a <= 18; a += 4) { const [x, z] = P(a, hd / 2 + 4); B.box(lampM[0], x, gy + 5.14, z, 1.2, 0.04, 0.3); }
  // spoorzijde: glazen doorgang naar de perrons met vlakke luifel
  bx(colorMat(0xd3d5d6, 0.6), 0, -(hd / 2 + 3), gy + 4.2, 2 * wing + 10, 6, 0.4);
  for (const a of [-17, -6, 6, 17]) { const [x, z] = P(a, -(hd / 2 + 5.6)); B.cyl(steel, x, gy + 2.1, z, 0.12, 0.12, 4.2, 10); }
  // stationsplein: fietsenstallingen (dubbele rekken met overkapping), bomen in plantvakken, lantaarns, banken
  const rack = colorMat(0x6e757b, 0.4, 0.8), roofR = colorMat(0x7f8a92, 0.5, 0.5), green = colorMat(0x3f6b34, 0.9), trunk = colorMat(0x5a4532, 0.9), bench = colorMat(0x7a5b3c, 0.8), dark = colorMat(0x2e3237, 0.6, 0.4);
  for (const e of [1, -1]) for (let r = 0; r < 2; r++) { const d = hd / 2 + 11 + r * 6, a0 = e * 24, a1 = e * 52;
    bx(roofR, (a0 + a1) / 2, d, gy + 2.6, Math.abs(a1 - a0), 3.6, 0.12); for (const a of [a0, (a0 + a1) / 2, a1]) { const [x, z] = P(a, d); B.cyl(steel, x, gy + 1.3, z, 0.07, 0.07, 2.6, 8); }
    for (let a = Math.min(a0, a1) + 0.6; a <= Math.max(a0, a1) - 0.6; a += 0.75) { const [x, z] = P(a, d); B.beam(rack, [x, gy + 0.1, z - 0.9], [x, gy + 0.75, z - 0.9], 0.04); B.beam(rack, [x, gy + 0.75, z - 0.9], [x, gy + 0.75, z + 0.9], 0.04); B.beam(rack, [x, gy + 0.1, z + 0.9], [x, gy + 0.75, z + 0.9], 0.04);
      if ((Math.round(a / 0.75) + r) % 3) { B.beam(dark, [x - 0.03, gy + 0.35, z - 0.6], [x - 0.03, gy + 0.35, z + 0.4], 0.05); B.cyl(dark, x - 0.03, gy + 0.36, z - 0.6, 0.33, 0.33, 0.04, 14, 'x'); B.cyl(dark, x - 0.03, gy + 0.36, z + 0.45, 0.33, 0.33, 0.04, 14, 'x'); } } } // fietsen (niet elke plaats bezet)
  for (const a of [-44, -32, -12, 12, 32, 44]) { const [x, z] = P(a, hd / 2 + 26); B.box(stone, x, gy + 0.25, z, 3.2, 0.5, 3.2); B.cyl(trunk, x, gy + 2, z, 0.18, 0.24, 3.2, 8);
    const crown = new THREE.IcosahedronGeometry(2.4, 1); crown.scale(1, 1.15, 1); crown.translate(x, gy + 5.2, z); B.add(green, crown); }
  for (const a of [-40, -20, 0, 20, 40]) { const [x, z] = P(a, hd / 2 + 21); B.cyl(dark, x, gy + 3, z, 0.07, 0.1, 6, 8); B.box(lampM[1], x, gy + 6, z, 0.9, 0.18, 0.35); }
  for (const a of [-26, -8, 8, 26]) { const [x, z] = P(a, hd / 2 + 17.5); bx(bench, a, hd / 2 + 17.5, gy + 0.45, 2.2, 0.6, 0.08); B.box(dark, x, gy + 0.22, z, 2, 0.44, 0.4); }
  // pleinverharding
  // 10.0: Stationsplein dieper (busstation vóór het station; diepte ~60 m GESCHAT uit luchtbeelden-kennis, niet ingemeten)
  bx(colorMat(0x9c958a, 0.95), 0, hd / 2 + (realHall ? 31 : 16), gy + 0.02, len + 10, realHall ? 60 : 30, 0.04);
  // looproute-knopen: identiek aan building() (ingang in de hal, plein vóór de luifel)
  const ent = P(0, -dep / 2 + 1), pz = P(0, dep / 2 + 12); sv.node('entrance', ent[0], gy, ent[1]); sv.node('plaza', pz[0], gy, pz[1]);
  return { side: 0, cx, cz };
}

// 9.8 Stations: dichtere, natuurlijkere perroninrichting (tegen lege, onnatuurlijk grote perrons).
// Per perron een vast ritme (ca. elke 16 m) van: dubbele rugaan-rugbank, afvalbak + verlichte reclamevitrine,
// informatiemonitor op paal (dubbelzijdig), glazen wachthuisje op onoverdekte perrons, ticketvalidator (BE/NL/DE-stijl),
// perronrandverlichting onder de luifel en een geleidelijnstrook (ribbeltegels) op 0,8 m van de perronrand.
// Alles is eigen geometrie (Batch, gedeelde materialen) en botsvolumes (sv.block) zodat reizigers eromheen lopen.
// Deterministisch per station (mulberry op stationsnaam): bij elke rit hetzelfde.
import * as THREE from 'three';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { canvasTexture } from '../rendering/textures.js';
import { mulberry } from '../core/util.js';

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
let ADS = null, INFO = null;
// eigen reclame-/informatiebeelden (canvas, geen merken): abstracte affiches en een stationsplattegrond-achtig infopaneel
function adMats() {
  if (ADS) return ADS; const pal = [['#1f4e79', '#f2c14e'], ['#7a2e3a', '#f6efe6'], ['#2f6b4f', '#e9f1e3'], ['#3b3355', '#f39c6b']];
  ADS = pal.map(([bg, fg], i) => { const t = canvasTexture(256, 384, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 256, 384); g.fillStyle = fg; g.globalAlpha = 0.9;
    if (i % 2) { g.beginPath(); g.arc(128, 150, 80, 0, 7); g.fill(); } else { g.fillRect(30, 60, 196, 150); } g.globalAlpha = 1; g.fillRect(30, 250, 196, 18); g.fillRect(30, 285, 140, 12); g.fillRect(30, 310, 170, 12); });
    return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.25 }); });
  const it = canvasTexture(256, 160, (g) => { g.fillStyle = '#0b1a2e'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#ffffff'; for (let r = 0; r < 6; r++) { g.globalAlpha = r ? 0.75 : 1; g.fillRect(12, 14 + r * 23, r ? 54 : 120, 10); g.fillRect(80, 14 + r * 23, r ? 120 : 0, 10); g.fillStyle = r % 2 ? '#f2c14e' : '#ffffff'; g.fillRect(212, 14 + r * 23, 30, 10); } });
  INFO = new THREE.MeshStandardMaterial({ map: it, emissive: 0xffffff, emissiveMap: it, emissiveIntensity: 0.9, roughness: 0.3 });
  return ADS;
}
export function furnishPlatform(sv, pl, PH, { canopyLen = 0, stairX = null, style = 'halt', cc = 'BE' } = {}) {
  const B = sv.B, L = sv.st.platLen, zc = (pl.lat0 + pl.lat1) / 2, w = pl.lat1 - pl.lat0; if (w < 3.2 || L < 60) return { items: 0 };
  adMats(); const rnd = mulberry(hash(sv.st.id || sv.st.name) ^ hash(pl.id)); const galv = mat('galv'), dark = mat('dark'), glass = mat('glass');
  const frame = colorMat(0x3c434b, 0.45, 0.6), wood = colorMat(0x8a6a4a, 0.6), seatM = colorMat(cc === 'NL' ? 0x1d3f8f : cc === 'DE' ? 0x5b6470 : 0x2c5d8f, 0.45, 0.3);
  const roofed = (x) => canopyLen > 0 && Math.abs(x) < canopyLen / 2 - 1.5;
  const md = (v, m) => ((v % m) + m) % m; // bestaande banken (elke 32 m), afvalbakken (elke 70 m), kiosk, fontein en infozuil vrijhouden
  const busy = (x) => (stairX != null && Math.abs(x - stairX) < 10) || Math.abs(x + 60) < 3 || Math.abs(x - 48) < 4 || Math.abs(x - 60) < 3 || md(x + L / 2 - 25 + 3, 32) < 6 || md(x + L / 2 - 43 + 3, 70) < 6;
  const zA = zc - Math.min(0.6, w * 0.08); let n = 0, k = Math.floor(rnd() * 4);
  for (let x = -L / 2 + 17; x < L / 2 - 14; x += 16, k++) {
    if (busy(x)) continue; const kind = k % 4;
    if (kind === 0 && w >= 4.5) { // rug-aan-rugbank: twee zittingen, middenrug, gietijzeren poten
      for (const sd of [1, -1]) { B.box(seatM, x, PH + 0.46, zA + sd * 0.34, 2.2, 0.05, 0.42); B.box(seatM, x, PH + 0.78, zA + sd * 0.14, 2.2, 0.5, 0.04, 0, sd * 0.12, 0); }
      for (const dx of [-0.95, 0.95]) B.box(frame, x + dx, PH + 0.3, zA, 0.06, 0.6, 0.9); sv.block(x - 1.15, x + 1.15, zA - 0.6, zA + 0.6, PH, PH + 1.0, 'bench'); n++;
    } else if (kind === 1) { // afvalbak (sorteer) + verlichte reclamevitrine (dubbelzijdig)
      B.cyl(frame, x - 1.2, PH + 0.45, zA, 0.24, 0.22, 0.9, 12); B.cyl(dark, x - 1.2, PH + 0.92, zA, 0.25, 0.25, 0.04, 12);
      const ad = ADS[(rnd() * ADS.length) | 0]; B.box(frame, x + 0.6, PH + 1.15, zA, 1.32, 2.0, 0.16); for (const sd of [1, -1]) B.box(ad, x + 0.6, PH + 1.2, zA + sd * 0.085, 1.18, 1.75, 0.01);
      B.box(frame, x + 0.6, PH + 0.08, zA, 1.0, 0.16, 0.3); sv.block(x - 1.5, x + 1.3, zA - 0.3, zA + 0.3, PH, PH + 2.2, 'ad'); n += 2;
    } else if (kind === 2) { // informatiemonitor op paal (dubbelzijdig, verlicht) + valideerpaal
      const y = roofed(x) ? PH + 2.7 : PH + 2.5; B.cyl(galv, x, PH + y / 2 - PH / 2, zA, 0.06, 0.07, y - PH, 10);
      B.box(frame, x, y + 0.28, zA, 1.05, 0.66, 0.12); for (const sd of [1, -1]) B.box(INFO, x, y + 0.28, zA + sd * 0.062, 0.95, 0.56, 0.005);
      if (cc !== 'BE') { B.box(colorMat(0xd8d2c4, 0.4), x + 1.4, PH + 0.6, zA, 0.22, 1.2, 0.18); B.box(emissiveMat(0x3fbf5f, 1.2), x + 1.4, PH + 1.1, zA + 0.095, 0.08, 0.05, 0.01); sv.block(x + 1.25, x + 1.55, zA - 0.12, zA + 0.12, PH, PH + 1.2, 'pole'); }
      sv.block(x - 0.1, x + 0.1, zA - 0.1, zA + 0.1, PH, y + 0.6, 'pole'); n += 2;
    } else if (!roofed(x) && w >= 5.5 && (n % 3 === 0)) { // glazen wachthuisje (onoverdekt perrondeel)
      const sx = 3.6, sz = 1.5, z0 = zA; B.box(frame, x, PH + 2.45, z0, sx + 0.2, 0.1, sz + 0.25); B.box(glass, x, PH + 1.25, z0 - sz / 2, sx, 2.3, 0.03);
      for (const sd of [1, -1]) B.box(glass, x + sd * sx / 2, PH + 1.25, z0, 0.03, 2.3, sz); for (const dx of [-sx / 2, sx / 2]) for (const dz of [-sz / 2, sz / 2]) B.box(frame, x + dx, PH + 1.22, z0 + dz, 0.07, 2.45, 0.07);
      B.box(wood, x, PH + 0.46, z0 - sz / 2 + 0.25, sx - 0.4, 0.05, 0.38); sv.block(x - sx / 2, x + sx / 2, z0 - sz / 2 - 0.05, z0 - sz / 2 + 0.5, PH, PH + 2.5, 'shelter'); n++;
    } else { // enkele bank + afvalbak
      B.box(wood, x, PH + 0.45, zA, 1.9, 0.06, 0.45); B.box(wood, x, PH + 0.75, zA - 0.21, 1.9, 0.4, 0.04); for (const dx of [-0.8, 0.8]) B.box(frame, x + dx, PH + 0.25, zA, 0.06, 0.5, 0.45);
      B.cyl(frame, x + 1.6, PH + 0.4, zA, 0.2, 0.2, 0.8, 10); sv.block(x - 1.0, x + 1.8, zA - 0.3, zA + 0.3, PH, PH + 0.9, 'bench'); n += 2;
    }
  }
  // geleidelijn (ribbeltegels, lichtgrijs) op 0,8 m van beide perronranden en lichtlijn onder de luifel
  const strip = colorMat(0xc9c6bd, 0.85);
  for (const ze of [pl.lat0 + 0.8, pl.lat1 - 0.8]) B.box(strip, 0, PH + 0.006, ze, L - 4, 0.012, 0.3);
  if (canopyLen > 0) for (const ze of [zc - w * 0.42, zc + w * 0.42]) B.box(emissiveMat(0xfff1d6, 1.6), 0, PH + (style === 'historic' ? 4.25 : 4.05), ze, canopyLen - 6, 0.04, 0.08);
  return { items: n };
}

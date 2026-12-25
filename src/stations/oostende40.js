// 9.3 Stations 4.0 – Oostende: volledig nieuw stationsgebouw (vervangt het blokmodel van 6.0).
// Geloofwaardige reconstructie van het kopgebouw uit 1913 op basis van publiek bekende hoofdkenmerken: symmetrische
// natuursteengevel op een blauwsteensokkel, hoog middenpaviljoen met groot halfrond boogvenster en uurwerk, een vierkante
// leien koepel met koperen lantaarn, hoekpaviljoens met kleinere koepels, mansardedaken met dakkapellen, pilasters,
// kroonlijsten en balustrades. Maten zijn een orde-van-grootte-benadering, niet maatvast uit bouwtekeningen (zie LIMITATIONS).
// Ligging: het gebouw staat aan de kopzijde van de perrons zoals de looproutes van het spel ze verwachten; de echte
// Overture-contour ligt ±40–100 m verschoven ten opzichte van de spelperrons (gedocumenteerd).
// Ramen hebben een verlicht interieur (wachtzaal, loketten, kantoren) dat 's avonds zichtbaar is.
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { canvasTexture } from '../rendering/textures.js';
import { clockAngles, clockStyle, drawClock } from './experience98.js';

let IMAT = null;
export function interiorMats() { // drie interieurs als textuur (getekend, geen externe assets)
  if (IMAT) return IMAT; const room = (wall, floor, draw) => canvasTexture(128, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a241c'); gr.addColorStop(0.12, wall); gr.addColorStop(0.7, wall); gr.addColorStop(0.72, floor); gr.addColorStop(1, '#1c1814'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,236,190,.9)'; for (const x of [0.25, 0.75]) { g.beginPath(); g.arc(x * w, 0.1 * h, 6, 0, 7); g.fill(); } draw(g, w, h); });
  const t = [
    room('#cdb88f', '#6b5843', (g, w, h) => { g.fillStyle = '#3d2f22'; for (let i = 0; i < 3; i++) g.fillRect(10 + i * 40, 70, 30, 14); g.fillStyle = '#1d3a52'; g.fillRect(44, 30, 40, 18); g.fillStyle = '#ffd35a'; g.fillRect(48, 34, 32, 3); }), // wachtzaal met banken en vertrekbord
    room('#d8cdb4', '#4e4438', (g, w, h) => { g.fillStyle = '#5a3e26'; g.fillRect(0, 62, w, 30); g.fillStyle = '#e9e2cf'; for (let i = 0; i < 4; i++) g.fillRect(8 + i * 31, 40, 22, 20); g.fillStyle = '#2b6aa1'; g.fillRect(0, 26, w, 8); }), // loketten
    room('#e4dfd2', '#5b5148', (g, w, h) => { g.fillStyle = '#7b5a3a'; g.fillRect(20, 70, 50, 8); g.fillStyle = '#3a3f46'; g.fillRect(30, 52, 18, 18); g.fillStyle = '#9a8a6a'; for (let i = 0; i < 5; i++) g.fillRect(84, 30 + i * 10, 34, 6); }) // kantoor
  ];
  IMAT = t.map(m => new THREE.MeshStandardMaterial({ map: m, emissiveMap: m, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.9 }));
  return IMAT;
}
let STONE2 = null, GLAZE = null, HALL = null, HT = null;
function hallTex() { return HT || (HT = canvasTexture(256, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3b3024'); gr.addColorStop(0.2, '#d9c7a2'); gr.addColorStop(0.75, '#cbb48a'); gr.addColorStop(0.77, '#6d5a45'); gr.addColorStop(1, '#2a221a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,240,200,.95)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(25 + i * 52, 18, 7, 0, 7); g.fill(); } g.fillStyle = '#1d3a52'; g.fillRect(90, 40, 76, 26); g.fillStyle = '#ffd35a'; for (let r = 0; r < 4; r++) g.fillRect(95, 44 + r * 6, 50 + (r * 7) % 17, 2);
  g.fillStyle = '#3a2c20'; for (let i = 0; i < 6; i++) g.fillRect(10 + i * 42, 92, 30, 10); g.fillStyle = '#4b5560'; for (let i = 0; i < 9; i++) g.fillRect(14 + i * 27, 70 + (i % 3) * 3, 6, 20); })); }
// 's avonds: interieurs, hal, naambord en uurwerk lichten op (aangeroepen vanuit game.updateAtmosphere)
export function setStationNight(f) { if (IMAT) for (const m of IMAT) m.emissiveIntensity = 0.04 + f * 1.1; if (HALL) HALL.emissiveIntensity = 0.06 + f * 1.3; if (GLAZE) GLAZE.emissiveIntensity = f * 0.25; if (SIGN) SIGN.emissiveIntensity = 0.1 + f * 1.2; if (CLOCK) CLOCK.emissiveIntensity = 0.05 + f * 1.0; for (const m of SIGNS.values()) m.emissiveIntensity = 0.1 + f * 1.2; for (const [m, b, k] of NIGHT) m.emissiveIntensity = b + f * k; }
const NIGHT = []; export function nightMat(m, base = 0.05, k = 1.2) { NIGHT.push([m, base, k]); return m; } // 9.3: extra materialen die 's avonds oplichten
// 9.3: naamborden voor andere Stations 4.0-modellen (zelfde nachtverlichting)
const SIGNS = new Map();
export function nameSign(text, bg = '#1f2a33', fg = '#f3e9cf', font = 'bold 44px Georgia, serif') { const k = text + bg + fg + font; if (SIGNS.has(k)) return SIGNS.get(k);
  const t = canvasTexture(512, 64, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); });
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.6 }); SIGNS.set(k, m); return m; }
let SIGN = null;
function signMat() { if (SIGN) return SIGN; const t = canvasTexture(512, 64, (g, w, h) => { g.fillStyle = '#1f2a33'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3e9cf'; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('O O S T E N D E', w / 2, h / 2 + 2); });
  return SIGN = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.6 }); }
let CLOCK = null;
// 9.8 Station Experience 2.0: werkende klok – één gedeelde canvastextuur, elke seconde speltijd opnieuw getekend (tickClocks)
let CLOCK_CV = null, CLOCK_T = null, CLOCK_LAST = null, CLOCK_STYLE = 'slave';
export function clockMat() { if (CLOCK) return CLOCK; const t = canvasTexture(128, 128, (g, w) => { if (!g) return; CLOCK_CV = g; try { drawClock(g, w, clockAngles(0, 'slave'), 'slave'); } catch (e) { CLOCK_CV = null; } }); CLOCK_T = t;
  return CLOCK = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.5 }); }
export function tickClocks(T, cc) { if (!CLOCK_CV || !CLOCK_T) return false; const style = clockStyle(cc), k = Math.floor(T) + style; if (k === CLOCK_LAST) return false; CLOCK_LAST = k; CLOCK_STYLE = style;
  drawClock(CLOCK_CV, 128, clockAngles(T, style), style); CLOCK_T.needsUpdate = true; return true; }
export const clockState = () => ({ style: CLOCK_STYLE, last: CLOCK_LAST, live: !!CLOCK_CV });

// vierkante (rechthoekige) koepel met ogiefprofiel: Lathe met 4 segmenten, 45° gedraaid, daarna geschaald
function squareDome(hw, hd, h, bulge = 0.18) { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; const r = (1 - u) * (1 + bulge * Math.sin(u * Math.PI)) ; pts.push(new THREE.Vector2(Math.max(0.001, r), u)); }
  const g = new THREE.LatheGeometry(pts, 4, Math.PI / 4); g.scale(hw * Math.SQRT2, h, hd * Math.SQRT2); return g; }
function mansard(hw, hd, h, inset) { const g = new THREE.CylinderGeometry(Math.SQRT2 * 0.5, Math.SQRT2 * 0.5, 1, 4, 1); g.rotateY(Math.PI / 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; const sx = top ? (hw - inset) / hw : 1, sz = top ? (hd - inset) / hd : 1; p.setX(i, p.getX(i) * 2 * hw * sx); p.setZ(i, p.getZ(i) * 2 * hd * sz); p.setY(i, (p.getY(i) + 0.5) * h); } g.computeVertexNormals(); return g; }

// 10.0 Premium Oostende: realHall → middenpaviljoen is een schil (betreedbare hal, zie hall100 met axis 'z'), vleugelbanden onderbroken,
// thermenvensters open (glas zit in de binnenbekleding), deuren echt, luifel hoger boven de buitentrap (trap/hoogte GESCHAT).
// z-posities van de traveeën (ramen) van de vleugels; ook gebruikt door de hal (raamopeningen in de binnenbekleding)
export function oostendeWindows(zA, zB) { const Lk = zB - zA, zc = (zA + zB) / 2, bay = 5.2, nb = Math.floor((Lk - 30) / bay), out = []; for (let k = 0; k < nb; k++) { const z = zA + 15 + bay / 2 + k * bay; if (Math.abs(z - zc) > 19) out.push(z); } return out; }
export function buildOostende40(sv, { xK, dK, zA, zB, side, gy, PH, realHall = false }) {
  const B = new Batch(); const I = interiorMats(), glaze = GLAZE || (GLAZE = new THREE.MeshStandardMaterial({ color: 0x9db0bd, roughness: 0.08, metalness: 0.75, emissive: 0xffd9a0, emissiveIntensity: 0 })), hall = HALL || (HALL = I[0].clone()); hall.map = hall.emissiveMap = hallTex();
  const stone = colorMat(0xe2d6bd, 0.82), stoneDk = colorMat(0xcbbd9f, 0.85), trim = colorMat(0xf1eadb, 0.7), blue = colorMat(0x4d535a, 0.75), slate = colorMat(0x3f4851, 0.5, 0.15),
    copper = colorMat(0x6fa08c, 0.55, 0.45), glass = mat('glassDark'), frame = colorMat(0x2f3a35, 0.5, 0.3), iron = colorMat(0x26292c, 0.45, 0.6), gold = colorMat(0xc9a24a, 0.35, 0.8);
  const Lk = zB - zA, zc = (zA + zB) / 2, xm = xK + side * dK / 2, fo = xK + side * dK, fi = xK; // fo: pleingevel, fi: spoorgevel
  const out = (x, o) => x + side * o; // naar buiten (plein)
  const H1 = 15; // wanden van de vleugels (twee bouwlagen)
  const WcH = 36, RH = realHall, up = RH ? 1.8 : 0; // up: luifel/naambord hoger boven de buitentrap
  // vleugelbanden over de hele lengte; met realHall onderbroken ter hoogte van het middenpaviljoen (anders lopen ze door de hal)
  const spans = RH ? [[zA, zc - WcH / 2], [zc + WcH / 2, zB]] : [[zA, zB]];
  const wins = oostendeWindows(zA, zB), hallZ = Lk / 2 - 15; // vleugeldeel binnen de hal: |z - zc| < hallZ (daarbuiten de hoekpaviljoens)
  const sm = RH ? (STONE2 || (STONE2 = stone.clone())) : null; if (sm) sm.side = THREE.DoubleSide;
  for (const [sa, sb] of spans) { const L2 = sb - sa, zm = (sa + sb) / 2, e = RH ? 0 : 1;
    // ---- sokkel in blauwsteen en vleugels
    B.box(blue, xm, gy + 0.6, zm, dK + 0.5, 1.2, L2 + 0.5 * e);
    if (!RH) B.box(stone, xm, gy + 1.2 + (H1 - 1.2) / 2, zm, dK, H1 - 1.2, L2);
    else { // schil met echte raamopeningen op de benedenverdieping (hal); dak/plafond als plaat
      const h0 = Math.max(sa, zc - hallZ), h1 = Math.min(sb, zc + hallZ); B.box(stone, xm, gy + H1 - 0.08, (h0 + h1) / 2, dK, 0.15, h1 - h0);
      for (const xf of [fo, fi]) { const sh = new THREE.Shape(); sh.moveTo(h0 - zc, 1.2); sh.lineTo(h1 - zc, 1.2); sh.lineTo(h1 - zc, H1); sh.lineTo(h0 - zc, H1);
        for (const z of wins) if (z - 1.4 > h0 && z + 1.4 < h1) { const hp = new THREE.Path(); hp.moveTo(z - zc - 1.15, 1.8); hp.lineTo(z - zc + 1.15, 1.8); hp.lineTo(z - zc + 1.15, 5.0); hp.absarc(z - zc, 5.0, 1.15, 0, Math.PI, false); hp.lineTo(z - zc - 1.15, 1.8); sh.holes.push(hp); }
        const g = new THREE.ShapeGeometry(sh, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, xf, gy + p.getY(i), zc + p.getX(i)); g.computeVertexNormals(); B.add(sm, g); }
      for (const [q0, q1] of [[sa, h0], [h1, sb]]) if (q1 - q0 > 0.05) B.box(stone, xm, gy + 1.2 + (H1 - 1.2) / 2, (q0 + q1) / 2, dK, H1 - 1.2, q1 - q0); }
    B.box(trim, xm, gy + 7.4, zm, dK + 0.35, 0.45, L2 + 0.35 * e); // kordonlijst tussen de bouwlagen
    B.box(trim, xm, gy + H1 + 0.25, zm, dK + 0.9, 0.5, L2 + 0.9 * e); B.box(stoneDk, xm, gy + H1 - 0.35, zm, dK + 0.55, 0.7, L2 + 0.55 * e); // kroonlijst met fries
    for (let z = sa + 0.6; z < sb; z += 1.2) for (const xf of [fo, fi]) B.box(trim, out(xf, xf === fo ? 0.38 : -0.38) , gy + H1 - 0.05, z, 0.18, 0.18, 0.5); // tandlijst
    B.add(slate, (() => { const g = mansard(dK / 2 + 0.2, L2 / 2 + 0.2 * e, 5.2, 2.6); g.translate(xm, gy + H1 + 0.5, zm); return g; })()); }
  // ---- ritme van traveeën op beide lange gevels: pilasters, boogramen beneden, rechte ramen boven, dakkapellen
  const bay = 5.2, nb = Math.floor((Lk - 30) / bay); const zs = []; for (let k = 0; k < nb; k++) zs.push(zA + 15 + bay / 2 + k * bay); // (zelfde reeks als oostendeWindows)
  const centreFree = (z) => Math.abs(z - zc) > 19; // middenpaviljoen
  for (const xf of [fo, fi]) { const s = xf === fo ? 1 : -1, n = side * s; // n: normaal naar buiten
    for (const z of zs) { if (!centreFree(z)) continue;
      B.box(stoneDk, xf + n * 0.2, gy + H1 / 2, z - bay / 2, 0.4, H1 - 1.2, 0.7); // pilaster
      // boograam beneden (met verlicht interieur erachter)
      const im = I[(Math.abs(Math.round(z)) >> 2) % 3], open = RH && Math.abs(z - zc) < hallZ; if (!open) B.box(im, xf + n * 0.03, gy + 3.4, z, 0.06, 3.2, 2.3);
      const ar = new THREE.CylinderGeometry(1.15, 1.15, 0.08, 14, 1, false, 0, Math.PI); ar.rotateX(Math.PI / 2); ar.rotateY(Math.PI / 2); ar.translate(xf + n * 0.03, gy + 5.0, z); if (!open) B.add(glaze, ar);
      const ring = new THREE.TorusGeometry(1.25, 0.12, 5, 14, Math.PI); ring.rotateY(Math.PI / 2); ring.translate(xf + n * 0.1, gy + 5.0, z); B.add(trim, ring); B.box(trim, xf + n * 0.12, gy + 6.3, z, 0.2, 0.5, 0.45); // sluitsteen
      B.box(frame, xf + n * 0.07, gy + 3.4, z, 0.05, 3.2, 0.08); B.box(frame, xf + n * 0.07, gy + 3.9, z, 0.05, 0.08, 2.3);
      // venster boven met omlijsting en fronton
      B.box(trim, xf + n * 0.06, gy + 10.6, z, 0.12, 3.2, 2.0); B.box(im, xf + n * 0.13, gy + 10.6, z, 0.04, 2.8, 1.6); B.box(frame, xf + n * 0.16, gy + 10.6, z, 0.02, 2.8, 0.07); B.box(trim, xf + n * 0.18, gy + 12.3, z, 0.3, 0.25, 2.2);
      // balkonnetje met smeedijzeren hek op de bovenverdieping (om de twee traveeën)
      if ((Math.round((z - zA) / bay) & 1) === 0) { B.box(trim, xf + n * 0.55, gy + 9.05, z, 0.9, 0.18, 2.1); for (let q = -0.9; q <= 0.91; q += 0.3) B.box(iron, xf + n * 0.95, gy + 9.55, z + q, 0.04, 0.9, 0.04); B.box(iron, xf + n * 0.95, gy + 10.0, z, 0.05, 0.05, 2.0); }
      // dakkapel in het mansardedak
      const xd = xf - n * 1.3; B.box(stone, xd, gy + H1 + 2.0, z, 1.0, 2.4, 1.5); B.box(I[2], xd + n * 0.51, gy + H1 + 2.0, z, 0.04, 1.6, 0.9); const gab = new THREE.CylinderGeometry(0.01, 1.05, 0.9, 3, 1); gab.rotateZ(Math.PI / 2); gab.rotateX(Math.PI / 2); gab.scale(1.2, 1, 1); gab.translate(xd, gy + H1 + 3.55, z); B.add(slate, gab);
    } }
  // ---- hoekpaviljoens: vooruitspringend, drie bouwlagen, vierkante koepel met lantaarn
  for (const sg of [-1, 1]) { const zr = zc + sg * (Lk / 2 - 7.5), Hc = 19;
    B.box(blue, xm, gy + 0.65, zr, dK + 3.4, 1.3, 15.4); B.box(stone, xm, gy + 1.3 + (Hc - 1.3) / 2, zr, dK + 3, Hc - 1.3, 15);
    for (const dz of [-7.2, 7.2]) for (const xf of [fo, fi]) { const n = side * (xf === fo ? 1 : -1); for (let y = 1.6; y < Hc - 0.6; y += 0.9) B.box(stoneDk, xf + n * 1.6, gy + y, zr + dz, 0.25, 0.5, 0.9); } // hoekblokken (rustica)
    B.box(trim, xm, gy + Hc + 0.25, zr, dK + 4, 0.5, 16); B.box(trim, xm, gy + 7.4, zr, dK + 3.3, 0.45, 15.3);
    for (const xf of [fo, fi]) { const n = side * (xf === fo ? 1 : -1); const xo = xf + n * 1.5; // drie traveeën
      for (const dz of [-4, 0, 4]) { const im = I[(dz + 4) / 4 % 3]; B.box(im, xo + n * 0.03, gy + 3.4, zr + dz, 0.06, 3.0, 1.8);
        B.box(im, xo + n * 0.03, gy + 10.4, zr + dz, 0.06, 2.8, 1.5); B.box(trim, xo + n * 0.1, gy + 12.1, zr + dz, 0.25, 0.3, 2.0);
        B.box(trim, xo + n * 0.06, gy + 15.6, zr + dz, 0.1, 2.2, 1.6); B.box(I[2], xo + n * 0.12, gy + 15.6, zr + dz, 0.04, 1.8, 1.2); } }
    B.add(slate, (() => { const g = squareDome((dK + 3.4) / 2, 8, 6.5, 0.22); g.translate(xm, gy + Hc + 0.5, zr); return g; })());
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.beam(copper, [xm + a * (dK + 3.4) / 2, gy + Hc + 0.5, zr + b * 8], [xm + a * 0.9, gy + Hc + 6.6, zr + b * 0.9], 0.18); // koperen graten
    B.cyl(copper, xm, gy + Hc + 7.6, zr, 1.0, 1.2, 2.2, 8); B.cyl(copper, xm, gy + Hc + 9.2, zr, 0.05, 1.1, 1.4, 8); B.cyl(gold, xm, gy + Hc + 10.3, zr, 0.12, 0.12, 0.9, 6);
  }
  // ---- middenpaviljoen: hoge hal, thermenvenster, uurwerk, vierkante koepel met lantaarn, ingangsluifel
  const Wc = WcH, Hm = 25, dM = dK + 2, xmc = xm + side * 1; B.box(blue, xmc, gy + 0.7, zc, dM + 0.4, 1.4, Wc + 0.4);
  if (!RH) B.box(stone, xmc, gy + 1.4 + (Hm - 1.4) / 2, zc, dM, Hm - 1.4, Wc);
  else { // schil: zijwanden + dak als dunne platen, lange gevels als vlak met de uitsparing van het thermenvenster (vanaf de halvloer)
    const t = 0.15, xa = xmc - dM / 2, xb = xmc + dM / 2; for (const e of [-1, 1]) B.box(stone, xmc, gy + H1 + (Hm - H1) / 2, zc + e * (Wc / 2 - t / 2), dM, Hm - H1, t); // onder H1 loopt de hal door in de vleugels B.box(stone, xmc, gy + Hm - t / 2, zc, dM, t, Wc);
    const R0 = 9, cy = 11.5, yb = 1.4;
    for (const xf of [xa, xb]) { const sh = new THREE.Shape(); sh.moveTo(-Wc / 2, yb); sh.lineTo(-R0, yb); sh.lineTo(-R0, cy); sh.absarc(0, cy, R0, Math.PI, 0, true); sh.lineTo(R0, yb); sh.lineTo(Wc / 2, yb); sh.lineTo(Wc / 2, Hm); sh.lineTo(-Wc / 2, Hm);
      const g = new THREE.ShapeGeometry(sh, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, xf, gy + p.getY(i), zc + p.getX(i)); g.computeVertexNormals(); B.add(sm, g);
      for (let k = 0; k <= 28; k++) { const a = Math.PI * k / 28, a2 = Math.PI * (k + 1) / 28; if (k < 28) B.beam(stoneDk, [xf, gy + cy + R0 * Math.sin(a), zc + R0 * Math.cos(a)], [xf, gy + cy + R0 * Math.sin(a2), zc + R0 * Math.cos(a2)], 0.06, 0.32); } // dagkant
      for (const e of [-1, 1]) B.box(stoneDk, xf, gy + (yb + cy) / 2, zc + e * R0, 0.32, cy - yb, 0.06); } }
  B.box(trim, xmc, gy + Hm + 0.3, zc, dM + 1.0, 0.6, Wc + 1.0); B.box(stoneDk, xmc, gy + Hm - 0.5, zc, dM + 0.6, 0.9, Wc + 0.6);
  for (const xf of [fo, fi]) { const n = side * (xf === fo ? 1 : -1), xo = xf + (xf === fo ? n * 2 : 0); // pleinzijde: paviljoen springt 2 m voor de vleugels uit (spoorzijde vlak: kophal)
    for (const dz of [-16, -10.5, 10.5, 16]) B.box(stoneDk, xo + n * 0.35, gy + Hm / 2, zc + dz, 0.7, Hm - 1.4, 1.4); // dubbele pilasters / halfzuilen
    for (const dz of [-10.5, 10.5]) { B.cyl(trim, xo + n * 0.75, gy + 2.2 + 9, zc + dz, 0.55, 0.6, 18, 14); B.box(trim, xo + n * 0.75, gy + 20.6, zc + dz, 1.5, 0.8, 1.5); } // zuilen met kapiteel
    // groot thermenvenster (halfrond) met stijlen, verlichte hal erachter
    const R0 = 9; const ar = new THREE.CylinderGeometry(R0, R0, 0.1, 28, 1, false, 0, Math.PI); ar.rotateX(Math.PI / 2); ar.rotateY(Math.PI / 2); ar.translate(xo + n * 0.02, gy + 11.5, zc); if (!RH) { B.add(glaze, ar);
    B.box(hall, xo + n * 0.02, gy + 7, zc, 0.1, 9, 2 * R0); } // glazen pui met zicht op de (verlichte) hal (realHall: echte hal, glas in de binnenbekleding)
    const ring = new THREE.TorusGeometry(R0 + 0.4, 0.35, 6, 28, Math.PI); ring.rotateY(Math.PI / 2); ring.translate(xo + n * 0.2, gy + 11.5, zc); B.add(trim, ring);
    for (const dz of [-6, -3, 0, 3, 6]) { const hh = Math.sqrt(Math.max(0, R0 * R0 - dz * dz)), yb2 = RH ? 4.5 : 2.5; B.box(frame, xo + n * 0.12, gy + (yb2 + 11.5 + hh) / 2, zc + dz, 0.1, 11.5 + hh - yb2, 0.14); }
    for (const yy of [6.8, 11.5]) B.box(frame, xo + n * 0.12, gy + yy, zc, 0.1, 0.14, 2 * R0 - 0.4);
    // uurwerk boven het venster, in een omlijsting
    B.cyl(clockMat(), xo + n * 0.3, gy + 22.2, zc, 1.6, 1.6, 0.12, 24, 'x'); const cr = new THREE.TorusGeometry(1.75, 0.18, 6, 24); cr.rotateY(Math.PI / 2); cr.translate(xo + n * 0.36, gy + 22.2, zc); B.add(trim, cr);
    if (xf === fo) { // pleinzijde: naambord en ingangsluifel (marquise) met drie deuren
      B.box(signMat(), xo + n * 0.4, gy + 3.05 + up * 1.05, zc, 0.06, 0.9, 13);
      if (!RH) for (const dz of [-4.2, 0, 4.2]) { B.box(frame, xo + n * 0.06, gy + 1.4, zc + dz, 0.1, 2.8, 2.6); B.box(glass, xo + n * 0.11, gy + 1.4, zc + dz, 0.04, 2.6, 1.1); }
      B.box(iron, xo + n * 2.6, gy + 3.6 + up, zc, 4.8, 0.2, 16); B.box(glass, xo + n * 2.6, gy + 3.75 + up, zc, 4.6, 0.06, 15.6); for (const dz of [-7.6, 7.6]) B.beam(iron, [xo + n * 0.1, gy + 5.2 + up, zc + dz], [xo + n * 4.9, gy + 3.7 + up, zc + dz], 0.12);
      for (let dz = -7.5; dz <= 7.6; dz += 2.5) B.box(emissiveMat(0xffe2a8, 1.4), xo + n * 2.6, gy + 3.45 + up, zc + dz, 0.3, 0.06, 0.3); // lampen onder de luifel
      for (const dz of [-14, 14]) { B.cyl(iron, xo + n * 1.2, gy + Hm + 3.5, zc + dz, 0.06, 0.08, 7, 6); B.box(colorMat(0x1b3d8f, 0.8), xo + n * 1.2, gy + Hm + 6.0, zc + dz + 0.9, 0.04, 1.2, 1.8); } // vlaggenmasten
    }
  }
  // balustrade boven de kroonlijst van het middenpaviljoen
  for (const xf of [fo, fi]) { const n = side * (xf === fo ? 1 : -1); for (let dz = -Wc / 2 + 0.6; dz <= Wc / 2 - 0.5; dz += 0.6) B.cyl(trim, xf + n * 2.2, gy + Hm + 1.05, zc + dz, 0.1, 0.13, 0.9, 6); B.box(trim, xf + n * 2.2, gy + Hm + 1.55, zc, 0.4, 0.15, Wc); }
  // hoge vierkante koepel (leien met koperen graten) + lantaarn met zuiltjes + bekroning
  B.add(slate, (() => { const g = squareDome(dM / 2 - 1, Wc / 2 - 1, 11, 0.25); g.translate(xm, gy + Hm + 0.6, zc); return g; })());
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.beam(copper, [xm + a * (dM / 2 - 1), gy + Hm + 0.6, zc + b * (Wc / 2 - 1)], [xm + a * 1.6, gy + Hm + 11.3, zc + b * 1.6], 0.28);
  for (const xf of [-1, 1]) { const g = new THREE.CircleGeometry(1.4, 20); g.rotateY(Math.PI / 2); g.translate(xm + xf * (dM / 2 - 3.4), gy + Hm + 4.2, zc); B.add(glass, g); } // oeil-de-boeuf
  B.box(copper, xm, gy + Hm + 11.6, zc, 4.4, 0.4, 4.4); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) B.cyl(trim, xm + a * 1.8, gy + Hm + 13.0, zc + b * 1.8, 0.14, 0.14, 2.6, 6);
  B.box(I[0], xm, gy + Hm + 13.0, zc, 2.8, 2.4, 2.8); B.add(copper, (() => { const g = squareDome(2.3, 2.3, 3.2, 0.3); g.translate(xm, gy + Hm + 14.3, zc); return g; })());
  B.cyl(gold, xm, gy + Hm + 18.2, zc, 0.06, 0.25, 1.6, 8); B.cyl(gold, xm, gy + Hm + 19.1, zc, 0.3, 0.3, 0.3, 10);
  // ---- spoorzijde: perronhal tussen gebouw en perrons (staal/glas, zoals in 6.0 beloopbaar kopperron)
  return B;
}

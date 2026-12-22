// 9.3 Reality World Engine 3.0 – gedeelde materialen en bouwmodules voor de showcasesteden.
// Alle modules zijn echte geometrie (geen shadertrucs), zodat WebGPU en WebGL2 hetzelfde tonen:
//   raam   = neg (dagkanten + onderdorpel in natuursteen) + kozijn + glas + kamerdoos erachter (achterwand, zijwanden,
//            vloer, plafond, gordijnen) → echte parallax en zichtbare interieurs, 's nachts deels verlicht
//   pui    = winkelpui met etalage, deur, luifel, gevelbord (fictieve namen per soort) en winkelinterieur (3 m diep)
//   balkon = plaat + glazen of metalen borstwering
// Lokale assen van elke module: x langs de gevel, y omhoog, z naar buiten (gevelvlak op z = 0).
import * as THREE from 'three';
import { waterNormal } from '../rendering/water98.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scannedMaterial } from '../rendering/scanned.js';
import { mulberry } from '../core/util.js';
import { getSet } from '../rendering/textures.js';

export const CITY_NIGHT = { f: 0 };
let A = null;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctex = (c, srgb = true, rep = false) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// ---------------------------------------------------------------- materialen
function scan(name, opts, fb) { const m = scannedMaterial(name, opts) || new THREE.MeshStandardMaterial({ color: fb.color ?? opts.tint ?? 0xcccccc, roughness: fb.rough ?? 0.85, metalness: fb.metal ?? 0 }); m.userData.l1 ??= fb.color ?? opts.tint ?? 0xcccccc; return m; }
export const WALL_STYLES = {
  plasterWhite: { mat: ['plaster', 0xf3efe7], trim: 0xffffff, frame: 'white' },
  plasterCream: { mat: ['plaster', 0xeadcbc], trim: 0xf7f2e6, frame: 'white' },
  plasterGrey: { mat: ['plaster', 0xc8c5be], trim: 0xeeeae2, frame: 'dark' },
  plasterBlue: { mat: ['plaster', 0xc9d6dc], trim: 0xffffff, frame: 'white' },
  plasterRose: { mat: ['plaster', 0xe6cfc4], trim: 0xffffff, frame: 'white' },
  brickRed: { mat: ['brick', 0xffffff], trim: 0xeee8dc, frame: 'white' },
  brickBrown: { mat: ['brick', 0x9e8678], trim: 0xe6e0d2, frame: 'wood' },
  brickYellow: { mat: ['brick', 0xe6cc98], trim: 0xffffff, frame: 'white' },
  brickDark: { mat: ['brick', 0x7a6a64], trim: 0xd8d2c6, frame: 'dark' },
  stone: { mat: ['plaster', 0xddd3c0], trim: 0xece5d6, frame: 'dark' },
  modern: { mat: ['plaster', 0xc9cdd0], trim: 0x8c9196, frame: 'dark' },
  metal: { mat: ['metal', 0xa6adb3], trim: 0x6d747a, frame: 'dark', metal: true },
};
export function cityAssets() {
  if (A) return A; A = { wall: {}, trim: {} };
  for (const [k, s] of Object.entries(WALL_STYLES)) A.wall[k] = scan(s.mat[0], { tint: s.mat[1], scale: s.mat[0] === 'brick' ? 0.9 : 1, metal: s.metal }, { color: s.mat[1] });
  const L1W = { plasterWhite: 0xe9e5dc, plasterCream: 0xe0d2b0, plasterGrey: 0xbdbab2, plasterBlue: 0xbccad0, plasterRose: 0xd9c0b4, brickRed: 0x9a5a44, brickBrown: 0x7c6256, brickYellow: 0xc8ad7c, brickDark: 0x5e504a, stone: 0xcbc2b0, modern: 0xa9adb0, metal: 0x959ca2 };
  for (const k in A.wall) A.wall[k].userData.l1 = L1W[k];
  A.trimMat = (hex) => (A.trim[hex] ||= scan('plaster', { tint: hex, scale: 0.6 }, { color: hex, rough: 0.7 }));
  A.plinth = scan('plaster', { tint: 0x6f6a62 }, { color: 0x6f6a62 });
  A.roofTiles = scan('roofTiles', { tint: 0xffffff }, { color: 0x8a3b2a });
  A.roofTilesDark = scan('roofTiles', { tint: 0x5a5a5e }, { color: 0x3d3d40 });
  A.roofSlate = scan('roofSlate', { tint: 0xffffff }, { color: 0x3a3f46 });
  A.roofFlat = scan('asphalt', { tint: 0x8a8a86 }, { color: 0x5a5a58 });
  A.asphalt = scan('asphalt', { tint: 0xffffff }, { color: 0x3c3d3f, rough: 0.92 });
  A.paving = scan('paving', { tint: 0xd8d4cc, scale: 0.7 }, { color: 0xb8b4ac });
  A.cobble = scan('cobble', { tint: 0xffffff }, { color: 0x8a847a });
  A.curb = scan('plaster', { tint: 0xb4b0a8, scale: 0.5 }, { color: 0xa9a59c });
  A.bike = scan('asphalt', { tint: 0xc0503c }, { color: 0x9c3f30, rough: 0.9 }); // Belgisch rood fietspad
  A.sand = scan('sand', { tint: 0xf2e2bf }, { color: 0xdcc89c });
  A.grass = scan('grass', { tint: 0xffffff }, { color: 0x5c7c3a });
  A.ground = scan('paving', { tint: 0xb9b4aa, scale: 0.8 }, { color: 0x9c978e }); // stedelijke bodem (binnenplaatsen, pleintjes)
  A.garden = scan('grass', { tint: 0xd8e0c8 }, { color: 0x6b8048 });
  A.pitch = scan('grass', { tint: 0x8fb070, scale: 0.6 }, { color: 0x4f8a3a });
  A.forestFloor = scan('forest', { tint: 0xffffff }, { color: 0x4a5a32 });
  A.railTop = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.95, roughness: 0.25 });
  A.waterNormal = waterNormal() || getSet('concrete')?.normalMap || null; /* 9.8: eigen golfkaart */ if (A.waterNormal) { A.waterNormal = A.waterNormal.clone(); A.waterNormal.wrapS = A.waterNormal.wrapT = THREE.RepeatWrapping; A.waterNormal.needsUpdate = true; }
  A.steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.9, roughness: 0.35 });
  A.dark = new THREE.MeshStandardMaterial({ color: 0x2e3236, metalness: 0.5, roughness: 0.5 });
  A.marking = new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  A.frame = { white: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.45 }), dark: new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.4, metalness: 0.4 }), wood: new THREE.MeshStandardMaterial({ color: 0x5b3b27, roughness: 0.6 }) };
  A.glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c2, roughness: 0.03, metalness: 0.85, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.6 });
  A.shopGlass = new THREE.MeshStandardMaterial({ color: 0xc8d6de, roughness: 0.02, metalness: 0.7, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.4 });
  A.door = new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: 0.55 });
  A.curtain = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide, emissive: 0x000000, vertexColors: true });
  A.awning = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, vertexColors: true });
  A.balcGlass = new THREE.MeshStandardMaterial({ color: 0xbfd2da, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  // kamer- en winkelinterieurs (canvas-atlassen) met emissie voor 's nachts
  const rooms = roomAtlas(); A.roomTex = ctex(rooms.c); A.roomEm = ctex(rooms.e);
  A.room = new THREE.MeshStandardMaterial({ map: A.roomTex, roughness: 0.9 });
  A.roomLit = new THREE.MeshStandardMaterial({ map: A.roomTex, roughness: 0.9, emissive: 0xffffff, emissiveMap: A.roomEm, emissiveIntensity: 0 });
  const shops = shopAtlas(); A.shopTex = ctex(shops.c); A.shopM = new THREE.MeshStandardMaterial({ map: A.shopTex, roughness: 0.8, emissive: 0xffffff, emissiveMap: A.shopTex, emissiveIntensity: 0.15 });
  const signs = signAtlas(); A.signTex = ctex(signs.c); A.signM = new THREE.MeshStandardMaterial({ map: A.signTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: A.signTex, emissiveIntensity: 0.05 }); A.signNames = signs.names;
  A.mods = buildModules();
  return A;
}
export function setCityNight(f) { CITY_NIGHT.f = f; if (!A) return; A.roomLit.emissiveIntensity = 1.4 * f; A.shopM.emissiveIntensity = 0.15 + 0.9 * f; A.signM.emissiveIntensity = 0.05 + 0.8 * f; if (A.lampHead) A.lampHead.emissiveIntensity = 3 * Math.min(1, f / 0.5); }

// ---------------------------------------------------------------- canvas-atlassen
// kamerdoos-UV: per cel (256×256): plafond [64..192]×[0..64], linkerwand [0..64]×[64..192], achterwand [64..192]×[64..192],
// rechterwand [192..256]×[64..192], vloer [64..192]×[192..256]. 4 kolommen × 4 rijen = 16 kamervarianten.
export const ROOM_VARIANTS = 16, SHOP_KINDS = ['bakery', 'grocery', 'fashion', 'electronics', 'restaurant', 'cafe', 'bar', 'pharmacy', 'shop', 'hotel', 'bank', 'lobby'];
function roomAtlas() {
  const S = 256, N = 4, c = cv(S * N, S * N), e = cv(S * N, S * N), g = c.getContext('2d'), ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, S * N, S * N);
  const walls = ['#e9e2d4', '#dfe6e8', '#efe6cf', '#d8d2c8', '#e8d7cf', '#cfd8cf', '#f1ede6', '#dad3e3'];
  for (let v = 0; v < ROOM_VARIANTS; v++) {
    const x0 = (v % N) * S, y0 = Math.floor(v / N) * S, r = mulberry(v * 71 + 5), wc = walls[v % walls.length];
    g.fillStyle = '#f4f2ee'; g.fillRect(x0 + 64, y0, 128, 64); // plafond
    g.fillStyle = shade(wc, 0.86); g.fillRect(x0, y0 + 64, 64, 128); g.fillStyle = shade(wc, 0.8); g.fillRect(x0 + 192, y0 + 64, 64, 128);
    g.fillStyle = wc; g.fillRect(x0 + 64, y0 + 64, 128, 128);
    const floorC = ['#8a6446', '#a07a55', '#6e5a4c', '#9b9690', '#7a5236'][v % 5]; g.fillStyle = floorC; g.fillRect(x0 + 64, y0 + 192, 128, 64);
    for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x0 + 64, y0 + 192 + k * 8, 128, 1); }
    // achterwand: kast/schilderij/plant/bank afhankelijk van variant
    const bx = x0 + 64, by = y0 + 64;
    if (v % 3 === 0) { g.fillStyle = '#5a3c2a'; g.fillRect(bx + 14, by + 50, 46, 78); for (let k = 0; k < 4; k++) { g.fillStyle = ['#a33', '#36a', '#3a6', '#cb3'][k]; g.fillRect(bx + 18 + k * 10, by + 56, 7, 14); } g.fillStyle = '#4a3020'; g.fillRect(bx + 14, by + 74, 46, 3); }
    if (v % 3 === 1) { g.fillStyle = ['#7a8fa3', '#9a6c5a', '#6c8a6a'][v % 3]; g.fillRect(bx + 20, by + 92, 88, 30); g.fillRect(bx + 20, by + 80, 10, 42); g.fillRect(bx + 98, by + 80, 10, 42); }
    if (v % 3 === 2) { g.fillStyle = '#6b4a33'; g.fillRect(bx + 30, by + 96, 70, 6); g.fillRect(bx + 34, by + 102, 4, 26); g.fillRect(bx + 92, by + 102, 4, 26); g.fillStyle = '#ddd'; g.fillRect(bx + 50, by + 88, 18, 8); }
    g.fillStyle = '#333'; g.fillRect(bx + 70, by + 22, 36, 26); g.fillStyle = `hsl(${r() * 360},40%,55%)`; g.fillRect(bx + 72, by + 24, 32, 22); // schilderij
    if (r() < 0.6) { g.fillStyle = '#3d6b35'; g.beginPath(); g.arc(bx + 112, by + 100, 12, 0, 7); g.fill(); g.fillStyle = '#7a5a40'; g.fillRect(bx + 106, by + 108, 12, 20); }
    // lamp aan het plafond + emissie (licht in de kamer)
    g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(x0 + 128, y0 + 32, 9, 0, 7); g.fill();
    const lit = v % 2 === 0; const grd = ge.createRadialGradient(x0 + 128, y0 + 100, 4, x0 + 128, y0 + 100, 120);
    grd.addColorStop(0, lit ? 'rgba(255,214,150,0.95)' : 'rgba(255,240,220,0.7)'); grd.addColorStop(1, lit ? 'rgba(120,80,40,0.35)' : 'rgba(80,90,110,0.25)'); ge.fillStyle = grd; ge.fillRect(x0, y0, S, S);
    ge.fillStyle = 'rgba(255,240,200,1)'; ge.beginPath(); ge.arc(x0 + 128, y0 + 32, 10, 0, 7); ge.fill();
  }
  return { c, e };
}
function shopAtlas() { // 4×3 cellen, zelfde kamerdoos-indeling; achterwand = schappen/rekken per soort
  const S = 256, c = cv(S * 4, S * 3), g = c.getContext('2d'), r = mulberry(17);
  SHOP_KINDS.forEach((k, i) => {
    const x0 = (i % 4) * S, y0 = Math.floor(i / 4) * S, bx = x0 + 64, by = y0 + 64;
    const wall = { bakery: '#f2e6d0', grocery: '#eef1ee', fashion: '#f4f1ee', electronics: '#e6e9ee', restaurant: '#c9a98a', cafe: '#d8c2a6', bar: '#5a4034', pharmacy: '#eef6f0', shop: '#efece6', hotel: '#d9cdb8', bank: '#e4e6e8', lobby: '#d8d0c0' }[k];
    g.fillStyle = '#fbfaf6'; g.fillRect(x0 + 64, y0, 128, 64); g.fillStyle = shade(wall, 0.88); g.fillRect(x0, y0 + 64, 64, 128); g.fillRect(x0 + 192, y0 + 64, 64, 128); g.fillStyle = wall; g.fillRect(bx, by, 128, 128);
    g.fillStyle = k === 'bar' || k === 'restaurant' ? '#6a4a34' : '#c9c4ba'; g.fillRect(x0 + 64, y0 + 192, 128, 64);
    for (let x = 0; x < 128; x += 16) for (let y = 0; y < 64; y += 16) { g.fillStyle = ((x + y) / 16) % 2 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)'; g.fillRect(x0 + 64 + x, y0 + 192 + y, 16, 16); }
    for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 4; xx++) { const X = x0 + 64 + xx * 32, Y = y0 + 22 + yy * 12; g.fillStyle = '#fffbe8'; g.fillRect(X + 10, Y, 12, 3); } // plafondlampen
    const shelf = (cols) => { for (let row = 0; row < 4; row++) { g.fillStyle = '#8a8f94'; g.fillRect(bx + 6, by + 30 + row * 24, 116, 3); for (let p = 0; p < 14; p++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; const h = 8 + r() * 10; g.fillRect(bx + 8 + p * 8, by + 30 + row * 24 - h, 6, h); } } };
    if (k === 'bakery') { g.fillStyle = '#8a6a4a'; g.fillRect(bx + 6, by + 90, 116, 38); for (let p = 0; p < 22; p++) { g.fillStyle = ['#c98a3c', '#a86a2a', '#e0b070', '#b77a3a'][p % 4]; g.beginPath(); g.ellipse(bx + 12 + (p % 11) * 10, by + 40 + Math.floor(p / 11) * 22, 5, 4, 0, 0, 7); g.fill(); } g.fillStyle = '#ddd'; g.fillRect(bx + 6, by + 84, 116, 6); }
    else if (k === 'grocery' || k === 'pharmacy' || k === 'shop') shelf(k === 'pharmacy' ? ['#fff', '#4a9', '#e44', '#5af'] : ['#d33', '#3a3', '#fc3', '#36c', '#f80', '#eee', '#a5c']);
    else if (k === 'fashion') { g.fillStyle = '#777'; g.fillRect(bx + 8, by + 40, 112, 3); for (let p = 0; p < 12; p++) { g.fillStyle = `hsl(${r() * 360},${30 + r() * 40}%,${35 + r() * 30}%)`; g.fillRect(bx + 10 + p * 9, by + 43, 7, 34 + r() * 14); } g.fillStyle = '#ccc'; g.fillRect(bx + 50, by + 96, 28, 32); }
    else if (k === 'electronics') { for (let p = 0; p < 6; p++) { g.fillStyle = '#111'; g.fillRect(bx + 8 + (p % 3) * 40, by + 20 + Math.floor(p / 3) * 34, 34, 24); g.fillStyle = `hsl(${180 + r() * 100},60%,${40 + r() * 20}%)`; g.fillRect(bx + 10 + (p % 3) * 40, by + 22 + Math.floor(p / 3) * 34, 30, 20); } g.fillStyle = '#ddd'; g.fillRect(bx + 6, by + 96, 116, 30); }
    else if (k === 'restaurant' || k === 'cafe' || k === 'bar') { for (let p = 0; p < 3; p++) { g.fillStyle = '#5a3a26'; g.fillRect(bx + 10 + p * 40, by + 96, 28, 5); g.fillRect(bx + 22 + p * 40, by + 101, 4, 26); g.fillStyle = '#eee'; g.fillRect(bx + 14 + p * 40, by + 92, 20, 4); } if (k !== 'restaurant') { g.fillStyle = '#3a2a20'; g.fillRect(bx + 6, by + 60, 116, 24); for (let p = 0; p < 16; p++) { g.fillStyle = ['#6a3', '#a52', '#cc8', '#3a5'][p % 4]; g.fillRect(bx + 8 + p * 7, by + 30, 4, 16); } } else { g.fillStyle = '#e8dcc8'; g.fillRect(bx + 20, by + 24, 88, 30); } }
    else { g.fillStyle = '#6a5040'; g.fillRect(bx + 20, by + 84, 88, 44); g.fillStyle = '#c8b890'; g.fillRect(bx + 20, by + 80, 88, 6); g.fillStyle = '#333'; g.fillRect(bx + 44, by + 30, 40, 20); }
  });
  return { c };
}
// gevelborden: fictieve namen per soort (geen echte merken)
const NAMES = {
  bakery: ['Bakkerij De Korrel', 'Bakkerij Zeewind', 'Het Gouden Brood'], grocery: ['Buurtwinkel Kade', 'Versmarkt Noord', 'Supermarkt Strand'], fashion: ['Atelier Duin', 'Mode Marée', 'Zilt & Co'],
  electronics: ['Digitaal Huis', 'Stroom & Scherm', 'TechHaven'], restaurant: ['Brasserie De Golf', 'Restaurant Visserskaai', 'Het Anker'], cafe: ['Koffiehuis Ebbe', 'Café Vloed', 'Bar à Café Branding'],
  bar: ['Café De Meeuw', 'Taverne Strandzicht', 'Het Kompas'], pharmacy: ['Apotheek', 'Apotheek Centrum', 'Apotheek Kust'], shop: ['Boekhandel Zeemijl', 'Geschenken De Kaap', 'Winkel Branding'],
  hotel: ['Hotel Zeezicht', 'Hotel Ensorhof', 'Hotel De Pier'], bank: ['Spaarbank Kust', 'Bank Noordzee', 'Kredietkas'], lobby: ['Residentie', 'Residentie Albert', 'Residentie Duinen'],
};
const SIGN_COL = { bakery: ['#7a4a22', '#fff3d6'], grocery: ['#1f6b3a', '#ffffff'], fashion: ['#111111', '#f2e8d8'], electronics: ['#103a6b', '#ffffff'], restaurant: ['#5a1f1f', '#f6e6c8'], cafe: ['#2e4a3a', '#f4ead6'], bar: ['#2b2b2b', '#e8c56a'], pharmacy: ['#167a3a', '#ffffff'], shop: ['#3a3f6a', '#ffffff'], hotel: ['#1f2a44', '#e9d39a'], bank: ['#2a4a6a', '#ffffff'], lobby: ['#444', '#eee'] };
function signAtlas() { // 3 namen × 12 soorten, elk 512×64
  const c = cv(1536, 768), g = c.getContext('2d'), names = {};
  SHOP_KINDS.forEach((k, i) => { names[k] = NAMES[k]; NAMES[k].forEach((n, j) => { const x = j * 512, y = i * 64, [bg, fg] = SIGN_COL[k]; g.fillStyle = bg; g.fillRect(x, y, 512, 64); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, y, 512, 4);
    g.fillStyle = fg; g.font = `bold ${n.length > 18 ? 30 : 36}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + 256, y + 34); if (k === 'pharmacy') { g.fillStyle = '#2ee66a'; g.fillRect(x + 20, y + 24, 30, 10); g.fillRect(x + 30, y + 14, 10, 30); } }); });
  return { c, names };
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const r = Math.min(255, ((n >> 16) & 255) * k) | 0, gg = Math.min(255, ((n >> 8) & 255) * k) | 0, b = Math.min(255, (n & 255) * k) | 0; return `rgb(${r},${gg},${b})`; }

// ---------------------------------------------------------------- modulegeometrieën
function box(x0, x1, y0, y1, z0, z1) { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; }
function quad(a, b, c, d, uv) { // vier hoeken (tegen de klok in gezien vanaf de voorzijde)
  const g = new THREE.BufferGeometry(); const p = [...a, ...b, ...c, ...a, ...c, ...d]; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const U = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; g.setAttribute('uv', new THREE.Float32BufferAttribute([...U[0], ...U[1], ...U[2], ...U[0], ...U[2], ...U[3]], 2)); g.computeVertexNormals(); return g; }
const M = (L) => { const g = mergeGeometries(L.filter(Boolean).map(x => x.index ? x.toNonIndexed() : x)); g.userData.shared = true; return g; };
// kamerdoos achter een opening van w × h, diepte d; UV naar atlascel (u0,v0,cw,ch) in een atlas van AW×AH cellen
function roomBox(w, h, d, cell, cols, rows, zBack = 0) {
  const cu = 1 / cols, cvv = 1 / rows, u0 = (cell % cols) * cu, v0 = 1 - (Math.floor(cell / cols) + 1) * cvv; // canvas y omlaag → v omhoog
  const R = (x0, y0, x1, y1) => [[u0 + x0 * cu, v0 + (1 - y1) * cvv], [u0 + x1 * cu, v0 + (1 - y1) * cvv], [u0 + x1 * cu, v0 + (1 - y0) * cvv], [u0 + x0 * cu, v0 + (1 - y0) * cvv]];
  const x0 = -w / 2 - 0.4, x1 = w / 2 + 0.4, y0 = -0.05, y1 = h + 0.35, z0 = zBack - d, z1 = zBack; // iets breder/hoger dan de opening: geen randen zichtbaar
  return M([
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], R(0.25, 0.25, 0.75, 0.75)), // achterwand
    quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], R(0, 0.25, 0.25, 0.75)), // linkerwand (naar binnen gericht)
    quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], R(0.75, 0.25, 1, 0.75)), // rechterwand
    quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], R(0.25, 0.75, 0.75, 1)), // vloer
    quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], R(0.25, 0, 0.75, 0.25)), // plafond
  ]);
}
export const WIN = { std: [1.2, 1.55], tall: [1.0, 2.15], wide: [2.1, 1.6], small: [0.8, 0.9], door: [1.1, 2.35], bdoor: [1.0, 2.3], shop: [2.5, 2.75], band: [2.8, 1.2] };
function buildModules() {
  const mods = {}; const D = 0.24; // negdiepte (muurdikte zichtbaar)
  for (const [k, [w, h]] of Object.entries(WIN)) {
    const isDoor = k === 'door', isShop = k === 'shop', glassZ = isShop ? -0.08 : -0.12;
    const reveal = M([box(-w / 2 - 0.02, -w / 2, 0, h, -D, 0), box(w / 2, w / 2 + 0.02, 0, h, -D, 0), box(-w / 2, w / 2, h, h + 0.02, -D, 0), box(-w / 2, w / 2, -0.02, 0, -D, 0)]);
    const sill = isDoor || isShop || k === 'bdoor' ? box(-w / 2 - 0.08, w / 2 + 0.08, -0.04, 0.02, -D, 0.07) : box(-w / 2 - 0.1, w / 2 + 0.1, -0.07, 0.0, -D, 0.08);
    const lintel = isShop ? null : box(-w / 2 - 0.12, w / 2 + 0.12, h, h + 0.16, -0.02, 0.035);
    const fr = 0.055, fz0 = glassZ - 0.04, fz1 = glassZ + 0.03, frame = [box(-w / 2, -w / 2 + fr, 0, h, fz0, fz1), box(w / 2 - fr, w / 2, 0, h, fz0, fz1), box(-w / 2, w / 2, h - fr, h, fz0, fz1), box(-w / 2, w / 2, 0, fr, fz0, fz1)];
    if (k === 'std' || k === 'tall' || k === 'small') { frame.push(box(-fr / 2, fr / 2, 0, h, fz0, fz1)); frame.push(box(-w / 2, w / 2, h * 0.72, h * 0.72 + fr, fz0, fz1)); } // middenstijl + kalf
    if (k === 'wide' || k === 'band') frame.push(box(-w / 6 - fr / 2, -w / 6 + fr / 2, 0, h, fz0, fz1), box(w / 6 - fr / 2, w / 6 + fr / 2, 0, h, fz0, fz1));
    if (isShop) frame.push(box(w / 2 - 1.0, w / 2 - 1.0 + fr, 0, h, fz0, fz1), box(-w / 2, w / 2, 2.2, 2.2 + fr, fz0, fz1)); // deur in de pui + bovenlicht
    const glass = isDoor ? null : quad([-w / 2, 0, glassZ], [w / 2, 0, glassZ], [w / 2, h, glassZ], [-w / 2, h, glassZ]);
    const doorLeaf = isDoor ? M([box(-w / 2 + 0.04, w / 2 - 0.04, 0, h - 0.04, glassZ - 0.03, glassZ + 0.02), box(-w / 2 + 0.18, w / 2 - 0.18, h * 0.55, h - 0.25, glassZ + 0.02, glassZ + 0.03), box(w / 2 - 0.22, w / 2 - 0.12, h * 0.45, h * 0.45 + 0.04, glassZ + 0.02, glassZ + 0.08)]) : null;
    const curtains = !isDoor && !isShop && k !== 'band' ? M([quad([-w / 2 + 0.02, 0.05, glassZ - 0.05], [-w / 2 + w * 0.22, 0.05, glassZ - 0.05], [-w / 2 + w * 0.22, h - 0.05, glassZ - 0.05], [-w / 2 + 0.02, h - 0.05, glassZ - 0.05], [[0.97, 0.01], [0.99, 0.01], [0.99, 0.02], [0.97, 0.02]]),
      quad([w / 2 - w * 0.22, 0.05, glassZ - 0.05], [w / 2 - 0.02, 0.05, glassZ - 0.05], [w / 2 - 0.02, h - 0.05, glassZ - 0.05], [w / 2 - w * 0.22, h - 0.05, glassZ - 0.05], [[0.97, 0.01], [0.99, 0.01], [0.99, 0.02], [0.97, 0.02]])]) : null;
    const rooms = isDoor ? null : [];
    if (rooms) { if (isShop) for (let i = 0; i < SHOP_KINDS.length; i++) rooms.push(roomBox(w, h, 3.2, i, 4, 3, glassZ - 0.02)); else for (let i = 0; i < ROOM_VARIANTS; i++) rooms.push(roomBox(w, h, 2.6, i, 4, 4, glassZ - 0.02)); }
    mods[k] = { w, h, reveal: M([reveal, sill, lintel]), frame: M(frame), glass, doorLeaf, curtains, rooms };
  }
  // luifel (winkel), gevelbord, balkon
  const aw = 2.7; mods.awning = M([quad([-aw / 2, 0, 0], [aw / 2, 0, 0], [aw / 2, -0.55, 1.35], [-aw / 2, -0.55, 1.35]), quad([-aw / 2, -0.55, 1.35], [aw / 2, -0.55, 1.35], [aw / 2, -0.8, 1.35], [-aw / 2, -0.8, 1.35]), box(-aw / 2, -aw / 2 + 0.03, -0.55, 0, 0, 1.35), box(aw / 2 - 0.03, aw / 2, -0.55, 0, 0, 1.35)]);
  mods.signs = {}; SHOP_KINDS.forEach((k, i) => { mods.signs[k] = [0, 1, 2].map(j => { const u0 = j / 3, u1 = (j + 1) / 3, v1 = 1 - i / 12, v0 = 1 - (i + 1) / 12; const g = M([quad([-1.3, 0, 0.06], [1.3, 0, 0.06], [1.3, 0.42, 0.06], [-1.3, 0.42, 0.06], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])]); return g; }); });
  mods.signBack = M([box(-1.36, 1.36, -0.04, 0.46, 0, 0.055)]);
  const bw = 2.6, bd = 1.25; mods.balconySlab = M([box(-bw / 2, bw / 2, -0.16, 0, 0, bd)]);
  mods.balconyGlass = M([quad([-bw / 2 + 0.03, 0, bd - 0.04], [bw / 2 - 0.03, 0, bd - 0.04], [bw / 2 - 0.03, 1.05, bd - 0.04], [-bw / 2 + 0.03, 1.05, bd - 0.04]), quad([-bw / 2 + 0.03, 0, 0], [-bw / 2 + 0.03, 0, bd - 0.04], [-bw / 2 + 0.03, 1.05, bd - 0.04], [-bw / 2 + 0.03, 1.05, 0]), quad([bw / 2 - 0.03, 0, bd - 0.04], [bw / 2 - 0.03, 0, 0], [bw / 2 - 0.03, 1.05, 0], [bw / 2 - 0.03, 1.05, bd - 0.04])]);
  mods.balconyRail = M([box(-bw / 2, bw / 2, 1.02, 1.07, bd - 0.07, bd - 0.01), box(-bw / 2, -bw / 2 + 0.05, 1.02, 1.07, 0, bd), box(bw / 2 - 0.05, bw / 2, 1.02, 1.07, 0, bd), ...[...Array(14)].map((_, i) => box(-bw / 2 + 0.1 + i * 0.185, -bw / 2 + 0.12 + i * 0.185, 0, 1.02, bd - 0.05, bd - 0.03))]);
  // dakkapel (met raam), schoorsteen, regenpijp
  mods.dormer = M([box(-0.85, 0.85, 0, 1.5, -1.4, 0), quad([-0.95, 1.5, 0.05], [0.95, 1.5, 0.05], [0, 2.2, 0.05], [0, 2.2, 0.05])]);
  mods.chimney = M([box(-0.35, 0.35, 0, 1.4, -0.3, 0.3), box(-0.42, 0.42, 1.4, 1.5, -0.37, 0.37)]);
  return mods;
}

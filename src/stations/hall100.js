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
import { fillMat, lampMat100, registerShop, registerZone, daylightPanel, addPools, lightOwner } from './light100.js';
import { clockMat } from './oostende40.js';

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
export const HALL100 = { 'gent-sint-pieters': { len: 130, dep: 20, plaza: 64 }, 'brussel-zuid': { len: 220, dep: 34 }, 'brugge': { len: 110, dep: 18, plaza: 64 }, 'liege-guillemins': { len: 110, dep: 20, plaza: 14, cover: 70, coverLen: 260 } /* RC2+: hal + verharding onder het gewelf */,
  // Oostende (kopstation): vlak terrein voor busstation (noord) en plein; lat1 absoluut, buiten het water van Handelsdok/jachthaven (GESCHAT)
  'oostende': { pads: [{ side: 1, lat1: 74, len: 720 }, { side: -1, lat1: 56, len: 720 }] } };

const TXT = {
  nl: { counters: 'Loketten', wait: 'Wachtzaal', info: 'Info', tracks: 'Sporen  ›', exit: 'Uitgang', wc: 'WC' },
  bi: { counters: 'Loketten · Guichets', wait: 'Wachtzaal · Salle d’attente', info: 'Info', tracks: 'Sporen · Voies  ›', exit: 'Uitgang · Sortie', wc: 'WC' },
  // 10.0 RC2 Station Experience 6.0: meertalige bewegwijzering (landstaal + Engels) voor de Europese stations
  nlen: { counters: 'Kaartverkoop · Tickets', wait: 'Wachtruimte · Waiting room', info: 'Info', tracks: 'Sporen · Platforms  ›', exit: 'Uitgang · Exit', wc: 'WC' }, /* i18n-ok: bewegwijzering in de wereld (landstaal + Engels) */
  de: { counters: 'Fahrkarten · Tickets', wait: 'Wartesaal · Waiting room', info: 'Information', tracks: 'Gleise · Platforms  ›', exit: 'Ausgang · Exit', wc: 'WC' }, /* i18n-ok: bewegwijzering in de wereld (landstaal + Engels) */
  fr: { counters: 'Billets · Tickets', wait: 'Salle d’attente · Waiting room', info: 'Accueil · Info', tracks: 'Voies · Platforms  ›', exit: 'Sortie · Exit', wc: 'Toilettes' }, /* i18n-ok: bewegwijzering in de wereld (landstaal + Engels) */
  it: { counters: 'Biglietteria · Tickets', wait: 'Sala d’attesa · Waiting room', info: 'Informazioni', tracks: 'Binari · Platforms  ›', exit: 'Uscita · Exit', wc: 'WC' }, /* i18n-ok: bewegwijzering in de wereld (landstaal + Engels) */
  lu: { counters: 'Billets · Fahrkarten', wait: 'Salle d’attente · Wartesaal', info: 'Info', tracks: 'Voies · Gleise  ›', exit: 'Sortie · Ausgang', wc: 'WC' }, /* i18n-ok: bewegwijzering in de wereld (landstaal + Engels) */
};
// 10.0 RC2 Station Experience 6.0: betreedbare hal (hall100) in de gedeelde gebouwmodule (landmarks7.building) voor 24 grote
// Europese stations. len/dep = maten van het stationsgebouw in die module (test controleert dat ze overeenkomen); term = kopstation
// (hal op perronhoogte aan de kop van de sporen, alleen bereikbaar vanaf het kopperron). Indeling GESCHAT (geen bouwtekeningen).
const SHOPS6 = { nl: ['Bakkerij', 'Koffiebar', 'Krantenwinkel'], nlen: ['Bakkerij', 'Koffiebar', 'Krantenwinkel'], bi: ['Boulangerie · Bakkerij', 'Café', 'Presse · Pers'],
  de: ['Bäckerei', 'Kaffee', 'Presse'], fr: ['Boulangerie', 'Café', 'Presse'], it: ['Panetteria', 'Caffè', 'Edicola'], lu: ['Boulangerie', 'Café', 'Presse'] };
const CAFE6 = { nl: 'Stationscafé', nlen: 'Stationscafé', bi: 'Café de la Gare', de: 'Bahnhofscafé', fr: 'Buffet de la gare', it: 'Bar della stazione', lu: 'Buffet de la gare' };
export const HALL6 = {
  'leuven': { len: 90, dep: 18, lang: 'nl' }, 'mechelen': { len: 100, dep: 24, lang: 'nl' }, 'brussel-centraal': { len: 130, dep: 30, lang: 'bi' }, 'brussel-noord': { len: 120, dep: 28, lang: 'bi' },
  'amsterdam-centraal': { len: 300, dep: 26, lang: 'nlen' }, 'rotterdam-centraal': { len: 90, dep: 24, lang: 'nlen' }, 'utrecht-centraal': { len: 160, dep: 34, lang: 'nlen' }, 'eindhoven-centraal': { len: 140, dep: 18, lang: 'nlen' },
  'koln-hauptbahnhof': { len: 120, dep: 28, lang: 'de' }, 'berlin-hauptbahnhof': { len: 90, dep: 40, lang: 'de' }, 'hamburg-hauptbahnhof': { len: 140, dep: 22, lang: 'de' },
  'dusseldorf-hauptbahnhof': { len: 170, dep: 30, lang: 'de' }, 'hannover-hauptbahnhof': { len: 160, dep: 24, lang: 'de' }, 'munchen-hauptbahnhof': { len: 200, dep: 30, lang: 'de', term: true },
  'stuttgart-hauptbahnhof': { len: 160, dep: 26, lang: 'de', term: true }, 'zurich-hauptbahnhof': { len: 170, dep: 30, lang: 'de', term: true }, 'basel-sbb': { len: 200, dep: 22, lang: 'de' },
  'wien-hauptbahnhof': { len: 140, dep: 30, lang: 'de' }, 'luxembourg': { len: 120, dep: 20, lang: 'lu' }, 'lille-europe': { len: 200, dep: 20, lang: 'fr' },
  'paris-nord': { len: 180, dep: 18, lang: 'fr', term: true }, 'gare-de-lyon': { len: 150, dep: 22, lang: 'fr', term: true }, 'paris-gare-de-l-est': { len: 140, dep: 20, lang: 'fr', term: true },
  'milano-centrale': { len: 200, dep: 40, lang: 'it', term: true },
};
const ALIAS6 = { 'koln-hbf': 'koln-hauptbahnhof', 'munchen-hbf': 'munchen-hauptbahnhof', 'hannover-hbf': 'hannover-hauptbahnhof', 'luxembourg-gare-centrale': 'luxembourg' };
export const hall6Of = (id) => { const k = String(id).split(':').pop(); return HALL6[k] || HALL6[ALIAS6[k]] || null; };
// terreinvlak onder het gebouw en het plein (ook kopstations: op routes waar ze doorgaand liggen, staat het gebouw zijdelings)
for (const [k, v] of Object.entries(HALL6)) if (!HALL100[k]) HALL100[k] = { len: v.len, dep: v.dep, plaza: 30 };
for (const [a, k] of Object.entries(ALIAS6)) if (HALL100[k] && !HALL100[a]) HALL100[a] = HALL100[k];
// deurposities (a langs de gevel) die vrij blijven van middenrisaliet en torens; hal-uiteinden vóór eindtorens
export function hall6Layout(o) {
  const len = o.len, half = len / 2, cw = o.centre ? o.centre.w / 2 + 2.4 : 0, towers = (o.towers || []).map(t => ({ a: t.at * half, w: t.w ?? 7 }));
  let aEnd = half - 0.6; for (const t of towers) if (Math.abs(t.a) + t.w / 2 > half - 1.5) aEnd = Math.min(aEnd, Math.abs(t.a) - t.w / 2 - 0.4);
  const inner = towers.filter(t => Math.abs(t.a) + t.w / 2 <= half - 1.5 && Math.abs(t.a) - t.w / 2 < aEnd);
  const ok = (a) => Math.abs(a) > cw && Math.abs(a) < aEnd - 3.5 && inner.every(t => Math.abs(a - t.a) > t.w / 2 + 2.4);
  const pick = (c, n) => { const out = []; for (const a of c) if (ok(a) && out.every(b => Math.abs(b - a) > 8) && out.length < n) out.push(Math.round(a * 10) / 10); return out; };
  const L = 2 * aEnd; const cand = [0, -L / 4, L / 4, -L / 3, L / 3, -L / 6, L / 6, -L / 8, L / 8, -L * 0.4, L * 0.4];
  return { len: L, doorsOut: pick(cand, 3), doorsIn: pick(cand, 2), pillars: inner.map(t => ({ a: t.a, d: 0, w: t.w })) };
}
export const hall6Text = (lang) => ({ shops: SHOPS6[lang] || SHOPS6.nl, cafe: CAFE6[lang] || CAFE6.nl });

// automatische schuifdeur: openingsgraad naar doel (pure functie, getest). pts: punten {x,z} in stationscoördinaten,
// door: {x,z,ax} (ax 'x' = deur langs x), r: detectiestraal. Openen in ~0,6 s, sluiten na ~1,5 s vrije tijd.
export function doorStep(D, pts, dt, r = 2.6) {
  let near = false; for (const p of pts) if (Math.hypot(p.x - D.x, p.z - D.z) < r) { near = true; break; }
  D.hold = near ? 1.5 : Math.max(0, (D.hold || 0) - dt); const want = near || D.hold > 0 ? 1 : 0;
  const prev = D.open || 0; D.open = want ? Math.min(1, prev + dt / 0.6) : Math.max(0, prev - dt / 0.9);
  D.event = prev === 0 && D.open > 0 ? 'open' : prev === 1 && D.open < 1 ? 'close' : null; return D.open;
}
// rechthoek minus gaten → lijst rechthoeken (raster van breekpunten; voor vloeren met trapgaten)
export function rectMinus(r, holes) {
  const as = [r[0], r[1]], ds = [r[2], r[3]]; for (const h of holes) { for (const a of [h[0], h[1]]) if (a > r[0] && a < r[1]) as.push(a); for (const d of [h[2], h[3]]) if (d > r[2] && d < r[3]) ds.push(d); }
  as.sort((p, q) => p - q); ds.sort((p, q) => p - q); const out = [];
  for (let j = 0; j < ds.length - 1; j++) { let run = null; for (let i = 0; i < as.length - 1; i++) { const ca = (as[i] + as[i + 1]) / 2, cd = (ds[j] + ds[j + 1]) / 2; const inH = holes.some(h => ca > h[0] && ca < h[1] && cd > h[2] && cd < h[3]);
      if (!inH && as[i + 1] - as[i] > 1e-6) { if (run) run[1] = as[i + 1]; else run = [as[i], as[i + 1], ds[j], ds[j + 1]]; } else if (run) { out.push(run); run = null; } }
    if (run) out.push(run); }
  return out.filter(q => q[1] - q[0] > 0.02 && q[3] - q[2] > 0.02);
}

const ADS = [['Weekend aan zee', '#0b6e99', '#ffd166'], ['Trein + fiets', '#2a9d8f', '#ffffff'], ['Museumnacht', '#6a2c70', '#f9ed69'], ['Verse koffie · 2,50', '#7f5539', '#ede0d4'], ['Reis slim: kies daluren', '#1d3557', '#a8dadc']];

const ownMat = (...a) => colorMat(...a).clone(); // eigen kopie: hal-invullicht mag gedeelde materialen buiten niet laten gloeien
export function buildHall100(B, sv, A) {
  lightOwner(sv); const { cx, cz, len, dep } = A, s = A.s || 1, gy = A.gy ?? -0.7, Hc = A.ceil ?? 7.5, T = TXT[A.lang] || TXT.nl;
  // a = langs de gevel (stations-x − cx), d = naar buiten (weg van de sporen): stations-z = cz + s*d
  // A.axis 'z': hal ligt langs z (kopgebouw dwars op de sporen, bv. Oostende); d loopt dan langs x
  const ROT = A.axis === 'z'; const W = ROT ? (a, d) => [cx + s * d, cz + a] : (a, d) => [cx + a, cz + s * d]; const dOf = (z) => (z - cz) * s;
  const faceD = (e) => ROT ? s * e * Math.PI / 2 : (s * e > 0 ? 0 : Math.PI); // rotatie (vlak kijkt naar +d·e)
  const seatAt = (a, d, e) => { const [x, z] = W(a, d), [fx, fz] = ROT ? [s * e, 0] : [0, s * e]; return { x, z, y: gy, face: e, no: 0, yaw: Math.atan2(fz, fx), stand: { x: x + fx * 0.65, z: z + fz * 0.65 } }; };
  const box = (m, a0, a1, d0, d1, y0, y1, solid, tag) => { const [xa, za] = W(a0, d0), [xb, zb] = W(a1, d1);
    B.box(m, (xa + xb) / 2, (y0 + y1) / 2, (za + zb) / 2, Math.abs(xb - xa), y1 - y0, Math.abs(zb - za)); if (solid) sv.block(xa, xb, za, zb, y0, y1, tag); };
  const cyl = (m, a, d, y, r0, r1, h, seg = 16) => { const [x, z] = W(a, d); B.cyl(m, x, y, z, r0, r1, h, seg); };
  const yawIn = faceD(-1);   // vlak kijkt van de pleingevel naar binnen (naar de sporen)
  const yawOut = faceD(1);   // vlak kijkt van de spoorgevel naar binnen (naar het plein)
  const wallM = fillMat(ownMat(A.wall ?? 0xe6dfd2, 0.85)), ceilM = fillMat(ownMat(0xf1eee8, 0.9), 0.8), wood = fillMat(ownMat(0x7a5a3c, 0.55), 0.6),
    dark = fillMat(ownMat(0x23272c, 0.5, 0.4), 0.8), glass = mat('glass'), accent = fillMat(ownMat(A.accent ?? 0x0a3b8c, 0.5, 0.2), 0.8), lamp = lampMat100(emissiveMat(0xfff2d8, 1.5).clone()),
    steel = fillMat(ownMat(0x8c949a, 0.4, 0.75), 0.6), colM = fillMat(ownMat(A.colColor ?? (A.colStyle === 'classic' ? 0xe6dcc6 : 0x9aa1a6), A.colStyle === 'classic' ? 0.6 : 0.4, A.colStyle === 'classic' ? 0 : 0.6), 0.7),
    beamM = fillMat(ownMat(A.beamColor ?? 0xd9d3c7, 0.7), 0.7), clearGlass = clearGlassMat();
  const a0 = -len / 2 + 0.4, a1 = len / 2 - 0.4, dIn = -dep / 2 + 0.4, dOut = dep / 2 - 0.4, door = 3.5;
  const occ = []; const take = (p0, p1, q0, q1) => occ.push([Math.min(p0, p1), Math.max(p0, p1), Math.min(q0, q1), Math.max(q0, q1)]);
  const free = (p0, p1, q0, q1) => p0 > a0 && p1 < a1 && q0 > dIn && q1 < dOut && !occ.some(o => p0 < o[1] && p1 > o[0] && q0 < o[3] && q1 > o[2]);
  // ---- verticale verbinding met de onderdoorgang: bestaande trap + nieuwe roltrap + lift (met korte gang op onderdoorgangsniveau) ----
  let hole = null, esc = null, lift = null; const holes = []; const u = sv.underpass, hs = sv.nodes?.hallStair, UND = -3.2;
  if (u && hs && A.vertical !== false) { const sx0 = (u.x0 + u.x1) / 2 + 1.5 - cx, sx1 = sx0 + 3, zs = s > 0 ? sv.bz - 1 : sv.bz + 1, zTop = zs + s * 7, dTop = dOf(zTop);
    if (dTop > dIn && sx0 > a0 && sx1 < a1) { hole = { a0: sx0 - 0.1, a1: sx1 + 0.1, d1: dTop }; holes.push([hole.a0, hole.a1, dIn - 1, dTop]);
      const ex0 = u.x0 + 2.3, ex1 = ex0 + 1.3, lx0 = u.x0 + 1.6, lx1 = lx0 + 1.6, lz0 = zs + s * 7.6, lz1 = zs + s * 9.4;
      if (A.escalator !== false && ex0 - cx > a0 + 0.5 && dOf(lz1) < dOut - 4) {
        esc = sv.vert.addEscalator({ axis: 'z', a0: zs, a1: zTop, c0: ex0, c1: ex1, ya: UND, yb: gy, dir: 1, group: sv.group });
        const hz0 = Math.min(zs, zTop - s * 0.6), hz1 = Math.max(zs, zTop - s * 0.6); sv.holes.push({ x0: ex0 - 0.05, x1: ex1 + 0.05, z0: hz0, z1: hz1, levelMin: gy - 1 });
        holes.push([ex0 - cx - 0.1, ex1 - cx + 0.1, dIn - 1, dTop]);
        lift = sv.vert.addLift({ x0: lx0, x1: lx1, z0: Math.min(lz0, lz1), z1: Math.max(lz0, lz1), levels: [UND, gy], door: 'x-', group: sv.group });
        holes.push([lx0 - cx, lx1 - cx, Math.min(dOf(lz0), dOf(lz1)), Math.max(dOf(lz0), dOf(lz1))]);
        // gang op onderdoorgangsniveau naar de liftdeur (onder het plein en de halvloer)
        const pz0 = Math.min(sv.bz, lz1), pz1 = Math.max(sv.bz, lz1); sv.floor(u.x0, lx0 + 0.02, pz0, pz1, UND);
        sv.block(u.x0 - 0.1, u.x0, pz0, pz1, UND, gy, 'wall'); sv.block(lx0 - 0.05, lx0 + 0.05, Math.min(sv.bz, lz0), Math.max(sv.bz, lz0), UND, gy, 'wall');
        const tile = fillMat(ownMat(0xd8d4cc, 0.6), 0.5); const xa = u.x0, xb = lx0;
        B.box(mat('concrete'), (xa + xb) / 2, UND - 0.1, (pz0 + pz1) / 2, xb - xa, 0.2, pz1 - pz0); B.box(tile, xa - 0.05, (UND + gy) / 2, (pz0 + pz1) / 2, 0.1, gy - UND, pz1 - pz0);
        B.box(tile, xb + 0.05, (UND + gy) / 2, (Math.min(sv.bz, lz0) + Math.max(sv.bz, lz0)) / 2, 0.1, gy - UND, Math.abs(lz0 - sv.bz)); B.box(colorMat(0x8a8780, 0.8), (xa + xb) / 2, gy - 0.12, (pz0 + pz1) / 2, xb - xa, 0.1, pz1 - pz0);
        B.box(lamp, (xa + xb) / 2, gy - 0.2, (pz0 + pz1) / 2, 0.3, 0.03, pz1 - pz0 - 1);
        // borstweringen langs de roltrap in de hal en op het plein (glas + leuning)
        for (const xe of [ex0 - 0.1, ex1 + 0.1]) { sv.block(xe - 0.04, xe + 0.04, hz0, hz1, gy, gy + 1.1, 'rail'); B.box(glass, xe, gy + 0.55, (hz0 + hz1) / 2, 0.05, 1.05, hz1 - hz0); B.box(steel, xe, gy + 1.08, (hz0 + hz1) / 2, 0.07, 0.06, hz1 - hz0); }
        sv.node('hallLift', lx0 - 0.9 , gy, (lz0 + lz1) / 2); sv.node('underLift', lx0 - 0.8, UND, (lz0 + lz1) / 2); sv.node('hallEscalator', (ex0 + ex1) / 2, gy, zTop + s * 1.2);
      }
      take(Math.min(...holes.map(h => h[0])) - 1.5, hole.a1 + 1.5, dIn, Math.max(...holes.map(h => h[3])) + 2.5); } }
  // ---- vloer met gaten (natuursteen) en onderlaag ----
  const fm = fillMat(floorMat(A.floor ?? 0xb9b2a6).clone(), 0.9);
  const plane = (pa0, pa1, pd0, pd1) => { const [xa, za] = W(pa0, pd0), [xb, zb] = W(pa1, pd1), w = Math.abs(xb - xa), d = Math.abs(zb - za); if (w < 0.05 || d < 0.05) return;
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2.4, uv.getY(i) * d / 2.4);
    const m = new THREE.Mesh(g, fm); m.position.set((xa + xb) / 2, gy + 0.08, (za + zb) / 2); m.receiveShadow = true; sv.group.add(m); };
  const underM = colorMat(0x6d6a64, 0.9);
  for (const r of rectMinus([a0, a1, dIn, dOut], holes)) { plane(...r); box(underM, r[0], r[1], r[2], r[3], gy, gy + 0.075); }
  for (const a of hole ? [hole.a0 - 0.05, hole.a1 + 0.05] : []) { box(steel, a - 0.03, a + 0.03, dIn, hole.d1, gy + 0.95, gy + 1.0); const [xa, za] = W(a - 0.05, dIn), [xb, zb] = W(a + 0.05, hole.d1); sv.block(xa, xb, za, zb, gy, gy + 1.1, 'rail'); }
  // ---- plafond: laag plafond in de vleugels, hoge middenhal met daglichtkap (lantern) ----
  const L = A.lantern; const lw = L ? L.w / 2 : 0, Hh = L ? L.h : Hc;
  if (L) { box(ceilM, a0, -lw, dIn, dOut, gy + Hc, gy + Hc + 0.25); box(ceilM, lw, a1, dIn, dOut, gy + Hc, gy + Hc + 0.25);
    box(ceilM, -lw, lw, dIn, dOut, gy + Hh, gy + Hh + 0.25); for (const e of [-1, 1]) box(wallM, e * lw - 0.12, e * lw + 0.12, dIn, dOut, gy + Hc, gy + Hh);
    const sky = daylightMat(); box(sky, -lw + 2, lw - 2, dIn + 2, dOut - 2, gy + Hh - 0.05, gy + Hh - 0.01); // daglichtkap
    for (let a = -lw + 2; a <= lw - 2 + 1e-6; a += (2 * lw - 4) / 4) box(beamM, a - 0.2, a + 0.2, dIn, dOut, gy + Hh - 0.7, gy + Hh); // spanten
    for (const d of [dIn + 2, dOut - 2]) box(beamM, -lw, lw, d - 0.2, d + 0.2, gy + Hh - 0.55, gy + Hh);
  } else box(ceilM, a0, a1, dIn, dOut, gy + Hc, gy + Hc + 0.25);
  // ---- gevels binnen: wanden met deuren; glasgevel waar het gebouw een glazen pui heeft ----
  const doorsOut = A.doorsOut || [0, -len / 4, len / 4], doorsIn = A.doorsIn || [0]; const GF = A.glassFront || (A.arch ? [-A.arch.r, A.arch.r] : null);
  const gaps = (d) => d > 0 ? doorsOut.map(a => [a - door / 2, a + door / 2]) : [...doorsIn.map(a => [a - door / 2, a + door / 2]), ...(hole ? [[Math.min(...holes.map(h => h[0])) - 0.05, hole.a1]] : [])];
  const seg = (p0, p1, dd, y0, y1, solid) => { // stuk wand, met glas binnen de glasgevel (incl. stijlen)
    const parts = GF ? [[p0, Math.min(p1, GF[0]), wallM], [Math.max(p0, GF[0]), Math.min(p1, GF[1]), null], [Math.max(p0, GF[1]), p1, wallM]] : [[p0, p1, wallM]];
    for (const [q0, q1, m] of parts) { if (q1 - q0 < 0.01) continue; if (m) box(m, q0, q1, dd[0], dd[1], y0, y1, solid, 'wall');
      else { box(clearGlass, q0, q1, dd[0] + 0.1, dd[1] - 0.1, y0, y1, solid, 'wall'); for (let a = Math.ceil(q0 / 2.25) * 2.25; a < q1; a += 2.25) box(dark, a - 0.05, a + 0.05, dd[0], dd[1], y0, y1); box(dark, q0, q1, dd[0], dd[1], y1 - 0.08, y1); } } };
  const wallRun = (d) => { const g = gaps(d).sort((p, q) => p[0] - q[0]); let a = a0; const dd = d > 0 ? [d, d + 0.25] : [d - 0.25, d];
    for (const [ga, gb] of g) { if (ga > a) seg(a, ga, dd, gy, gy + Hc, true); seg(ga, gb, dd, gy + 3.0, gy + Hc, false); a = Math.max(a, gb); }
    if (a < a1) seg(a, a1, dd, gy, gy + Hc, true);
    if (L) { const yy = d > 0 && A.lanternGlass ? [gy + Hc, gy + Hh - 1.2] : null; if (yy) { box(wallM, -lw, -A.lanternGlass, dd[0], dd[1], gy + Hc, gy + Hh); box(wallM, A.lanternGlass, lw, dd[0], dd[1], gy + Hc, gy + Hh); box(clearGlass, -A.lanternGlass, A.lanternGlass, dd[0] + 0.1, dd[1] - 0.1, yy[0], yy[1]); box(wallM, -A.lanternGlass, A.lanternGlass, dd[0], dd[1], yy[1], gy + Hh);
        for (let a2 = -A.lanternGlass; a2 <= A.lanternGlass + 1e-6; a2 += A.lanternGlass / 3) box(dark, a2 - 0.06, a2 + 0.06, dd[0], dd[1], yy[0], yy[1]); }
      else box(wallM, -lw, lw, dd[0], dd[1], gy + Hc, gy + Hh); } };
  // A.arch {r, cy}: historische gevel met groot thermenvenster (halfrond boven cy) in beide gevels (Oostende); binnenbekleding als vlak met uitsparing
  const archWall = (d) => { const { r, cy } = A.arch, sh = new THREE.Shape(); sh.moveTo(a0, 0); sh.lineTo(-r, 0); sh.lineTo(-r, cy); sh.absarc(0, cy, r, Math.PI, 0, true); sh.lineTo(r, 0); sh.lineTo(a1, 0); sh.lineTo(a1, Hc);
    if (L) { sh.lineTo(lw, Hc); sh.lineTo(lw, Hh); sh.lineTo(-lw, Hh); sh.lineTo(-lw, Hc); } sh.lineTo(a0, Hc);
    for (const wa of WIN) { const hp = new THREE.Path(); hp.moveTo(wa - WG.w / 2, WG.y0); hp.lineTo(wa + WG.w / 2, WG.y0); hp.lineTo(wa + WG.w / 2, WG.y1); hp.absarc(wa, WG.y1, WG.w / 2, 0, Math.PI, false); hp.lineTo(wa - WG.w / 2, WG.y0); sh.holes.push(hp); }
    const place = (g, dd) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, z] = W(p.getX(i), dd); p.setXYZ(i, x, gy + p.getY(i), z); } g.computeVertexNormals(); return g; };
    if (!wallM2) { wallM2 = wallM.clone(); wallM2.side = THREE.DoubleSide; fillMat(wallM2); glassAr = clearGlass.clone(); glassAr.side = THREE.DoubleSide; }
    B.add(wallM2, place(new THREE.ShapeGeometry(sh, 24), d)); const DH = 3.0, g = gaps(d).sort((p, q) => p[0] - q[0]);
    const gl = new THREE.Shape(); gl.moveTo(-r, DH); gl.lineTo(r, DH); gl.lineTo(r, cy); gl.absarc(0, cy, r, 0, Math.PI, false); gl.lineTo(-r, DH); B.add(glassAr, place(new THREE.ShapeGeometry(gl, 24), d - Math.sign(d) * 0.02));
    let a = -r; for (const [ga, gb] of g) { if (gb < -r || ga > r) continue; if (ga > a) box(clearGlass, a, ga, d - 0.04, d, gy, gy + DH); a = Math.max(a, gb); } if (a < r) box(clearGlass, a, r, d - 0.04, d, gy, gy + DH);
    for (let a2 = -r; a2 <= r + 1e-6; a2 += r / 4) { const top = cy + Math.sqrt(Math.max(0, r * r - a2 * a2)), inDoor = g.some(([ga, gb]) => a2 > ga - 0.1 && a2 < gb + 0.1); box(dark, a2 - 0.06, a2 + 0.06, d - 0.08, d - 0.02, gy + (inDoor ? DH : 0), gy + top); }
    for (const yy of [DH, cy]) box(dark, -r, r, d - 0.08, d - 0.02, gy + yy - 0.06, gy + yy + 0.06);
    for (const wa of WIN) { const gw = new THREE.Shape(); gw.moveTo(wa - WG.w / 2, WG.y0); gw.lineTo(wa + WG.w / 2, WG.y0); gw.lineTo(wa + WG.w / 2, WG.y1); gw.absarc(wa, WG.y1, WG.w / 2, 0, Math.PI, false); gw.lineTo(wa - WG.w / 2, WG.y0);
      B.add(glassAr, place(new THREE.ShapeGeometry(gw, 8), d - Math.sign(d) * 0.02)); box(dark, wa - 0.04, wa + 0.04, d - 0.07, d - 0.02, gy + WG.y0, gy + WG.y1 + WG.w / 2); box(dark, wa - WG.w / 2, wa + WG.w / 2, d - 0.07, d - 0.02, gy + WG.y1 - 1.1, gy + WG.y1 - 1.02);
      box(wallM, wa - WG.w / 2 - 0.1, wa + WG.w / 2 + 0.1, d - 0.25 * Math.sign(d), d, gy + WG.y0 - 0.1, gy + WG.y0); } // vensterbank
    let b = a0; const dd = d > 0 ? [d, d + 0.25] : [d - 0.25, d]; for (const [ga, gb] of g) { if (ga > b) { const [xa, za] = W(b, dd[0]), [xb, zb] = W(ga, dd[1]); sv.block(xa, xb, za, zb, gy, gy + Hc, 'wall'); } b = Math.max(b, gb); }
    if (b < a1) { const [xa, za] = W(b, dd[0]), [xb, zb] = W(a1, dd[1]); sv.block(xa, xb, za, zb, gy, gy + Hc, 'wall'); } };
  let wallM2 = null, glassAr = null; const WG = A.winGeom || { w: 2.3, y0: 0.4, y1: 3.5 }, WIN = (A.windows || []).filter(wa => wa - WG.w / 2 > a0 + 0.3 && wa + WG.w / 2 < a1 - 0.3 && (!A.arch || Math.abs(wa) > A.arch.r + WG.w / 2 + 0.2));
  if (A.arch) { archWall(dOut); archWall(dIn); } else { wallRun(dOut); wallRun(dIn); }
  if (L && A.lanternGlass && A.porchDepth) { const g = A.lanternGlass; for (const e of [-1, 1]) box(wallM, e * g - 0.15 * e - 0.15, e * g - 0.15 * e + 0.15, dOut + 0.25, dOut + A.porchDepth, gy + 3.2, gy + Hh); box(wallM, -g, g, dOut + 0.25, dOut + A.porchDepth, gy + Hh - 1.2, gy + Hh); } // dagkanten naar het grote boogvenster
  for (const a of [a0, a1]) box(wallM, a - 0.12, a + 0.12, dIn, dOut, gy, gy + Hc, true, 'wall');
  // ---- automatische schuifdeuren (glas) in elke deuropening ----
  const doors = []; const leafM = doorGlassMat();
  for (const [list, d] of [[doorsOut, dOut + 0.12], [doorsIn, dIn - 0.12]]) for (const a of list) {
    box(dark, a - door / 2 - 0.1, a + door / 2 + 0.1, d - 0.14, d + 0.14, gy + 2.75, gy + 3.0); box(dark, a - door / 2 - 0.1, a - door / 2, d - 0.14, d + 0.14, gy, gy + 2.75); box(dark, a + door / 2, a + door / 2 + 0.1, d - 0.14, d + 0.14, gy, gy + 2.75);
    const [x, z] = W(a, d); const D = { x, z, open: 0, hold: 0, leaves: [] };
    for (const e of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(door / 2, 2.7, 0.04), leafM); if (ROT) { m.rotation.y = Math.PI / 2; m.position.set(x, gy + 1.37, z + e * door / 4); m.userData.base = z + e * door / 4; } else { m.position.set(x + e * door / 4, gy + 1.37, z); m.userData.base = x + e * door / 4; } m.userData.e = e; sv.group.add(m); D.leaves.push(m);
      const f = new THREE.Mesh(new THREE.BoxGeometry(door / 2, 0.06, 0.06), dark); f.position.set(0, -1.32, 0); m.add(f); }
    doors.push(D); take(a - door / 2 - 1, a + door / 2 + 1, d > 0 ? dOut - 4 : dIn, d > 0 ? dOut : dIn + 5); }
  sv.doors100 = doors; (sv.updaters = sv.updaters || []).push((dt, game) => {
    const pts = []; const P = game.player; if (P?.space?.kind === 'station' && P.space.sv === sv) pts.push(P.p);
    for (const ag of game.crowds?.stationAgents?.(sv) || []) if (ag.pos) pts.push(ag.pos);
    for (const D of doors) { doorStep(D, pts, dt); for (const m of D.leaves) m.position[ROT ? 'z' : 'x'] = m.userData.base + m.userData.e * D.open * door / 2 * 0.95; if (D.event) game.stationDoorSound?.(sv, D, D.event, gy); } });
  // ---- toren/portaal vóór de middendeur (Gent) ----
  if (A.porch) { const { d0, w } = A.porch; for (const d of [d0 - w / 2 - 0.04, d0 + w / 2 + 0.04]) box(dark, -door / 2, door / 2, d - 0.02, d + 0.02, gy, gy + 3.2);
    box(colorMat(0x5a5650, 0.8), -door / 2 - 0.3, door / 2 + 0.3, d0 - w / 2 - 0.1, d0 - w / 2 - 0.05, gy + 3.2, gy + 3.6); }
  for (const pl of A.pillars || []) { const h = pl.w / 2; box(wood, pl.a - h - 0.03, pl.a + h + 0.03, pl.d - h - 0.03, pl.d + h + 0.03, gy, gy + 1.1); const [xa, za] = W(pl.a - h, pl.d - h), [xb, zb] = W(pl.a + h, pl.d + h); sv.block(xa, xb, za, zb, gy, gy + Hc, 'wall'); take(pl.a - h - 0.8, pl.a + h + 0.8, pl.d - h - 0.8, pl.d + h + 0.8); }
  for (const d of [dIn, dOut]) { const g = gaps(d).concat(GF ? [GF] : [], (A.arch ? WIN : []).map(wa => [wa - WG.w / 2 - 0.1, wa + WG.w / 2 + 0.1])).sort((p, q) => p[0] - q[0]), dd = d > 0 ? dOut - 0.02 : dIn + 0.02; let a = a0; // lambrisering, niet door deuropeningen of glasgevels
    for (const [ga, gb] of g) { if (ga > a) box(wood, a, ga, dd - 0.03, dd + 0.03, gy, gy + 1.1); a = Math.max(a, gb); } if (a < a1) box(wood, a, a1, dd - 0.03, dd + 0.03, gy, gy + 1.1); }
  // ---- loketten (reiscentrum): balie, glas, bediende ruimte, personeel, interactie 'travelcenter' ----
  let kA = A.countersAt ?? -len / 2 + 4; const kL = A.countersLen ?? Math.min(18, len / 4);
  if (hole && kA < hole.a1 + 1 && kA + kL > Math.min(...holes.map(h => h[0])) - 1) kA = hole.a1 + 1.5;
  const kB = kA + kL, kd = dIn + 3.2, n = Math.max(3, Math.round((kB - kA) / 3.2));
  box(wood, kA, kB, kd - 0.4, kd + 0.4, gy, gy + 1.1, true, 'counter'); box(colorMat(0xd9d4c8, 0.3), kA, kB, kd - 0.45, kd + 0.45, gy + 1.1, gy + 1.16);
  box(glass, kA, kB, kd - 0.05, kd + 0.05, gy + 1.16, gy + 2.6); box(dark, kA, kB, kd - 0.1, kd + 0.1, gy + 2.6, gy + 3.1);
  const staff = [];
  for (let i = 0; i <= n; i++) { const a = kA + (kB - kA) * i / n; box(dark, a - 0.04, a + 0.04, kd - 0.1, kd + 0.1, gy + 1.16, gy + 2.6); }
  for (let i = 0; i < n; i++) { const a = kA + (kB - kA) * (i + 0.5) / n; box(colorMat(0x1b1f24, 0.4), a - 0.3, a + 0.3, kd - 0.7, kd - 0.3, gy + 1.16, gy + 1.5);
    box(colorMat(0x3a3f46, 0.7), a - 0.25, a + 0.25, kd - 1.4, kd - 0.95, gy, gy + 0.9);
    { const [x, z] = W(a, kd - 1.15); staff.push({ x, y: gy, z, yaw: yawOut, role: 'loket', zone: 'counters' }); }
    const [x, z] = W(a, kd + 1.0); sv.inter.push({ kind: 'travelcenter', x, y: gy, z, label: T.counters }); }
  { const [xa, za] = W(kA, dIn), [xb, zb] = W(kB, kd - 0.4); sv.block(xa, xb, za, zb, gy, gy + 3, 'staff'); }
  { const [x, z] = W((kA + kB) / 2, kd + 0.12); sv.sign(T.counters, x, gy + 2.85, z, yawOut, Math.min(9, kB - kA - 1), 0.42); }
  take(kA - 0.5, kB + 0.5, dIn, kd + 2.5);
  // ---- kaartautomaten met eigen scherm (UI via 'ticket') ----
  let mA = A.machinesAt ?? kB + 2; if (hole && mA < hole.a1 + 1 && mA + 6.4 > Math.min(...holes.map(h => h[0])) - 1) mA = hole.a1 + 1.5; if (Math.abs(mA + 3.2) < 3.2 + door / 2 + 0.6) mA = door / 2 + 1;
  for (let k = 0; k < 4; k++) { const [x, z] = W(mA + k * 1.6, dIn + 0.7); sv.ticketMachine(x, gy, z, yawOut); }
  take(mA - 1, mA + 5.8, dIn, dIn + 2.6);
  // ---- infobalie met medewerker (interactie 'info') ----
  { let ia = -len / 2 + Math.min(30, len * 0.3); if (!free(ia - 2.5, ia + 2.5, -1.6, 1.6)) ia = 0 - (lw || 6) - 6;
    box(accent, ia - 1.6, ia + 1.6, -0.6, 0.6, gy, gy + 1.05, true, 'counter'); box(colorMat(0xeeeeee, 0.3), ia - 1.65, ia + 1.65, -0.65, 0.65, gy + 1.05, gy + 1.1);
    const [x, z] = W(ia, 0); sv.sign(T.info, x, gy + 2.6, z, yawIn, 1.6, 0.5, { bg: '#ffffff', fg: '#0a3b8c', border: '#0a3b8c' });
    { const [sx, sz] = W(ia, 1.05); staff.push({ x: sx, y: gy, z: sz, yaw: yawIn, role: 'info', zone: 'counters', behind: true }); }
    { const [px, pz] = W(ia, -1.4); sv.inter.push({ kind: 'info', x: px, y: gy, z: pz, label: T.info }); } take(ia - 2.5, ia + 2.5, -1.8, 1.8); }
  { const wa = a1 - 4; box(colorMat(0xdedad2, 0.8), wa - 2.5, wa + 2.5, dIn + 0.3, dIn + 0.5, gy, gy + 2.8, true, 'wall'); const [x, z] = W(wa, dIn + 0.55); sv.sign(T.wc, x, gy + 3.1, z, yawOut, 0.8, 0.5);
    sv.inter.push({ kind: 'wc', x, y: gy, z: z + s * 0.8 }); take(wa - 3, wa + 3, dIn, dIn + 2.2); }
  // ---- vertrek- en aankomstborden, richtingborden ----
  { const [x, z] = W(-4.5, dIn + 0.3); sv.board(x, gy + Math.min(Hc - 1.6, 5.2), z, yawOut, 6); { const [bx2, bz2] = W(-4.5, dIn + 6); sv.node('boardSpot', bx2, gy, bz2); } }
  { const [x, z] = W(4.5, dIn + 0.3); sv.board(x, gy + Math.min(Hc - 1.6, 5.2), z, yawOut, 6, 'arrivals'); }
  { const [x, z] = W(0, dIn + 0.32); sv.sign(T.tracks, x, gy + 3.25, z, yawOut, 3.2, 0.42, { bg: '#ffd200', fg: '#111', border: '#111' }); }
  { const [x, z] = W(0, dOut - 0.32); sv.sign(T.exit, x, gy + 3.35, z, yawIn, 3.0, 0.42, { bg: '#2e7d32', fg: '#fff', border: '#fff' }); }
  // ---- wachtzaal (gaat 's nachts dicht: deur wordt een botsvlak) ----
  const wA = len / 4 + door, wB = Math.min(a1 - 9, wA + 16), wd0 = dIn + 1.5, wd1 = Math.min(dOut - 6.5, wd0 + 7);
  if (wB - wA > 6 && wd1 - wd0 > 3) {
    box(glass, wA, (wA + wB) / 2 - 1, wd1, wd1 + 0.06, gy, gy + 2.6, true, 'wall'); box(glass, (wA + wB) / 2 + 1, wB, wd1, wd1 + 0.06, gy, gy + 2.6, true, 'wall');
    box(glass, wA - 0.06, wA, wd0 - 1.1, wd1, gy, gy + 2.6, true, 'wall');
    for (let a = wA + 1.5; a < wB - 1; a += 2.6) for (const d of [wd0 + 1.2, wd0 + 3.6]) if (d < wd1 - 0.8) { box(wood, a - 1.0, a + 1.0, d - 0.25, d + 0.25, gy + 0.42, gy + 0.5, true, 'bench'); box(wood, a - 1.0, a + 1.0, d + 0.23, d + 0.27, gy + 0.5, gy + 0.95); box(dark, a - 0.05, a + 0.05, d - 0.2, d + 0.2, gy, gy + 0.42);
      for (const o of [-0.6, 0, 0.6]) { const st2 = seatAt(a + o, d - 0.05, -1); sv.inter.push({ kind: 'seat', seat: st2, x: st2.x, y: gy, z: st2.z }); } }
    const [x, z] = W((wA + wB) / 2, wd1 + 0.1); sv.sign(T.wait, x, gy + 2.95, z, yawIn, 4.2, 0.42); { const [wx, wz] = W((wA + wB) / 2, wd1 - 3); sv.node('waitroom', wx, gy, wz); }
    const [dx0, dz0] = W((wA + wB) / 2 - 1, wd1), [dx1, dz1] = W((wA + wB) / 2 + 1, wd1 + 0.06); const shut = { x0: Math.min(dx0, dx1), x1: Math.max(dx0, dx1), z0: Math.min(dz0, dz1), z1: Math.max(dz0, dz1), y0: gy, y1: gy + 2.6, tag: 'closed' };
    const sm = new THREE.Mesh(new THREE.BoxGeometry(2, 2.5, 0.05), doorGlassMat()); sm.position.set((dx0 + dx1) / 2, gy + 1.25, (dz0 + dz1) / 2); sm.visible = false; sv.group.add(sm);
    registerZone('waitroom', (open) => { sm.visible = !open; const i = sv.blocks.indexOf(shut); if (!open && i < 0) sv.blocks.push(shut); if (open && i >= 0) sv.blocks.splice(i, 1); sv._blockIndex = null; });
    take(wA - 0.5, wB + 0.5, wd0 - 1.5, wd1 + 1.5); }
  // ---- winkels aan de pleingevel (verlichting volgt openingsuren) ----
  const shops = A.shops || ['Bakkerij', 'Koffiebar', 'Krantenwinkel']; let placed = 0;
  const putShop = (nm, a) => { const [x, z] = W(a, dOut - 5.4); sv.shop(nm, x, gy, z, yawIn, { D: 4.8, H: 3.4 });
    if (sv.lastShopMats) registerShop(sv.lastShopMats, /koffie|caf/i.test(nm)); { const [qx, qz] = W(a - 2.2, dOut - 4.2); staff.push({ x: qx, y: gy, z: qz, yaw: yawIn, role: 'winkel', zone: 'shop' }); } take(a - 3.9, a + 3.9, dOut - 6.4, dOut); placed++; };
  const left = [];
  shops.forEach((nm, i) => { const a = len / 4 + door / 2 + 6 + i * 8.6; if (a + 4 > a1 || !free(a - 3.8, a + 3.8, dOut - 5.6, dOut - 0.1)) { left.push(nm); return; } putShop(nm, a); });
  // ---- café met terras (interactie 'restaurant', type café) aan de linker pleingevel ----
  { const cw = 10, cand = [-len / 4 - door / 2 - 3 - cw, -len / 4 + door / 2 + 1.5, door / 2 + 1.5, -door / 2 - 1.5 - cw, len / 4 + door / 2 + 1.5]; const cA = cand.find(c => free(c - 0.5, c + cw + 0.5, dOut - 9.5, dOut - 0.1)); if (cA != null) {
      const cafeM = fillMat(ownMat(A.cafeColor ?? 0x5b3a29, 0.6), 0.8), top = fillMat(ownMat(0xeae4d8, 0.35), 0.8);
      box(cafeM, cA, cA + cw, dOut - 1.6, dOut - 0.8, gy, gy + 1.05, true, 'counter'); box(top, cA - 0.05, cA + cw + 0.05, dOut - 1.65, dOut - 0.75, gy + 1.05, gy + 1.1);
      box(colorMat(0x2b2b2b, 0.5, 0.4), cA + 1, cA + 2.2, dOut - 1.4, dOut - 1.0, gy + 1.1, gy + 1.55); // koffiemachine
      box(colorMat(0x3b2a20, 0.7), cA, cA + cw, dOut - 0.4, dOut - 0.3, gy + 1.2, gy + 2.6); // achterwand met schappen
      for (let k = 0; k < 3; k++) box(top, cA + 0.3, cA + cw - 0.3, dOut - 0.55, dOut - 0.3, gy + 1.5 + k * 0.4, gy + 1.53 + k * 0.4);
      const cafeLight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 1.3 }); box(cafeLight, cA + 0.5, cA + cw - 0.5, dOut - 1.4, dOut - 1.0, gy + 2.95, gy + 3.0);
      registerShop([cafeLight], true);
      { const [x, z] = W(cA + cw / 2, dOut - 0.33); sv.sign(A.cafe || 'Stationscafé', x, gy + 3.15, z, yawIn, 4.5, 0.6, { bg: '#3b2a20', fg: '#f2e3c6', border: '#c9a24a' }); }
      { const [x, z] = W(cA + cw / 2, dOut - 2.4); sv.inter.push({ kind: 'restaurant', name: A.cafe || 'Stationscafé', type: 'cafe', x, y: gy, z }); }
      { const [x, z] = W(cA + 3.5, dOut - 0.9); staff.push({ x, y: gy, z, yaw: yawIn, role: 'café', zone: 'cafe', behind: true }); }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const ta = cA + 1.4 + i * 2.4, td = dOut - 4.2 - j * 2.4; cyl(top, ta, td, gy + 0.74, 0.38, 0.38, 0.04, 14); cyl(dark, ta, td, gy + 0.37, 0.04, 0.04, 0.72, 6); cyl(dark, ta, td, gy + 0.02, 0.25, 0.25, 0.03, 10);
        const [xa, za] = W(ta - 0.4, td - 0.4), [xb, zb] = W(ta + 0.4, td + 0.4); sv.block(xa, xb, za, zb, gy, gy + 0.75, 'table');
        for (const e of [-1, 1]) { box(cafeM, ta + e * 0.62 - 0.2, ta + e * 0.62 + 0.2, td - 0.2, td + 0.2, gy + 0.43, gy + 0.47); box(cafeM, ta + e * 0.8 - 0.02, ta + e * 0.8 + 0.02, td - 0.2, td + 0.2, gy + 0.47, gy + 0.9); for (const q of [-0.16, 0.16]) box(dark, ta + e * 0.62 - 0.02, ta + e * 0.62 + 0.02, td + q - 0.02, td + q + 0.02, gy, gy + 0.43);
          const [x, z] = W(ta + e * 0.62, td), [tx, tz] = W(ta, td), yw = Math.atan2(tz - z, tx - x); sv.inter.push({ kind: 'seat', seat: { x, z, y: gy, face: 1, no: 0, yaw: yw, stand: { x: x - Math.cos(yw) * 0.6, z: z - Math.sin(yw) * 0.6 } }, x, y: gy, z }); } }
      sv.node('cafe', ...[W(cA + cw / 2, dOut - 6)[0], gy, W(cA + cw / 2, dOut - 6)[1]]); take(cA - 0.5, cA + cw + 0.5, dOut - 9.5, dOut); } }
  /* RC2: winkels die niet op hun vaste plek passen (ondiepe hal, trap/lift ervoor) zoeken een andere vrije plek aan de pleingevel,
     pas na het café zodat dat zijn plek houdt. Hallen waar alles al paste, blijven ongewijzigd. */
  for (const nm of left) { for (let a = a0 + 4.5; a + 4 <= a1; a += 1.5) { if (free(a - 3.8, a + 3.8, dOut - 5.6, dOut - 0.1)) { putShop(nm, a); break; } } }
  // ---- kolommen met liggers (stijl per station), daarna banken/vuilbakken/reclame in vrije traveeën ----
  const step = A.colStep ?? 8, rowD = Math.round(dep * 0.24 * 10) / 10, cols = [];
  for (const d of [-rowD, rowD]) { box(beamM, a0, a1, d - 0.25, d + 0.25, gy + Hc - 0.55, gy + Hc); // langsligger
    for (let a = a0 + step / 2; a < a1 - 1; a += step) { if (L && Math.abs(a) < lw + 0.5) continue; if (!free(a - 0.6, a + 0.6, d - 0.6, d + 0.6)) continue; cols.push([a, d]); } }
  for (let a = a0 + step / 2; a < a1 - 1; a += step) { if (L && Math.abs(a) < lw + 0.5) continue; box(beamM, a - 0.18, a + 0.18, dIn, dOut, gy + Hc - 0.45, gy + Hc); } // dwarsliggers
  for (const [a, d] of cols) { const st = A.colStyle || 'modern';
    if (st === 'classic') { box(colM, a - 0.45, a + 0.45, d - 0.45, d + 0.45, gy, gy + 0.5); cyl(colM, a, d, gy + 0.5 + (Hc - 1.4) / 2, 0.28, 0.32, Hc - 1.4, 20); cyl(colM, a, d, gy + Hc - 0.75, 0.42, 0.3, 0.3, 20); box(colM, a - 0.5, a + 0.5, d - 0.5, d + 0.5, gy + Hc - 0.6, gy + Hc - 0.45); }
    else if (st === 'steel') { box(colM, a - 0.2, a + 0.2, d - 0.04, d + 0.04, gy, gy + Hc); for (const e of [-1, 1]) box(colM, a - 0.2, a + 0.2, d + e * 0.18 - 0.03, d + e * 0.18 + 0.03, gy, gy + Hc); box(steel, a - 0.3, a + 0.3, d - 0.3, d + 0.3, gy, gy + 0.08); }
    else { cyl(colM, a, d, gy + Hc / 2, 0.26, 0.26, Hc, 20); cyl(steel, a, d, gy + 0.06, 0.34, 0.34, 0.12, 20); cyl(steel, a, d, gy + Hc - 0.5, 0.3, 0.3, 0.1, 20); }
    const [xa, za] = W(a - 0.35, d - 0.35), [xb, zb] = W(a + 0.35, d + 0.35); sv.block(xa, xb, za, zb, gy, gy + Hc, 'column'); take(a - 0.55, a + 0.55, d - 0.55, d + 0.55); }
  // banken rug-aan-rug tussen de kolommen, met vuilbak; reclamezuil om de 3 traveeën
  let benchN = 0, adN = 0; const benchM = fillMat(ownMat(0x5d6b73, 0.5, 0.5), 0.8), binM = fillMat(ownMat(0x3c4a3f, 0.6, 0.3), 0.8);
  for (const d of [-rowD, rowD]) for (let a = a0 + step; a < a1 - step / 2; a += step) {
    if (L && Math.abs(a) < lw) continue; if (!free(a - 1.6, a + 1.6, d - 1.2, d + 1.2)) continue; const k = Math.round((a - a0) / step);
    if (k % 3 === 1) { box(colorMat(0x2b2f33, 0.5, 0.4), a - 0.6, a + 0.6, d - 0.2, d + 0.2, gy, gy + 2.2, true, 'ad'); const ad = ADS[adN++ % ADS.length];
      for (const e of [-1, 1]) { const [x, z] = W(a, d + e * 0.21); const mm = sv.sign(ad[0], x, gy + 1.25, z, e > 0 ? yawIn + Math.PI : yawIn, 1.0, 1.7, { bg: ad[1], fg: ad[2], border: ad[2], bw: 6 }); if (mm?.material) mm.material.emissiveIntensity = 0.45; }
      take(a - 0.8, a + 0.8, d - 0.6, d + 0.6); continue; }
    for (const e of [-1, 1]) { const bd = d + e * 0.45; box(benchM, a - 1.3, a + 1.3, bd - 0.22, bd + 0.22, gy + 0.43, gy + 0.48, true, 'bench'); box(benchM, a - 1.3, a + 1.3, d - 0.03, d + 0.03, gy + 0.48, gy + 0.9);
      for (const q of [-1.1, 1.1]) box(dark, a + q - 0.04, a + q + 0.04, bd - 0.18, bd + 0.18, gy, gy + 0.43);
      for (const o of [-0.8, 0, 0.8]) { const st2 = seatAt(a + o, bd + e * 0.05, e); sv.inter.push({ kind: 'seat', seat: st2, x: st2.x, y: gy, z: st2.z }); } }
    cyl(binM, a + 1.75, d, gy + 0.45, 0.22, 0.2, 0.9, 12); cyl(dark, a + 1.75, d, gy + 0.92, 0.23, 0.23, 0.05, 12); { const [x, z] = W(a + 1.75, d); sv.block(x - 0.25, x + 0.25, z - 0.25, z + 0.25, gy, gy + 0.95, 'bin'); }
    take(a - 1.6, a + 2.1, d - 1.1, d + 1.1); benchN++; }
  // ---- hangende klokken (speltijd) en hangende richtingborden ----
  const clockAt = (a, d, r = 0.55) => { const [x, z] = W(a, d); const cm = clockMat(); for (const e of [-1, 1]) { const g = new THREE.CircleGeometry(r, 32); const m = new THREE.Mesh(g, cm); const [cxp, czp] = W(a, d + e * 0.06); m.position.set(cxp, gy + 3.6, czp); m.rotation.y = faceD(e); sv.group.add(m); }
    B.cyl(dark, x, gy + 3.6, z, r + 0.06, r + 0.06, 0.1, 32, ROT ? 'x' : 'z'); B.box(steel, x, gy + 3.6 + (Hc - 3.6) / 2 + r / 2, z, 0.04, Hc - 3.6 - r, 0.04); };
  clockAt(0, 0, L ? 0.8 : 0.55); clockAt(-len / 4, 0); clockAt(len / 4, 0);
  const hang = (a, d, txt, o) => { const [x, z] = W(a, d); for (const e of [-1, 1]) { const [hx, hz] = W(a, d + e * 0.03); sv.sign(txt, hx, gy + 3.9, hz, faceD(e), 2.6, 0.5, o); } B.box(steel, x, gy + 3.9 + (Hc - 3.9) / 2 + 0.25, z, 0.03, Hc - 4.15, 0.03); };
  const yel = { bg: '#ffd200', fg: '#111', border: '#111' };
  hang(-len / 8, -rowD / 2, T.tracks, yel); hang(len / 8, -rowD / 2, T.tracks, yel); hang(kA + kL / 2, 0, T.counters + '  ‹', yel); if (lift) hang(lift.cx - cx + 3, dOf(lift.cz), 'Lift · ' + (A.lang === 'bi' ? 'Ascenseur' : 'Roltrap'), yel);
  // ---- verlichting: lichtpanelen tussen de liggers ----
  for (let a = a0 + step; a < a1 - 1; a += step) { if (L && Math.abs(a) < lw) continue; for (const d of [0, -(rowD + dep / 2) / 2, (rowD + dep / 2) / 2]) box(lamp, a - step / 2 + 1.2, a + step / 2 - 1.2, d - 0.25, d + 0.25, gy + Hc - 0.47, gy + Hc - 0.45); }
  if (L) for (const a of [-lw / 2, lw / 2]) for (const d of [-rowD, rowD]) { const [x, z] = W(a, d); B.cyl(lamp, x, gy + Hc + 0.4, z, 0.45, 0.45, 0.25, 16); B.box(steel, x, gy + Hc + 0.5 + (Hh - Hc - 0.5) / 2, z, 0.03, Hh - Hc - 0.5, 0.03); }
  // ---- eigen bestrating van het stationsplein (A.plaza = diepte in m vanaf de pleingevel; GESCHAT, niet ingemeten) ----
  if (A.plaza) { const pm = fillMat(floorMat(A.plazaColor ?? 0x8f8a82).clone(), 0.25), d0 = dep / 2 + 0.3, d1 = dep / 2 + A.plaza, pa0 = -len / 2 - 10, pa1 = len / 2 + 10;
    const [xa, za] = W(pa0, d0), [xb, zb] = W(pa1, d1), w = Math.abs(xb - xa), dd = Math.abs(zb - za); const g = new THREE.PlaneGeometry(w, dd); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3.2, uv.getY(i) * dd / 3.2);
    const m = new THREE.Mesh(g, pm); m.position.set((xa + xb) / 2, gy + 0.025, (za + zb) / 2); m.receiveShadow = true; m.name = 'plaza100'; sv.group.add(m); sv.floor(Math.min(xa, xb), Math.max(xa, xb), Math.min(za, zb), Math.max(za, zb), gy); }
  // ---- plein: lantaarns met lichtplassen (één InstancedMesh); bestaande lantaarns (Brussel-Zuid) krijgen alleen een lichtplas ----
  if (A.poolRow) { const pts = [], postM = colorMat(0x26292c, 0.6, 0.4);
    for (const R of [].concat(A.poolRow)) for (let a = R.from; a <= R.to + 1e-6; a += R.step) { const [x, z] = W(a, R.d); if (R.posts !== false) { B.cyl(postM, x, gy + 3, z, 0.08, 0.12, 6, 8); B.box(mat('lampWarm'), x, gy + 6.05, z, 0.9, 0.16, 0.35); B.box(postM, x, gy + 6.18, z, 1.0, 0.08, 0.42); sv.block(x - 0.15, x + 0.15, z - 0.15, z + 0.15, gy, gy + 6, 'lamp'); }
      pts.push({ x, y: gy, z, r: R.r ?? 7 }); }
    // ook onder de luifel/ingang en binnen bij de deuren een zwakke lichtplas
    for (const a of doorsOut) { const [x, z] = W(a, dOut + 3); pts.push({ x, y: gy, z, r: 4.5 }); }
    addPools(sv.group, pts); }
  // ---- personeel (getoond door de crowd-module als stilstaande figuren) en knopen ----
  sv.staff100 = staff;
  { const [x, z] = W(0, 0); sv.node('hall', x, gy, z); } { const [x, z] = W(mA + 2.4, dIn + 2); sv.node('machines', x, gy, z); }
  { const [x, z] = W((kA + kB) / 2, kd + 2); sv.node('counters', x, gy, z); }
  { const [xa, za] = W(-len / 2, -dep / 2), [xb, zb] = W(len / 2, dep / 2); sv.hallRect100 = { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb), y: gy }; }
  return { hole, counters: n, shops: placed, columns: cols.length, benches: benchN, doors: doors.length, escalator: !!esc, lift: !!lift, staff: staff.length };
}

// helder (doorzichtig) glas voor gevels en deuren
let CG = null, DG = null;
function clearGlassMat() { return CG || (CG = new THREE.MeshStandardMaterial({ color: 0xcfe3ea, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false })); }
function doorGlassMat() { return DG || (DG = new THREE.MeshStandardMaterial({ color: 0xd5e6ee, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false })); }
function daylightMat() { return daylightPanel(new THREE.MeshStandardMaterial({ color: 0xe8f1f6, emissive: 0xdfeefa, emissiveIntensity: 1.0, roughness: 0.4 })); } // per hal (vrijgegeven bij dispose)

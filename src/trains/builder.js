// Procedurele treinmodellen. Elk rijtuigtype wordt één keer per livery opgebouwd (gecachte, samengevoegde geometrie);
// instanties delen geometrie en materialen. Deuren, wielstellen, pantografen en lampen zijn aparte meshes voor animatie.
import { _t } from '../core/i18n.js';
import { liveryKey } from './liveries.js';
import * as THREE from 'three';
import { Batch, mergeGeometries } from '../rendering/geo.js';
import { sectionPts, loftGeo, NOSES } from './shapes.js';
import { lerp } from '../core/util.js';
import { modelFor, liveryModelFor } from './glbTrains.js';

const CACHE = new Map(), MATC = new Map();
function paint(hex, vc = false) { const k = hex + (vc ? 'v' : ''); if (!MATC.has(k)) MATC.set(k, new THREE.MeshPhysicalMaterial({ color: vc ? 0xffffff : hex, vertexColors: vc, roughness: 0.32, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.25 })); return MATC.get(k); }
function plain(hex, rough = 0.7, metal = 0.2) { const k = 'p' + hex + rough + metal; if (!MATC.has(k)) MATC.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal })); return MATC.get(k); }
// 10.0: fysisch glas (diëlektrisch, IOR 1,52) i.p.v. de 'metallic'-benadering: weinig weerkaatsing loodrecht, sterk onder een
// scherpe hoek (Fresnel); de clearcoat-laag geeft de scherpe spiegeling van lucht en omgeving, de donkere basis het interieur
export const TRAIN_GLASS = new THREE.MeshPhysicalMaterial({ color: 0x0c1217, roughness: 0.05, metalness: 0, ior: 1.52, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffd9a0, emissiveIntensity: 0, envMapIntensity: 1.7 });
TRAIN_GLASS.name = 'trainGlass';
// 9.6: doorkijkglas (getint, licht reflecterend) – vervangt TRAIN_GLASS op rijtuigen met interieur als de camera buiten en dichtbij is
export const SEE_GLASS = new THREE.MeshPhysicalMaterial({ color: 0x22323a, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.3, specularIntensity: 1 }); SEE_GLASS.name = 'seeGlass';
export const LAMP = { head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 3 }), tail: new THREE.MeshStandardMaterial({ color: 0xff1a10, emissive: 0xff1a10, emissiveIntensity: 3 }), off: new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.2 }) };
const GREYU = plain(0x2b2d31, 0.85, 0.3), BLACK = plain(0x0d0e10, 0.6, 0.2), STEEL = plain(0x6f767c, 0.4, 0.8), RUBBER = plain(0x111111, 0.95, 0);
const C = (h) => new THREE.Color(h);
const hex = (s) => typeof s === 'string' ? parseInt(s.replace('#', ''), 16) : s;

// ----------------- definities per rijtuigcode -----------------
export const carLen = (train, code) => (train.carLen && train.carLen[code]) || train.carLengths[code];
export function carDef(code, train) { return def(code, train); }
function def(code, train) { // per-trein maataanpassing (bv. meterspoor RhB: smaller en lager)
  const d = def0(code, train), b = train.body; if (d && train.shape) applyShape(d, code, train);
  if (!b || !d) return d;
  if (b.W) { const k = b.W / 2.92; d.W *= k; } if (b.H) { d.H *= b.H; } d.gaugeHalf = train.narrow ? 0.5 : 0.7175; return d;
}
// 9.0: per-trein vorm (data/trains.json → shape): eigen neusparameters, ramen, deuren, dak, lampen.
// shape = { nose:{...}, all:{...}, head:{...}, mid:{...}, codes:{<code>:{...}} }; doorsRel/bogiesRel = fracties van de rijtuiglengte.
// Treinen die dezelfde rijtuigcodes delen, krijgen zo een eigen geometrie (niet alleen een andere kleur).
function applyShape(d, code, train) {
  const sh = train.shape, base = code.replace(/R$/, ''), Lc = carLen(train, code); const head = base === String(train.formation?.[0] || '').replace(/R$/, ''); // kopvoertuig = eerste rijtuig van de formatie
  const o = { ...(sh.all || {}), ...((head ? sh.head : sh.mid) || {}), ...((sh.codes || {})[base] || {}) };
  if (o.doorsRel) { o.doors = o.doorsRel.map(f => f * Lc); delete o.doorsRel; } if (o.bogiesRel) { o.bogies = o.bogiesRel.map(f => f * Lc); delete o.bogiesRel; }
  if (o.stripesHex) { o.stripes = o.stripesHex.map(s => ({ ...s, c: hex(s.c) })); delete o.stripesHex; }
  Object.assign(d, o); if (d.noseF && sh.nose && head && !o.noseP) d.noseP = sh.nose; d.shapeId = train.id;
}
function def0(code, train) {
  const lv = train.livery, Lc = carLen(train, code);
  const base = code.replace(/R$/, '');
  const coach = (o) => ({ kind: 'coach', W: 2.82, H: 3.0, by: 1.08, r: 0.7, tumble: 0.08, win: [{ y: 1.05, h: 0.85, single: 1.15, pitch: 1.8 }], doors: [-Lc / 2 + 1.25, Lc / 2 - 1.25], doorH: 2.0, bogies: [Lc / 2 - 3.6, -Lc / 2 + 3.6], color: hex(lv.body), stripes: lv.stripe ? [{ y: 0.3, h: 0.2, c: hex(lv.stripe) }] : [], buffers: true, gangway: true, ...o });
  const ice = (o) => ({ kind: 'coach', W: 2.95, H: 3.0, by: 0.98, r: 0.85, tumble: 0.07, win: [{ y: 1.0, h: 0.9 }], doors: [-Lc / 2 + 2.5], doorH: 2.0, bogies: [Lc / 2 - 3.5, -Lc / 2 + 3.5], color: hex(lv.body), stripes: [{ y: 0.3, h: 0.22, c: hex(lv.stripe) }], gangway: true, ...o });
  const emu = (o) => ({ kind: 'coach', W: 2.92, H: 3.0, by: 0.92, r: 0.6, tumble: 0.06, win: [{ y: 1.02, h: 0.95 }], doors: [-Lc / 4, Lc / 4], doorH: 2.0, bogies: [Lc / 2 - 2.4, -Lc / 2 + 2.4], color: hex(lv.body), stripes: [{ y: 0.12, h: 0.55, c: hex(lv.stripe) }], gangway: true, ...o });
  const dostoB = (o) => ({ kind: 'coach', W: 2.8, H: 4.05, by: 0.58, r: 0.75, tumble: 0.05, win: [{ y: 0.78, h: 0.82, single: 1.4, pitch: 2.1 }, { y: 2.45, h: 0.82, single: 1.4, pitch: 2.1 }], doors: [-Lc / 2 + 5.8, Lc / 2 - 5.8], doorH: 1.95, doorY: 0.2, bogies: [Lc / 2 - 2.6, -(Lc / 2 - 2.6)], color: hex(lv.body), stripes: [{ y: 0.02, h: 0.32, c: hex(lv.stripe) }], gangway: true, deck2: true, ...o });
  const loco = (nose, o) => ({ kind: 'loco', W: 3.0, H: 3.2, by: 1.1, r: 0.42, tumble: 0.04, noseF: nose, noseR: nose, win: [], doors: [], bogies: [Lc / 2 - 4.6, -Lc / 2 + 4.6], color: hex(lv.loco || lv.body), accent: hex(lv.locoAccent || lv.stripe || '#ffffff'), stripes: [], panto: [-Lc / 4.2, Lc / 4.2], buffers: true, grille: true, cab: 'loco', axleR: 0.625, ...o });
  const tee = !!lv.tee;
  switch (base) {
    case 'ice1pc': return { kind: 'pc', W: 3.07, H: 3.0, by: 0.98, r: 0.75, tumble: 0.05, noseF: 'ice1', win: [], doors: [], bogies: [Lc / 2 - 7.2, -Lc / 2 + 3.4], color: hex(lv.body), stripes: [{ y: 0.3, h: 0.22, c: hex(lv.stripe) }], panto: [-1.5], grille: true, gangwayRear: true, cab: 'ice', axleR: 0.52, sideCabWin: true };
    case 'ice1a': case 'ice1b': return ice({ H: 3.05, by: 1.05, win: [{ y: 1.0, h: 0.85 }], doors: [-Lc / 2 + 1.3, Lc / 2 - 1.3], interior: base === 'ice1a' ? 'ice1st' : 'ice2nd' });
    case 'ice1r': return ice({ H: 3.05, by: 1.05, hochdach: true, doors: [], interior: 'restaurant' });
    case 'ice2c': return ice({ H: 3.05, by: 1.05, noseF: 'ice1', doors: [-Lc / 2 + 1.3], interior: 'ice2nd', cab: 'ice', winInsetF: 6 });
    case 'ice3e': return ice({ noseF: 'ice3', doors: [-Lc / 2 + 2.4], bogies: [Lc / 2 - 9.0, -Lc / 2 + 3.2], interior: 'ice1st', cab: 'ice', winInsetF: 2.4, lounge: true });
    case 'ice3m': return ice({ doors: [-Lc / 2 + 2.4], interior: 'ice2nd', panto: train.variant === '406' && /m/.test(code) ? [] : [] });
    case 'ice3b': return ice({ doors: [-Lc / 2 + 2.4], interior: 'bistro' });
    // 9.5: Siemens Velaro e320 (Eurostar Class 374) – eigen rijtuigen: 16 rijtuigen, kop 25,5 m, tussen 24,2 m, hoogte 3,89 m,
    // één deur per zijde, doorlopende donkere ruitband, lagere en langere neus met donker masker (geen ICE 3-vorm meer).
    case 'e320e': return ice({ noseF: 'e320', H: 2.91, doors: [-Lc / 2 + 2.6], bogies: [Lc / 2 - 9.4, -Lc / 2 + 3.0], interior: 'ice1st', cab: 'ice', winInsetF: 2.6, winStyle: 'band', win: [{ y: 1.02, h: 0.82 }], stripes: [{ y: 0.22, h: 0.1, c: hex(lv.stripe) }], mask: lv.window || '#0b0f16' });
    case 'e320m': return ice({ H: 2.91, doors: [-Lc / 2 + 2.6], interior: 'ice2nd', winStyle: 'band', win: [{ y: 1.02, h: 0.82 }], stripes: [{ y: 0.22, h: 0.1, c: hex(lv.stripe) }] });
    case 'e320b': return ice({ H: 2.91, doors: [-Lc / 2 + 2.6], interior: 'bistro', winStyle: 'band', win: [{ y: 1.02, h: 0.82 }], stripes: [{ y: 0.22, h: 0.1, c: hex(lv.stripe) }] });
    case 'icete': return ice({ noseF: 'iceT', doors: [-Lc / 2 + 2.6], bogies: [Lc / 2 - 7.6, -Lc / 2 + 3.2], interior: 'ice1st', cab: 'ice', winInsetF: 2.2 });
    case 'icetm': return ice({ interior: 'ice2nd' }); case 'icetb': return ice({ interior: 'bistro' });
    case 'ice4e': return ice({ H: 3.1, W: 2.85, noseF: 'ice4', doors: [-Lc / 2 + 2.8], bogies: [Lc / 2 - 7.6, -Lc / 2 + 3.4], interior: 'ice1st', cab: 'ice', winInsetF: 2.2, stripes: [{ y: 0.28, h: 0.32, c: hex(lv.stripe) }] });
    case 'ice4m': return ice({ H: 3.1, W: 2.85, doors: [-Lc / 2 + 2.8, Lc / 2 - 2.8], interior: 'ice2nd', stripes: [{ y: 0.28, h: 0.32, c: hex(lv.stripe) }] });
    case 'ice4r': return ice({ H: 3.1, W: 2.85, doors: [-Lc / 2 + 2.8], interior: 'restaurant', stripes: [{ y: 0.28, h: 0.32, c: hex(lv.stripe) }] });
    // TGV (5.0): motorwagens + gelede rijtuigen op Jacobs-draaistellen (draaistel gedeeld op de rijtuigovergang)
    case 'tgvpc': return { kind: 'pc', W: 2.9, H: 3.25, by: 1.0, r: 0.7, tumble: 0.05, noseF: 'tgv', win: [], doors: [], bogies: [Lc / 2 - 8.6, -Lc / 2 + 3.1], color: hex(lv.loco || lv.body), stripes: [{ y: 0.55, h: 0.18, c: hex(lv.stripe) }], panto: [-2.2], grille: true, gangwayRear: true, cab: 'tgv', axleR: 0.46, sideCabWin: true };
    case 'tgvdd': case 'tgvdd1': case 'tgvddb': return dostoB({ W: 2.9, H: 3.78, by: 0.62, bogies: [Lc / 2, -Lc / 2], doors: base === 'tgvddb' ? [] : [-Lc / 2 + 2.3], doorY: 0.35, vest: 3.0, /* 10.1: korte portalen (Jakobsdraaistellen); 1e klas dubbeldeks 2+1 i.p.v. enkeldeksinterieur */ interior: base === 'tgvdd1' ? 'dosto1' : base === 'tgvddb' ? 'bistro' : 'dosto', stripes: [{ y: 0.08, h: 0.22, c: hex(lv.stripe) }], win: [{ y: 0.95, h: 0.75, single: 1.25, pitch: 1.9 }, { y: 2.55, h: 0.78, single: 1.25, pitch: 1.9 }] });
    case 'tgvr': case 'tgvr1': case 'tgvrb': return ice({ W: 2.9, H: 3.05, by: 1.0, bogies: [Lc / 2, -Lc / 2], doors: base === 'tgvrb' ? [] : [-Lc / 2 + 2.2], interior: base === 'tgvr1' ? 'ice1st' : base === 'tgvrb' ? 'bistro' : 'ice2nd', win: [{ y: 1.0, h: 0.78 }], stripes: [{ y: 0.42, h: 0.12, c: hex(lv.stripe) }] });
    case 'm7ctrl': return dostoB({ noseF: 'm7', interior: 'dosto', cab: 'nmbs', winInsetF: 2.6, front: hex(lv.front || '#f6c400'), stripes: [{ y: 0.05, h: 0.38, c: hex(lv.stripe) }] });
    case 'm7': case 'm7a': return dostoB({ interior: base === 'm7a' ? 'ic1st' : 'dosto', stripes: [{ y: 0.05, h: 0.38, c: hex(lv.stripe) }], win: [{ y: 0.78, h: 0.9, single: 1.6, pitch: 2.2 }, { y: 2.42, h: 0.9, single: 1.6, pitch: 2.2 }] });
    case 'hle18': return loco('taurus', { H: 3.25, color: hex(lv.loco || '#0a3b8c'), lstripe: [{ y: 0.15, h: 0.22, c: hex(lv.locoAccent || '#f6c400') }] });
    case 'br101': return loco('br101', { H: 3.15, accent: hex(lv.stripe || '#ec0016'), lstripe: [{ y: 0.2, h: 0.4, c: hex(lv.stripe || '#ec0016') }] });
    case 'hle13': return loco('traxx', { H: 3.2, lstripe: [{ y: 0.12, h: 0.34, c: hex(lv.locoAccent || '#1d1d1b') }] }); /* RC2+: HLE 13 (Alstom, 19,11 m); Blender-model met eigen kop, dit is de reservevorm */
    case 'br146': case 'br185': case 'br187': return loco('traxx', { lstripe: [{ y: 0.18, h: 0.38, c: hex(lv.locoAccent || lv.stripe || '#ffffff') }] });
    case 'br193': return loco('vectron', { H: 3.25, lstripe: [{ y: 0.15, h: 0.12, c: hex(lv.locoAccent || '#f0b400') }] });
    case 'br189': case 'taurus': return loco('taurus', { H: 3.2, lstripe: [{ y: 1.05, h: 0.1, c: hex(lv.locoAccent || '#dddddd') }] });
    case 'br103': return loco('br103', { H: 3.05, by: 1.15, bogies: [Lc / 2 - 5.2, 0, -Lc / 2 + 5.2], axleR: 0.625, lstripe: [{ y: 0, h: 1.25, c: hex(lv.locoAccent || '#e8d8b0'), full: true }] });
    case 'br218': return { kind: 'hood', W: 3.1, H: 3.0, by: 1.15, color: hex(lv.loco || '#c8102e'), bogies: [Lc / 2 - 3.6, -Lc / 2 + 3.6], cab: 'loco', buffers: true, axleR: 0.5, doors: [], win: [] };
    case 'ic_a': case 'ic_b': case 'ec_a': case 'ec_b': return coach({ interior: base.endsWith('a') ? 'ic1st' : 'ic2nd' });
    case 'ic_bistro': case 'ec_bistro': return coach({ interior: 'bistro', win: [{ y: 1.05, h: 0.85, single: 2.2, pitch: 2.8 }] });
    case 'ic_ctrl': return coach({ noseF: 'icctrl', interior: 'ic2nd', cab: 'loco', winInsetF: 3.2, doors: [-Lc / 2 + 1.25, Lc / 2 - 4.8] });
    case 'nj_sleeper': return coach({ interior: 'sleeper', win: [{ y: 1.25, h: 0.65, single: 0.9, pitch: 2.0 }], stripes: [{ y: 2.35, h: 0.08, c: hex(lv.stripe) }] });
    case 'nj_couchette': return coach({ interior: 'couchette', win: [{ y: 1.1, h: 0.8, single: 1.25, pitch: 2.4 }], stripes: [{ y: 2.35, h: 0.08, c: hex(lv.stripe) }] });
    case 'nj_seat': return coach({ interior: 'ic2nd', stripes: [{ y: 2.35, h: 0.08, c: hex(lv.stripe) }] });
    case 'tee_a': return coach({ interior: 'ic1st', stripes: [], twoTone: { y: 1.95, c: hex(lv.stripe) } });
    case 'tee_r': return coach({ interior: 'restaurant', stripes: [], twoTone: { y: 1.95, c: hex(lv.stripe) }, win: [{ y: 1.05, h: 0.85, single: 2.2, pitch: 2.8 }] });
    case 'nwagen': return coach({ color: 0xb8bcc0, metallic: true, win: [{ y: 1.0, h: 0.95, single: 1.4, pitch: 2.15 }], doors: [-Lc / 2 + 5.2, Lc / 2 - 5.2], doorY: -0.25, stripes: [], interior: 'regio' });
    case 'oldcoach': return coach({ W: 2.85, H: 2.95, by: 1.05, r: 0.55, color: hex(lv.body), win: [{ y: 1.0, h: 0.9, single: 1.15, pitch: 1.55 }], stripes: [{ y: 1.98, h: 0.05, c: 0xd8cf9a }], roofCol: 0x5d5d5d, interior: 'old' });
    case 'dosto': case 'dosto_ic': return dostoB({ interior: 'dosto' });
    case 'dosto_ctrl': return dostoB({ noseF: 'dosto', interior: 'dosto', cab: 'loco', winInsetF: 2.2 });
    case 'kisse': return dostoB({ noseF: 'kiss', W: 2.8, by: 0.55, bogies: [Lc / 2 - 6, -Lc / 2 + 2.2], doors: [-Lc / 2 + 6.5], interior: 'dosto', cab: 'emu', winInsetF: 3.5, stripes: [{ y: 0.05, h: 0.3, c: hex(lv.stripe) }] });
    // 9.5: NS VIRM (Bombardier/Talbot) – eigen rijtuigen: kop 27,3 m, tussen 26,9 m, twee deuren per zijde boven de draaistellen
    // (instap op tussenniveau), extra ruiten op tussenniveau, stompe kop met grote schuine voorruit (geen KISS-vorm meer).
    case 'virme': return dostoB({ noseF: 'virm', W: 2.81, by: 0.6, H: 4.1, bogies: [Lc / 2 - 4.4, -Lc / 2 + 2.4], doors: [Lc / 2 - 5.6, -Lc / 2 + 2.6], interior: 'dosto', cab: 'emu', winInsetF: 6.4,
      win: [{ y: 0.72, h: 0.8, single: 1.55, pitch: 2.2 }, { y: 2.4, h: 0.85, single: 1.55, pitch: 2.2 }], stripes: [{ y: 0.0, h: 0.42, c: hex(lv.stripe) }] });
    case 'virmm': return dostoB({ W: 2.81, by: 0.6, H: 4.1, bogies: [Lc / 2 - 2.4, -Lc / 2 + 2.4], doors: [Lc / 2 - 2.6, -Lc / 2 + 2.6], interior: 'dosto', panto: [],
      win: [{ y: 0.72, h: 0.8, single: 1.55, pitch: 2.2 }, { y: 2.4, h: 0.85, single: 1.55, pitch: 2.2 }], stripes: [{ y: 0.0, h: 0.42, c: hex(lv.stripe) }] });
    case 'kissm': return dostoB({ bogies: [Lc / 2 - 2.2, -Lc / 2 + 2.2], doors: [-Lc / 2 + 6.5], interior: 'dosto', panto: [] });
    case 'dhce': return emu({ noseF: 'smooth', doors: [-Lc / 2 + 4.5, Lc / 2 - 7], interior: 'regio', cab: 'emu', winInsetF: 2.6 });
    case 'dhcm': return dostoB({ by: 0.55, doors: [-Lc / 2 + 6, Lc / 2 - 6], interior: 'dosto', stripes: [{ y: 0.05, h: 0.3, c: hex(lv.stripe) }] });
    case 'mire': return emu({ noseF: 'smooth', doors: [-Lc / 2 + 6, Lc / 2 - 4.5], interior: 'regio', cab: 'emu', winInsetF: 2.6 });
    case 'mirm': return emu({ doors: [0], interior: 'regio' });
    case 'flre': return emu({ noseF: 'flirt', doors: [-Lc / 2 + 2.5], bogies: [Lc / 2 - 5.2, -Lc / 2], interior: 'regio', cab: 'emu', winInsetF: 2.8 });
    case 'flrm': return emu({ doors: [], bogies: [Lc / 2, -Lc / 2], gangway: true, interior: 'regio' });
    case 'core': return emu({ noseF: 'smooth', doors: [-Lc / 2 + 3.4], interior: 'regio', cab: 'emu', winInsetF: 2.6 });
    case 'corm': return emu({ doors: [0], bogies: [Lc / 2, -Lc / 2], interior: 'regio' });
    case 'tl2e': return emu({ noseF: 'talent2', doors: [-Lc / 2 + 3.2], bogies: [Lc / 2 - 5.2, -Lc / 2], interior: 'regio', cab: 'emu', winInsetF: 3.2, stripes: [{ y: 0.08, h: 0.25, c: hex(lv.stripe) }] });
    case 'tl2m': return emu({ doors: [0], bogies: [Lc / 2, -Lc / 2], interior: 'regio', stripes: [{ y: 0.08, h: 0.25, c: hex(lv.stripe) }] });
    case 'linte': return emu({ noseF: 'lint', doors: [-Lc / 2 + 2.2], bogies: [Lc / 2 - 3.5, -Lc / 2], interior: 'regio', cab: 'emu', winInsetF: 1.8, diesel: true });
    case 'sbe': return emu({ noseF: 'sb' + (train.variant || '423'), doors: [-Lc / 4 + 0.6, Lc / 4 - 0.6], bogies: [Lc / 2 - 2.4, -Lc / 2], interior: 'sbahn', cab: 'emu', winInsetF: 1.3, front: hex(lv.front || lv.stripe) });
    case 'sbm': return emu({ doors: [-Lc / 4, Lc / 4], bogies: [Lc / 2, -Lc / 2], interior: 'sbahn' });
    case 'wag_mixed': case 'wag_container': case 'wag_tank': case 'wag_coal': case 'wag_cover': return { kind: 'wagon', wag: base.slice(4), W: 2.8, H: 3, by: 1.15, color: 0x555b60, bogies: [Lc / 2 - 2.2, -Lc / 2 + 2.2], axleR: 0.46, buffers: true, doors: [], win: [] };
    case 'br01': return { kind: 'steam', W: 3.0, H: 4.3, by: 1.0, cab: 'steam', doors: [], win: [], bogies: [] };
    case 'tender01': return { kind: 'tender', W: 2.9, H: 3, by: 1.1, doors: [], win: [], bogies: [] };
  }
  throw new Error(_t('onbekend rijtuigtype') + ' ' + code);
}

// ----------------- opbouw van een rijtuigsjabloon -----------------
export function carTemplate(code, train) {
  const key = train.id + ':' + code + liveryKey(train);
  if (CACHE.has(key)) return CACHE.get(key);
  const L = carLen(train, code), d = def(code, train);
  const B = new Batch(); const T = { code, L, W: d.W, H: d.H, by: d.by, kind: d.kind, parts: [], doors: [], wheels: [], pantos: [], lights: { f: { w: [], r: [] }, r: { w: [], r: [] } }, cab: d.cab, interior: d.interior, deck2: !!d.deck2, flip: /R$/.test(code), def: d };
  if (d.kind === 'steam') buildSteam(B, T, L); else if (d.kind === 'tender') buildTender(B, T, L); else if (d.kind === 'hood') buildHood(B, T, L, d); else if (d.kind === 'wagon') buildWagon(B, T, L, d); else buildBody(B, T, L, d, train);
  if (d.bogies && d.kind !== 'steam' && d.kind !== 'tender') for (const x of d.bogies) addBogie(B, T, x, d.axleR || 0.46, d.kind === 'wagon' || d.kind === 'loco' || d.kind === 'hood');
  const tmp = new THREE.Group(); B.build(tmp); for (const m of tmp.children) T.parts.push({ geo: m.geometry, mat: m.material });
  // 6.0: eigen GLB-model (indien geladen) vervangt carrosserie, draaistellen en wielstellen; deuren/lampen/pantografen blijven geanimeerd
  const G = train.customLivery ? liveryModelFor(train, code) : modelFor(train.id, code); /* 8.0: eigen livrei ook op GLB */ if (G) { T.glb = G.ex; T.lodParts = G.lods; T.parts = G.lods[0]; T.wheelParts = G.wheel; T.doorParts = G.door;
    T.lights = { f: { w: G.ex.lights.w.slice(), r: G.ex.lights.r.slice() }, r: { w: [], r: G.ex.lights.r.length ? [] : T.lights.r.r } }; if (!G.ex.lights.w.length) T.lights.f = { w: [], r: [] }; }
  CACHE.set(key, T); return T;
}
function buildBody(B, T, L, d, train) {
  const { W, H, by } = d; const sec = sectionPts(W, H, d.r, d.tumble);
  const nF = d.noseF ? NOSES[d.noseF] : null, nR = d.noseR ? NOSES[d.noseR] : null;
  const xf = L / 2 - (nF ? nF.len : 0), xr = -L / 2 + (nR ? nR.len : 0); T.xf = xf; T.xr = xr;
  const bodyM = d.metallic ? plain(d.color, 0.35, 0.75) : paint(d.color);
  B.add(bodyM, loftGeo(sec, 1, (t, z, y) => [lerp(xr, xf, t), by + y, z], false, null, { start: !nR, end: !nF }));
  const base = C(d.color), acc = C(d.accent ?? (d.stripes[0]?.c ?? d.color)), front = C(d.front ?? d.accent ?? d.color);
  for (const [nz, x0, sg, key] of [[nF, xf, 1, 'f'], [nR, xr, -1, 'r']]) {
    if (!nz) continue;
    B.add(paint(0xffffff, true), loftGeo(sec, nz.K, (t, z, y) => { const q = nz.shape(t, z, y, W, H); return [x0 + sg * t * nz.len, by + q[1], q[0]]; }, sg < 0, (t, z, y) => nz.color(t, z, y, W, H, base, acc, front), { end: !!nz.cap }));
    const [lt, lz, ly] = nz.light;
    for (const s2 of [1, -1]) { const q = nz.shape(lt, lz * W * s2, ly * H, W, H); const px = x0 + sg * (lt * nz.len + 0.03); T.lights[key].w.push([px, by + q[1], q[0]]); T.lights[key].r.push([px, by + q[1] + 0.2, q[0] * 0.82]); }
    const qt = nz.shape(Math.min(1, nz.cap ? 1 : 0.55), 0, 0.82 * H, W, H); T.lights[key].w.push([x0 + sg * (Math.min(1, nz.cap ? 1 : 0.55) * nz.len + 0.03), by + qt[1], 0]);
    T.noseLen = nz.len;
  }
  if (!nF && !d.gangwayRear) { for (const s2 of [1, -1]) T.lights.f.r.push([L / 2 + 0.02, by + 0.45, s2 * W * 0.33]); }
  if (!nR) for (const s2 of [1, -1]) T.lights.r.r.push([-L / 2 - 0.02, by + 0.45, s2 * W * 0.33]);
  if (d.hochdach) B.box(paint(d.color), 0, by + H + 0.25, 0, L * 0.45, 0.5, W * 0.7);
  if (d.roofCol) B.box(plain(d.roofCol, 0.7, 0.1), (xr + xf) / 2, by + H - 0.05, 0, (xf - xr) - 0.2, 0.14, W - 0.55);
  if (d.twoTone) for (const sd of [1, -1]) B.box(paint(d.twoTone.c), (xr + xf) / 2, by + d.twoTone.y / 2 - 0.05, sd * (W / 2 + 0.006), xf - xr - 0.3, d.twoTone.y, 0.02);
  const wx0 = xr + (nR ? 0.35 : 0.8) + (d.winInsetR || 0), wx1 = xf - (nF ? 0.35 : 0.8) - (d.winInsetF || 0);
  const sideW = (y) => W / 2 - (y > 0.55 * H ? (d.tumble || 0) * (y - 0.55 * H) / (0.45 * H) : 0);
  for (const sd of [1, -1]) {
    for (const w of d.win || []) {
      const zz = sd * (sideW(w.y + w.h / 2) + 0.012);
      if (w.single) { const n = Math.floor((wx1 - wx0) / w.pitch); const off = (wx1 - wx0 - n * w.pitch) / 2; for (let i = 0; i < n; i++) { const cx = wx0 + off + w.pitch * (i + 0.5); if (d.doors.some(dx => Math.abs(dx - cx) < 1.0)) continue; B.box(TRAIN_GLASS, cx, by + w.y + w.h / 2, zz, w.single, w.h, 0.03); } }
      else B.box(TRAIN_GLASS, (wx0 + wx1) / 2, by + w.y + w.h / 2, zz, wx1 - wx0, w.h, 0.03);
    }
    for (const sp of d.stripes || []) { const x0 = sp.full ? xr : wx0 - 0.4, x1 = sp.full ? xf : wx1 + 0.4; B.box(paint(sp.c), (x0 + x1) / 2, by + sp.y + sp.h / 2, sd * (W / 2 + 0.008), x1 - x0, sp.h, 0.02); }
    for (const sp of d.lstripe || []) B.box(paint(sp.c), (xr + xf) / 2, by + sp.y + sp.h / 2, sd * (W / 2 + 0.008), xf - xr - 0.1, sp.h, 0.02);
    if (d.grille) { B.box(plain(0x8d9399, 0.6, 0.5), 0, by + H * 0.62, sd * (W / 2 + 0.012), (xf - xr) * 0.5, H * 0.34, 0.02); for (let i = 0; i < 12; i++) B.box(plain(0x5d6369, 0.6, 0.5), -(xf - xr) * 0.24 + i * (xf - xr) * 0.044, by + H * 0.62, sd * (W / 2 + 0.02), 0.03, H * 0.32, 0.02); }
    if (d.kind === 'loco' || d.sideCabWin) for (const x of [xf - 0.9, xr + 0.9]) { if (d.sideCabWin && x < 0) continue; B.box(TRAIN_GLASS, x, by + H * 0.66, sd * (W / 2 + 0.012), 0.8, 0.65, 0.03); if (d.kind === 'loco') B.box(plain(d.color === 0xffffff ? 0xd0d0d0 : d.color, 0.5), x - 0.7 * Math.sign(x), by + H * 0.45, sd * (W / 2 + 0.014), 0.62, H * 0.78, 0.02); }
    const dh = d.doorH || 2.0, dy = d.doorY ?? 0.12;
    for (const dx of d.doors || []) {
      B.box(BLACK, dx, by + dy + dh / 2, sd * (W / 2 + 0.004), 1.32, dh, 0.02);
      T.doors.push({ x: dx, side: sd, w: 1.3, h: dh, y: by + dy, z: sd * (W / 2 + 0.018), color: d.doorColor ?? d.color });
    }
  }
  // onderbouw, schorten, koppelingen
  B.box(GREYU, (xr + xf) / 2, by - 0.2, 0, Math.max(1, xf - xr - 7.5), 0.42, W - 0.5);
  if (d.gangway) B.box(RUBBER, (T.flip ? -1 : 1) * (L / 2 + 0.45), by + H * 0.43, 0, 1.0, H * 0.78, W * 0.72);
  if (d.gangwayRear) B.box(RUBBER, -L / 2 - 0.45, by + H * 0.43, 0, 1.0, H * 0.78, W * 0.72);
  if (d.buffers) for (const x of [L / 2, -L / 2]) { if ((x > 0 && nF && !nF.cap) || (x < 0 && nR && !nR.cap)) continue; for (const z of [-0.88, 0.88]) B.cyl(STEEL, x + Math.sign(x) * 0.25, by + 0.02, z, 0.19, 0.19, 0.5, 12, 'x'); B.box(d.kind === 'loco' ? plain(0x2b2d31) : GREYU, x, by + 0.05, 0, 0.18, 0.5, W - 0.2); }
  // dak
  if (d.kind === 'loco' || d.kind === 'pc') { B.box(plain(0x6b6e72, 0.6, 0.5), 0, by + H + 0.12, 0, (xf - xr) * 0.45, 0.25, 1.5); for (const x of d.panto || []) T.pantos.push({ x, y: by + H }); }
  else if (d.kind === 'coach' && !d.deck2 && !d.hochdach && !d.roofCol) { B.box(plain(0xbfc3c6, 0.5, 0.4), L * 0.18, by + H + 0.1, 0, 3.2, 0.25, 1.6); }
  for (const x of d.panto || []) if (d.kind !== 'loco' && d.kind !== 'pc') T.pantos.push({ x, y: by + H });
  // rijtuignummer/klasse-aanduiding
  if (/1st/.test(d.interior || '')) for (const sd of [1, -1]) B.box(plain(0xf0c400, 0.5), (wx0 + wx1) / 2, by + 2.15 + (d.deck2 ? 1.6 : 0), sd * (sideW(2.1) + 0.02), Math.min(8, wx1 - wx0), 0.05, 0.01);
}
function addBogie(B, T, x, r, heavy) {
  const fr = plain(0x2c2e33, 0.7, 0.45); const wb = heavy ? 2.8 : 2.5;
  B.box(fr, x, r + 0.18, 0, wb + 0.8, 0.28, 2.05); for (const sd of [1, -1]) { B.box(fr, x, r + 0.1, sd * 1.0, wb + 0.9, 0.5, 0.14); for (const ax of [-wb / 2, wb / 2]) { B.box(plain(0x3d4046, 0.6, 0.5), x + ax, r + 0.02, sd * 1.12, 0.38, 0.32, 0.22); B.cyl(plain(0x777b80, 0.5, 0.6), x + ax * 0.55, r + 0.42, sd * 0.98, 0.13, 0.13, 0.32, 8); } }
  for (const ax of [-wb / 2, wb / 2]) T.wheels.push({ x: x + ax, r });
}
const WHEEL_GEO = {};
export function wheelsetGeo(r, hg = 0.75) { const k = r.toFixed(3) + '_' + hg; if (!WHEEL_GEO[k]) { const w = new THREE.CylinderGeometry(r, r, 0.14, 18).rotateX(Math.PI / 2); const a = w.clone().translate(0, 0, hg), b = w.clone().translate(0, 0, -hg); const axle = new THREE.CylinderGeometry(0.08, 0.08, hg * 2, 8).rotateX(Math.PI / 2); const disc = new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.05, 14).rotateX(Math.PI / 2); const d1 = disc.clone().translate(0, 0, 0.3), d2 = disc.clone().translate(0, 0, -0.3); const g = mergeGeometries([a, b, axle, d1, d2].map(x => x.toNonIndexed())); g.userData.shared = true; WHEEL_GEO[k] = g; } return WHEEL_GEO[k]; }
export const WHEEL_MAT = plain(0x55585c, 0.35, 0.85);
function buildWagon(B, T, L, d) {
  const w = d.wag === 'mixed' ? ['container', 'tank', 'coal', 'cover'][Math.floor(Math.random() * 4)] : d.wag;
  T.wagKind = w; const cols = [0x1f4e8c, 0xc23b22, 0x2d7d46, 0xe07b1a, 0x7a7f86, 0x8c1f2a, 0xd8d2c4, 0x14535c];
  const pick = () => cols[Math.floor(Math.random() * cols.length)];
  B.box(plain(0x2d2f33, 0.8, 0.3), 0, 1.2, 0, L - 0.4, 0.35, 2.7);
  for (const x of [L / 2, -L / 2]) for (const z of [-0.88, 0.88]) B.cyl(STEEL, x + Math.sign(x) * 0.2, 1.05, z, 0.18, 0.18, 0.4, 10, 'x');
  if (w === 'container') { if (Math.random() < 0.5) B.box(plain(pick(), 0.75, 0.25), 0, 1.38 + 1.3, 0, 12.1, 2.6, 2.44); else for (const x of [-L / 4, L / 4]) B.box(plain(pick(), 0.75, 0.25), x, 1.38 + 1.3, 0, 6.05, 2.6, 2.44); }
  else if (w === 'tank') { B.cyl(plain([0x8d9196, 0x2b2b2b, 0xd8d8d8][Math.floor(Math.random() * 3)], 0.4, 0.5), 0, 2.85, 0, 1.45, 1.45, L - 2.2, 22, 'x'); B.box(plain(0x2d2f33), 0, 4.35, 0, 1.2, 0.25, 0.8); }
  else if (w === 'coal') { B.box(plain(0x5a3a2a, 0.85, 0.3), 0, 2.45, 0, L - 0.6, 2.2, 2.9); B.box(plain(0x121212, 1, 0), 0, 3.5, 0, L - 1.0, 0.1, 2.7); }
  else { const c = pick(); B.box(plain(c, 0.6, 0.3), 0, 2.85, 0, L - 0.6, 3.0, 2.9); B.cyl(plain(c, 0.6, 0.3), 0, 4.2, 0, 1.45, 1.45, L - 0.6, 18, 'x'); }
}
function buildHood(B, T, L, d) {
  const by = d.by, c = paint(d.color), grey = plain(0xb5b7ba, 0.5, 0.3);
  B.box(GREYU, 0, by + 0.25, 0, L - 0.4, 0.5, 3.0);
  B.box(c, L * 0.22, by + 1.45, 0, L * 0.5, 1.9, 2.5); B.box(c, -L * 0.3, by + 1.45, 0, L * 0.28, 1.9, 2.5);
  B.box(c, -L * 0.07, by + 1.65, 0, 2.3, 2.6, 3.0); B.box(grey, -L * 0.07, by + 3.05, 0, 2.5, 0.2, 3.1);
  for (const sd of [1, -1]) { B.box(TRAIN_GLASS, -L * 0.07, by + 2.3, sd * 1.51, 1.6, 0.7, 0.03); B.box(plain(0x8d9399, 0.6, 0.5), L * 0.22, by + 1.5, sd * 1.26, L * 0.4, 1.0, 0.02); }
  for (const x of [-L * 0.07 + 1.16, -L * 0.07 - 1.16]) B.box(TRAIN_GLASS, x, by + 2.3, 0, 0.03, 0.7, 2.4);
  for (const x of [L / 2, -L / 2]) { for (const z of [-0.88, 0.88]) B.cyl(STEEL, x + Math.sign(x) * 0.25, by + 0.1, z, 0.19, 0.19, 0.5, 12, 'x'); B.box(plain(0xf0c400, 0.5), x, by + 0.2, 0, 0.15, 0.4, 3.0); }
  T.lights.f.w.push([L / 2 - L * 0.03 + 0.02, by + 1.3, 0.75], [L / 2 - L * 0.03 + 0.02, by + 1.3, -0.75], [L * 0.47 + 0.02, by + 2.35, 0]); T.lights.f.r.push([L / 2 + 0.01, by + 1.0, 0.75], [L / 2 + 0.01, by + 1.0, -0.75]);
  T.lights.r.w.push([-L / 2 + 0.2, by + 1.3, 0.75], [-L / 2 + 0.2, by + 1.3, -0.75]); T.lights.r.r.push([-L / 2 - 0.01, by + 1.0, 0.75], [-L / 2 - 0.01, by + 1.0, -0.75]);
  T.xf = L / 2; T.xr = -L / 2; T.cabX = -L * 0.07;
}
function buildSteam(B, T, L) {
  const blk = plain(0x17181a, 0.5, 0.4), red = plain(0xa8151a, 0.6, 0.2), dk = plain(0x0c0c0d, 0.7, 0.3), brass = plain(0x8a7a3a, 0.3, 0.85);
  B.box(blk, 0.4, 1.2, 0, 15.2, 0.45, 2.2);
  B.cyl(blk, 0.9, 2.95, 0, 0.95, 0.95, 8.6, 28, 'x'); B.cyl(dk, 6.1, 2.95, 0, 1.0, 1.0, 1.8, 28, 'x'); B.cyl(blk, 7.04, 2.95, 0, 0.86, 0.86, 0.08, 28, 'x');
  for (const x of [-2, 1, 4]) B.cyl(brass, x, 2.95, 0, 0.97, 0.97, 0.08, 28, 'x');
  B.cyl(dk, 6.3, 4.3, 0, 0.32, 0.37, 0.85, 16); for (const x of [2.6, 0.4]) { B.cyl(blk, x, 4.0, 0, 0.42, 0.46, 0.5, 16); }
  for (const sd of [1, -1]) { B.box(blk, 6.1, 3.0, sd * 1.33, 2.1, 1.75, 0.05); B.box(blk, 1.6, 2.0, sd * 1.38, 10.2, 0.06, 0.45); B.box(red, 1.6, 1.97, sd * 1.61, 10.2, 0.12, 0.02); B.cyl(blk, 5.1, 1.45, sd * 1.15, 0.38, 0.38, 1.4, 14, 'x'); B.box(TRAIN_GLASS, -4.6, 3.45, sd * 1.485, 1.1, 0.75, 0.03); }
  B.box(blk, -5.0, 3.12, 0, 3.2, 2.35, 2.95); B.box(blk, -5.0, 4.36, 0, 3.7, 0.12, 3.15);
  for (const sd of [1, -1]) B.box(TRAIN_GLASS, -3.38, 3.65, sd * 1.05, 0.03, 0.55, 0.5);
  B.box(red, 8.0, 1.35, 0, 0.3, 0.55, 2.9); for (const sd of [1, -1]) B.cyl(dk, 8.35, 1.35, sd * 0.85, 0.2, 0.2, 0.45, 12, 'x');
  T.lights.f.w.push([8.2, 1.85, 0.95], [8.2, 1.85, -0.95], [7.05, 3.55, 0]);
  T.steamWheels = [[-2.3, 1.0], [-0.2, 1.0], [1.9, 1.0], [4.6, 0.48], [6.4, 0.48], [-4.9, 0.62]];
  T.chimney = [6.3, 4.8, 0]; T.xf = L / 2; T.xr = -L / 2;
}
function buildTender(B, T, L) {
  const blk = plain(0x17181a, 0.5, 0.4), red = plain(0xa8151a, 0.6, 0.2);
  B.box(blk, 0, 1.2, 0, L - 0.2, 0.4, 2.2); B.box(blk, -0.2, 2.45, 0, L - 0.8, 2.3, 2.9); B.box(plain(0x0a0a0a, 1, 0), 0.6, 3.75, 0, L - 3, 0.35, 2.5); B.box(red, -0.2, 3.62, 0, L - 0.8, 0.06, 2.95);
  T.steamWheels = [[-2.8, 0.5], [0, 0.5], [2.8, 0.5]]; T.xf = L / 2; T.xr = -L / 2;
}
// pantograaf (eenarmig) — los object zodat het kan op- en neergaan
export function makePantograph() {
  const g = new THREE.Group(); const m = plain(0x9aa0a6, 0.4, 0.7), ins = plain(0x7a4a2a, 0.6, 0);
  const baseG = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.0), plain(0x3a3d42, 0.6, 0.4)); baseG.position.y = 0.22; g.add(baseG);
  for (const z of [-0.4, 0.4]) for (const x of [-0.6, 0.6]) { const i = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 8), ins); i.position.set(x, 0.1, z); g.add(i); }
  const lower = new THREE.Group(); lower.position.set(-0.7, 0.3, 0); g.add(lower);
  const la = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.07), m); la.position.x = 0.95; lower.add(la);
  const upper = new THREE.Group(); upper.position.x = 1.9; lower.add(upper);
  const ua = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.05), m); ua.position.x = -0.95; upper.add(ua);
  const head = new THREE.Group(); head.position.x = -1.9; upper.add(head);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.95), plain(0x2a2a2a, 0.5, 0.6)); head.add(bow);
  for (const z of [-1, 1]) { const horn = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), m); horn.position.set(0, -0.08, z * 1.08); horn.rotation.x = z * 0.6; head.add(horn); }
  g.userData = { lower, upper, head };
  return g;
}
export function setPantograph(p, h) { // h = hoogte van de sleepstuk boven de basis
  const L = 1.9, { lower, upper, head } = p.userData; const hh = Math.max(0.15, Math.min(h - 0.3, 3.6));
  const a = Math.asin(Math.min(1, hh / (2 * L))); lower.rotation.z = a; upper.rotation.z = -2 * a; head.rotation.z = a;
}
export function clearTemplateCache() { CACHE.clear(); }

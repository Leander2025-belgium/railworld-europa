// 8.0 (P1): vernieuwde cabines per treinfamilie. Bovenop de generieke lessenaar (cab.js) krijgt elke familie haar eigen
// indeling: plafondconsole met schakelaars en meldlampen, zijconsoles met radio/beveiligingspanelen, eigen kleuren en
// specifieke bediening (handrem, dodemanspedaal, extra beeldschermen). Benadering op basis van openbare foto's;
// geen merken, logo's of echte softwareschermen - panelen tonen alleen generieke functienamen.
import * as THREE from 'three';
let _ovh = null; const OVERHEAD = () => _ovh || (_ovh = new THREE.MeshStandardMaterial({ color: 0x8f969d, roughness: 0.6, metalness: 0.05 }));

export const CAB_VARIANTS = {
  nmbs_hle18: { name: 'Locomotief BE (Vectron-achtig)', accent: 0x2c5aa0, panel: 0x4a4f55, side: 'left', overhead: 2, consoles: [{ z: 1, screens: ['GSM-R', 'TBL1+'] }, { z: -1, screens: ['ETCS'] }], handbrake: true, seatHead: true },
  nmbs_hle19: { name: 'Locomotief BE (Vectron-achtig)', accent: 0x2c5aa0, panel: 0x4a4f55, side: 'left', overhead: 2, consoles: [{ z: 1, screens: ['GSM-R', 'TBL1+'] }, { z: -1, screens: ['ETCS'] }], handbrake: true, seatHead: true },
  obb_railjet: { name: 'Locomotief AT (Taurus-achtig)', accent: 0xc8102e, panel: 0x50545a, side: 'left', overhead: 2, consoles: [{ z: 1, screens: ['PZB/LZB', 'GSM-R'] }], handbrake: true, pedal: true },
  ns_virm: { name: 'Treinstel NL (dubbeldeks)', accent: 0xf0c000, panel: 0x3d4246, overhead: 1, consoles: [{ z: 1, screens: ['ATB', 'GSM-R'] }, { z: -1, screens: ['DIENST'] }], pedal: true, stripe: true },
  ns_icng: { name: 'Treinstel NL (ICNG-achtig)', accent: 0xf0c000, panel: 0x2f3438, overhead: 1, consoles: [{ z: 1, screens: ['ETCS', 'ATB'] }, { z: -1, screens: ['GSM-R'] }], pedal: true, stripe: true, wideDesk: true },
  nmbs_am08: { name: 'Treinstel BE (Desiro-achtig)', accent: 0x2c5aa0, panel: 0x3b4148, overhead: 1, consoles: [{ z: 1, screens: ['TBL1+', 'GSM-R'] }, { z: -1, screens: ['DIS'] }], stripe: true },
  nmbs_am96: { name: 'Treinstel BE (AM96)', accent: 0x2c5aa0, panel: 0x585e63, overhead: 1, consoles: [{ z: 1, screens: ['TBL1+'] }], analog: true },
  dsb_ir4: { name: 'Treinstel DK', accent: 0xb41f2e, panel: 0x4a4b4d, overhead: 1, consoles: [{ z: 1, screens: ['ATC', 'GSM-R'] }], woodDesk: true },
  cfl_kiss: { name: 'Treinstel LU (dubbeldeks)', accent: 0x009ad9, panel: 0x3c4249, overhead: 1, consoles: [{ z: 1, screens: ['ETCS', 'GSM-R'] }, { z: -1, screens: ['MEMOR'] }], stripe: true },
};
// ICE 4 gebruikt dezelfde indeling als ICE 3 (cab.js 'ice') maar met een plafondconsole
CAB_VARIANTS.ice4 = { name: 'ICE 4', accent: 0xd0101a, panel: 0x45484b, overhead: 2, consoles: [{ z: 1, screens: ['ETCS', 'GSM-R'] }, { z: -1, screens: ['PZB/LZB'] }], pedal: true }; // 10.1: zijpanelen (ICE 4 heeft ETCS, PZB/LZB en GSM-R)

// 9.0: indeling voor ELKE trein, afgeleid uit echte kenmerken (geen willekeur): beveiligingssystemen → beeldschermen,
// bouwjaar → analoge meters / houten lessenaar / plafondconsole, tractie en type → handrem, schakelaars, lessenaarbreedte,
// land → dodemanspedaal (DE/AT/CH: Sifa-pedaal) en rijpositie. Samen met de cabineschil uit het eigen model (voorruit)
// geeft dat per treintype een eigen cabine. Handgemaakte varianten hierboven gaan voor.
const SYS_SCREEN = { ATB: 'ATB', 'TBL1+': 'TBL1+', Memor: 'MEMOR', PZB: 'PZB/LZB', LZB: 'PZB/LZB', ETCS: 'ETCS', KVB: 'KVB', TVM: 'TVM', SCMT: 'SCMT', ASFA: 'ASFA', ATC: 'ATC', SHP: 'SHP', LS: 'LS', EVM: 'EVM', AWS: 'AWS/TPWS', TPWS: 'AWS/TPWS', ZUB: 'ZUB', 'ZSI 127': 'ZSI' };
const HOME_SYS = { DE: ['PZB'], AT: ['PZB'], CH: ['ZUB'], BE: ['TBL1+'], NL: ['ATB'], FR: ['KVB'], LU: ['MEMOR'], DK: ['ATC'], GB: ['AWS'], IT: ['SCMT'], ES: ['ASFA'], SE: ['ATC'], PL: ['SHP'], CZ: ['LS'], HU: ['EVM'] };
const hexN = (c) => typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : (c ?? 0x2c5aa0);
export function deriveCab(spec) {
  if (!spec || spec.traction === 'steam') return null;
  const yr = spec.built || 2000, cc = spec.country || 'DE', lv = spec.livery || {}, f0 = String(spec.formation?.[0] || '');
  const loco = /^(br\d|taurus|hle|br10|br18|br19|br14|br21)/.test(f0) || spec.cab === 'loco', hs = spec.cat === 'hst', diesel = spec.traction === 'diesel';
  const sys = [...new Set([...(spec.protect || []).map(p => SYS_SCREEN[p.replace(/-.*$/, '')] || SYS_SCREEN[p]).filter(Boolean), ...(HOME_SYS[cc] || []).map(p => SYS_SCREEN[p] || p)])];
  const radio = yr >= 2000 ? 'GSM-R' : 'RADIO', screens = [...sys.slice(0, 2), radio];
  const consoles = [{ z: 1, screens: screens.slice(0, 2) }]; if (screens.length > 2 || !loco) consoles.push({ z: -1, screens: screens.slice(2).concat(loco ? [] : ['DIENST']).slice(0, 2) });
  const switches = ['cabLight', 'lights', 'wipers', ...(diesel ? ['sanding'] : ['panto', 'mainSwitch']), ...(loco ? [] : ['doorL', 'doorR'])];
  return { derived: true, name: (loco ? 'Locomotief' : hs ? 'Hogesnelheidstrein' : 'Treinstel') + ' ' + cc + ' (' + yr + ')', accent: hexN(lv.locoAccent || lv.stripe || lv.front), panel: yr < 1975 ? 0x5a5e58 : yr < 1995 ? 0x4e5458 : 0x3a3f44,
    side: loco ? 'left' : 'centre', overhead: yr >= 2005 ? 2 : yr >= 1985 ? 1 : 0, consoles, handbrake: loco || yr < 1980, pedal: ['DE', 'AT', 'CH'].includes(cc), stripe: !loco, woodDesk: yr < 1975,
    wideDesk: hs || yr >= 2010, analog: yr < 1992, seatHead: hs || yr >= 2015, switches };
}
// handtekening van de indeling (voor de uniekheidsmeting): zelfde invoer = zelfde cabine
export function cabSignature(V) { if (!V) return null; const { name, derived, ...rest } = V; return JSON.stringify(rest); }
const matCache = {}; const M = (k, o) => matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial(o));
function panelTex(title, accent) {
  if (typeof document === 'undefined') return null; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const c = cv.getContext('2d');
  c.fillStyle = '#0b0f14'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#' + accent.toString(16).padStart(6, '0'); c.fillRect(0, 0, 256, 26);
  c.fillStyle = '#fff'; c.font = 'bold 18px sans-serif'; c.fillText(title, 8, 19); c.font = '15px monospace'; c.fillStyle = '#8fe0a0';
  const L = { 'GSM-R': ['KANAAL 1', 'REG OK', 'OPROEP —'], 'TBL1+': ['● GEEL  ○ ROOD', 'SNELH 40', 'TEST OK'], ETCS: ['NIVEAU 2', 'MODUS FS', 'RBC OK'], 'PZB/LZB': ['1000Hz ○', '500Hz ○', 'LZB EIN'], ATB: ['ATB-EG', 'ATB-NG ○', 'SNELH 140'], DIENST: ['RIT  ----', 'DIENST OK'], DIS: ['OMROEP', 'DEUREN L/R'], ATC: ['ATC ●', 'V MAX 180'], MEMOR: ['MEMOR II+', 'KROKODIL OK'] }[title] || ['OK'];
  L.forEach((s, i) => c.fillText(s, 10, 52 + i * 26)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// bouwt de familie-indeling in de cabinegroep; geeft de variant terug (of null)
export function buildCabVariant(cab, spec, CW) {
  const V = CAB_VARIANTS[spec?.id] || deriveCab(spec); if (!V || cab.type === 'steam') return null;
  const g = cab.group, ex = cab.eye.x, ey = cab.eye.y, ez = cab.eye.z; const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const panel = M('cvp' + V.panel, { color: V.panel, roughness: 0.55, metalness: 0.15 }), dark = M('cvd', { color: 0x1d2024, roughness: 0.7 }), acc = M('cva' + V.accent, { color: V.accent, roughness: 0.45 });
  const sw = M('cvsw', { color: 0xd8dadc, roughness: 0.35, metalness: 0.6 }), lampOn = (c) => M('cvl' + c, { color: c, emissive: c, emissiveIntensity: 0.9 });
  const parts = []; const P = (o) => { parts.push(o); return o; };
  // plafondconsole: schuin paneel met schakelaars en meldlampen
  if (V.overhead) { const oy = ey + 0.5, ox = ex + 0.75, w = Math.min(CW - 0.5, V.overhead > 1 ? 1.3 : 0.9);
    P(add(new THREE.BoxGeometry(0.42, 0.06, w), OVERHEAD(), ox, oy, ez * 0.5, 0, 0, -0.45)); // 10.0: lichtgrijze plafondconsole (zoals de wand), niet meer donker
    for (let i = 0; i < (V.overhead > 1 ? 12 : 8); i++) { const z = ez * 0.5 - w / 2 + 0.08 + i * (w - 0.16) / ((V.overhead > 1 ? 12 : 8) - 1);
      const sid = (V.switches || [])[i]; const swm = sid ? new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.35, metalness: 0.6, emissive: 0x000000 }) : sw;
      const k = P(add(new THREE.BoxGeometry(sid ? 0.03 : 0.012, 0.035, sid ? 0.03 : 0.012), swm, ox - 0.05, oy - 0.05, z, 0, 0, 0.5)); if (sid && cab.addCtl) cab.addCtl(sid, k, 'button'); /* 9.0: bedienbare schakelaar */ P(add(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 10), lampOn([0x30e060, 0xffb020, 0x40a0ff][i % 3]), ox + 0.08, oy - 0.012, z, 0, 0, -0.45 + Math.PI / 2 * 0)); } }
  // zijconsoles met panelen
  for (const c of V.consoles || []) { const z = c.z * (CW / 2 - 0.24), x = ex + 0.15;
    P(add(new THREE.BoxGeometry(0.62, 0.72, 0.34), panel, x, ey - 0.96, z)); P(add(new THREE.BoxGeometry(0.64, 0.025, 0.36), acc, x, ey - 0.585, z));
    c.screens.forEach((title, i) => { const t = panelTex(title, V.accent); const m = t ? new THREE.MeshBasicMaterial({ map: t, toneMapped: false }) : dark;
      const s = P(add(new THREE.PlaneGeometry(0.17, 0.106), m, x - 0.12 + i * 0.22, ey - 0.565, z)); s.rotation.x = -Math.PI / 2 + 0.35; s.rotation.order = 'YXZ'; s.rotation.y = c.z > 0 ? 0.15 : -0.15; s.userData.panel = title; }); }
  // handrem (wiel tegen de achterwand) en dodemanspedaal
  if (V.handbrake) { const hb = P(add(new THREE.TorusGeometry(0.16, 0.018, 10, 28), M('cvhb', { color: 0xc8a020, roughness: 0.4, metalness: 0.5 }), ex - 1.05, ey - 0.6, -(CW / 2 - 0.35), 0, Math.PI / 2, 0)); for (let k = 0; k < 3; k++) P(add(new THREE.BoxGeometry(0.012, 0.3, 0.012), hb.material, ex - 1.05, ey - 0.6, -(CW / 2 - 0.35), k * Math.PI / 3, 0, 0)); }
  if (V.pedal) P(add(new THREE.BoxGeometry(0.26, 0.025, 0.14), M('cvped', { color: 0x2b2b2b, roughness: 0.6 }), ex + 0.5, ey - 1.56, ez - 0.14, 0, 0, 0.3));
  // kleuraccenten en bureaublad
  if (V.stripe) P(add(new THREE.BoxGeometry(0.02, 0.04, CW - 0.3), acc, ex + 0.98, ey - 0.3, 0));
  if (V.woodDesk) P(add(new THREE.BoxGeometry(0.36, 0.012, CW - 0.4), M('cvwood', { color: 0x8a6a48, roughness: 0.55 }), ex + 0.45, ey - 0.515, 0, 0, 0, 0.15));
  if (V.wideDesk) for (const sd of [1, -1]) P(add(new THREE.BoxGeometry(0.5, 0.05, 0.42), panel, ex + 0.4, ey - 0.58, sd * (CW / 2 - 0.45), 0, sd * 0.4, 0));
  if (V.analog) for (let i = 0; i < 3; i++) { const r = P(add(new THREE.TorusGeometry(0.045, 0.006, 8, 24), M('cvchrome', { color: 0xb8bcc0, metalness: 0.9, roughness: 0.25 }), ex + 0.62, ey - 0.43, ez - 0.55 + i * 0.12)); r.lookAt(cab.eye); }
  if (V.seatHead && cab.seat) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.32), cab.seat.children[0]?.material || dark); h.position.set(-0.33, 1.55, 0); h.rotation.z = 0.12; cab.seat.add(h); parts.push(h); }
  cab.variant = { id: spec.id, name: V.name, parts: parts.length, panels: (V.consoles || []).flatMap(c => c.screens), switches: (V.switches || []).slice(0, V.overhead > 1 ? 12 : 8), derived: !!V.derived }; g.userData.variant = cab.variant;
  return cab.variant;
}

// 10.0 Station Experience 5.0 – dynamische stationsverlichting.
// Eén centrale toestand (speltijd, nacht, bewolking, neerslag) stuurt:
//  - kunstlicht in de hallen: emissieve "invulling" van wanden/vloer/plafond (benadert het licht van de lichtpanelen zonder
//    extra lampen per hal) en de helderheid van de panelen zelf; overdag deels gedimd, bij bewolking/regen/sneeuw feller;
//  - daglicht door glas: hoe meer zon/minder bewolking, hoe minder kunstlicht nodig (daylightFactor);
//  - lichtplassen op het plein onder de lantaarns (additief, één InstancedMesh per station);
//  - winkels volgens openingsuren (vitrine/interieur aan/uit), wachtzaal en loketten 's nachts gesloten.
// Pure functies (stationLightState, shopOpen, zoneOpen) zijn getest in tests/station100.test.mjs.
import * as THREE from 'three';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const LIGHT = { night: 0, dark: 0, cloud: 0, rain: 0, snow: 0, hour: 12, day: 'weekday', art: 0.6, pool: 0 };

// openingsuren (uur van de dag, 0–24); stationshal zelf: 04:30–01:00 (NMBS-stations sluiten 's nachts, gegevens per station
// verschillen – dit is een geschatte, typische regeling)
export const HOURS = {
  shop: { weekday: [6.5, 20], saturday: [7.5, 19], sunday: [8.5, 18] },
  cafe: { weekday: [6, 21], saturday: [7, 21], sunday: [7.5, 20] },
  counters: { weekday: [5.75, 20.5], saturday: [7, 19.5], sunday: [7.5, 19.5] },
  waitroom: { weekday: [4.5, 25], saturday: [4.5, 25], sunday: [4.5, 25] },
  hall: { weekday: [4.5, 25], saturday: [4.5, 25], sunday: [4.5, 25] },
};
export function zoneOpen(kind, hour, day = 'weekday') {
  const t = HOURS[kind]; if (!t) return true; const [a, b] = t[day] || t.weekday; const h = ((hour % 24) + 24) % 24;
  return b > 24 ? (h >= a || h < b - 24) : (h >= a && h < b);
}
export const shopOpen = (hour, day, cafe = false) => zoneOpen(cafe ? 'cafe' : 'shop', hour, day);

// kunstlichtniveau in de hal (0..1) en helderheid van lichtplassen buiten (0..1)
export function stationLightState({ night = 0, dark = 0, cloud = 0, rain = 0, snow = 0 } = {}) {
  const daylight = clamp01(1 - night) * (1 - 0.55 * clamp01(cloud)) * (1 - 0.35 * clamp01(rain)) * (1 - 0.2 * clamp01(snow)) * (1 - 0.6 * clamp01(dark));
  const art = clamp01(0.25 + 0.75 * (1 - daylight)); // panelen altijd aan, overdag zwakker zichtbaar t.o.v. daglicht
  const pool = clamp01((night - 0.12) / 0.45 + 0.6 * clamp01(dark) * clamp01(night * 3)); // lichtplassen alleen bij schemer/nacht
  return { daylight, art, pool };
}

const FILL = [];   // [material, kleur, gewicht] – hal-oppervlakken die kunstlicht terugkaatsen
const LAMPS = [];  // emissieve lichtpanelen
const SHOPS = [];  // { mats:[...], cafe, on }
const ZONES = [];
const DAY = [];   // daglichtkappen: emissie volgt het daglicht buiten
let OWNER = null; // station die nu bouwt: registraties worden bij dispose van die station weer vrijgegeven
export function lightOwner(sv) { OWNER = sv; }
export function releaseLights(sv) { for (const A of [FILL, LAMPS, SHOPS, ZONES, DAY]) for (let i = A.length - 1; i >= 0; i--) if (A[i].owner === sv || A[i][3] === sv) A.splice(i, 1); }
const own = (o) => { if (OWNER) { if (Array.isArray(o)) o[3] = OWNER; else o.owner = OWNER; } return o; };
export function daylightPanel(m) { DAY.push(m); m.owner = OWNER; return m; }  // { kind, set(open) }
let POOLMAT = null;
export function fillMat(m, weight = 1) { if (FILL.some(f => f[0] === m)) return m; FILL.push(own([m, m.color.clone(), weight])); if (!m.emissive) m.emissive = new THREE.Color(0); if (m.map && !m.emissiveMap) { m.emissiveMap = m.map; m.needsUpdate = true; } return m; }
export function lampMat100(m) { LAMPS.push(m); m.owner = OWNER; return m; }
export function registerShop(mats, cafe = false) { SHOPS.push(own({ mats, cafe, on: null })); }
export function registerZone(kind, set) { ZONES.push(own({ kind, set, open: null })); }

export function poolMaterial() {
  if (POOLMAT) return POOLMAT;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,160,1)'); gr.addColorStop(0.35, 'rgba(255,200,140,0.55)'); gr.addColorStop(1, 'rgba(255,190,130,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  POOLMAT = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
  POOLMAT.visible = false; return POOLMAT;
}
// lichtplassen: punten [{x,y,z,r}] in het lokale stelsel van group → één InstancedMesh
export function addPools(group, pts) {
  if (!pts.length) return null; const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(g, poolMaterial(), pts.length); const M = new THREE.Matrix4();
  pts.forEach((p, i) => { M.makeScale(p.r * 2, 1, p.r * 2); M.setPosition(p.x, p.y + 0.03, p.z); im.setMatrixAt(i, M); });
  im.name = 'lightPools'; im.renderOrder = 2; im.castShadow = im.receiveShadow = false; im.frustumCulled = true; im.computeBoundingSphere(); group.add(im); return im;
}

// elke frame vanuit game.js: s = { night, dark, cloud, rain, snow, hour, day }
export function setStationLight100(s) {
  Object.assign(LIGHT, s); const st = stationLightState(s); LIGHT.art = st.art; LIGHT.pool = st.pool; LIGHT.daylight = st.daylight;
  const f = 0.04 + 0.42 * st.art * st.art; // emissieve invulling: 's nachts ~0,46× de eigen kleur, overdag bijna niets
  for (const [m, c, w] of FILL) m.emissive.copy(c).multiplyScalar(f * w);
  for (const m of DAY) { m.emissiveIntensity = 0.08 + 1.1 * st.daylight; m.color.setScalar(0.3 + 0.6 * st.daylight); }
  for (const m of LAMPS) m.emissiveIntensity = 0.6 + 1.4 * st.art;
  if (POOLMAT) { POOLMAT.opacity = 0.75 * st.pool; POOLMAT.visible = st.pool > 0.01; }
  for (const sh of SHOPS) { const on = shopOpen(LIGHT.hour, LIGHT.day, sh.cafe); if (on === sh.on) continue; sh.on = on; for (const m of sh.mats) { if (m.userData.onI === undefined) m.userData.onI = m.emissiveIntensity ?? 1; m.emissiveIntensity = on ? m.userData.onI : m.userData.onI * 0.08; } }
  for (const z of ZONES) { const o = zoneOpen(z.kind, LIGHT.hour, LIGHT.day); if (o !== z.open) { z.open = o; z.set(o); } }
}

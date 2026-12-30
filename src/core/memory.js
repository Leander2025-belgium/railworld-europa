// RC2 Memory Engine 2.0: geheugenprofielen (4/8/16/32/64 GB + automatisch), drukniveau en geheugendiagnostiek.
// De profielen bepalen hoe ver steden "wakker" blijven (cityLayer.manage), hoe groot hoogtecaches mogen worden en
// welk JS-heapbudget de MemoryGuard (perf98.js) bewaakt. Onder geheugendruk worden de afstanden tijdelijk kleiner.
// Puur: geen DOM nodig (navigator/performance alleen als ze bestaan), zodat dit ook in Node getest kan worden.
import { _t } from './i18n.js';
import { settings } from './settings.js';

// 10.2 Memory Engine 4.0: gpuMB = budget voor de geschatte GPU-data van de scène (geometrie + texturen, sceneGpuMB) – werkt ook in
// Safari/iOS, waar performance.memory ontbreekt en de MemoryGuard anders blind was. stWake/stSleep: afstand (m) waarop
// stationsmodellen geladen/opgeruimd worden (4 GB, o.a. iPhone: korter).
// citySleep/cityWake: afstand (m) van de camera tot de stadsrand waarboven een stad slaapt / waaronder ze weer laadt
// (cityWake < citySleep: hysterese). 0 = nooit laten slapen. heapMB: budget voor de JS-heap (bewaakt door MemoryGuard).
export const MEM_PROFILES = {
  '4': { gb: 4, citySleep: 3500, cityWake: 2500, hCache: 150000, heapMB: 700, gpuMB: 450, stWake: 1500, stSleep: 2300 },
  '8': { gb: 8, citySleep: 5000, cityWake: 3500, hCache: 250000, heapMB: 1200, gpuMB: 900, stWake: 2200, stSleep: 3200 },
  '16': { gb: 16, citySleep: 8000, cityWake: 5500, hCache: 400000, heapMB: 2000, gpuMB: 1600, stWake: 2200, stSleep: 3200 },
  '32': { gb: 32, citySleep: 15000, cityWake: 11000, hCache: 600000, heapMB: 3000, gpuMB: 3000, stWake: 2200, stSleep: 3200 },
  '64': { gb: 64, citySleep: 0, cityWake: 0, hCache: 600000, heapMB: 3500, gpuMB: 5000, stWake: 2200, stSleep: 3200 },
};
export const MEM_IDS = ['auto', '4', '8', '16', '32', '64'];

// automatische keuze: navigator.deviceMemory (Chrome/Edge geven max. 8, Safari/Firefox niets) of een waarde die de
// desktopapp meegeeft (window.__rwSystemMemoryGB); zonder gegevens: mobiel 4, anders 8 (veilig voor 8 GB-MacBooks).
export function autoProfileId(env = globalThis) {
  const nav = env.navigator || {}, ua = nav.userAgent || '';
  const sys = Number(env.__rwSystemMemoryGB) || Number(env.__RW_HOST?.systemMemoryGB) || null, dm = Number(nav.deviceMemory) || null;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  const gb = sys || dm || (mobile ? 4 : 8);
  return gb >= 48 ? '64' : gb >= 24 ? '32' : gb >= 12 ? '16' : gb >= 6 ? '8' : '4';
}

// drukniveau 0..2 (MemoryGuard verhoogt bij overschrijding, zakt na een rustige periode): afstanden × 0,7 per niveau
export const MEM_STATE = { pressure: 0, since: 0, events: [] };
export function raisePressure(reason = '') { if (MEM_STATE.pressure < 2) MEM_STATE.pressure++; MEM_STATE.since = 0; MEM_STATE.events.push({ t: Date.now(), up: MEM_STATE.pressure, reason }); if (MEM_STATE.events.length > 20) MEM_STATE.events.shift(); }
export function relaxPressure(dt) { if (!MEM_STATE.pressure) return; MEM_STATE.since += dt; if (MEM_STATE.since > 120) { MEM_STATE.pressure--; MEM_STATE.since = 0; MEM_STATE.events.push({ t: Date.now(), down: MEM_STATE.pressure }); } }

export function memProfileId() { const id = String(settings.memProfile || 'auto'); return id === 'auto' || !MEM_PROFILES[id] ? autoProfileId() : id; }
export function memProfile() {
  const id = memProfileId(), P = MEM_PROFILES[id], f = Math.pow(0.7, MEM_STATE.pressure);
  return { id, auto: (settings.memProfile || 'auto') === 'auto', ...P, stWake: Math.max(1200, P.stWake * f), stSleep: Math.max(1800, P.stSleep * f), citySleep: P.citySleep ? Math.max(2500, P.citySleep * f) : (MEM_STATE.pressure ? 15000 * f : 0), cityWake: P.cityWake ? Math.max(1800, P.cityWake * f) : (MEM_STATE.pressure ? 11000 * f : 0), pressure: MEM_STATE.pressure };
}

// 10.2: geschatte GPU-data van de scène in MB (unieke geometrieën en textuurbronnen; bytes per object gecachet, dus na de eerste
// keer alleen een boomwandeling). Bewust een schatting: de browser geeft geen GPU-geheugen in bytes. Geen render targets.
const GB = new WeakMap(), TB = new WeakMap();
const geoB = (g) => { let b = GB.get(g); if (b == null) { b = 0; for (const k in g.attributes || {}) b += g.attributes[k]?.array?.byteLength || (g.attributes[k]?.count || 0) * (g.attributes[k]?.itemSize || 0) * 4; if (g.index) b += g.index.array?.byteLength || g.index.count * 4; GB.set(g, b); } return b; };
const texB = (t) => { const src = t.source || t; let b = TB.get(src); if (b == null) { const img = t.image || src.data; if (t.isCompressedTexture) { b = 0; for (const m of t.mipmaps || []) b += m?.data?.byteLength || (m.width * m.height); } else { const w = img?.width || 0, h = img?.height || 0, d = img?.depth || 1; b = Math.round(w * h * d * 4 * (t.generateMipmaps !== false ? 4 / 3 : 1)); } if (b || !img) TB.set(src, b); } return b; };
export function sceneGpuMB(scene) {
  if (!scene?.traverse) return null; const gs = new Set(), ts = new Set(); let geo = 0, tex = 0;
  scene.traverse((o) => { if (!o.geometry) return; const g = o.geometry; if (!gs.has(g)) { gs.add(g); geo += geoB(g); }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m) continue; for (const k in m) { const t = m[k]; if (t?.isTexture && !ts.has(t.source || t)) { ts.add(t.source || t); tex += texB(t); } }
      const u = m.userData?.tri; if (u) for (const k of ['triDiff', 'triNor', 'triArm']) { const t = u[k]?.value; if (t?.isTexture && !ts.has(t.source || t)) { ts.add(t.source || t); tex += texB(t); } } } });
  return { totalMB: Math.round((geo + tex) / 1048576), geoMB: Math.round(geo / 1048576), texMB: Math.round(tex / 1048576) };
}
// procesgeheugen: alleen de desktopapp kan het meten (Electron app.getAppMetrics via de preload, per procestype);
// in de browser bestaat geen betrouwbare bron (measureUserAgentSpecificMemory vereist cross-origin isolation) → null.
export const PROC_MEM = { last: null, at: 0 };
export async function refreshProcMem(env = globalThis) {
  const f = env.__RW_HOST?.memory; if (typeof f !== 'function') return null;
  try { const m = await f(); if (m && Number.isFinite(m.totalMB)) { PROC_MEM.last = m; PROC_MEM.at = Date.now(); } } catch { }
  return PROC_MEM.last;
}
// diagnostiek voor Instellingen → Geheugen en het diagnoserapport (F4). Alles wat niet meetbaar is, blijft null.
export function memDiag(game) {
  const pm = globalThis.performance?.memory, r = game?.r?.stats?.() || {}, W = game?.world, CL = W?.city, P = memProfile();
  const mb = (x) => (x == null ? null : Math.round(x / 1048576));
  return {
    profile: P.id, auto: P.auto, pressure: P.pressure, heapBudgetMB: P.heapMB,
    jsHeap: { usedMB: mb(pm?.usedJSHeapSize), totalMB: mb(pm?.totalJSHeapSize), limitMB: mb(pm?.jsHeapSizeLimit), source: pm ? 'performance.memory (Chromium)' : _t('niet beschikbaar in deze browser') },
    gpu: { geometries: r.geometries ?? null, textures: r.textures ?? null, estMB: globalThis.__mem?.last?.gpuMB ?? null, budgetMB: P.gpuMB, note: _t('aantal GPU-objecten (three.js); de browser geeft geen GPU-geheugen in bytes') },
    process: PROC_MEM.last ? { totalMB: PROC_MEM.last.totalMB, byType: PROC_MEM.last.byType || {}, ageS: Math.round((Date.now() - PROC_MEM.at) / 1000), source: 'Electron app.getAppMetrics' } : null,
    world: { chunks: W?.chunks?.size ?? null, osmChunks: W?.osm?.size ?? null },
    cities: CL ? { awake: CL.cities.map(c => c.id), sleeping: [...(CL.sleeping?.keys() || [])], cells: CL.cells?.size ?? 0, slept: CL.stats?.slept || 0, woken: CL.stats?.woken || 0, sleepAtM: Math.round(P.citySleep), wakeAtM: Math.round(P.cityWake) } : null,
    adaptLevel: game?.adaptLevel ?? 0, guard: globalThis.__mem ? { checks: globalThis.__mem.stats.checks, pressure: globalThis.__mem.stats.pressure, actions: globalThis.__mem.stats.actions.slice(-8), last: globalThis.__mem.last } : null,
    events: MEM_STATE.events.slice(-8),
  };
}

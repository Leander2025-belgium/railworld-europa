// RC2 Memory Engine 2.0: geheugenprofielen (4/8/16/32/64 GB + automatisch), drukniveau en geheugendiagnostiek.
// De profielen bepalen hoe ver steden "wakker" blijven (cityLayer.manage), hoe groot hoogtecaches mogen worden en
// welk JS-heapbudget de MemoryGuard (perf98.js) bewaakt. Onder geheugendruk worden de afstanden tijdelijk kleiner.
// Puur: geen DOM nodig (navigator/performance alleen als ze bestaan), zodat dit ook in Node getest kan worden.
import { _t } from './i18n.js';
import { settings } from './settings.js';

// citySleep/cityWake: afstand (m) van de camera tot de stadsrand waarboven een stad slaapt / waaronder ze weer laadt
// (cityWake < citySleep: hysterese). 0 = nooit laten slapen. heapMB: budget voor de JS-heap (bewaakt door MemoryGuard).
export const MEM_PROFILES = {
  '4': { gb: 4, citySleep: 3500, cityWake: 2500, hCache: 150000, heapMB: 700 },
  '8': { gb: 8, citySleep: 5000, cityWake: 3500, hCache: 250000, heapMB: 1200 },
  '16': { gb: 16, citySleep: 8000, cityWake: 5500, hCache: 400000, heapMB: 2000 },
  '32': { gb: 32, citySleep: 15000, cityWake: 11000, hCache: 600000, heapMB: 3000 },
  '64': { gb: 64, citySleep: 0, cityWake: 0, hCache: 600000, heapMB: 3500 },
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
  return { id, auto: (settings.memProfile || 'auto') === 'auto', ...P, citySleep: P.citySleep ? Math.max(2500, P.citySleep * f) : (MEM_STATE.pressure ? 15000 * f : 0), cityWake: P.cityWake ? Math.max(1800, P.cityWake * f) : (MEM_STATE.pressure ? 11000 * f : 0), pressure: MEM_STATE.pressure };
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
    gpu: { geometries: r.geometries ?? null, textures: r.textures ?? null, note: _t('aantal GPU-objecten (three.js); de browser geeft geen GPU-geheugen in bytes') },
    process: PROC_MEM.last ? { totalMB: PROC_MEM.last.totalMB, byType: PROC_MEM.last.byType || {}, ageS: Math.round((Date.now() - PROC_MEM.at) / 1000), source: 'Electron app.getAppMetrics' } : null,
    world: { chunks: W?.chunks?.size ?? null, osmChunks: W?.osm?.size ?? null },
    cities: CL ? { awake: CL.cities.map(c => c.id), sleeping: [...(CL.sleeping?.keys() || [])], cells: CL.cells?.size ?? 0, slept: CL.stats?.slept || 0, woken: CL.stats?.woken || 0, sleepAtM: Math.round(P.citySleep), wakeAtM: Math.round(P.cityWake) } : null,
    adaptLevel: game?.adaptLevel ?? 0, guard: globalThis.__mem ? { checks: globalThis.__mem.stats.checks, pressure: globalThis.__mem.stats.pressure, actions: globalThis.__mem.stats.actions.slice(-8), last: globalThis.__mem.last } : null,
    events: MEM_STATE.events.slice(-8),
  };
}

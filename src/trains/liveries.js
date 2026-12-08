// 7.2 (P3): livrei-editor - eigen kleuren per treintype (romp, streep, front, ramen), opgeslagen in localStorage.
// Een eigen livrei vervangt de spelkleuren; omdat GLB-modellen hun kleuren in de vertexkleuren dragen, gebruikt een trein
// met eigen livrei het procedurele model (zelfde maten, deuren en lampen). Geen merken of logo's.
const KEY = 'rw.liveries'; const HEX = /^#[0-9a-f]{6}$/i; export const LIVERY_KEYS = ['body', 'stripe', 'front', 'window'];
const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const put = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const PRESETS = { klassiek: { body: '#1f3f8f', stripe: '#f2c200', front: '#f2c200', window: '#141b24' }, nacht: { body: '#1c1f2b', stripe: '#6c5ce7', front: '#6c5ce7', window: '#0b0e14' }, bos: { body: '#2e5e3a', stripe: '#e8e2d0', front: '#e8e2d0', window: '#141b24' }, sneeuw: { body: '#f4f4f4', stripe: '#d0021b', front: '#d0021b', window: '#141b24' }, koper: { body: '#8a4b2a', stripe: '#e3c07a', front: '#2b2b2b', window: '#141b24' } };
export function cleanLivery(l, base = {}) { const o = {}; for (const k of LIVERY_KEYS) { const v = l?.[k] ?? base[k]; if (typeof v === 'string' && HEX.test(v)) o[k] = v.toLowerCase(); } return o; }
export const customLiveries = () => get();
export function setLivery(trainId, livery) { const all = get(); if (livery) all[trainId] = cleanLivery(livery); else delete all[trainId]; return put(all); }
// past eigen livreien toe op de treincatalogus (idempotent: de originele livrei wordt bewaard in _livery0)
export function applyLiveries(trains, custom = get()) {
  for (const tr of trains) { if (!tr._livery0) tr._livery0 = { ...tr.livery }; const c = custom[tr.id];
    if (c) { tr.livery = { ...tr._livery0, ...cleanLivery(c) }; tr.customLivery = true; } else { tr.livery = { ...tr._livery0 }; delete tr.customLivery; } }
  return trains;
}
export const liveryKey = (tr) => tr.customLivery ? ':' + LIVERY_KEYS.map(k => tr.livery[k] || '').join('') : '';

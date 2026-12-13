// 9.2: configureerbare adapters voor de eigen projecten van de eigenaar: OVFlow (openbaar vervoer / treinen) en
// Wheaterflow (weer). Dit zijn GEEN publieke API-aanbieders; de API-documentatie en endpoints komen van de eigenaar.
// Zolang er geen configuratie is, staan beide adapters uit en meldt /api/v1/sources "wacht op API-documentatie".
//
// Configuratie: een JSON-bestand (RW_OVFLOW_CONFIG / RW_WHEATERFLOW_CONFIG) of alleen een basis-URL
// (RW_OVFLOW_URL / RW_WHEATERFLOW_URL) met de standaardpaden hieronder. Een sleutel komt altijd uit een
// omgevingsvariabele (RW_OVFLOW_TOKEN / RW_WHEATERFLOW_TOKEN of auth.env), nooit uit het configuratiebestand.
// Voorbeelden: config/ovflow.example.json en config/wheaterflow.example.json; uitleg in docs/OWN-APIS.md.
//
// Elk endpoint: { path: '/x?lat={lat}&lon={lon}', items: 'pad.naar.lijst', map: { veld: 'pad.in.bron' }, time: 'iso'|'unix'|'unixms' }
// Kaartvelden worden met puntnotatie gelezen (a.b.0.c). Ontbrekende velden worden null; er wordt niets verzonnen.
import fs from 'fs';
import { getJson } from '../fetcher.mjs';

export const DEFAULTS = {
  ovflow: {
    name: 'OVFlow', kind: 'realtime-dienstregeling (eigen project)', countries: ['BE', 'NL'], ttlMs: 30000, priority: 'fallback',
    endpoints: {
      board: { path: '/board?uic={uic}&lat={lat}&lon={lon}&cc={cc}', items: 'departures', time: 'iso', map: { time: 'time', delay: 'delay', dest: 'destination', platform: 'platform', train: 'train', canceled: 'cancelled', platformChanged: 'platformChanged' } },
      vehicles: { path: '/vehicles?bbox={w},{s},{e},{n}', items: 'vehicles', map: { id: 'id', lat: 'lat', lon: 'lon', kind: 'positionType', delay: 'delay', speed: 'speed', bearing: 'bearing', line: 'line', dest: 'destination' } },
    },
  },
  wheaterflow: {
    name: 'Wheaterflow', kind: 'weer (eigen project)', countries: ['*'], ttlMs: 300000, priority: 'fallback',
    endpoints: {
      weather: { path: '/weather?lat={lat}&lon={lon}', items: null, map: { temp: 'temp', wind: 'wind', gusts: 'gusts', windDir: 'windDir', precipRate: 'precipRate', cloud: 'cloud', visibility: 'visibility', snowDepth: 'snowDepth', code: 'code', type: 'type' } },
    },
  },
};

export const pick = (o, p) => { if (p == null || p === '') return o; let v = o; for (const k of String(p).split('.')) { if (v == null) return null; v = v[k]; } return v === undefined ? null : v; };
const toMs = (v, fmt) => v == null ? null : fmt === 'unix' ? +v * 1000 : fmt === 'unixms' ? +v : Number.isFinite(+v) && String(v).length >= 10 && !/[-:T]/.test(String(v)) ? +v * 1000 : Date.parse(v);
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] == null ? '' : encodeURIComponent(vars[k]));

export function loadConfig(id, env = process.env) {
  const up = id.toUpperCase(), file = env[`RW_${up}_CONFIG`], base = env[`RW_${up}_URL`];
  let cfg = null;
  if (file) { try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { id, enabled: false, error: `configuratie onleesbaar: ${e.message}` }; } }
  if (!cfg && !base) return { id, enabled: false, error: 'niet ingesteld – wacht op API-documentatie en endpoints van de eigenaar' };
  const d = DEFAULTS[id]; cfg = { ...d, ...(cfg || {}), endpoints: { ...d.endpoints, ...(cfg?.endpoints || {}) } };
  if (base) cfg.baseUrl = base; if (!cfg.baseUrl) return { id, enabled: false, error: 'baseUrl ontbreekt' };
  if (cfg.token || cfg.apiKey) return { id, enabled: false, error: 'sleutel hoort niet in het configuratiebestand; gebruik een omgevingsvariabele' };
  const auth = cfg.auth || { type: 'bearer' }; const token = env[auth.env || `RW_${up}_TOKEN`] || null;
  if (env[`RW_${up}_PRIORITY`]) cfg.priority = env[`RW_${up}_PRIORITY`];
  return { id, enabled: true, cfg, auth, token };
}

export function ownProject(hub, id, env = process.env) {
  const C = loadConfig(id, env);
  const call = async (ep, vars) => {
    const E = C.cfg.endpoints[ep]; if (!E) throw Object.assign(new Error(`${C.cfg.name}: endpoint '${ep}' niet geconfigureerd`), { status: 501 });
    let url = C.cfg.baseUrl.replace(/\/$/, '') + fill(E.path, vars); const headers = { ...(C.cfg.headers || {}) };
    if (C.token) { if (C.auth.type === 'query') url += (url.includes('?') ? '&' : '?') + encodeURIComponent(C.auth.param || 'token') + '=' + encodeURIComponent(C.token); else if (C.auth.type === 'header') headers[C.auth.header || 'X-Api-Key'] = C.token; else headers.Authorization = 'Bearer ' + C.token; }
    const { json } = await hub.track(id, () => getJson(url, { fetchImpl: hub.fetchImpl, headers, timeout: C.cfg.timeoutMs || 10000 }));
    const raw = E.items == null ? json : pick(json, E.items);
    const one = (o) => { const r = {}; for (const [k, p] of Object.entries(E.map || {})) r[k] = pick(o, p); if (E.time && r.time != null) r.time = toMs(r.time, E.time); return r; };
    return Array.isArray(raw) ? raw.map(one) : raw && typeof raw === 'object' ? one(raw) : null;
  };
  const covers = (cc) => C.enabled && (C.cfg.countries.includes('*') || C.cfg.countries.includes(cc));
  return {
    id, enabled: C.enabled, status: C.enabled ? 'ingesteld' : C.error, covers, priority: () => C.enabled ? C.cfg.priority : null, config: C.enabled ? { name: C.cfg.name, baseUrl: C.cfg.baseUrl, countries: C.cfg.countries, endpoints: Object.keys(C.cfg.endpoints), auth: C.auth.type, token: !!C.token, priority: C.cfg.priority } : null,
    async board(q) { return hub.cache.cached(`${id}:board:${q.cc}:${q.uic || ''}:${q.lat}:${q.lon}`, C.cfg.ttlMs, async () => {
      const items = (await call('board', q)) || []; return { items: items.map(d => ({ ...d, delay: d.delay != null ? +d.delay : 0, canceled: !!d.canceled })), live: true }; }, { staleTtl: 600e3 }); },
    async vehicles(bbox) { const [w, s, e, n] = bbox; return hub.cache.cached(`${id}:veh:${bbox.map(x => x.toFixed(2)).join(',')}`, C.cfg.ttlMs, async () => {
      const items = (await call('vehicles', { w, s, e, n })) || [];
      // positietype: gps / estimated / scheduled zoals de bron het opgeeft; iets anders blijft 'unknown' (niet als GPS voorstellen)
      return { items: items.filter(v => v.lat != null && v.lon != null && v.lat !== "" && Number.isFinite(+v.lat) && Number.isFinite(+v.lon)).map(v => ({ ...v, lat: +v.lat, lon: +v.lon, kind: ['gps', 'estimated', 'scheduled'].includes(v.kind) ? v.kind : 'unknown', source: id })), fetchedAt: Date.now() }; }, { staleTtl: 300e3 }).then(r => ({ ...r.value, fetchedAt: r.fetchedAt, stale: r.stale })); },
    async weather(lat, lon) { return hub.cache.cached(`${id}:wx:${lat.toFixed(2)}:${lon.toFixed(2)}`, C.cfg.ttlMs, async () => (await call('weather', { lat, lon })) || {}, { staleTtl: 3600e3 }); },
  };
}

// RailWorld API Hub – één toegangspunt voor alle live databronnen (/api/v1/*).
// Elke bron heeft cache, herhaalpogingen, fair-use-tempo en een status (laatste succes/fout, latentie).
// RW_LIVE=off zet alle uitgaande verzoeken uit (alleen gecachte gegevens); handig voor volledig offline gebruik.
import { Cache } from './cache.mjs'; import { SOURCES, RESEARCHED, keyStatus } from './sources.mjs';
import { openMeteo } from './providers/openmeteo.mjs'; import { iRail } from './providers/irail.mjs'; import { ovapi } from './providers/ovapi.mjs';
import { gtfsDe } from './providers/gtfsde.mjs'; import { weatherFlow } from './providers/weatherflow.mjs';
import { ownProject } from './providers/ownProjects.mjs';
export const HUB_VERSION = '9.3'; /* API-versie van de hub (protocol), niet de spelversie */
import { readFileSync as _rf } from 'node:fs';
let APP_VERSION = '?'; try { APP_VERSION = JSON.parse(_rf(new URL('../../package.json', import.meta.url), 'utf8')).version; } catch (e) { /* package.json niet gevonden */ }
export { APP_VERSION };
export function createHub({ dataDir = process.env.RW_DATA_DIR || null, fetchImpl = null, live = process.env.RW_LIVE !== 'off' } = {}) {
  const hub = { cache: new Cache({ dir: dataDir }), fetchImpl, live, started: Date.now(), status: {} };
  for (const id of Object.keys(SOURCES)) hub.status[id] = { calls: 0, ok: 0, errors: 0, lastOk: null, lastError: null, lastErrorAt: null, lastMs: null };
  hub.track = async (id, fn) => {
    const s = hub.status[id]; if (!hub.live) throw Object.assign(new Error('live-gegevens uitgeschakeld (RW_LIVE=off)'), { status: 503, offline: true });
    s.calls++; const t0 = Date.now();
    try { const r = await fn(); s.ok++; s.lastOk = new Date().toISOString(); s.lastMs = Date.now() - t0; return r; }
    catch (e) { s.errors++; s.lastError = e.message; s.lastErrorAt = new Date().toISOString(); throw e; }
  };
  const P = { meteo: openMeteo(hub), irail: iRail(hub), ovapi: ovapi(hub), de: gtfsDe(hub), wf: weatherFlow(hub), ovflow: ownProject(hub, 'ovflow'), wxflow: ownProject(hub, 'wheaterflow') };
  hub.providers = P;
  // 9.4.1: bij echte verkoop zet de platformserver hier de bronnen zonder commerciële toestemming (zie platform-server/src/routes/store.mjs).
  // Die worden dan niet bevraagd en ook niet uit de cache geserveerd; de game valt terug op simulatie, zoals bij elke storing.
  hub.blocked = new Set(); const ok = (id) => !hub.blocked.has(id);
  const deny = (id) => ({ code: 503, body: { error: `bron ${id} staat uit voor commercieel gebruik (geen bevestigde toestemming)`, commercialBlocked: true, source: id } });
  const num = (u, k) => { const v = u.searchParams.get(k); return v == null || v === '' ? NaN : +v; };
  const bboxOf = (u) => { const b = (u.searchParams.get('bbox') || '').split(',').map(Number); return b.length === 4 && b.every(Number.isFinite) ? b : null; };
  const meta = (r, source, extra = {}) => ({ source, attribution: SOURCES[source]?.attribution, fetchedAt: r.fetchedAt ? new Date(r.fetchedAt).toISOString() : null, stale: !!r.stale, ...(r.error ? { warning: r.error } : {}), ...extra });
  const settled = async (p) => { try { return { ok: true, v: await p }; } catch (e) { return { ok: false, e }; } };

  // Geeft { code, body } terug; de aanroeper (server.mjs) verstuurt het.
  hub.route = async (path, u) => {
    if (path === '/api/v1/health') return { code: 200, body: { ok: true, version: HUB_VERSION, api: HUB_VERSION, app: APP_VERSION, /* 10.1: spelversie apart, zodat '9.3' niet als actuele versie gelezen wordt */ live: hub.live, uptimeS: Math.round((Date.now() - hub.started) / 1000), cache: hub.cache.stats } };
    if (path === '/api/v1/sources') return { code: 200, body: { sources: Object.entries(SOURCES).map(([id, s]) => ({ id, ...s, blocked: hub.blocked.has(id), status: hub.status[id], key: keyStatus()[id], ...(id === 'ovflow' || id === 'wheaterflow' ? { adapter: { state: P[id === 'ovflow' ? 'ovflow' : 'wxflow'].status, config: P[id === 'ovflow' ? 'ovflow' : 'wxflow'].config } } : {}) })), researched: RESEARCHED } };
    if (path === '/api/v1/weather') {
      const lat = num(u, 'lat'), lon = num(u, 'lon');
      // 9.2: Wheaterflow (eigen project) als primaire bron of op verzoek (?source=wheaterflow); bij een fout terug naar Open-Meteo
      if (ok('wheaterflow') && P.wxflow.enabled && Number.isFinite(lat) && Number.isFinite(lon) && (P.wxflow.priority() === 'primary' || u.searchParams.get('source') === 'wheaterflow')) { const w = await settled(P.wxflow.weather(lat, lon)); if (w.ok) return { code: 200, body: { ...w.v.value, station: null, meta: meta(w.v, 'wheaterflow') } }; }
      if (!ok('open-meteo')) return deny('open-meteo');
      const r = await P.meteo.weather(lat, lon);
      let station = null; if (ok('weatherflow') && P.wf.enabled && u.searchParams.get('station') === '1') { const w = await settled(P.wf.observation()); if (w.ok) station = { ...w.v.value, ...meta(w.v, 'weatherflow') }; }
      return { code: 200, body: { ...r.value, station, meta: meta(r, 'open-meteo') } };
    }
    if (path === '/api/v1/board') {
      const cc = (u.searchParams.get('cc') || '').toUpperCase(), lat = num(u, 'lat'), lon = num(u, 'lon'), uic = u.searchParams.get('uic');
      // 9.2: OVFlow (eigen project): primair, op verzoek (?source=ovflow) of als terugval voor landen zonder andere bron
      if (ok('ovflow') && P.ovflow.covers(cc) && (P.ovflow.priority() === 'primary' || u.searchParams.get('source') === 'ovflow' || !['BE', 'NL', 'DE'].includes(cc))) { const r = await settled(P.ovflow.board({ cc, uic, lat, lon })); if (r.ok) return { code: 200, body: { ...r.v.value, meta: meta(r.v, 'ovflow') } }; }
      if (cc === 'BE' && !ok('irail')) return deny('irail');
      if (cc === 'NL' && !ok('ovapi-gtfs-rt')) return deny('ovapi-gtfs-rt');
      if (cc === 'DE' && !ok('gtfs-de')) return deny('gtfs-de');
      if (cc === 'BE') { const r = await P.irail.board(uic); return { code: 200, body: { ...r.value, meta: meta(r, 'irail') } }; }
      if (cc === 'NL') { const r = await P.ovapi.board(lat, lon); return { code: 200, body: { ...r.value, meta: meta(r, 'ovapi-gtfs-rt') } }; }
      if (cc === 'DE') { const r = await P.de.board(lat, lon); return { code: 200, body: { ...r.value, meta: meta(r, 'gtfs-de', { note: 'geplande tijden, geen realtime' }) } }; }
      return { code: 404, body: { available: false, error: `geen live vertrekgegevens voor ${cc || '?'} (beschikbaar: BE realtime, NL realtime, DE gepland)` } };
    }
    if (path === '/api/v1/vehicles') {
      const bbox = bboxOf(u); if (!bbox) return { code: 400, body: { error: 'bbox=west,zuid,oost,noord vereist' } };
      if ((bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) > 1200) return { code: 400, body: { error: 'bbox te groot' } };
      const want = new Set((u.searchParams.get('cc') || 'BE,NL,DE').toUpperCase().split(','));
      const jobs = [], blockedHere = []; const over = (w, s, e, n) => !(bbox[2] < w || bbox[0] > e || bbox[3] < s || bbox[1] > n);
      if (!ok('ovapi-gtfs-rt')) blockedHere.push('ovapi-gtfs-rt'); else if (want.has('NL') && over(3.2, 50.7, 7.3, 53.7)) jobs.push(['ovapi-gtfs-rt', P.ovapi.vehicles(bbox)]);
      if (!ok('gtfs-de')) blockedHere.push('gtfs-de'); else if (want.has('DE') && over(5.8, 47.2, 15.1, 55.1)) jobs.push(['gtfs-de', P.de.vehicles(bbox)]);
      if (!ok('irail')) blockedHere.push('irail'); else if (want.has('BE') && over(2.5, 49.4, 6.5, 51.6)) jobs.push(['irail', P.irail.vehicles(bbox)]);
      if (!ok('ovflow')) blockedHere.push('ovflow'); else if (P.ovflow.enabled && [...want].some(c => P.ovflow.covers(c))) jobs.push(['ovflow', P.ovflow.vehicles(bbox)]);
      const items = [], sources = [];
      for (const id of blockedHere) sources.push({ id, blocked: true, error: 'uit voor commercieel gebruik' });
      // tijdbudget per bron: een trage bron (bv. koude iRail-opbouw) blokkeert de rest niet; ze laadt op de achtergrond verder (gedeelde cache)
      const budget = +(process.env.RW_HUB_BUDGET_MS || 12000); const late = Symbol('late');
      const results = await Promise.all(jobs.map(([id, p]) => Promise.race([settled(p), new Promise(res => setTimeout(res, budget, late))]).then(r => [id, r])));
      for (const [id, r] of results) { if (r === late) { sources.push({ id, pending: true, error: 'wordt nog geladen – probeer zo meteen opnieuw' }); continue; } if (r.ok) { items.push(...r.v.items); sources.push({ id, count: r.v.items.length, fetchedAt: r.v.fetchedAt ? new Date(r.v.fetchedAt).toISOString() : null, stale: !!r.v.stale, attribution: SOURCES[id].attribution }); } else sources.push({ id, error: r.e.message }); }
      return { code: 200, body: { items, sources, legend: { gps: 'echte gemeten positie (GPS van het voertuig)', estimated: 'geschat tussen haltes uit realtime-tijden', scheduled: 'volgens de geplande dienstregeling, zonder realtime' } } };
    }
    if (path === '/api/v1/alerts' && !ok('ovapi-gtfs-rt')) return deny('ovapi-gtfs-rt');
    if (path === '/api/v1/alerts') { const r = await P.ovapi.alerts(num(u, 'lat') || null, num(u, 'lon') || null); return { code: 200, body: { items: r.items, meta: meta(r, 'ovapi-gtfs-rt') } }; }
    if (path === '/api/v1/stats') {
      const out = []; const nl = ok('ovapi-gtfs-rt') ? await settled(P.ovapi.stats()) : { ok: false }; if (nl.ok) out.push({ ...nl.v, fetchedAt: new Date(nl.v.fetchedAt).toISOString(), source: 'ovapi-gtfs-rt' });
      const be = ok('irail') ? await settled(P.irail.board('8814001')) : { ok: false }; if (be.ok) { const it = be.v.value.items.filter(d => !d.canceled); out.push({ cc: 'BE', trains: it.length, avgDelay: it.length ? it.reduce((a, d) => a + Math.max(0, d.delay), 0) / it.length : 0, lateShare: it.length ? it.filter(d => d.delay >= 300).length / it.length : 0, canceled: be.v.value.items.length - it.length, sample: 'Brussel-Zuid', fetchedAt: new Date(be.v.fetchedAt).toISOString(), source: 'irail' }); }
      return { code: 200, body: { countries: out } };
    }
    return { code: 404, body: { error: 'onbekend endpoint' } };
  };
  hub.handle = async (path, u) => {
    try { return await hub.route(path, u); }
    catch (e) { return { code: e.status || 502, body: { error: e.message, offline: !!e.offline, missingKey: !!e.missingKey } }; }
  };
  return hub;
}

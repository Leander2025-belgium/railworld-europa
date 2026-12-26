import { _t } from '../core/i18n.js';
// 9.7 Route & Scenario Studio – scenarioformaat v2 (achterwaarts compatibel met v1):
//  weatherPlan  [{ at: min, type }]                         weerwissels tijdens de rit
//  disruptions  [{ at: min, kind, km?, len?, v?, dur: min }] geplande verstoringen (via het bestaande Disruptions-systeem)
//  services     [{ trainId, dir, stops:[stationId], time, count, every }]  eigen AI-treindiensten (via de dienstregelinggenerator)
//  stopPlan     { stops:[stationId], dwell }                dienstregeling van de eigen trein (welke haltes, halteertijd)
// Alles wordt gevalideerd; ongeldige onderdelen worden weggelaten (sanitize) of als fout/waarschuwing gemeld (validate).
export const STUDIO_KINDS = ['tsr', 'lowAdhesion', 'catenary', 'signalFailure', 'playerDefect', 'doorFault', 'delay', 'cancel'];
const WX = ['clear', 'cloudy', 'lightRain', 'heavyRain', 'thunder', 'fog', 'snow', 'freezingRain', 'storm'];
const num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const sid = (v) => String(v ?? '').slice(0, 60).replace(/[^\w.-]/g, '');
export function sanitizeStudio(s) {
  const o = {};
  o.weatherPlan = (Array.isArray(s.weatherPlan) ? s.weatherPlan : []).slice(0, 24).filter(w => WX.includes(w?.type)).map(w => ({ at: Math.round(num(w.at, 0, 600, 0)), type: w.type })).sort((a, b) => a.at - b.at);
  o.disruptions = (Array.isArray(s.disruptions) ? s.disruptions : []).slice(0, 24).filter(d => STUDIO_KINDS.includes(d?.kind)).map(d => ({ at: Math.round(num(d.at, 0, 600, 0)), kind: d.kind, km: +num(d.km, 0, 2000, 0).toFixed(2), len: Math.round(num(d.len, 50, 10000, 800)), v: Math.round(num(d.v, 10, 200, 40)), dur: Math.round(num(d.dur, 1, 600, 20)) })).sort((a, b) => a.at - b.at);
  o.services = (Array.isArray(s.services) ? s.services : []).slice(0, 12).map(x => ({ trainId: sid(x?.trainId), dir: x?.dir === -1 ? -1 : 1, stops: (Array.isArray(x?.stops) ? x.stops : []).slice(0, 80).map(sid).filter(Boolean), time: Math.round(num(x?.time, 0, 86399, 8 * 3600)), count: Math.round(num(x?.count, 1, 30, 1)), every: Math.round(num(x?.every, 5, 240, 60)) })).filter(x => x.trainId && x.stops.length >= 2);
  o.stopPlan = s.stopPlan && Array.isArray(s.stopPlan.stops) ? { stops: s.stopPlan.stops.slice(0, 120).map(sid).filter(Boolean), dwell: Math.round(num(s.stopPlan.dwell, 20, 600, 60)) } : null;
  if (!o.stopPlan) delete o.stopPlan;
  return o;
}
// validate(scenario, { route:{ stations, L }, trains:[spec], compat(tr) }) → [{ level:'error'|'warn', msg }]
export function validate(s, ctx) {
  const out = [], E = (msg) => out.push({ level: 'error', msg }), W = (msg) => out.push({ level: 'warn', msg });
  const st = new Map((ctx.route?.stations || []).map(x => [x.id, x])), km = (ctx.route?.L || 0) / 1000, tr = new Map((ctx.trains || []).map(t => [t.id, t]));
  if (!st.has(s.from)) E(_t('Vertrekstation bestaat niet op deze route.')); if (s.to && !st.has(s.to)) E(_t('Eindstation bestaat niet op deze route.')); if (s.to && s.to === s.from) E(_t('Vertrek- en eindstation zijn gelijk.'));
  if (!tr.has(s.trainId)) E(_t('Trein bestaat niet.')); else if (ctx.compat && !ctx.compat(tr.get(s.trainId))) E(_t('Deze trein is niet toegelaten op deze route.'));
  (s.weatherPlan || []).forEach((w, i) => { if (i && w.at === s.weatherPlan[i - 1].at) W(`${_t('Twee weerwissels op minuut')} ${w.at}.`); });
  for (const d of s.disruptions || []) { if (['tsr', 'lowAdhesion', 'catenary', 'signalFailure'].includes(d.kind) && km && (d.km <= 0.5 || d.km >= km - 0.5)) E(_t('Verstoring {k} op km {km} ligt buiten het traject (0,5–{max} km).', { k: d.kind, km: d.km, max: (km - 0.5).toFixed(1) }));
    if (d.kind === 'tsr' && d.v < 20) W(_t('Snelheidsbeperking onder 20 km/u.')); if (d.at > 240) W(_t('Verstoring op minuut {m}: de rit is mogelijk al voorbij.', { m: d.at })); }
  (s.services || []).forEach((x, i) => { const n = `${_t('Eigen dienst')} ${i + 1}`; if (!tr.has(x.trainId)) E(`${n}: ${_t('trein bestaat niet.')}`); else if (ctx.compat && !ctx.compat(tr.get(x.trainId))) E(`${n}: ${_t('trein niet toegelaten op deze route.')}`); else if (tr.get(x.trainId).cat === 'freight') W(`${n}: ${_t('goederentrein als reizigersdienst.')}`);
    const bad = x.stops.filter(id => !st.has(id)); if (bad.length) E(`${n}: ${_t('onbekende haltes')} ${bad.join(', ')}.`);
    const ss = x.stops.map(id => st.get(id)?.s).filter(v => v != null); for (let k = 1; k < ss.length; k++) if (x.dir * (ss[k] - ss[k - 1]) <= 0) { E(`${n}: ${_t('haltes staan niet in rijrichting.')}`); break; }
    if (x.count > 1 && x.count * x.every > 20 * 60) W(`${n}: ${_t('{c} ritten om de {e} min loopt over middernacht.', { c: x.count, e: x.every })}`); });
  if (s.stopPlan) { const bad = s.stopPlan.stops.filter(id => !st.has(id)); if (bad.length) E(_t('Dienstregeling: onbekende haltes ') + bad.join(', ') + '.');
    if (s.to && st.has(s.from) && st.has(s.to)) { const a = st.get(s.from).s, b = st.get(s.to).s, lo = Math.min(a, b), hi = Math.max(a, b); const off = s.stopPlan.stops.filter(id => st.has(id) && (st.get(id).s < lo || st.get(id).s > hi)); if (off.length) W(_t('Dienstregeling: haltes buiten het gekozen traject worden genegeerd: ') + off.join(', ') + '.'); } }
  return out; }
// eigen diensten → extra lijnen in de dienstregeling (dezelfde generator als de ingebouwde lijnen)
const hhmm = (t) => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
export function ttWithServices(tt, services, stationById) {
  if (!services?.length) return tt; const lines = [...(tt.lines || [])];
  services.forEach((x, i) => { const stops = x.stops.filter(id => stationById[id]); if (stops.length < 2) return;
    lines.push({ id: 'USR' + (i + 1), product: 'D', label: _t('Eigen dienst ') + (i + 1), trains: [x.trainId], dwell: 60, every: x.every, user: true,
      dirs: [{ dir: x.dir, stops, first: hhmm(x.time), last: hhmm(x.time + (x.count - 1) * x.every * 60), num: 9001 + i * 40, origin: stationById[stops[0]].name, dest: stationById[stops[stops.length - 1]].name }] }); });
  return { ...tt, lines }; }
// speltijd-hook: weerwissels en verstoringen op hun minuut sinds de start
export function installStudio(game) {
  const cfg = game.cfg, W = cfg.weatherPlan || [], D = cfg.disruptions || []; if (!W.length && !D.length) return; const t0 = game.time, done = new Set();
  game.studioLog = []; game.studioTick = () => { const m = (game.time - t0) / 60;
    W.forEach((w, i) => { if (!done.has('w' + i) && m >= w.at) { done.add('w' + i); game.weather.set(w.type, w.at === 0); game.studioLog.push({ t: game.time, weather: w.type }); } });
    D.forEach((d, i) => { if (!done.has('d' + i) && m >= d.at) { done.add('d' + i); const e = game.disruptions.scripted(d); game.studioLog.push({ t: game.time, kind: d.kind, ok: !!e }); } }); };
}
// ongedaan maken / opnieuw uitvoeren op JSON-momentopnames
export class History { constructor(max = 60) { this.u = []; this.r = []; this.max = max; }
  push(s) { const j = JSON.stringify(s); if (this.u[this.u.length - 1] === j) return; this.u.push(j); if (this.u.length > this.max) this.u.shift(); this.r = []; }
  undo() { if (this.u.length < 2) return null; this.r.push(this.u.pop()); return JSON.parse(this.u[this.u.length - 1]); }
  redo() { const j = this.r.pop(); if (!j) return null; this.u.push(j); return JSON.parse(j); }
  get canUndo() { return this.u.length > 1; } get canRedo() { return this.r.length > 0; } }
// routegeometrie voor validatie/voorvertoning zonder 3D-wereld: booglengte langs de waypoints, stations op hun waypoint
export function routeGeom(route) {
  const byId = Object.fromEntries((route.stations || []).map(s => [s.id, s])); const R = 6371000, rad = Math.PI / 180; let s = 0, prev = null; const pts = [], at = {};
  for (const w of route.waypoints || []) { const p = w.station ? byId[w.station] || w : w; if (p?.lat == null) continue; if (prev) { const dl = (p.lat - prev.lat) * rad, dn = (p.lon - prev.lon) * rad, a = Math.sin(dl / 2) ** 2 + Math.cos(prev.lat * rad) * Math.cos(p.lat * rad) * Math.sin(dn / 2) ** 2; s += 2 * R * Math.asin(Math.sqrt(a)); }
    pts.push([p.lon, p.lat, s]); if (w.station && at[w.station] == null) at[w.station] = s; prev = p; }
  return { L: s, pts, stations: (route.stations || []).filter(x => at[x.id] != null).map(x => ({ id: x.id, name: x.name, s: at[x.id], cat: x.cat, layout: x.layout })) };
}

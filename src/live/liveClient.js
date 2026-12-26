// 9.1 Live Europe – client voor de RailWorld API Hub (/api/v1) en de drie wereldmodi.
//   live     : actuele gegevens uit de echte wereld (via de hub; zonder hub alleen het weer rechtstreeks)
//   sim      : zelfgekozen tijd, weer en dienstregeling (het gedrag van vóór 9.1)
//   offline  : volledig speelbaar zonder internet – er wordt geen enkel netwerkverzoek naar databronnen gedaan
import { _t } from '../core/i18n.js';
import { settings } from '../core/settings.js';
export const WORLD_MODES = ['live', 'sim', 'offline'];
export function worldMode(cfg) { const m = cfg?.world || settings.worldMode; return WORLD_MODES.includes(m) ? m : 'sim'; }
export function isOffline(cfg) { return worldMode(cfg) === 'offline'; }

export class LiveClient {
  constructor(opts = {}) { this.fetch = opts.fetch || ((...a) => globalThis.fetch(...a)); this.state = { available: null, checkedAt: 0, error: null, version: null, base: null }; this.timeout = opts.timeout ?? 9000; }
  base() { const b = (settings.liveHub || '').trim(); if (b) return b.replace(/\/+$/, '') + '/api/v1'; try { return new URL('api/v1', new URL('../../', import.meta.url)).href.replace(/\/$/, ''); } catch { return '/api/v1'; } }
  async req(path, params = {}, timeout = this.timeout) {
    if (settings.worldMode === 'offline') throw Object.assign(new Error(_t('offline-wereld: geen netwerkverzoeken')), { offline: true });
    const u = new URL(this.base() + path, location.href); for (const [k, v] of Object.entries(params)) if (v != null && v !== '') u.searchParams.set(k, v);
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), timeout);
    try { const r = await this.fetch(u.href, { signal: ac.signal, headers: { Accept: 'application/json' } }); const j = await r.json().catch(() => null);
      if (!r.ok) throw Object.assign(new Error(j?.error || ('HTTP ' + r.status)), { status: r.status, body: j }); return j; }
    catch (e) { if (e.name === 'AbortError') throw new Error(_t('time-out van de Live Hub')); throw e; } finally { clearTimeout(to); }
  }
  // Is er een hub? (resultaat 60 s onthouden)
  async probe(force = false) {
    if (!force && this.state.checkedAt && Date.now() - this.state.checkedAt < 60e3) return this.state.available;
    try { const h = await this.req('/health', {}, 4000); this.state = { available: !!h.ok && h.live !== false, checkedAt: Date.now(), error: h.live === false ? _t('hub staat op RW_LIVE=off') : null, version: h.version, base: this.base() }; }
    catch (e) { this.state = { available: false, checkedAt: Date.now(), error: e.message, version: null, base: this.base() }; }
    return this.state.available;
  }
  weather(lat, lon) { return this.req('/weather', { lat: lat.toFixed(3), lon: lon.toFixed(3) }, 15000); }
  board(st) { return this.req('/board', { cc: st.cc, uic: st.uic, lat: st.lat?.toFixed(5), lon: st.lon?.toFixed(5) }, 20000); }
  vehicles(bbox, cc) { return this.req('/vehicles', { bbox: bbox.map(x => x.toFixed(3)).join(','), cc }, 25000); }
  stats() { return this.req('/stats'); }
  sources() { return this.req('/sources'); }
  alerts(lat, lon) { return this.req('/alerts', { lat, lon }); }
}
export const live = new LiveClient();
// Landen waarvoor de hub vertrekgegevens kan leveren, en van welke soort
export const BOARD_COVERAGE = { BE: 'realtime', NL: 'realtime', DE: 'scheduled' };
// epoch (s) → seconden sinds lokale middernacht (tijdzone van de browser), op de speldag van 'gameTime'
export function epochToGameTime(epoch, gameTime, now = Date.now()) {
  const d = new Date(epoch * 1000), mid = new Date(d); mid.setHours(0, 0, 0, 0);
  const today = new Date(now); today.setHours(0, 0, 0, 0); const dayShift = Math.round((mid - today) / 864e5);
  return Math.floor(gameTime / 86400) * 86400 + dayShift * 86400 + (d - mid) / 1000;
}
export function localSecondsNow(now = Date.now()) { const d = new Date(now), m = new Date(d); m.setHours(0, 0, 0, 0); return (d - m) / 1000; }

// 9.1 Live World: koppelt echte gegevens van de API Hub aan het spel.
// - Vertrekborden (3D-borden, perronschermen, bordvenster) tonen echte vertrekken waar de hub ze heeft (BE/NL realtime,
//   DE gepland), met bronvermelding. De treinen in de 3D-wereld blijven gesimuleerd; dat staat ook op het bord.
// - Omroepen bij echte vertragingen ≥ 5 min, afschaffingen en perronwijzigingen in het station waar de speler is.
// - Reizigersdrukte volgt het aantal echte vertrekken in het komende halfuur en de bezettingsgraad (iRail).
// - Storingen in de gesimuleerde dienst komen vaker voor naarmate het echte net vertraagd is (aandeel ≥ 5 min).
// Zonder hub: alleen live weer (rechtstreeks), de rest blijft gesimuleerd – het spel meldt dat één keer.
import { _t } from '../core/i18n.js';
import { live, BOARD_COVERAGE, epochToGameTime } from './liveClient.js';
import { matchDepartures, applyLive, snapVehicle } from './liveSync.js';
import { noteText } from '../gameplay/announce.js';
const REFRESH = 60, STATS_EVERY = 300, MAX_STATIONS = 3, VEH_EVERY = 90;
/* RC2: live-omroep in de taal van het station (NL/BE: Nederlands, DE: Duits) – in-world, volgt niet de interfacetaal */
const LIVE_ANN = {
  nl: { cancel: 'De {t} van {h} naar {d} is afgeschaft.', delay: 'De {t} van {h} naar {d} heeft ongeveer {m} minuten vertraging.', track: 'Opgelet: de {t} naar {d} vertrekt vandaag van spoor {p}.' },
  de: { cancel: 'Der {t} von {h} nach {d} fällt heute aus.', delay: 'Der {t} von {h} nach {d} hat circa {m} Minuten Verspätung.', track: 'Achtung: Der {t} nach {d} fährt heute von Gleis {p}.' },
};
const fillAnn = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
export class LiveWorld {
  constructor(game, route, client = live, toast = () => { }) { this.g = game; this.route = route; this.toast = toast; this.c = client; this.boards = new Map(); this.t = REFRESH; this.ts = 0; this.announced = new Set(); this.queue = []; this.annT = 0; this.stats = null; this.ok = null; this.busy = false; this.log = []; this.baseRate = game.disruptions?.rate ?? 1; this.matched = new Set(); this.syncLog = []; this.vehicles = []; this.tv = VEH_EVERY - 10; }
  async start() {
    this.ok = await this.c.probe(true);
    this.toast(this.ok ? `🌍 Live World · Live Hub ${this.c.state.version || ''} verbonden` : `${_t('🌍 Live World · Live Hub niet bereikbaar (')}${this.c.state.error || '?'}) – ${_t('alleen live weer; dienstregeling gesimuleerd')}`, this.ok ? 'good' : 'info');
    return this.ok;
  }
  stationsOfInterest() {
    const g = this.g, R = this.route?.stations || [], out = [];
    const here = g.player?.space?.sv?.st?.id; const camS = g.world?.camS ?? 0;
    const near = R.filter(s => BOARD_COVERAGE[s.cc] && (s.uic || s.cc !== 'BE')).map(s => ({ s, d: s.id === here ? -1 : Math.abs((g.infra?.stationById[s.id]?.s ?? 1e12) - camS) })).sort((a, b) => a.d - b.d);
    for (const { s } of near) { out.push(s); if (out.length >= MAX_STATIONS) break; } return out;
  }
  update(dtReal) {
    if (!this.ok) return; this.t += dtReal; this.ts += dtReal; this.annT -= dtReal;
    if (this.t >= REFRESH && !this.busy) { this.t = 0; this.refresh(); }
    if (this.ts >= STATS_EVERY) { this.ts = 0; this.refreshStats(); }
    this.tv += dtReal; if (this.tv >= VEH_EVERY && !this.vbusy) { this.tv = 0; this.refreshVehicles(); }
    if (this.queue.length && this.annT <= 0) { const a = this.queue.shift(); this.annT = 40; this.g.announceStation(a.st, a.text, a.text, a.lang); }
  }
  async refresh() {
    this.busy = true;
    try { await Promise.all(this.stationsOfInterest().map(async st => {
      try { const b = await this.c.board(st); this.boards.set(st.id, { at: Date.now(), raw: b }); this.react(st, b); this.sync(st, b); }
      catch (e) { this.log.push({ st: st.id, error: e.message, at: Date.now() }); if (this.log.length > 20) this.log.shift(); } }));
      this.crowd();
    } finally { this.busy = false; }
  }
  // 9.2 Live 2.0: echte vertragingen/afschaffingen/perronwijzigingen sturen de gesimuleerde AI-treinen (alleen realtime-bronnen)
  sync(st, b) {
    if (b.kind !== 'realtime' || !this.g.runs || !this.g.traffic) return; const items = this.boardFor(st.id); if (!items) return;
    const sv = this.g.infra?.stationById[st.id]; const ms = matchDepartures(this.g.runs, st.id, items.filter(d => d.time >= this.g.time - 120), this.matched);
    for (const m of ms) { const r = applyLive(m, this.g.traffic, sv, this.g.platformChanges); if (r.changes.length) { this.syncLog.push({ st: st.id, ...r, at: Date.now() }); if (this.syncLog.length > 40) this.syncLog.shift(); } }
  }
  // 9.2 Live 2.0: echte voertuigposities binnen het gebied van de route, geprojecteerd op het tracé (GPS / geschat / gepland)
  async refreshVehicles() {
    const R = this.route?.stations || []; if (!R.length || !this.g.route) return; this.vbusy = true;
    try { const lat = R.map(s => s.lat), lon = R.map(s => s.lon), pad = 0.05;
      const bbox = [Math.min(...lon) - pad, Math.min(...lat) - pad, Math.max(...lon) + pad, Math.max(...lat) + pad];
      const r = await this.c.vehicles(bbox, [...new Set(R.map(s => s.cc))].join(','));
      this.vehicles = (r.items || []).map(v => snapVehicle(this.g.route, v)).filter(v => v && v.onRoute); this.vehAt = Date.now();
    } catch (e) { this.log.push({ vehicles: true, error: e.message, at: Date.now() }); } finally { this.vbusy = false; }
  }
  async refreshStats() { try { this.stats = await this.c.stats(); const cc = this.route?.country; const s = this.stats.countries?.find(x => x.cc === cc) || this.stats.countries?.[0];
    if (s && this.g.disruptions) this.g.disruptions.rate = this.baseRate * Math.max(0.5, Math.min(3, 0.6 + s.lateShare * 8)); } catch { } }
  // Echte vertrekken in het formaat van game.departures(); tijden omgezet naar speltijd
  boardFor(stId) {
    const b = this.boards.get(stId); if (!b || Date.now() - b.at > 10 * 60e3) return null; const g = this.g, sv = g.infra?.stationById[stId];
    const items = b.raw.items.map(d => { const tr = sv?.tracks?.find(x => String(x.no) === String(d.platform)); const time = epochToGameTime(d.time, g.time);
      return { time, delay: d.delay ?? 0, train: d.train, trainId: null, dest: d.dest || '', track: d.platform || '', trackId: tr?.id || null, via: '', note: d.canceled ? noteText(sv, 'cancelled') : d.platformChanged ? noteText(sv, 'change') : '', cancelled: d.canceled, real: true, kind: b.raw.kind, occupancy: d.occupancy }; })
      .filter(d => d.time + (d.delay || 0) >= g.time - 60);
    items.live = { kind: b.raw.kind, source: b.raw.meta?.source, attribution: b.raw.meta?.attribution, station: b.raw.station, stale: b.raw.meta?.stale, at: b.at };
    return items;
  }
  react(st, b) {
    if (b.kind !== 'realtime' || !this.g.nearStation?.(this.g.infra?.stationById[st.id] || st)) return;
    const now = Date.now() / 1000, lang = st.cc === 'DE' ? 'de-DE' : st.cc === 'NL' ? 'nl-NL' : 'nl-BE', A = LIVE_ANN[lang.slice(0, 2)] || LIVE_ANN.nl; /* omroep in de taal van het station (in-world) */
    for (const d of b.items) { if (d.time > now + 20 * 60 || d.time + (d.delay || 0) < now) continue;
      const k = (w) => `${st.id}|${d.train}|${d.time}|${w}`; const hhmm = new Date(d.time * 1000).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
      if (d.canceled && !this.announced.has(k('c'))) { this.announced.add(k('c')); this.queue.push({ st, lang, text: fillAnn(A.cancel, { t: d.train, h: hhmm, d: d.dest }) }); }
      else if (d.delay >= 300 && !this.announced.has(k('d' + Math.floor(d.delay / 300)))) { this.announced.add(k('d' + Math.floor(d.delay / 300))); this.queue.push({ st, lang, text: fillAnn(A.delay, { t: d.train, h: hhmm, d: d.dest, m: Math.round(d.delay / 60) }) }); }
      if (d.platformChanged && d.platform && !this.announced.has(k('p' + d.platform))) { this.announced.add(k('p' + d.platform)); this.queue.push({ st, lang, text: fillAnn(A.track, { t: d.train, d: d.dest, p: d.platform }) }); } }
    if (this.queue.length > 6) this.queue.splice(0, this.queue.length - 6);
  }
  // Drukte: geen echte reizigersaantallen beschikbaar → afgeleid uit het aantal echte vertrekken (30 min) en de bezetting
  crowd() {
    const st = this.stationsOfInterest()[0]; const b = st && this.boards.get(st.id); if (!b) return;
    const now = Date.now() / 1000, soon = b.raw.items.filter(d => !d.canceled && d.time > now - 60 && d.time < now + 1800);
    const occ = soon.map(d => ({ low: 0.8, medium: 1.15, high: 1.5 })[d.occupancy] || 1); const o = occ.length ? occ.reduce((a, x) => a + x, 0) / occ.length : 1;
    this.g.crowdFactor = Math.max(0.4, Math.min(2.2, (0.5 + soon.length / 24) * o)); 
    // stationsgrootte zit al in de basis (StationCrowds.target)
    this.crowdInfo = { station: st.id, departures30: soon.length, occupancy: +o.toFixed(2), factor: +this.g.crowdFactor.toFixed(2) };
  }
  info() { return { ok: this.ok, hub: this.c.state, boards: [...this.boards].map(([id, b]) => ({ id, at: new Date(b.at).toISOString(), n: b.raw.items.length, kind: b.raw.kind, source: b.raw.meta?.source })), crowd: this.crowdInfo || null, stats: this.stats, rate: this.g.disruptions?.rate, queued: this.queue.length, announced: this.announced.size, errors: this.log.slice(-5), sync: this.syncLog.slice(-10), vehicles: { n: this.vehicles.length, byKind: this.vehicles.reduce((a, v) => (a[v.kind] = (a[v.kind] || 0) + 1, a), {}), at: this.vehAt ? new Date(this.vehAt).toISOString() : null } }; }
}

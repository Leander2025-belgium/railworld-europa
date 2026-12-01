// Dynamische verstoringen die het hele verkeer beïnvloeden.
import { Rng } from '../core/util.js';
export const EVENT_KINDS = ['defect', 'signalFailure', 'works', 'tsr', 'cancel', 'weatherLimit'];
export class Disruptions {
  constructor(traffic, opts = {}) { this.tr = traffic; this.rng = new Rng(opts.seed || 99); this.active = []; this.next = 300 + this.rng.range(0, 600); this.rate = opts.rate ?? 1; this.enabled = opts.enabled ?? true; this.log = []; this.listeners = []; this.id = 0; }
  on(f) { this.listeners.push(f); } emit(e, what) { for (const f of this.listeners) f(e, what); }
  update(dt, weather) {
    const T = this.tr.time, inf = this.tr.ctx.infra;
    for (const e of this.active.slice()) if (T >= e.until) this.end(e);
    // weer: storm/ijzel -> tijdelijke snelheidsbeperking op het hele traject
    const wl = this.active.find(e => e.kind === 'weatherLimit');
    if (weather && (weather.type === 'storm' || weather.s.ice) && !wl) this.start({ kind: 'weatherLimit', until: T + 3600, v: weather.type === 'storm' ? 160 : 120, s0: 0, s1: this.tr.ctx.route.L });
    if (!this.enabled) return;
    this.next -= dt * this.rate; if (this.next > 0) return; this.next = 900 + this.rng.range(0, 1500);
    const kind = this.rng.pick(['defect', 'signalFailure', 'works', 'tsr', 'cancel', 'tsr', 'defect']);
    if (kind === 'defect') { const cand = this.tr.trains.filter(t => !t.player && t.state === 'run' && Math.abs(t.phys.v) > 10); if (cand.length) { const t = this.rng.pick(cand); this.start({ kind, train: t.id, until: T + this.rng.range(240, 720) }); t.defectUntil = this.active[this.active.length - 1].until; } }
    else if (kind === 'signalFailure') { const sigs = inf.signals.filter(s => s.kind === 'block'); const sg = this.rng.pick(sigs); this.start({ kind, signal: sg.id, s: sg.s, dir: sg.dir, until: T + this.rng.range(600, 1500) }); sg.failed = true; }
    else if (kind === 'works') { const sts = inf.stations.filter(s => s.tracks.some(t => !t.main)); const st = this.rng.pick(sts); const tr = this.rng.pick(st.tracks.filter(t => !t.main)); this.start({ kind, station: st.id, track: tr.id, until: T + this.rng.range(1800, 3600) }); tr.closed = true; }
    else if (kind === 'tsr') { const s0 = this.rng.range(20000, this.tr.ctx.route.L - 20000); this.start({ kind, s0, s1: s0 + this.rng.range(400, 1500), v: this.rng.pick([40, 70, 100]), until: T + this.rng.range(1800, 5400) }); }
    else if (kind === 'cancel') { const runs = this.tr.runs.filter(r => !r.spawned && !r.cancelled && r.spawnTime > T + 600 && r.spawnTime < T + 3600 && !r.freight); if (runs.length) { const r = this.rng.pick(runs); r.cancelled = true; this.start({ kind, run: r.id, until: T + 600 }); } }
  }
  start(e) { e.id = ++this.id; e.since = this.tr.time; this.active.push(e); if (e.kind === 'tsr' || e.kind === 'weatherLimit') this.tr.ctx.tsr.push(e); this.log.push(e); this.emit(e, 'start'); }
  end(e) {
    const inf = this.tr.ctx.infra; this.active = this.active.filter(x => x !== e);
    if (e.kind === 'signalFailure') { const sg = inf.signals.find(s => s.id === e.signal); if (sg) { sg.failed = false; sg.zs1 = false; } }
    if (e.kind === 'works') { for (const st of inf.stations) for (const t of st.tracks) if (t.id === e.track) t.closed = false; }
    if (e.kind === 'tsr' || e.kind === 'weatherLimit') this.tr.ctx.tsr.splice(this.tr.ctx.tsr.indexOf(e), 1);
    if (e.kind === 'defect') { const t = this.tr.byId.get(e.train); if (t) t.defectUntil = 0; }
    this.emit(e, 'end');
  }
  forceStart(kind) { this.next = 0; const r = this.rng.pick; this.rng.pick = () => kind; this.update(0); this.rng.pick = r; }
  snapshot() { return this.active.map(e => ({ ...e })); }
}

// Dynamische verstoringen die het hele verkeer beïnvloeden.
import { Rng } from '../core/util.js';
export const EVENT_KINDS = ['defect', 'signalFailure', 'works', 'tsr', 'cancel', 'weatherLimit', 'lowAdhesion', 'catenary', 'doorFault', 'playerDefect', 'platformChange', 'delay', 'evacuation', 'shortTurn', 'crowding'];
// 9.2: moeilijkheid van gebeurtenissen: licht / normaal / zwaar (duur en ernst); frequentie via rate (0 = uit … 3 = vaak)
export const SEVERITY = { light: { dur: 0.6, adh: 0.6, tsr: [70, 100], defect: 0.75 }, normal: { dur: 1, adh: 0.45, tsr: [40, 70, 100], defect: 0.5 }, hard: { dur: 1.5, adh: 0.32, tsr: [30, 40, 60], defect: 0.35 } };
export class Disruptions {
  constructor(traffic, opts = {}) { this.tr = traffic; this.rng = new Rng(opts.seed || 99); this.active = []; this.next = 300 + this.rng.range(0, 600); this.rate = opts.rate ?? 1; this.enabled = opts.enabled ?? true; this.log = []; this.listeners = []; this.id = 0;
    this.off = new Set(opts.off || []); // 9.8: soorten die de speler in de instellingen uitschakelde
    this.sev = SEVERITY[opts.severity] || SEVERITY.normal; this.severity = SEVERITY[opts.severity] ? opts.severity : 'normal';
    const ctx = traffic.ctx; ctx.adhZones = ctx.adhZones || []; ctx.powerGaps = ctx.powerGaps || [];
    // lokale adhesie en spanningsloze secties (gelezen door de fysica via traffic.js)
    ctx.adhesionAt = (s) => { let f = 1; for (const z of ctx.adhZones) if (s >= z.s0 && s <= z.s1) f = Math.min(f, z.f); return f; };
    ctx.noPowerAt = (s) => ctx.powerGaps.some(z => s >= z.s0 && s <= z.s1); }
  on(f) { this.listeners.push(f); } emit(e, what) { for (const f of this.listeners) f(e, what); }
  update(dt, weather) {
    const T = this.tr.time, inf = this.tr.ctx.infra;
    for (const e of this.active.slice()) if (T >= e.until) this.end(e);
    // weer: storm/ijzel -> tijdelijke snelheidsbeperking op het hele traject
    const wl = this.active.find(e => e.kind === 'weatherLimit');
    if (weather && (weather.type === 'storm' || weather.s.ice) && !wl) this.start({ kind: 'weatherLimit', until: T + 3600, v: weather.type === 'storm' ? 160 : 120, s0: 0, s1: this.tr.ctx.route.L });
    if (!this.enabled) return;
    this.next -= dt * this.rate; if (this.next > 0) return; this.next = 900 + this.rng.range(0, 1500);
    const pool = ['defect', 'signalFailure', 'works', 'tsr', 'cancel', 'tsr', 'defect', 'lowAdhesion', 'lowAdhesion', 'catenary', 'doorFault', 'playerDefect', 'platformChange', 'delay', 'delay', 'evacuation', 'shortTurn', 'crowding'].filter(k => !this.off.has(k));
    if (!pool.length) return; const kind = this.rng.pick(pool);
    if (this.extra(kind, T)) return;
    if (kind === 'defect') { const cand = this.tr.trains.filter(t => !t.player && t.state === 'run' && Math.abs(t.phys.v) > 10); if (cand.length) { const t = this.rng.pick(cand); this.start({ kind, train: t.id, until: T + this.rng.range(240, 720) }); t.defectUntil = this.active[this.active.length - 1].until; } }
    else if (kind === 'signalFailure') { const sigs = inf.signals.filter(s => s.kind === 'block'); const sg = this.rng.pick(sigs); this.start({ kind, signal: sg.id, s: sg.s, dir: sg.dir, until: T + this.rng.range(600, 1500) }); sg.failed = true; }
    else if (kind === 'works') { const sts = inf.stations.filter(s => s.tracks.some(t => !t.main)); const st = this.rng.pick(sts); const tr = this.rng.pick(st.tracks.filter(t => !t.main)); this.start({ kind, station: st.id, track: tr.id, until: T + this.rng.range(1800, 3600) }); tr.closed = true; }
    else if (kind === 'tsr') { const s0 = this.rng.range(20000, this.tr.ctx.route.L - 20000); this.start({ kind, s0, s1: s0 + this.rng.range(400, 1500), v: this.rng.pick(this.sev.tsr), until: T + this.rng.range(1800, 5400) * this.sev.dur }); }
    else if (kind === 'cancel') { const runs = this.tr.runs.filter(r => !r.spawned && !r.cancelled && r.spawnTime > T + 600 && r.spawnTime < T + 3600 && !r.freight); if (runs.length) { const r = this.rng.pick(runs); r.cancelled = true; this.start({ kind, run: r.id, until: T + 600 }); } }
  }
  // 9.2: nieuwe gebeurtenissen; geeft true terug als de soort hier is afgehandeld
  extra(kind, T) {
    const tr = this.tr, ctx = tr.ctx, inf = ctx.infra, R = this.rng, D = this.sev.dur, P = tr.trains.find(t => t.player);
    const ahead = (min, max) => { if (!P) return R.range(15000, Math.max(16000, ctx.route.L - 15000)); return P.sFront + P.dir * R.range(min, max); };
    const clampS = (s) => Math.max(500, Math.min(ctx.route.L - 500, s));
    switch (kind) {
      case 'lowAdhesion': { const s0 = clampS(ahead(3000, 14000)), len = R.range(600, 2500); const z = { s0: Math.min(s0, s0 + (P?.dir || 1) * len), s1: Math.max(s0, s0 + (P?.dir || 1) * len), f: this.sev.adh * R.range(0.9, 1.1) };
        z.why = R.pick(['leaves', 'leaves', 'rain', 'oil']); this.start({ kind, ...z, zone: z, until: T + R.range(1200, 3600) * D }); ctx.adhZones.push(z); return true; }
      case 'catenary': { const s0 = clampS(ahead(4000, 16000)), len = R.range(300, 900); const z = { s0: Math.min(s0, s0 + len), s1: Math.max(s0, s0 + len) };
        this.start({ kind, ...z, zone: z, until: T + R.range(900, 2400) * D }); ctx.powerGaps.push(z); return true; }
      case 'doorFault': { if (!P) return true; P.doorFaultUntil = Infinity; P.doorFaultT = R.range(40, 120) * D; this.start({ kind, train: P.id, until: T + 3600 }); return true; }
      case 'playerDefect': { if (!P) return true; P.phys.powerCap = this.sev.defect; this.start({ kind, train: P.id, cap: this.sev.defect, until: T + R.range(900, 2400) * D }); return true; }
      case 'platformChange': { // het geplande spoor bij een komende halte van de speler (anders een willekeurige trein) wordt gesloten → ander perron
        const t = P && P.nextStop ? P : R.pick(tr.trains.filter(x => x.nextStop) || []); if (!t) return true;
        const stop = t.run.stops.slice(t.stopIdx).find(x => { const st = inf.stationById[x.station]; return st && st.tracks.filter(y => y.dir === t.dir && y.platform && !y.closed).length > 1 && Math.abs(st.s - t.sFront) > 1500; });
        if (!stop) return true; const st = inf.stationById[stop.station], trk = st.tracks.find(y => y.id === stop.trackId); if (!trk || trk.closed) return true;
        trk.closed = true; this.start({ kind: 'works', station: st.id, track: trk.id, reason: 'platformChange', train: t.id, until: T + R.range(1800, 3600) * D }); return true; }
      case 'delay': { const cand = tr.trains.filter(t => !t.player && t.nextStop && !t.run.freight); if (!cand.length) return true; const t = R.pick(cand); const extra = Math.round(R.range(120, 600) * D); t.extraDwell = (t.extraDwell || 0) + extra; this.start({ kind, train: t.id, extra, until: T + extra + 300 }); return true; }
      case 'shortTurn': { // 9.7: ingekorte rit – een AI-reizigerstrein eindigt vroeger; bestemmingsborden tonen 'nu naar X (gepland Y)'
        const cand = tr.trains.filter(t => !t.player && !t.run.freight && t.state === 'run' && !t.run.destPlanned && t.run.stops.length - t.stopIdx >= 3); if (!cand.length) return true; const t = R.pick(cand);
        const ks = []; for (let k = t.stopIdx; k < t.run.stops.length - 1; k++) { const st = inf.stationById[t.run.stops[k].station]; if (st && Math.abs(st.s - t.sFront) > 3000 && t.dir * (st.s - t.sFront) > 0) ks.push(k); } if (!ks.length) return true;
        const k = R.pick(ks), run = t.run, stop = run.stops[k]; run.destPlanned = run.dest || run.stops[run.stops.length - 1].name; run.stops = run.stops.slice(0, k + 1); stop.dep = null; run.endEdge = false; t.endS = null; run.dest = stop.name;
        this.start({ kind, train: t.id, station: stop.station, name: stop.name, planned: run.destPlanned, until: T + 1800 }); return true; }
      case 'crowding': { // 9.8: drukte-piek (evenement, uitgevallen aansluiting): meer instappers → langere halteertijd via de deurstroom
        const cand = inf.stations.filter(st => st.passenger !== false && (!P || P.dir * (st.s - P.sFront) > 2000)); if (!cand.length) return true; const st = R.pick(cand);
        const f = Math.round(R.range(1.6, 2.8) * 10) / 10; ctx.crowdSurge = ctx.crowdSurge || {}; ctx.crowdSurge[st.id] = f;
        this.start({ kind, station: st.id, name: st.name, factor: f, until: T + R.range(1800, 5400) * D }); return true; }
      case 'evacuation': { // oefening/ontruiming: de speler moet bij de volgende halte stoppen en de trein laten leeglopen (zonder slachtoffers)
        if (!P || !P.nextStop || P.run.freight) return true; const stop = P.nextStop; this.start({ kind, train: P.id, station: stop.station, name: stop.name, until: T + 3600 }); P.evacuateAt = stop.station; return true; }
    }
    return false;
  }
  // 9.7 Studio: geplande verstoring uit een scenario (km langs de route, duur in minuten); hergebruikt dezelfde start/end-logica
  scripted(d) {
    const tr = this.tr, ctx = tr.ctx, inf = ctx.infra, T = tr.time, L = ctx.route.L, until = T + (d.dur || 20) * 60, P = tr.trains.find(t => t.player);
    const s0 = Math.max(200, Math.min(L - 200, (d.km || 0) * 1000)), s1 = Math.min(L - 100, s0 + (d.len || 800));
    switch (d.kind) {
      case 'tsr': { const e = { kind: 'tsr', s0, s1, v: d.v || 40, until, scripted: true }; this.start(e); return e; }
      case 'lowAdhesion': { const z = { s0, s1, f: this.sev.adh, why: 'leaves' }; const e = { kind: 'lowAdhesion', ...z, zone: z, until, scripted: true }; this.start(e); ctx.adhZones.push(z); return e; }
      case 'catenary': { const z = { s0, s1 }; const e = { kind: 'catenary', ...z, zone: z, until, scripted: true }; this.start(e); ctx.powerGaps.push(z); return e; }
      case 'signalFailure': { const sigs = inf.signals.filter(x => x.kind === 'block'); if (!sigs.length) return null; const sg = sigs.reduce((a, b) => Math.abs(b.s - s0) < Math.abs(a.s - s0) ? b : a); const e = { kind: 'signalFailure', signal: sg.id, s: sg.s, dir: sg.dir, until, scripted: true }; sg.failed = true; this.start(e); return e; }
      case 'playerDefect': { if (!P) return null; P.phys.powerCap = this.sev.defect; const e = { kind: 'playerDefect', train: P.id, cap: this.sev.defect, until, scripted: true }; this.start(e); return e; }
      case 'doorFault': { if (!P) return null; P.doorFaultUntil = Infinity; P.doorFaultT = 60; const e = { kind: 'doorFault', train: P.id, until, scripted: true }; this.start(e); return e; }
      case 'delay': { const n = this.log.length; this.extra('delay', T); return this.log.length > n ? this.log[this.log.length - 1] : null; }
      case 'cancel': { const runs = tr.runs.filter(r => !r.spawned && !r.cancelled && !r.player && r.spawnTime > T + 300 && r.spawnTime < T + 3600 && !r.freight); if (!runs.length) return null; const r = runs.reduce((a, b) => b.spawnTime < a.spawnTime ? b : a); r.cancelled = true; const e = { kind: 'cancel', run: r.id, until: T + 600, scripted: true }; this.start(e); return e; }
    }
    return null; }
  start(e) { e.id = ++this.id; e.since = this.tr.time; this.active.push(e); if (e.kind === 'tsr' || e.kind === 'weatherLimit') this.tr.ctx.tsr.push(e); this.log.push(e); this.emit(e, 'start'); }
  end(e) {
    const inf = this.tr.ctx.infra; this.active = this.active.filter(x => x !== e);
    if (e.kind === 'signalFailure') { const sg = inf.signals.find(s => s.id === e.signal); if (sg) { sg.failed = false; sg.zs1 = false; } }
    if (e.kind === 'works') { for (const st of inf.stations) for (const t of st.tracks) if (t.id === e.track) t.closed = false; }
    if (e.kind === 'tsr' || e.kind === 'weatherLimit') this.tr.ctx.tsr.splice(this.tr.ctx.tsr.indexOf(e), 1);
    if (e.kind === 'defect') { const t = this.tr.byId.get(e.train); if (t) t.defectUntil = 0; }
    const rm = (arr, z) => { const i = arr.indexOf(z); if (i >= 0) arr.splice(i, 1); };
    if (e.kind === 'lowAdhesion') rm(this.tr.ctx.adhZones, e.zone);
    if (e.kind === 'catenary') rm(this.tr.ctx.powerGaps, e.zone);
    if (e.kind === 'playerDefect') { const t = this.tr.byId.get(e.train); if (t) t.phys.powerCap = null; }
    if (e.kind === 'doorFault') { const t = this.tr.byId.get(e.train); if (t) t.doorFaultUntil = 0; }
    if (e.kind === 'crowding' && this.tr.ctx.crowdSurge) delete this.tr.ctx.crowdSurge[e.station];
    if (e.kind === 'evacuation') { const t = this.tr.byId.get(e.train); if (t) t.evacuateAt = null; }
    this.emit(e, 'end');
  }
  forceStart(kind) { this.next = 0; const r = this.rng.pick; let first = true; this.rng.pick = (a) => { if (first) { first = false; return kind; } return r.call(this.rng, a); }; const en = this.enabled; this.enabled = true; try { this.update(0); } finally { this.rng.pick = r; this.enabled = en; } }
  snapshot() { return this.active.map(e => ({ ...e, zone: undefined })); }
}

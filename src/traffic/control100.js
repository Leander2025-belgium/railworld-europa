import { _t } from '../core/i18n.js';
// 10.0 Verkeersleiding (Traffic Control): automatische dispositiebeslissingen bovenop de seinen en rijwegen.
//  1. Aansluitingen bewaken: een vertrekkende reizigerstrein wacht een beperkte tijd op een vertraagde aanvoertrein die volgens
//     de dienstregeling een overstap op hem heeft (geplande aankomst vóór het geplande vertrek, 2–20 min overstaptijd).
//     Wachttijd: 3 min normaal, 5 min voor de aanvoer van een langeafstandstrein, 10 min als het de laatste rit van die lijn is.
//  2. Vertragingsbeheer: een trein met meer dan 25 min vertraging en minstens 3 resterende haltes wordt ingekort (zoals een
//     verkeersleiding doet om de keerrit op tijd te laten vertrekken); hoogstens één inkorting per 20 min.
// Alle beslissingen komen in een logboek (treindienstleider-UI, RailPhone) en als gebeurtenis voor de speler.
const FV = new Set(['ICE', 'IC', 'EC', 'EST', 'ICD', 'NJ', 'TGV', 'RJ', 'EN']);
export const HOLD = { normal: 180, longDistance: 300, lastRun: 600 };
export class TrafficControl {
  constructor(traffic, opts = {}) { this.tr = traffic; this.on = opts.enabled ?? true; this.log = []; this.listeners = []; this.acc = 0; this.lastCut = -1e9; this.held = new Map(); this.cutDelay = opts.cutDelay ?? 1500; }
  onEvent(f) { this.listeners.push(f); }
  note(d) { d.t = this.tr.time; this.log.push(d); if (this.log.length > 200) this.log.shift(); for (const f of this.listeners) f(d); return d; }
  update(dt) { if (!this.on) return; this.acc += dt; if (this.acc < 5) return; this.acc = 0; this.connections(); this.delayManagement(); }
  // laatste rit van de lijn in deze richting vandaag (geen latere geplande rit van dezelfde lijn binnen 90 min)?
  lastOfLine(t, stop) { const runs = this.tr.runs || []; return !runs.some(r => r !== t.run && r.lineId === t.run.lineId && r.dir === t.run.dir && !r.cancelled && r.stops?.some(s => s.station === stop.station && s.dep != null && s.dep > stop.dep && s.dep < stop.dep + 5400)); }
  connections() {
    const T = this.tr.time;
    for (const t of this.tr.trains) {
      if (t.player || t.run.freight || t.state !== 'dwell') continue; const stop = t.nextStop; if (!stop || stop.dep == null) continue;
      if (t.dwellUntil - T > 90) continue; // pas beslissen vlak voor vertrek
      let best = null;
      for (const f of this.tr.trains) {
        if (f === t || f.run.freight || f.state === 'gone' || f.state === 'ended') continue;
        const k = f.run.stops.findIndex((s, i) => i >= f.stopIdx && s.station === stop.station); if (k < 0) continue;
        const fs = f.run.stops[k]; if (fs.arr == null || (f.stopIdx === k && f.state === 'dwell')) continue; // al aangekomen
        const plannedGap = stop.dep - fs.arr; if (plannedGap < 120 || plannedGap > 1200) continue; // geen geplande overstap
        if (f.run.lineId === t.run.lineId && f.run.dir === t.run.dir) continue; // zelfde lijn: geen aansluiting
        const eta = fs.arr + Math.max(0, f.delay || 0); const need = eta + 120; // 2 min om over te stappen
        if (need <= stop.dep) continue; // haalt het zonder wachten
        const max = this.lastOfLine(t, stop) ? HOLD.lastRun : FV.has(f.run.product) ? HOLD.longDistance : HOLD.normal;
        if (need - stop.dep > max) continue; // te laat: niet wachten (anders schuift de vertraging door)
        if (!best || need > best.need) best = { f, need, max };
      }
      if (best && best.need > t.dwellUntil) {
        const key = t.id + '@' + stop.station; const first = !this.held.has(key); t.dwellUntil = best.need; this.held.set(key, best.f.id);
        if (first) this.note({ kind: 'holdConnection', train: t.id, station: stop.station, name: stop.name, feeder: best.f.id, feederPlayer: !!best.f.player, wait: Math.round(best.need - stop.dep), max: best.max });
      }
    }
  }
  delayManagement() {
    const T = this.tr.time; if (T - this.lastCut < 1200) return; const inf = this.tr.ctx.infra;
    const cand = this.tr.trains.filter(t => !t.player && !t.run.freight && t.state === 'run' && (t.delay || 0) > this.cutDelay && !t.run.destPlanned && t.run.stops.length - t.stopIdx >= 4);
    if (!cand.length) return; const t = cand.reduce((a, b) => (b.delay > a.delay ? b : a));
    // keren in het eerstvolgende station met minstens 2 perronsporen in de rijrichting, ten minste 3 km verder
    let k = -1; for (let i = t.stopIdx + 1; i < t.run.stops.length - 2; i++) { const st = inf.stationById[t.run.stops[i].station]; if (st && t.dir * (st.s - t.sFront) > 3000 && st.tracks.filter(y => y.platform).length >= 2) { k = i; break; } }
    if (k < 0) return; const run = t.run, stop = run.stops[k];
    run.destPlanned = run.dest || run.stops[run.stops.length - 1].name; run.stops = run.stops.slice(0, k + 1); stop.dep = null; run.endEdge = false; t.endS = null; run.dest = stop.name; this.lastCut = T;
    this.note({ kind: 'shortTurnDelay', train: t.id, station: stop.station, name: stop.name, planned: run.destPlanned, delay: Math.round(t.delay) });
  }
  // korte tekst voor UI/RailPhone
  static text(d) {
    const id = (x) => String(x).replace(/-\d+$/, ''); const m = (s) => Math.max(1, Math.round(s / 60));
    if (d.kind === 'holdConnection') return _t('{t} wacht in {s} op {f} (aansluiting, +{m} min)', { t: id(d.train), s: d.name, f: d.feederPlayer ? _t('uw trein') : id(d.feeder), m: m(d.wait) });
    if (d.kind === 'shortTurnDelay') return _t('{t} eindigt in {s} i.p.v. {p} (vertraging {m} min)', { t: id(d.train), s: d.name, p: d.planned, m: m(d.delay) });
    return d.kind;
  }
}

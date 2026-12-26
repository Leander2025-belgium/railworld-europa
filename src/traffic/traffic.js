// Autonoom treinverkeer (puur): AI-treinen volgen de dienstregeling, stoppen aan haltes, openen/sluiten deuren,
// wachten voor rode seinen; een automatische treindienstleider stelt rijwegen in en regelt inhalingen.
import { attributeWait, accountWait } from './dynamic98.js';
import { maxUphill, locosNeeded, multiLocoSpec } from './banking.js';
import { doorProfile } from '../trains/doors.js';
import { clamp, Rng } from '../core/util.js';
import { TrainPhysics, SteamBoiler } from '../physics/trainPhysics.js';
import { SUPPLY } from '../physics/consist.js';
import { aiControl, currentLimit } from './driverAI.js';
import { trainSpec, profilePos } from './timetable.js';
import { Interlocking } from '../signalling/interlocking.js';
import { PaxLedger } from '../passengers/ledger.js';
import { targetLoad, serviceKind, stationWeight } from '../passengers/demand.js';

let UID = 0;
export class TrainSim {
  constructor(run, spec) {
    this.uid = ++UID; this.id = run.id; this.run = run; this.spec = spec; this.dir = run.dir; this.len = spec.lengthM;
    this.load = run.load ?? 0.5; this.phys = new TrainPhysics(spec, this.load);
    if (spec.traction === 'steam') { this.boiler = new SteamBoiler(spec.steam); }
    this.assign = {}; this.stopIdx = 0; this.state = 'run'; this.doors = 0; this.doorTarget = 0; this.dwellUntil = 0;
    this.delay = 0; this.player = false; this.lzbActive = !!spec.lzb; this.endS = run.endEdge ? run.edgeEnd : null;
    this.served = new Set(); this.arrivals = {}; this.waitSignal = 0; this.magIdx = 0; this.passengers = Math.round((spec.seats || 0) * this.load);
    this.lights = 1; this.pantoUp = spec.traction === 'electric';
  }
  get nextStop() { return this.run.stops[this.stopIdx] || null; }
  stopTrack(infra, stop) { const st = infra.stationById[stop.station]; return this.assign[st.id] || st.tracks.find(t => t.id === stop.trackId) || infra.mainTrack(st, this.dir); }
  get rearS() { return this.sFront - this.dir * this.len; }
  snapshot() { return { id: this.id, s: this.sFront, v: this.phys.v, dir: this.dir, stopIdx: this.stopIdx, state: this.state, doors: this.doors, delay: this.delay, assign: Object.fromEntries(Object.entries(this.assign).map(([k, v]) => [k, v.id])), phys: this.phys.snapshot(), boiler: this.boiler?.snapshot(), served: [...this.served] }; }
}

export class TrafficSim {
  constructor(ctx, runs, catalog, opts = {}) {
    this.ctx = ctx; this.runs = runs; this.catalog = catalog; this.trains = []; this.byId = new Map();
    this.ilk = ctx.ilk || new Interlocking(ctx.infra); ctx.ilk = this.ilk;
    this.ctx.tsr = this.ctx.tsr || []; this.ctx.adhesion = 1; this.ctx.allTrains = () => this.trains; // 9.2: voor conflictdetectie in het netwerk
    this.manual = new Set(); this.holds = new Map(); this.listeners = []; this.time = 0; this.runIdx = 0; this.rng = new Rng(opts.seed ?? 11);
    this.maxTrains = opts.maxTrains ?? 70; this.log = []; this.ledger = new PaxLedger(this); // 9.7: persistente reizigers
    for (const d of [1, -1]) ctx.infra['sig' + d] = ctx.infra.signals.filter(s => s.dir === d && s.kind !== 'distant').sort((a, b) => d * (a.s - b.s));
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) { try { f(type, data); } catch (e) { console.error(e); } } }
  // ---------- spawnen ----------
  // 9.8 Passenger Engine 3.0: beginbezetting volgens uur, dagtype, soort dienst en spitsrichting (passengers/demand.js)
  demandLoad(run, spec) { const st = this.ctx.infra?.stationById || {}, w = (run.stops || []).map(x => stationWeight(st[x.station] || {})); const big = w.length ? w.indexOf(Math.max(...w)) : 0;
    return targetLoad({ T: this.time, dayType: this.ctx.dayType === 'weekday' || !this.ctx.dayType ? 'weekday' : 'weekend', kind: serviceKind(spec, run), toBig: big > 0, base: 0.62 }); }
  createTrain(run) { let spec = trainSpec(this.catalog, run.typeId); if (run.freight && spec?.phys) spec = this.freightTraction(run, spec); run.load = run.freight ? 1 : this.demandLoad(run, spec) * (0.85 + 0.3 * this.rng.next()); const t = new TrainSim(run, spec); return t; }
  // 9.6.2: dubbeltractie/opdrukloc bij steile hellingen (zie banking.js)
  freightTraction(run, spec) { if (run._locos == null) { const R = this.ctx.route, st = run.stops || [], sA = run.startEdge ? run.edgeStart : st[0]?.s, sB = run.endEdge ? run.edgeEnd : st[st.length - 1]?.s; const mass = (spec.phys.massT + (spec.phys.payloadT || 0)) * 1000; run._locos = sA == null || sB == null ? 1 : locosNeeded(spec, mass, maxUphill(R, run.dir, sA, sB)); } return multiLocoSpec(spec, run._locos); }
  intervalFree(dir, s, len, margin = 400, except = null) {
    if (this.ctx.net?.blocks?.(dir, Math.min(s, s - dir * len) - margin, Math.max(s, s - dir * len) + margin)) return false; // 9.2: vastgelegd tegenspoortraject
    for (const o of this.trains) { if (o.dir !== dir || o === except || o.inactive) continue; const a0 = Math.min(o.sFront, o.rearS) - margin, a1 = Math.max(o.sFront, o.rearS) + margin; const b0 = Math.min(s, s - dir * len), b1 = Math.max(s, s - dir * len); if (!(b1 < a0 || b0 > a1)) return false; }
    return true;
  }
  placeAtStation(t, stop, dwelling) {
    const inf = this.ctx.infra, st = inf.stationById[stop.station];
    let tr = st.tracks.find(x => x.id === stop.trackId) || inf.mainTrack(st, t.dir);
    const rtE = this.ilk.rt(st, t.dir).entry; const taken = x => !this.ilk.trackFree(x) || (rtE && rtE.track === x);
    if (taken(tr)) { const alt = inf.tracksOf(st, t.dir).find(x => !taken(x) && !x.closed && (x.platform || !st.passenger)); if (!alt) return false; tr = alt; }
    t.assign[st.id] = tr; t.sFront = tr.stopS;
    if (!this.intervalFree(t.dir, t.sFront, t.len, 30)) return false;
    // 10.0: niet in de wisselzone verschijnen terwijl een naderende trein een ingestelde inrijweg heeft (anders valt zijn
    // inrijsein vlak voor hem op stop → roodseinpassage). Komt vaker voor sinds echte ritten midden op de route beginnen.
    if (rtE && rtE.train !== t.id) { const z0 = st['entry' + t.dir]?.s, z1 = st.s - t.dir * (st.platLen / 2); if (z0 != null) { const a = Math.min(t.sFront, t.sFront - t.dir * t.len), b = Math.max(t.sFront, t.sFront - t.dir * t.len); if (!(b < Math.min(z0, z1) - 5 || a > Math.max(z0, z1) + 5)) { delete t.assign[st.id]; return false; } } }
    if (dwelling) { t.state = 'dwell'; t.doors = 1; t.doorTarget = 1; t.doorsOpenAt = this.time; t.dwellUntil = stop.dep ?? this.time + 60; t.arrivedAt = this.time; }
    return true;
  }
  spawn(run, warm = false) {
    if (run.cancelled || run.spawned) return null;
    const t = this.createTrain(run);
    if (run.startEdge) {
      t.sFront = run.edgeStart; t.phys.v = Math.min(currentLimitSafe(this.ctx, t), t.spec.phys.vmax) / 3.6 * 0.8;
      if (!this.intervalFree(t.dir, t.sFront, t.len, 1500)) return null;
    } else if (!this.placeAtStation(t, run.stops[0], true)) return null;
    run.spawned = true; this.add(t); return t;
  }
  add(t) { this.ledger.seed(t); this.trains.push(t); this.byId.set(t.id, t); this.ilk.updateOccupancy(this.trains); this.emit('spawn', t); this.magInit(t); }
  remove(t, why) { t.inactive = true; this.ledger.release(t); this.trains = this.trains.filter(x => x !== t); this.byId.delete(t.id); this.emit('despawn', { train: t, why }); }
  // 9.3: nieuwe dienstdag (na slapen): alle treinen weg, ritten opnieuw volgens de dienstregeling op tijdstip T opwarmen
  resetDay(T) {
    for (const t of this.trains.slice()) this.remove(t, 'newday');
    for (const run of this.runs) { if (run._sp0 != null) run.spawnTime = run._sp0; run.spawned = false; run.retry = 0; }
    this.runs.sort((a, b) => a.spawnTime - b.spawnTime); this.runIdx = 0; this.warmStart(T);
  }
  warmStart(T) {
    for (const run of this.runs) if (run._sp0 == null) run._sp0 = run.spawnTime;
    this.time = T;
    for (const run of this.runs) {
      if (run.cancelled || run.spawnTime > T) continue;
      const lastStop = run.stops[run.stops.length - 1];
      const endT = run.endEdge ? run.profile[run.profile.length - 1][0] + 600 : (lastStop.arr ?? 0) + 60;
      if (T > endT) { run.spawned = true; continue; }
      const firstDep = run.startEdge ? null : run.stops[0].dep;
      if (firstDep != null && T < firstDep) { this.spawn(run, true); continue; }
      const p = profilePos(run, T); if (!p) { run.spawned = true; continue; }
      const t = this.createTrain(run);
      // volgende halte bepalen
      t.stopIdx = run.stops.findIndex(st => run.dir * (st.s - p.s) > 2); if (t.stopIdx < 0) t.stopIdx = run.stops.length;
      if (t.stopIdx >= run.stops.length && !run.endEdge) { run.spawned = true; continue; } // 9.7.1: rit is (bijna) klaar aan het eindperron – niet als rijdende trein zonder halte terugzetten (bleef eindeloos staan)
      for (let i = 0; i < t.stopIdx; i++) t.served.add(i);
      let s = p.s, ok = false;
      for (let k = 0; k < 4 && !ok; k++) { if (this.intervalFree(t.dir, s, t.len, 2200)) ok = true; else s -= t.dir * 3000; }
      if (!ok || s * t.dir < (t.dir > 0 ? 200 : -(this.ctx.route.L - 200))) { run.spawned = true; continue; }
      t.sFront = s; t.phys.v = Math.min(p.v, t.spec.phys.vmax / 3.6 * 0.9);
      // treinen binnen stationszones het juiste spoor geven
      for (const st of this.ctx.infra.stations) { if (Math.abs(st.s - s) < st.platLen / 2 + st.maxTrans + 300) { const stop = run.stops.find(x => x.station === st.id); const tr = stop ? (st.tracks.find(x => x.id === stop.trackId) || this.ctx.infra.mainTrack(st, t.dir)) : this.ctx.infra.mainTrack(st, t.dir); if (this.ilk.trackFree(tr)) t.assign[st.id] = tr; } }
      run.spawned = true; this.add(t); (this._warmRun || (this._warmRun = [])).push(t);
    }
    this.ilk.updateOccupancy(this.trains); this.ilk.updateAspects();
    // 9.6.2: een rijdend opgewarmde trein kon vlak (5 m) voor een sein geplaatst worden dat pas na het berekenen van alle seinbeelden
    // rood werd: SPAD in de eerste stap. Snelheid zo begrenzen dat de trein vóór het eerste rode sein kan stoppen (beveiliging blijft actief).
    for (const t of this._warmRun || []) warmSafeSpeed(t, this.ctx.infra['sig' + t.dir], this.ctx.infra); this._warmRun = null;
  }
  // ---------- PZB-magneten ----------
  magInit(t) { const ms = this.ctx.infra.magnets[t.dir]; t.magIdx = 0; while (t.magIdx < ms.length && t.dir * (ms[t.magIdx].s - t.sFront) < 0) t.magIdx++; }
  magActive(t, m) {
    const inf = this.ctx.infra;
    if (m.exitGroup) { const st = m.station, tr = t.assign[st.id] || inf.mainTrack(st, t.dir); return tr.exitSignal.aspect === 'Hp0'; }
    if (m.track) { const tr = t.assign[m.signal.station.id] || inf.mainTrack(m.signal.station, t.dir); if (tr !== m.track) return null; }
    if (m.signal.aspect === 'Zs1' && t.zs1Signal === m.signal.id) return m.hz === 2000 ? false : false;
    return m.signal.aspect === 'Hp0' || m.signal.aspect === 'Zs1';
  }
  // ---------- hoofdstap ----------
  step(dt) {
    this.ctx.net?.step(dt); // 9.2: wisselomloop zijsporen
    this.time += dt; const T = this.time, ctx = this.ctx, inf = ctx.infra;
    // spawnen volgens dienstregeling
    while (this.runIdx < this.runs.length && this.runs[this.runIdx].spawnTime <= T) {
      const run = this.runs[this.runIdx];
      if (!run.spawned && !run.cancelled && this.trains.length < this.maxTrains) { if (!this.spawn(run)) { run.retry = (run.retry || 0) + 1; if (run.retry < 400) { run.spawnTime = T + 15; this.runs.sort((a, b) => a.spawnTime - b.spawnTime); continue; } } }
      this.runIdx++;
    }
    for (const t of this.trains) this.stepTrain(t, dt);
    for (const t of this.trains.slice()) if (t.state === 'gone') this.remove(t, 'end');
    this.ilk.updateOccupancy(this.trains); this.ilk.releaseRoutes(this.trains);
    this.dispatch(); this.ilk.updateAspects();
  }
  stepTrain(t, dt) {
    const ctx = this.ctx, inf = ctx.infra, r = ctx.route, T = this.time;
    if (t.remote) return this.stepRemote(t, dt); // 9.7 multiplayer: positie komt van de machinist (via de server)
    const stop = t.nextStop;
    // stopdoel
    t.stopTarget = null;
    if (stop && !t.served.has(t.stopIdx) && t.state === 'run') { const tr = t.stopTrack(inf, stop); t.stopTarget = tr.stopS; }
    t.gradeNow = r.grade(t.sFront - t.dir * t.len / 2) * t.dir;
    // deuren
    // 9.6.2 Door System 6.0: looptijden per deurtype; vóór het sluiten eerst een waarschuwing (zoemer, knipperende knoppen), deuren blijven dan nog open
    if (t.doorTarget !== t.doors) { const DP = t.doorProf || (t.doorProf = doorProfile(t.spec));
      if (t.doorTarget < t.doors && t.doors >= 1 && t.doorWarnUntil == null && DP.warn > 0) { t.doorWarnUntil = T + DP.warn; this.emit('doorsWarn', t); }
      if (!(t.doorTarget < t.doors && t.doorWarnUntil != null && T < t.doorWarnUntil)) { t.doors = clamp(t.doors + Math.sign(t.doorTarget - t.doors) * dt / (t.doorTarget > t.doors ? DP.open : DP.close), 0, 1); if (t.doors === t.doorTarget) { t.doorWarnUntil = null; if (t.doors) { t.doorsOpenAt = T; this.ledger.doorsOpen(t); } this.emit(t.doors ? 'doorsOpen' : 'doorsClosed', t); } } }
    else if (t.doorWarnUntil != null && t.doorTarget >= 1) t.doorWarnUntil = null; // heropend tijdens de waarschuwing (bv. deur geblokkeerd)
    // besturing
    if (!t.player || t.autopilot) {
      let c;
      const holdHere = t.state === 'dwell' || t.doors > 0 || (t.defectUntil && T < t.defectUntil) || t.state === 'ended';
      c = holdHere ? { power: 0, brake: 1 } : aiControl(ctx, t);
      t.phys.ctl.power = c.power; t.phys.ctl.brake = c.brake; t.phys.ctl.emergency = !!c.emergency;
      if (t.boiler) { t.boiler.regulator = c.power; t.boiler.cutoff = 0.25 + 0.5 * c.power; }
    }
    if (t.defectUntil && T < t.defectUntil) { t.phys.ctl.power = 0; }
    const locked = t.doors > 0 || t.doorTarget > 0;
    if (locked) { t.phys.ctl.power = 0; if (Math.abs(t.phys.v) < 0.5) t.phys.ctl.brake = Math.max(t.phys.ctl.brake, 0.4); }
    // fysica
    const env = { noCatenary: ctx.noPowerAt ? ctx.noPowerAt(t.sFront - t.dir * t.len / 2) : false, grade: t.gradeNow, radius: r.radiusAt(t.sFront), adhesion: (ctx.adhesion ?? 1) * (ctx.adhesionAt ? ctx.adhesionAt(t.sFront) : 1), supply: t.player ? (SUPPLY[r.countryAt ? r.countryAt(t.sFront) : 'DE'] || 'AC15') : undefined }; // 9.2: lokale adhesie (gebeurtenissen), voedingssysteem
    if (ctx.windAt) { const W = ctx.windAt(t.sFront, t.dir); env.windHead = W.head; env.windCross = W.cross; } // 10.0: wind (km/h) t.o.v. de rijrichting
    if (t.boiler) { t.boiler.step(dt, t.phys.v, 0); env.steamForce = t.boiler.force(t.phys.v, t.spec.phys.tractiveKN * 1000); env.tractionOverride = t.boiler.regulator; }
    const prevS = t.sFront; const dd = t.phys.step(dt, env); t.sFront += t.dir * dd;
    if (ctx.net && t.player) { for (const e of ctx.net.updateTrain(t, prevS)) { if (e.type === 'buffer' || e.type === 'cut') { e.v = Math.abs(t.phys.v); t.sFront = prevS; t.phys.v = 0; } this.emit('net', { train: t, ...e }); } t.offMain = !!t.siding && !ctx.net.fouls(t); } // 9.2 zijsporen
    t.odometer = (t.odometer || 0) + Math.abs(dd);
    // magneten / seinpassage
    const ms = inf.magnets[t.dir], own = !(t.player && ctx.net && ctx.net.wrongLine(t)) || ctx.net.leadOnOwn(t); // 9.2: op tegenspoor gelden de seinen/magneten van het eigen spoor niet
    while (t.magIdx < ms.length && t.dir * (ms[t.magIdx].s - t.sFront) <= 0) { const m = ms[t.magIdx++]; if (!own) continue; const act = this.magActive(t, m); if (act !== null) this.emit('magnet', { train: t, m, active: act }); }
    if (own && t.dir * (t.sFront - prevS) > 0) for (const sg of inf['sig' + t.dir]) { const a = t.dir * (sg.s - prevS), b = t.dir * (sg.s - t.sFront); if (a > 0 && b <= 0) { if (sg.kind === 'exit') { const tr = t.assign[sg.station.id] || inf.mainTrack(sg.station, t.dir); if (tr !== sg.track) continue; } this.passSignal(t, sg); } else if (a > 4000) break; }
    // aankomst
    if (stop && !t.served.has(t.stopIdx) && t.state === 'run' && t.stopTarget != null && Math.abs(t.phys.v) < 0.05) {
      const err = t.dir * (t.sFront - t.stopTarget);
      if (err > -30 && err < 25 && (!t.player || t.autoDoors)) this.arrive(t, stop);
    }
    // vertrek
    if (t.state === 'dwell' && (!t.player || t.autoDoors)) {
      const stp = t.nextStop;
      const final = !stp || (stp.dep == null && !t.run.endEdge);
      const timeUp = T >= t.dwellUntil && (!t.boardingUntil || T >= t.boardingUntil) && !t.conductorHold;
      if (final) { if (T >= t.dwellUntil) { t.state = 'ended'; t.endAt = T + 20; t.doorTarget = 0; } }
      else if (t.run.freight) { if (timeUp) { t.doorTarget = 0; t.doors = 0; this.departReady(t); } }
      else {
        // 9.6.2: sluitprocedure (waarschuwing + sluiten) vroeger starten zodat het vertrekmoment gelijk blijft aan vroeger (toen 3 s sluiten na de vertrektijd)
        const DPc = t.doorProf || (t.doorProf = doorProfile(t.spec)), lead = Math.max(0, DPc.warn + DPc.close - 3); const closeUp = T >= t.dwellUntil - lead && T > t.arrivedAt + 15 && (!t.boardingUntil || T >= t.boardingUntil) && !t.conductorHold;
        if (t.doors === 1 && (timeUp || closeUp) && !t.conductorMode) t.doorTarget = 0;
        if (t.doors === 0 && t.doorTarget === 0 && T > t.arrivedAt + 4 && (!t.conductorMode || t.departOrder)) { t.departOrder = false; this.departReady(t); }
      }
    }
    if (t.state === 'ended' && T > t.endAt) t.state = 'gone';
    if (t.endS != null && t.dir * (t.sFront - t.endS) >= 0) t.state = 'gone';
    if (t.sFront < 20 || t.sFront > r.L - 20) t.state = 'gone';
    // wachten voor sein
    if (Math.abs(t.phys.v) < 0.1 && t.state === 'run') { t.waitSignal += dt; // 9.8: oorzaak van het wachten (opvolgvertraging) bijhouden
      if (!t.player || t.waitSignal > 3) { const sg = this.ctx.infra.mainSignalsAhead(t.sFront, t.dir, t.assign, 400)[0]; accountWait(t, attributeWait(this.trains, t, T, !!sg?.sg.failed), dt); } }
    else { t.waitSignal = 0; if (t.state === 'run' && Math.abs(t.phys.v) > 3 && t.delayCause && t.delay < 60) t.delayCause = null; }
    // vertraging
    const nx = t.nextStop; if (nx && nx.arr != null && t.state === 'run') { const lateBy = T - nx.arr; if (lateBy > t.delay) t.delay = Math.max(0, lateBy); }
  }
  // 9.7 multiplayer: trein van een andere speler – geen eigen fysica; volgt de laatst ontvangen toestand (korte extrapolatie, afgevlakt)
  stepRemote(t, dt) { const R = t.remote, T = this.time; if (R.s == null) return; const age = Math.max(0, Math.min(1.5, T - R.at)), target = R.s + t.dir * R.v * age;
    t.sFront += Math.abs(target - t.sFront) > 200 ? target - t.sFront : (target - t.sFront) * Math.min(1, dt * 6); t.phys.v = R.v; t.doorTarget = R.doors ? 1 : 0; t.doors = clamp(t.doors + Math.sign(t.doorTarget - t.doors) * dt / 3, 0, 1);
    t.state = R.v < 0.1 ? 'dwell' : 'run'; if (t.state === 'dwell') t.dwellUntil = T; const st = t.run.stops; while (t.stopIdx < st.length - 1 && t.dir * (st[t.stopIdx].s - t.sFront) < -60) t.stopIdx++; }
  passSignal(t, sg) {
    if (sg.aspect === 'Hp0' && !t.ignoreSignals) this.emit('spad', { train: t, sg });
    if (sg.aspect === 'Zs1') { sg.zs1 = false; if (t.zs1Signal === sg.id) { t.zs1Signal = null; } }
    this.emit('passSignal', { train: t, sg });
  }
  arrive(t, stop) {
    t.state = 'dwell'; t.arrivedAt = this.time; t.arrivals[t.stopIdx] = this.time;
    t.delay = stop.arr != null ? Math.max(0, this.time - stop.arr) : 0;
    const minDwell = t.run.freight ? 30 : 25;
    t.dwellUntil = stop.dep != null ? Math.max(stop.dep, this.time + minDwell) : this.time + 75;
    if (t.extraDwell) { t.dwellUntil += t.extraDwell; t.extraDwell = 0; } // 9.2: vertraging door een gebeurtenis
    if (!t.run.freight) t.doorTarget = 1; else if (stop.dep == null) { t.doorTarget = 0; }
    this.emit('arrive', { train: t, stop, idx: t.stopIdx });
  }
  departReady(t) { this.ledger.depart(t); t.served.add(t.stopIdx); t.state = 'run'; const prev = t.nextStop; t.stopIdx++; t.departedAt = this.time; this.emit('depart', { train: t, stop: prev }); }
  // speler-trein: handmatig vertrek
  playerServe(t) { if (t.state === 'dwell') this.departReady(t); }
  // ---------- automatische treindienstleiding ----------
  dispatch() {
    const inf = this.ctx.infra, ilk = this.ilk, T = this.time;
    for (const st of inf.stations) for (const d of [1, -1]) {
      if (this.manual.has(st.id)) continue;
      const rt = ilk.rt(st, d), ent = st['entry' + d];
      // 10.0: impasse doorbreken – een (doorrijdende) trein die de uitrijweg al kreeg maar nog vóór het inrijsein stilstaat
      // (bv. omdat een stoptrein in het station de wisselzone nog bezet), blokkeert die stoptrein die op dezelfde uitrijweg
      // wacht. Staat de houder > 60 s stil vóór het inrijsein, dan worden zijn rijwegen vrijgegeven (veilig: hij staat al).
      if (rt.exit && ent) { const h = this.byId.get(rt.exit.train);
        if (h && !h.player && h.state === 'run' && Math.abs(h.phys.v) < 0.1 && h.waitSignal > 60 && d * (ent.s - h.sFront) > 0
          && this.trains.some(o => o !== h && o.dir === d && o.assign[st.id] && d * (o.sFront - ent.s) > 0 && o.state !== 'gone' && o.state !== 'ended')) {
          ilk.cancelExit(st, d); if (rt.entry?.train === h.id) { ilk.cancelEntry(st, d); delete h.assign[st.id]; if (h.routedAt === st.id) h.routedAt = null; }
          this.emit('routeYield', { train: h, st }); } }
      if (!rt.entry) {
        let best = null, bd = 1e9;
        for (const t of this.trains) { if (t.dir !== d || t.inactive) continue; const dist = d * (ent.s - t.sFront); if (dist > -2 && dist < 4500 && dist < bd && !(t.assign[st.id] && t.routedAt === st.id)) { if (inf.mainSignalsAhead(t.sFront, d, t.assign, dist - 1).some(x => x.sg.kind === 'exit' || x.sg.kind === 'entry')) continue; bd = dist; best = t; } }
        if (best) { const tr = this.chooseTrack(st, d, best); if (tr && !ilk.setEntry(st, d, best, tr)) { best.routedAt = st.id; this.emit('route', { train: best, st, tr }); } }
      }
      if (!rt.exit) {
        let cand = null;
        for (const t of this.trains) {
          if (t.dir !== d || t.inactive) continue; const tr = t.assign[st.id]; if (!tr) continue;
          const toExit = d * (tr.exitSignal.s - t.sFront); if (toExit < -5 || toExit > st.platLen + st.maxTrans + 400) continue;
          if (this.holds.has(t.id)) { const h = this.holds.get(t.id); const f = this.byId.get(h.fast); if (!f || d * (f.rearS - tr.exitSignal.s) > 150 || T - h.since > 900 || (f.waitSignal > 60 && Math.abs(f.phys.v) < 0.1) /* 10.0: snelle trein staat zelf vast (bv. wisselzone bezet door de gehouden trein) */) { this.holds.delete(t.id); this.emit('holdEnd', { train: t, st }); } else continue; }
          const stopIdx = t.run.stops.findIndex(x => x.station === st.id);
          if (t.state === 'ended' || t.state === 'gone') continue;
          if (stopIdx >= 0 && t.run.stops[stopIdx].dep == null && !t.run.endEdge) continue; // eindigt hier
          const stopsHere = stopIdx >= 0 && !t.served.has(stopIdx);
          let ready;
          if (t.player) ready = t.state !== 'dwell' && (stopIdx < 0 || t.served.has(stopIdx)) && (stopIdx < 0 || t.run.stops[stopIdx].dep == null || T >= t.run.stops[stopIdx].dep - 20);
          else ready = !stopsHere || (t.state === 'dwell' && T >= t.dwellUntil - 25) || t.served.has(stopIdx);
          if (t.state === 'dwell' && t.doors > 0 && T < t.dwellUntil - 25) ready = false;
          // 10.0 RC: bij gelijke positie (meerdere perronsporen, treinen staan aan hun uitrijsein) gaat de langst wachtende voor;
          // zonder deze volgorde kon een trein telkens overgeslagen worden (Brussel-Zuid: 7 keer na elkaar, > 12 min).
          if (ready && (!cand || d * (t.sFront - cand.sFront) > 2 || (Math.abs(t.sFront - cand.sFront) <= 2 && t.waitSignal > cand.waitSignal))) cand = t;
        }
        if (cand) ilk.setExit(st, d, cand);
      }
    }
    // Ersatzsignal bij storing na wachten
    for (const t of this.trains) {
      if (t.waitSignal < 90) continue;
      const ah = inf.mainSignalsAhead(t.sFront, t.dir, t.assign, 200)[0];
      if (ah && ah.sg.failed && !this.manual.has(ah.sg.station?.id || '') && !ah.sg.zs1) { this.grantZs1(ah.sg, t); }
    }
  }
  grantZs1(sg, t) { sg.zs1 = true; t.zs1Signal = sg.id; t.zs1Until = sg.s + t.dir * 600; this.emit('zs1', { sg, train: t }); }
  chooseTrack(st, d, t) {
    const inf = this.ctx.infra, ilk = this.ilk;
    const trs = inf.tracksOf(st, d).filter(x => !x.closed);
    const free = x => ilk.trackFree(x, t.id);
    const stop = t.run.stops.find(x => x.station === st.id && !t.served.has(t.run.stops.indexOf(x)));
    if (stop) { const pref = trs.find(x => x.id === stop.trackId); if (pref && free(pref)) return pref; const alt = trs.find(x => (x.platform || !st.passenger) && free(x)); if (alt) { if (pref && alt !== pref) this.emit('platformChange', { train: t, st, from: pref, to: alt }); return alt; } return null; }
    const main = trs.find(x => x.main), loops = trs.filter(x => !x.main);
    if (loops.length && this.shouldOvertake(st, d, t)) { const lp = loops.find(free); if (lp) { const f = this.overtaker; this.holds.set(t.id, { fast: f.id, since: this.time, st: st.id }); this.emit('overtake', { slow: t, fast: f, st }); return lp; } }
    if (main && free(main)) return main;
    return loops.find(free) || null;
  }
  shouldOvertake(st, d, s) {
    const vS = Math.min(s.spec.phys.vmax, s.lzbActive ? 200 : 160) * 0.85; // 10.0 RC: zelfde regel als de snelle trein (anders wacht een ICE op een even snelle ICE)
    for (const f of this.trains) {
      if (f === s || f.dir !== d || f.inactive) continue; const gap = d * (s.sFront - f.sFront); if (gap <= 0 || gap > 30000) continue;
      const vF = Math.min(f.spec.phys.vmax, f.lzbActive ? 200 : 160) * 0.85; if (vF < vS * 1.15) continue;
      const stopsF = f.run.stops.some(x => x.station === st.id && !f.served.has(f.run.stops.indexOf(x))); if (stopsF && !s.run.freight) continue;
      // 10.0 RC: niet wachten op een trein die nog ver weg is of eerst nog (lang) stopt: verwachte aankomst van de snelle trein
      // hier (rijtijd + 60 s per tussenliggende halte, en nooit vóór het geplande vertrek aan die halte + rijtijd vandaar)
      // moet binnen 8 min liggen; anders wachtte de trage tot de grens van 15 min (Fulda–Hannover: ICE 12 min in Göttingen).
      const between = f.run.stops.filter((x, i) => !f.served.has(i) && x.s != null && d * (x.s - f.sFront) > 0 && d * (st.s - x.s) > 0);
      let eta = gap / (vF / 3.6) + between.length * 60;
      for (const x of between) if (x.dep != null) eta = Math.max(eta, x.dep - this.time + d * (st.s - x.s) / (vF / 3.6));
      if (eta > 480) continue;
      const tCatch = gap / ((vF - vS) / 3.6); const distS = vS / 3.6 * tCatch;
      const nextLoop = this.ctx.infra.stations.filter(x => d * (x.s - st.s) > 1000 && x.tracks.some(tr => tr.dir === d && !tr.main)).sort((a, b) => d * (a.s - b.s))[0];
      const toNext = nextLoop ? d * (nextLoop.s - st.s) : 1e9;
      if (distS < toNext + 2000) { this.overtaker = f; return true; }
    }
    return false;
  }
  snapshot() { return { time: this.time, trains: this.trains.map(t => t.snapshot()), manual: [...this.manual], holds: [...this.holds.entries()], spawned: this.runs.filter(r => r.spawned).map(r => r.id), ilk: this.ilk.snapshot(), tsr: this.ctx.tsr }; }
}
function currentLimitSafe(ctx, t) { try { return currentLimit(ctx, t); } catch (e) { return 80; } }
// 9.6.2: veilige beginsnelheid na warmStart: remweg (0,5 m/s², 40 m marge) moet vóór het eerste Hp0-sein binnen 3 km liggen.
// Seinen waarvoor de trein toch niet kan stoppen (< 25 m) zetten de trein stil; de seinlogica laat hem daarna normaal vertrekken.
export function warmSafeSpeed(t, sigs, inf = null, dec = 0.5) {
  if (!sigs || !(t.phys.v > 0)) return t.phys.v;
  for (const sg of sigs) { if (sg.kind === 'distant') continue; const d = t.dir * (sg.s - t.sFront); if (d <= 0) continue; if (d > 3000) break;
    if (sg.kind === 'exit' && sg.station) { const tr = t.assign?.[sg.station.id] || inf?.mainTrack?.(sg.station, t.dir); if (tr && tr !== sg.track) continue; }
    if (sg.aspect !== 'Hp0') continue; const room = d - 40; t.phys.v = room <= 0 ? 0 : Math.min(t.phys.v, Math.sqrt(2 * dec * room)); break; }
  return t.phys.v;
}

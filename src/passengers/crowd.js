// AI-reizigers in stations: komen binnen, kopen tickets, bezoeken winkels, lezen borden, wachten op hun perron,
// stappen in/uit, reageren op vertraging en perronwijzigingen. Alleen stations dicht bij de camera worden gesimuleerd.
import { ORIGIN } from '../world/origin.js';
import { mulberry } from '../core/util.js';
import { gfx } from '../core/settings.js';
import { accFor } from './ledger.js';
import { hourFactor, stationWeight, minConnection } from './demand.js';
import { doorGeometry, paxTime, queueSlot } from './doorFlow.js';
import { doorProfile } from '../trains/doors.js';
import { surgeAt } from '../traffic/dynamic98.js';
import { zoneOpen } from '../stations/light100.js';

// 9.8 Passenger Engine 3.0: verre stations (> FAR_M van de camera) worden met een lagere frequentie bijgewerkt
export const FAR_M = 400, FAR_EVERY = 3;

export class StationCrowds {
  constructor(crowd, game) { this.crowd = crowd; this.game = game; this.agents = []; this.rnd = mulberry(4242); this.tick = 0; this.frame = 0; this._dp = new Map(); this.stats98 = { queued: 0, paced: 0, mctRejected: 0, throttled: 0, updated: 0 }; }
  get ledger() { return this.game.traffic?.ledger || null; }
  // 9.7: uiterlijk volgt de identiteit van de reiziger (zelfde persoon op het perron en in de trein)
  look(pax, pose = 'walk') { return { pose, seed: pax.seed, child: pax.age === 0, acc: accFor(pax.lug), speed: pax.speed, ...(pax.age === 2 ? { hair: 0xbfbfbf } : {}) }; }
  drop(a) { this.crowd.remove(a.p); if (a.pax && a.pax.state === 'transfer') this.ledger?.releaseTransfer(a.sv.st.id, a.pax); }
  stopIndex(sim, stId) { if (!sim) return -1; for (let i = sim.stopIdx; i < sim.run.stops.length; i++) if (sim.run.stops[i].station === stId) return i; return -1; }
  stationAgents(sv) { return this.agents.filter(a => a.sv === sv); }
  path(sv, keys) { return keys.map(k => sv.nodes[k]).filter(Boolean).map(n => ({ x: n.x, y: n.y, z: n.z })); }
  target(sv) { // 9.8: populatiedoel = stationsgewicht (grootte, sporen, knooppunt) × uurprofiel van het daktype (werkdag/weekend)
    const rush = Math.max(0.12, hourFactor(this.game.time, this.game.dayType || 'weekday'));
    const base = 10 * stationWeight(sv.st); const g = gfx(); return Math.min(g.crowdMax || 1e9, Math.round(base * rush * surgeAt(this.game.traffic?.ctx, sv.st?.id) * (this.game.crowdFactor ?? 1))); // 9.8: drukte-piek // 7.0: mobiel profiel begrenst reizigers
  }
  spawnDeparting(sv) {
    const deps = this.game.departures(sv.st.id, 1800).filter(d => d.trackId); if (!deps.length) return;
    const dp = deps[Math.floor(this.rnd() * Math.min(deps.length, 6))];
    const pl = sv.st.platforms.find(p => p.tracks.some(t => t.id === dp.trackId)); if (!pl) return;
    const keys = ['plaza', 'entrance', 'hall']; if (this.rnd() < 0.4) keys.push('machines'); if (this.rnd() < 0.3) keys.push('boardSpot');
    const shops = Object.keys(sv.nodes).filter(k => k.startsWith('shop:')); if (shops.length && this.rnd() < 0.25) keys.push(shops[Math.floor(this.rnd() * shops.length)]);
    keys.push('hallStair', 'underStair', sv.nodes['under:' + pl.id] ? 'under:' + pl.id : 'over:' + pl.id, 'plat:' + pl.id, 'wait:' + dp.trackId);
    const pts = this.path(sv, keys); if (pts.length < 3) return;
    const start = this.rnd() < 0.5 ? 0 : Math.floor(this.rnd() * (pts.length - 1));
    const wait = pts[pts.length - 1]; wait.x += (this.rnd() - 0.5) * sv.st.platLen * 0.6; wait.z += (this.rnd() - 0.5) * 1.6;
    // 9.7: elke vertrekkende reiziger krijgt een echte bestemming op de resterende haltes van zijn trein
    const sim = this.game.trainById(dp.trainId), L = this.ledger, si = this.stopIndex(sim, sv.st.id); const pax = L && sim && si >= 0 && !sim.run.freight ? L.make(sim, sv.st.id, si) : null;
    const p = this.crowd.spawn(pax ? this.look(pax) : { pose: 'walk', speed: 1.25 + this.rnd() * 0.3 });
    const a = { p, sv, pts: pts.slice(start + 1), pos: { ...pts[start] }, state: 'toPlatform', dep: dp, trackId: dp.trackId, train: dp.trainId, idle: 0, pax };
    this.agents.push(a); this.place(a);
  }
  spawnAlighting(sv, trainView, sim, n) {
    const doors = this.doorPoints(sv, trainView, sim); if (!doors.length) return; sim.alighting = Math.ceil(n / Math.max(1, doors.length)) * 4; /* 9.6.2: uitstapduur per deur → instappers wachten */
    const tr = sim.assign[sv.st.id]; const pl = tr && tr.platform; if (!pl) return;
    const list = sim.lastAlight || []; // 9.7: de echte uitstappers uit het reizigersregister (max. n zichtbaar)
    for (let i = 0; i < n; i++) {
      const d = doors[Math.floor(this.rnd() * doors.length)]; const pax = list[i] || null;
      const out = { x: d.x + (this.rnd() - 0.5), y: d.y, z: d.z + d.inward * (1.5 + this.rnd() * 2) }; const via = sv.nodes['under:' + pl.id] ? 'under:' + pl.id : 'over:' + pl.id;
      const p = this.crowd.spawn(pax ? this.look(pax) : { pose: 'walk', speed: 1.3 + this.rnd() * 0.3 });
      // overstapper: naar het perron van een aansluitende trein die zijn bestemming bedient
      const con = pax && pax.state === 'transfer' ? this.connection(sv, pax, sim) : null;
      if (con) { const pl2 = sv.st.platforms.find(q => q.tracks.some(t => t.id === con.trackId)); const via2 = sv.nodes['under:' + pl2.id] ? 'under:' + pl2.id : 'over:' + pl2.id;
        const w = this.path(sv, ['wait:' + con.trackId])[0]; if (w) { w.x += (this.rnd() - 0.5) * sv.st.platLen * 0.5; w.z += (this.rnd() - 0.5) * 1.4; }
        const pts = [out, ...this.path(sv, ['plat:' + pl.id, via, 'underStair', via2, 'plat:' + pl2.id]), ...(w ? [w] : [])];
        this.ledger.adoptTransfer(sv.st.id, pax); const a = { p, sv, pts, pos: { x: d.x, y: d.y, z: d.z }, state: 'toPlatform', dep: con, trackId: con.trackId, train: con.trainId, idle: 0, pax, delay: this.rnd() * 6 }; this.agents.push(a); this.place(a); continue; }
      const pts = [out, ...this.path(sv, ['plat:' + pl.id, via, 'underStair', 'hallStair', 'hall', 'entrance', 'plaza'])];
      const a = { p, sv, pts, pos: { x: d.x, y: d.y, z: d.z }, state: 'leaving', delay: this.rnd() * 6, pax }; this.agents.push(a); this.place(a);
    }
  }
  // 9.8: aansluiting met minimale overstaptijd (zelfde perron 1 min, anders wandeltijd volgens stationsgrootte)
  connection(sv, pax, fromSim) {
    const fromTrack = fromSim?.assign?.[sv.st.id]?.id, plOf = id => sv.st.platforms.find(p => p.tracks.some(t => t.id === id)), fromPl = fromTrack ? plOf(fromTrack) : null, now = this.game.time;
    for (const dp of this.game.departures(sv.st.id, 3600)) { if (!dp.trackId || dp.trainId === fromSim?.id || dp.cancelled) continue; const t = this.game.trainById(dp.trainId); const i = this.stopIndex(t, sv.st.id); if (i < 0) continue;
      if (!t.run.stops.slice(i + 1).some(s => s.station === pax.d)) continue;
      const mct = minConnection(sv.st, !!fromPl && plOf(dp.trackId) === fromPl); if (dp.time + (dp.delay || 0) < now + mct) { this.stats98.mctRejected++; continue; }
      return dp; }
    return null;
  }
  // 9.8: wachtrij- en deurstatus per trein en station (volgnummer per deur, volgende vrije instapmoment)
  doorState(sim, stId) { let q = sim._q98; if (!q || q.st !== stId || q.openAt !== sim.doorsOpenAt) { const prof = sim.doorProf || doorProfile(sim.spec || {}); q = sim._q98 = { st: stId, openAt: sim.doorsOpenAt, n: [], free: [], geo: doorGeometry(sim.spec || {}, prof) }; } return q; }
  nearestDoor(doors, pos) { let bi = 0, bd = 1e9; for (let i = 0; i < doors.length; i++) { const d = doors[i], dd = Math.hypot(d.x - pos.x, d.z - pos.z); if (dd < bd) { bd = dd; bi = i; } } return bi; }
  // uitstappers eerst: tot de drukste deur leeg is (model doorFlow.js via het reizigersregister), anders de oude benadering
  alightClear(sim) { const f = sim.paxFlow; const t0 = sim.doorsOpenAt ?? 0; return this.game.time >= t0 + (f && f.alightFirst != null ? 1.5 + f.alightFirst : 4 + (sim.alighting || 0) * 0.35); }
  // instappen per deur in het tempo van het deurmodel: één reiziger per bedieningstijd (breedte, treden, bagage, drukte)
  gate(sim, stId, di, pax) { const q = this.doorState(sim, stId), T = this.game.time; if ((q.free[di] || 0) > T) return false;
    const seats = sim.spec?.seats || 0, crowd = seats ? Math.min(1.5, (sim.pax?.length ?? sim.passengers ?? 0) / seats) : 0; q.free[di] = Math.max(T, q.free[di] || 0) + paxTime(pax || {}, q.geo, crowd, true); this.stats98.paced++; return true; }
  // deurposities van een trein in stationscoördinaten (op de perronrand)
  doorPoints(sv, view, sim) {
    const key = sim.id + '|' + sv.st.id, c = this._dp.get(key); if (c && c.f === this.frame && c.v === view) return c.out; // 9.8: één berekening per trein per frame
    const out = this._doorPoints(sv, view, sim); this._dp.set(key, { f: this.frame, v: view, out }); return out;
  }
  _doorPoints(sv, view, sim) {
    const out = []; if (!view) return out; const side = sim.doorSide || 1;
    for (const c of view.cars) { c.body.updateWorldMatrix(true, false); for (const dr of c.doors) { const s = dr.d.side * (c.flip ? -1 : 1); if (s !== side || dr.atPf === false) continue; /* 9.6.2: geen deuren buiten het perron */ const w = { x: dr.d.x, y: 0, z: dr.d.side * (c.T.W / 2 + 0.7) }; const v = { x: 0, y: 0, z: 0 }; const e = c.body.matrixWorld.elements; v.x = e[0] * w.x + e[4] * 0.8 + e[8] * w.z + e[12] + ORIGIN.x; v.z = e[2] * w.x + e[6] * 0.8 + e[10] * w.z + e[14] + ORIGIN.z; v.y = e[1] * w.x + e[5] * 0.8 + e[9] * w.z + e[13]; const l = sv.toLocal(v.x, v.y, v.z); const tr = sim.assign[sv.st.id]; const pl = tr && tr.platform; const inward = pl ? Math.sign((pl.lat0 + pl.lat1) / 2 - tr.lat) : 1; out.push({ x: l.x, y: 0.76, z: l.z, inward }); } }
    return out;
  }
  place(a) { const w = a.sv.toWorld(a.pos.x, a.pos.y, a.pos.z); a.p.rx = w.x - ORIGIN.x; a.p.ry = w.y; a.p.rz = w.z - ORIGIN.z; }
  update(dt0, stations, trainViews) {
    this.tick += dt0; this.frame++; if (this._dp.size > 400) this._dp.clear();
    // populatie aanvullen (9.8: één telling per station i.p.v. een filter per station)
    if (this.tick > 0.5) { this.tick = 0; const cnt = new Map(); for (const a of this.agents) cnt.set(a.sv, (cnt.get(a.sv) || 0) + 1); for (const sv of stations) { const n = cnt.get(sv) || 0, tg = this.target(sv); if (n < tg) for (let k = 0; k < Math.min(4, Math.max(2, Math.ceil((tg - n) / 20))); k++) this.spawnDeparting(sv); } }
    const camS = this.game.world?.camS, far = new Set(camS == null ? [] : stations.filter(sv => Math.abs(sv.st.s - camS) > FAR_M)); let dt = dt0;
    // 9.6.2: treinbegeleider op het perron bij een stilstaande reizigerstrein (uniform), stapt in tijdens de sluitwaarschuwing
    this.conductors = this.conductors || new Map();
    for (const sv of stations) for (const [id, v] of trainViews) { const sim = v.sim; if (this.conductors.has(id) || sim.run?.freight || sim.state !== 'dwell' || sim.doors < 0.9 || this.game.stationAt(sim)?.st?.id !== sv.st.id) continue;
      const doors = this.doorPoints(sv, v, sim); if (!doors.length) continue; const d = doors[Math.floor(doors.length / 2)];
      const p = this.crowd.spawn({ pose: 'stand', speed: 1.2, shirt: 0x15284d, pants: 0x15284d, acc: 'bag', accCol: 0x1d1d1d, hairOn: true, h: 0.98, w: 1 });
      const a = { p, sv, pts: [], pos: { x: d.x + 0.9, y: d.y, z: d.z + d.inward * 0.5 }, state: 'conductor', sim, door: d }; a.p.yaw = sv.yaw + Math.atan2(-0.9, -d.inward * 0.5); this.conductors.set(id, a); this.agents.push(a); this.place(a); }
    // 10.0 Living Stations: personeel in de betreedbare hallen (loketten, info, winkels, café) en een schoonmaker die door de hal loopt
    for (const sv of stations) if (sv.staff100) { const hr = (this.game.time / 3600) % 24, day = this.game.dayType || 'weekday';
      for (const m of sv.staff100) { const want = m.zone === 'counters' ? zoneOpen('counters', hr, day) : m.zone === 'shop' ? zoneOpen('shop', hr, day) : m.zone === 'cafe' ? zoneOpen('cafe', hr, day) : zoneOpen('hall', hr, day);
        if (want && !m.agent) { const uni = m.role === 'loket' || m.role === 'info'; const p = this.crowd.spawn({ pose: 'stand', speed: 1, shirt: uni ? 0x1b3a6b : m.role === 'café' ? 0x2b2b2b : 0xf0f0f0, pants: uni ? 0x1b2a40 : 0x26282c, hairOn: true, h: 0.97 + this.rnd() * 0.06, w: 1 });
          m.agent = { p, sv, pts: [], pos: { x: m.x, y: m.y, z: m.z }, state: 'staff', staff: m }; p.yaw = sv.yaw + m.yaw; this.agents.push(m.agent); this.place(m.agent); }
        else if (!want && m.agent) { this.crowd.remove(m.agent.p); this.agents.splice(this.agents.indexOf(m.agent), 1); m.agent = null; } }
      if (!sv._cleaner && sv.nodes?.hall && zoneOpen('hall', hr, day)) { const h = sv.nodes.hall, p = this.crowd.spawn({ pose: 'walk', speed: 0.7, shirt: 0xe8792b, pants: 0x2f3d57, hairOn: true, h: 1, w: 1 });
        sv._cleaner = { p, sv, pts: [], pos: { x: h.x - 12, y: h.y, z: h.z - 1.2 }, state: 'cleaner', from: { x: h.x - 12, z: h.z - 1.2 }, to: { x: h.x + 12, z: h.z - 1.2 }, dir: 1 }; this.agents.push(sv._cleaner); this.place(sv._cleaner); } }
    const keep = [];
    for (const a of this.agents) {
      if (a.state === 'staff') { if (!stations.includes(a.sv)) { this.crowd.remove(a.p); a.staff.agent = null; continue; } this.place(a); keep.push(a); continue; }
      if (a.state === 'cleaner') { if (!stations.includes(a.sv)) { this.crowd.remove(a.p); a.sv._cleaner = null; continue; }
        const t = a.dir > 0 ? a.to : a.from, dx = t.x - a.pos.x, dz = t.z - a.pos.z, L = Math.hypot(dx, dz), v = 0.7 * dt0; if (L < 0.2) a.dir = -a.dir; else { a.pos.x += dx / L * Math.min(v, L); a.pos.z += dz / L * Math.min(v, L); a.p.yaw = a.sv.yaw + Math.atan2(dx, dz); }
        a.p.pose = 'walk'; this.place(a); keep.push(a); continue; }
      // 9.8: verre stations: elke FAR_EVERY frames bijwerken met de opgespaarde tijd (gelijke afgelegde weg, minder rekenwerk)
      a.acc = (a.acc || 0) + dt0; if (far.has(a.sv) && a.state !== 'conductor' && (this.frame + (a.k ?? (a.k = (this.rnd() * FAR_EVERY) | 0))) % FAR_EVERY) { this.stats98.throttled++; keep.push(a); continue; }
      dt = a.acc; a.acc = 0; this.stats98.updated++;
      if (a.state === 'conductor') { const sim = a.sim; if (!stations.includes(a.sv) || !this.game.trainById(sim.id)) { this.crowd.remove(a.p); this.conductors.delete(sim.id); continue; }
        if (sim.doorWarnUntil != null || sim.doorTarget === 0 || sim.state !== 'dwell') { a.state = 'boarding'; a.boardSim = null; a.pts = [{ x: a.door.x, y: a.door.y, z: a.door.z }]; a.p.pose = 'walk'; a.cid = sim.id; }
        this.place(a); keep.push(a); continue; }
      if (!stations.includes(a.sv)) { this.drop(a); continue; }
      if (a.delay > 0) { a.delay -= dt; a.p.pose = 'stand'; this.place(a); keep.push(a); continue; }
      if (a.state === 'waiting') {
        a.p.pose = 'stand'; a.idle += dt;
        const sim = this.game.trainById(a.train);
        const here = sim && sim.state === 'dwell' && sim.assign[a.sv.st.id] && sim.assign[a.sv.st.id].id === a.trackId && this.game.stationAt(sim)?.st?.id === a.sv.st.id;
        // 9.6.2 Boarding 2.0: bij een stilstaande trein naar de dichtstbijzijnde deur lopen en opzij gaan staan (uitstappers eerst)
        // 9.8: wachtrij in twee rijen opzij van de deur (midden vrij voor uitstappers), op volgorde van aankomst
        if (here && sim.doors < 0.9 && !a.atDoor) { const doors = this.doorPoints(a.sv, trainViews.get(sim.id), sim); if (doors.length) { const di = this.nearestDoor(doors, a.pos), best = doors[di], q = this.doorState(sim, a.sv.st.id); const k = q.n[di] = (q.n[di] || 0) + 1; const sl = queueSlot(k - 1, best, best.inward); a.pts = [{ x: sl.x, y: best.y, z: sl.z }]; a.atDoor = best; a.doorIdx = di; a.qk = k - 1; this.stats98.queued++; a.state = 'toDoor'; a.p.pose = 'walk'; keep.push(a); continue; } }
        if (here && sim.doors > 0.9 && sim.doorTarget > 0 && !this.alightClear(sim)) { keep.push(a); continue; } // uitstappers eerst
        if (sim && sim.doors > 0.9 && sim.doorTarget > 0 && sim.doorWarnUntil == null && sim.assign[a.sv.st.id] && sim.assign[a.sv.st.id].id === a.trackId && sim.state === 'dwell') { const doors = this.doorPoints(a.sv, trainViews.get(sim.id), sim); if (doors.length) { const di = a.atDoor && a.doorIdx != null && doors[a.doorIdx] ? a.doorIdx : this.nearestDoor(doors, a.pos), best = doors[di];
          if (this.gate(sim, a.sv.st.id, di, a.pax)) { a.pts = [{ x: best.x, y: best.y, z: best.z }]; a.state = 'boarding'; a.p.pose = 'walk'; a.boardSim = sim; } } }
        else if (this.game.platformChanged(a.sv.st.id, a.train, a.trackId)) { const nt = this.game.platformChanged(a.sv.st.id, a.train, a.trackId); const pl = a.sv.st.platforms.find(p => p.tracks.some(t => t.id === nt)); if (pl) { a.trackId = nt; a.state = 'toPlatform'; a.p.pose = 'walk'; a.pts = this.path(a.sv, ['plat:' + a.sv.st.platforms.find(p => p.tracks.some(t => t.id === a.trackId)).id, 'wait:' + nt]); } }
        else if (a.atDoor && (!sim || sim.state !== 'dwell')) { a.atDoor = null; }
        else if (a.idle > 1500 || (!sim && a.idle > 900)) { a.state = 'leaving'; a.p.pose = 'walk'; a.pts = this.path(a.sv, ['plaza']); }
        if (a.idle > 8 && this.rnd() < dt * 0.02) a.p.yaw += (this.rnd() - 0.5) * 2;
        keep.push(a); continue;
      }
      const t = a.pts[0]; if (!t) { if (a.state === 'toPlatform' || a.state === 'toDoor') { a.state = 'waiting'; a.idle = a.state === 'toDoor' ? a.idle : 0; if (a.atDoor) { a.p.yaw = a.sv.yaw + Math.atan2(a.atDoor.x - a.pos.x, a.atDoor.z - a.pos.z); } keep.push(a); } else if (a.state === 'boarding') { if (a.boardSim) { const L = this.ledger; if (L && a.pax && !a.boardSim.inactive) L.boardPax(a.boardSim, a.pax); else a.boardSim.passengers = (a.boardSim.passengers || 0) + 1; } if (a.cid) this.conductors?.delete(a.cid); this.crowd.remove(a.p); } else this.drop(a); continue; }
      if (a.state === 'boarding' && a.boardSim && (a.boardSim.doorTarget === 0 || a.boardSim.doors < 0.5)) { a.state = 'waiting'; a.atDoor = null; a.idle = 0; a.pts = []; a.p.pose = 'stand'; this.place(a); keep.push(a); continue; } // 9.6.2: deuren dicht → trein gemist, blijft op het perron
      const dx = t.x - a.pos.x, dz = t.z - a.pos.z, dy = t.y - a.pos.y, d = Math.hypot(dx, dz);
      const sp = a.p.speed || 1.3; a.p.pose = 'walk';
      if (d < 0.3) { a.pos.y = t.y; a.pts.shift(); }
      else { const k = Math.min(1, sp * dt / d); a.pos.x += dx * k; a.pos.z += dz * k; a.pos.y += dy * k; a.p.yaw = Math.atan2(dx, dz) - a.sv.yaw * 0 + a.sv.yaw; }
      this.place(a); keep.push(a);
    }
    this.agents = keep;
  }
  clearStation(sv) { for (const a of this.agents) if (a.sv === sv) this.drop(a); this.agents = this.agents.filter(a => a.sv !== sv); }
}

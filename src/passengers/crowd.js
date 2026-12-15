// AI-reizigers in stations: komen binnen, kopen tickets, bezoeken winkels, lezen borden, wachten op hun perron,
// stappen in/uit, reageren op vertraging en perronwijzigingen. Alleen stations dicht bij de camera worden gesimuleerd.
import { ORIGIN } from '../world/origin.js';
import { mulberry } from '../core/util.js';
import { gfx } from '../core/settings.js';

export class StationCrowds {
  constructor(crowd, game) { this.crowd = crowd; this.game = game; this.agents = []; this.rnd = mulberry(4242); this.tick = 0; }
  stationAgents(sv) { return this.agents.filter(a => a.sv === sv); }
  path(sv, keys) { return keys.map(k => sv.nodes[k]).filter(Boolean).map(n => ({ x: n.x, y: n.y, z: n.z })); }
  target(sv) { // populatiedoel o.b.v. drukte (spits) en stationsgrootte
    const h = (this.game.time % 86400) / 3600; const rush = (h > 6.5 && h < 9) || (h > 16 && h < 19) ? 1.6 : h < 6 || h > 22 ? 0.35 : 1;
    const base = sv.st.layout === 'hbf' ? 70 : sv.st.cat >= 2 ? 34 : 12; const g = gfx(); return Math.min(g.crowdMax || 1e9, Math.round(base * rush * (this.game.crowdFactor ?? 1))); // 7.0: mobiel profiel begrenst reizigers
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
    const p = this.crowd.spawn({ pose: 'walk', speed: 1.25 + this.rnd() * 0.3 });
    const a = { p, sv, pts: pts.slice(start + 1), pos: { ...pts[start] }, state: 'toPlatform', dep: dp, trackId: dp.trackId, train: dp.trainId, idle: 0 };
    this.agents.push(a); this.place(a);
  }
  spawnAlighting(sv, trainView, sim, n) {
    const doors = this.doorPoints(sv, trainView, sim); if (!doors.length) return; sim.alighting = Math.ceil(n / Math.max(1, doors.length)) * 4; /* 9.6.2: uitstapduur per deur → instappers wachten */
    const tr = sim.assign[sv.st.id]; const pl = tr && tr.platform; if (!pl) return;
    for (let i = 0; i < n; i++) {
      const d = doors[Math.floor(this.rnd() * doors.length)];
      const pts = [{ x: d.x + (this.rnd() - 0.5), y: d.y, z: d.z + d.inward * (1.5 + this.rnd() * 2) }, ...this.path(sv, ['plat:' + pl.id, sv.nodes['under:' + pl.id] ? 'under:' + pl.id : 'over:' + pl.id, 'underStair', 'hallStair', 'hall', 'entrance', 'plaza'])];
      const p = this.crowd.spawn({ pose: 'walk', speed: 1.3 + this.rnd() * 0.3 });
      const a = { p, sv, pts, pos: { x: d.x, y: d.y, z: d.z }, state: 'leaving', delay: this.rnd() * 6 }; this.agents.push(a); this.place(a);
    }
  }
  // deurposities van een trein in stationscoördinaten (op de perronrand)
  doorPoints(sv, view, sim) {
    const out = []; if (!view) return out; const side = sim.doorSide || 1;
    for (const c of view.cars) { c.body.updateWorldMatrix(true, false); for (const dr of c.doors) { const s = dr.d.side * (c.flip ? -1 : 1); if (s !== side || dr.atPf === false) continue; /* 9.6.2: geen deuren buiten het perron */ const w = { x: dr.d.x, y: 0, z: dr.d.side * (c.T.W / 2 + 0.7) }; const v = { x: 0, y: 0, z: 0 }; const e = c.body.matrixWorld.elements; v.x = e[0] * w.x + e[4] * 0.8 + e[8] * w.z + e[12] + ORIGIN.x; v.z = e[2] * w.x + e[6] * 0.8 + e[10] * w.z + e[14] + ORIGIN.z; v.y = e[1] * w.x + e[5] * 0.8 + e[9] * w.z + e[13]; const l = sv.toLocal(v.x, v.y, v.z); const tr = sim.assign[sv.st.id]; const pl = tr && tr.platform; const inward = pl ? Math.sign((pl.lat0 + pl.lat1) / 2 - tr.lat) : 1; out.push({ x: l.x, y: 0.76, z: l.z, inward }); } }
    return out;
  }
  place(a) { const w = a.sv.toWorld(a.pos.x, a.pos.y, a.pos.z); a.p.rx = w.x - ORIGIN.x; a.p.ry = w.y; a.p.rz = w.z - ORIGIN.z; }
  update(dt, stations, trainViews) {
    this.tick += dt;
    // populatie aanvullen
    if (this.tick > 0.5) { this.tick = 0; for (const sv of stations) { const n = this.agents.filter(a => a.sv === sv).length; if (n < this.target(sv)) for (let k = 0; k < 2; k++) this.spawnDeparting(sv); } }
    // 9.6.2: treinbegeleider op het perron bij een stilstaande reizigerstrein (uniform), stapt in tijdens de sluitwaarschuwing
    this.conductors = this.conductors || new Map();
    for (const sv of stations) for (const [id, v] of trainViews) { const sim = v.sim; if (this.conductors.has(id) || sim.run?.freight || sim.state !== 'dwell' || sim.doors < 0.9 || this.game.stationAt(sim)?.st?.id !== sv.st.id) continue;
      const doors = this.doorPoints(sv, v, sim); if (!doors.length) continue; const d = doors[Math.floor(doors.length / 2)];
      const p = this.crowd.spawn({ pose: 'stand', speed: 1.2, shirt: 0x15284d, pants: 0x15284d, acc: 'bag', accCol: 0x1d1d1d, hairOn: true, h: 0.98, w: 1 });
      const a = { p, sv, pts: [], pos: { x: d.x + 0.9, y: d.y, z: d.z + d.inward * 0.5 }, state: 'conductor', sim, door: d }; a.p.yaw = sv.yaw + Math.atan2(-0.9, -d.inward * 0.5); this.conductors.set(id, a); this.agents.push(a); this.place(a); }
    const keep = [];
    for (const a of this.agents) {
      if (a.state === 'conductor') { const sim = a.sim; if (!stations.includes(a.sv) || !this.game.trainById(sim.id)) { this.crowd.remove(a.p); this.conductors.delete(sim.id); continue; }
        if (sim.doorWarnUntil != null || sim.doorTarget === 0 || sim.state !== 'dwell') { a.state = 'boarding'; a.boardSim = null; a.pts = [{ x: a.door.x, y: a.door.y, z: a.door.z }]; a.p.pose = 'walk'; a.cid = sim.id; }
        this.place(a); keep.push(a); continue; }
      if (!stations.includes(a.sv)) { this.crowd.remove(a.p); continue; }
      if (a.delay > 0) { a.delay -= dt; a.p.pose = 'stand'; this.place(a); keep.push(a); continue; }
      if (a.state === 'waiting') {
        a.p.pose = 'stand'; a.idle += dt;
        const sim = this.game.trainById(a.train);
        const here = sim && sim.state === 'dwell' && sim.assign[a.sv.st.id] && sim.assign[a.sv.st.id].id === a.trackId && this.game.stationAt(sim)?.st?.id === a.sv.st.id;
        // 9.6.2 Boarding 2.0: bij een stilstaande trein naar de dichtstbijzijnde deur lopen en opzij gaan staan (uitstappers eerst)
        if (here && sim.doors < 0.9 && !a.atDoor) { const doors = this.doorPoints(a.sv, trainViews.get(sim.id), sim); if (doors.length) { let best = doors[0], bd = 1e9; for (const d of doors) { const dd = Math.hypot(d.x - a.pos.x, d.z - a.pos.z); if (dd < bd) { bd = dd; best = d; } } const sideOff = (this.rnd() < 0.5 ? -1 : 1) * (0.9 + this.rnd() * 0.7); a.pts = [{ x: best.x + sideOff, y: best.y, z: best.z + best.inward * (0.6 + this.rnd() * 0.8) }]; a.atDoor = best; a.state = 'toDoor'; a.p.pose = 'walk'; keep.push(a); continue; } }
        if (here && sim.doors > 0.9 && sim.doorTarget > 0 && this.game.time < (sim.doorsOpenAt ?? 0) + 4 + (sim.alighting || 0) * 0.35) { keep.push(a); continue; } // uitstappers eerst
        if (sim && sim.doors > 0.9 && sim.doorTarget > 0 && sim.doorWarnUntil == null && sim.assign[a.sv.st.id] && sim.assign[a.sv.st.id].id === a.trackId && sim.state === 'dwell') { const doors = this.doorPoints(a.sv, trainViews.get(sim.id), sim); if (doors.length) { let best = doors[0], bd = 1e9; for (const d of doors) { const dd = Math.hypot(d.x - a.pos.x, d.z - a.pos.z); if (dd < bd) { bd = dd; best = d; } } a.pts = [{ x: best.x, y: best.y, z: best.z }]; a.state = 'boarding'; a.p.pose = 'walk'; a.boardSim = sim; } }
        else if (this.game.platformChanged(a.sv.st.id, a.train, a.trackId)) { const nt = this.game.platformChanged(a.sv.st.id, a.train, a.trackId); const pl = a.sv.st.platforms.find(p => p.tracks.some(t => t.id === nt)); if (pl) { a.trackId = nt; a.state = 'toPlatform'; a.p.pose = 'walk'; a.pts = this.path(a.sv, ['plat:' + a.sv.st.platforms.find(p => p.tracks.some(t => t.id === a.trackId)).id, 'wait:' + nt]); } }
        else if (a.atDoor && (!sim || sim.state !== 'dwell')) { a.atDoor = null; }
        else if (a.idle > 1500 || (!sim && a.idle > 900)) { a.state = 'leaving'; a.p.pose = 'walk'; a.pts = this.path(a.sv, ['plaza']); }
        if (a.idle > 8 && this.rnd() < dt * 0.02) a.p.yaw += (this.rnd() - 0.5) * 2;
        keep.push(a); continue;
      }
      const t = a.pts[0]; if (!t) { if (a.state === 'toPlatform' || a.state === 'toDoor') { a.state = 'waiting'; a.idle = a.state === 'toDoor' ? a.idle : 0; if (a.atDoor) { a.p.yaw = a.sv.yaw + Math.atan2(a.atDoor.x - a.pos.x, a.atDoor.z - a.pos.z); } keep.push(a); } else if (a.state === 'boarding') { if (a.boardSim) a.boardSim.passengers = (a.boardSim.passengers || 0) + 1; if (a.cid) this.conductors?.delete(a.cid); this.crowd.remove(a.p); } else this.crowd.remove(a.p); continue; }
      if (a.state === 'boarding' && a.boardSim && (a.boardSim.doorTarget === 0 || a.boardSim.doors < 0.5)) { a.state = 'waiting'; a.atDoor = null; a.idle = 0; a.pts = []; a.p.pose = 'stand'; this.place(a); keep.push(a); continue; } // 9.6.2: deuren dicht → trein gemist, blijft op het perron
      const dx = t.x - a.pos.x, dz = t.z - a.pos.z, dy = t.y - a.pos.y, d = Math.hypot(dx, dz);
      const sp = a.p.speed || 1.3; a.p.pose = 'walk';
      if (d < 0.3) { a.pos.y = t.y; a.pts.shift(); }
      else { const k = Math.min(1, sp * dt / d); a.pos.x += dx * k; a.pos.z += dz * k; a.pos.y += dy * k; a.p.yaw = Math.atan2(dx, dz) - a.sv.yaw * 0 + a.sv.yaw; }
      this.place(a); keep.push(a);
    }
    this.agents = keep;
  }
  clearStation(sv) { for (const a of this.agents) if (a.sv === sv) this.crowd.remove(a.p); this.agents = this.agents.filter(a => a.sv !== sv); }
}

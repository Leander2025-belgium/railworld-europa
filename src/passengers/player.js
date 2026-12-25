// First-person speler: lopen in stations en treinen met botsingen, trappen, deuren, zitten en liften.
// De speler leeft in de lokale coördinaten van een 'ruimte' (station of rijtuig) en beweegt dus vanzelf mee met de trein.
import { settings } from '../core/settings.js';
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { nearFloors, nearBlocks, inRects } from '../stations/walk.js';
import { floorAt as interiorFloor } from '../trains/interior.js';
import { inHole } from '../stations/vertical.js';
import { ORIGIN } from '../world/origin.js';
import { cityFloor, cityCollide, cityCamHit } from '../city/cityWalk.js';

// 8.1: centrale loopparameters (stapgrootte, straal, ooghoogte) — ook gebruikt door tools/stationcheck.mjs
export const WALK = { RAD: 0.28, RAD_CAR: 0.22, STEP: 0.5, EYE: 1.65, DROP: 0.65, ACCEL: 7, DECEL: 9 };
const RAD = WALK.RAD, STEP = WALK.STEP, EYE = WALK.EYE;
const NONE = [];
export class Player {
  constructor() { this.space = null; this.p = { x: 0, y: 0, z: 0 }; this.yaw = 0; this.pitch = 0; this.sitting = null; this.trans = null; this.bob = 0; this.eye = EYE; this.speed = 0; this.prompt = null; this.lift = null; }
  // ---- ruimtes ----
  enterStation(sv, x, y, z, yaw = 0) { this.space = { kind: 'station', sv }; Object.assign(this.p, { x, y, z }); this.yaw = yaw; this.sitting = null; }
  // 9.3: open stad (wereldcoördinaten; de stadslaag levert vloer en botsingen)
  enterCity(layer, x, y, z, yaw = 0) { this.space = { kind: 'city', layer }; Object.assign(this.p, { x, y, z }); this.yaw = yaw; this.sitting = null; }
  enterCar(view, ci, I, x, y, z, yaw = 0) { this.space = { kind: 'car', view, ci, I, car: view.cars[ci] }; Object.assign(this.p, { x, y, z }); this.yaw = yaw; this.sitting = null; }
  floors() { const s = this.space; return s.kind === 'station' ? s.sv.floors : s.kind === 'city' ? [] : s.I.floors; }
  blocks() { const s = this.space; if (s.kind === 'city') return NONE; return s.kind === 'station' ? nearBlocks(s.sv, this.p.x, this.p.z) : s.I.col; } // 8.1: ruimtelijke index
  floorAt(x, z, y) { if (this.space.kind === 'city') return cityFloor(this.space.layer, x, z); if (this.space.kind === 'car') return interiorFloor(this.space.I, x, z, y); let best = null; const H = this.space.sv.holes; for (const f of nearFloors(this.space.sv, x, z)) { if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue; if (f.cuts && inRects(f.cuts, x, z)) continue; /* 8.1: trapgat */ if (H && H.length && inHole(H, x, z, f)) continue; /* 8.0: liftschacht / vide */ let fy = f.y; if (f.ramp) { const r = f.ramp, t = clamp(((r.axis === 'x' ? x : z) - r.a) / (r.b - r.a), 0, 1); fy = r.ya + (r.yb - r.ya) * t; } if (fy <= y + STEP && (best === null || fy > best)) best = fy; } return best; }
  // wereldpositie van het oog
  eyeWorld(out = new THREE.Vector3()) {
    const s = this.space; let eye = this.sitting ? 1.15 : this.eye; if (s.kind === 'car' && s.I.decks) { let top = null; for (const d of s.I.decks) if (Math.abs(d.y - this.p.y) < 0.15 && d.top != null) top = d.top; if (top != null) eye = Math.min(eye, top - this.p.y - 0.14); } /* 8.1: oog onder het plafond (bovendek dubbeldeks) */ const ey = this.p.y + eye + this.bob;
    if (s.kind === 'station') { const w = s.sv.toWorld(this.p.x, ey, this.p.z); return out.set(w.x - ORIGIN.x, w.y, w.z - ORIGIN.z); }
    if (s.kind === 'city') return out.set(this.p.x - ORIGIN.x, ey, this.p.z - ORIGIN.z);
    s.car.body.updateWorldMatrix(true, false); return out.set(this.p.x, ey, this.p.z).applyMatrix4(s.car.body.matrixWorld);
  }
  // 9.0: lokaal punt (ruimte van station/rijtuig) → wereld (zelfde transformatie als eyeWorld)
  localToWorld(x, y, z, out = new THREE.Vector3()) { const s = this.space; if (s.kind === 'station') { const w = s.sv.toWorld(x, y, z); return out.set(w.x - ORIGIN.x, w.y, w.z - ORIGIN.z); } if (s.kind === 'city') return out.set(x - ORIGIN.x, y, z - ORIGIN.z);
    s.car.body.updateWorldMatrix(true, false); return out.set(x, y, z).applyMatrix4(s.car.body.matrixWorld); }
  // 9.0: derdepersoonscamera: achter en iets boven de speler, ingekort tegen muren/obstakels van de huidige ruimte (geen camera door wanden)
  thirdPerson(dist = 2.8, out = new THREE.Vector3()) { const s = this.space, blocks = s.kind === 'station' ? s.sv.blocks : s.kind === 'city' ? NONE : (s.I.col || []); const hy = this.p.y + Math.min(this.eye, 1.6) + 0.25;
    const bx = -Math.cos(this.yaw), bz = -Math.sin(this.yaw), hit = s.kind === 'city' ? (x, y, z) => cityCamHit(s.layer, x, z) : (x, y, z) => blocks.some(b => !b.open && x > b.x0 - 0.12 && x < b.x1 + 0.12 && z > b.z0 - 0.12 && z < b.z1 + 0.12 && y > b.y0 && y < b.y1);
    let d = 0.3; for (; d < dist; d += 0.1) { const y = hy + d * 0.12 - Math.sin(this.pitch) * d * 0.5; if (hit(this.p.x + bx * d, y, this.p.z + bz * d)) { d -= 0.25; break; } }
    d = Math.max(0.35, Math.min(dist, d)); if (s.kind === 'car') d = Math.min(d, (s.I.hw || 1.4) * 2); this.tpDist = d;
    return this.localToWorld(this.p.x + bx * d, hy + d * 0.12 - Math.sin(this.pitch) * d * 0.5, this.p.z + bz * d, out); }
  lookDirWorld(out = new THREE.Vector3()) {
    const d = new THREE.Vector3(Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.sin(this.yaw) * Math.cos(this.pitch));
    const s = this.space;
    if (s.kind === 'station') { const c = Math.cos(s.sv.yaw), sn = Math.sin(s.sv.yaw); return out.set(d.x * c + d.z * sn, d.y, -d.x * sn + d.z * c); }
    if (s.kind === 'city') return out.copy(d);
    const q = new THREE.Quaternion(); s.car.body.getWorldQuaternion(q); return out.copy(d).applyQuaternion(q);
  }
  // ---- beweging ----
  update(dt, input, ctx) {
    if (!this.space) return;
    if (this.trans) { this.trans.t += dt / this.trans.dur; const k = Math.min(1, this.trans.t); const e = k * k * (3 - 2 * k); this.p.x = this.trans.a.x + (this.trans.b.x - this.trans.a.x) * e; this.p.y = this.trans.a.y + (this.trans.b.y - this.trans.a.y) * e; this.p.z = this.trans.a.z + (this.trans.b.z - this.trans.a.z) * e; if (k >= 1) { const f = this.trans.done; this.trans = null; f && f(); } return; }
    if (this.sitting) { this.bob = 0; return; }
    let fw = input.fw, st = input.st; const run = input.run ? (settings.runMul ?? 2.3) : 1;
    const sp = (settings.walkSpeed ?? 1.45) * run; const mx = (Math.cos(this.yaw) * fw - Math.sin(this.yaw) * st), mz = (Math.sin(this.yaw) * fw + Math.cos(this.yaw) * st);
    const len = Math.hypot(mx, mz);
    // 8.1: vloeiend optrekken en natuurlijk uitlopen (snelheidsvector i.p.v. direct aan/uit)
    const v = this.vel || (this.vel = { x: 0, z: 0 }); const tx = len > 0 ? mx / Math.max(1, len) * sp : 0, tz = len > 0 ? mz / Math.max(1, len) * sp : 0;
    const k = Math.min(1, dt * (len > 0 ? WALK.ACCEL : WALK.DECEL)); v.x += (tx - v.x) * k; v.z += (tz - v.z) * k; if (len === 0 && Math.hypot(v.x, v.z) < 0.05) v.x = v.z = 0;
    const vs = Math.hypot(v.x, v.z); this.speed = vs;
    if (vs > 0) {
      if (!this.tryMove(v.x * dt, v.z * dt, ctx)) { v.x *= 0.3; v.z *= 0.3; }
      this.bob = Math.sin(performance.now() * 0.011 * run) * 0.025 * (settings.walkBob ?? 0) * Math.min(1, vs / 1.45); // 7.0: loopbeweging instelbaar, standaard uit
    } else this.bob *= 0.8;
    // vloer
    const fy = this.floorAt(this.p.x, this.p.z, this.p.y); if (fy !== null) this.p.y += (fy - this.p.y) * Math.min(1, dt * 14);
    // 8.1: laatst geldige positie (voor 'Speler herstellen')
    this.markValid(dt, fy);
    // portalen
    if (ctx && ctx.portals) ctx.portals(this, input);
  }
  markValid(dt, fy) { this.validT = (this.validT || 0) + dt; if (fy === null || Math.abs(fy - this.p.y) > 0.08 || this.validT < 0.5) return; this.validT = 0; const s = this.space; this.lastValid = { kind: s.kind, ref: s.kind === 'station' ? s.sv : s.kind === 'city' ? s.layer : s.car, p: { ...this.p }, yaw: this.yaw }; }
  // 8.1: noodknop — terug naar de laatst geldige plek in dezelfde ruimte; anders false (spel kiest dan het stationsplein)
  recover() { this.trans = null; if (this.vel) this.vel.x = this.vel.z = 0; const s = this.space, L = this.lastValid; if (this.sitting) { this.stand(); return true; }
    if (s && L && L.kind === s.kind && L.ref === (s.kind === 'station' ? s.sv : s.kind === 'city' ? s.layer : s.car) && this.floorAt(L.p.x, L.p.z, L.p.y) !== null) { Object.assign(this.p, L.p); return true; }
    return false; }
  tryMove(dx, dz, ctx) {
    const nx = this.p.x + dx, nz = this.p.z + dz;
    let x = nx, z = nz;
    const y0 = this.p.y + 0.3, y1 = this.p.y + 1.7; const RAD = this.space.kind === 'car' ? WALK.RAD_CAR : WALK.RAD; // 8.1: in de trein schouders iets in (smalle gangpaden)
    for (let it = 0; it < 3; it++) for (const b of this.blocks()) {
      if (b.y1 < y0 || b.y0 > y1) continue; if (b.open) continue; if (b.skip && b.skip(this.p)) continue; if (ctx && ctx.ignore && ctx.ignore(b)) continue;
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1); const ddx = x - cx, ddz = z - cz; const d2 = ddx * ddx + ddz * ddz;
      if (d2 < RAD * RAD) { if (d2 > 1e-8) { const d = Math.sqrt(d2); x = cx + ddx / d * RAD; z = cz + ddz / d * RAD; } else { // binnenin: duw naar dichtstbijzijnde rand
        const opts = [[b.x0 - RAD, z, x - b.x0], [b.x1 + RAD, z, b.x1 - x], [x, b.z0 - RAD, z - b.z0], [x, b.z1 + RAD, b.z1 - z]].sort((a, c) => a[2] - c[2])[0]; x = opts[0]; z = opts[1]; } }
    }
    if (this.space.kind === 'city') { [x, z] = cityCollide(this.space.layer, x, z, RAD); if (ctx && ctx.cityExtra) [x, z] = ctx.cityExtra(this, x, z, RAD); }
    const fy = this.floorAt(x, z, this.p.y);
    if ((fy === null || fy < this.p.y - WALK.DROP) && ctx && ctx.leave && ctx.leave(this, x, z)) return true; // 9.3: rand van station → stad (of omgekeerd), zonder teleport
    if (fy === null || fy < this.p.y - WALK.DROP) return false; // geen vloer: niet verder (geen val van perron)
    this.p.x = x; this.p.z = z; return true;
  }
  transition(b, dur, done) { this.trans = { a: { ...this.p }, b, dur, t: 0, done }; }
  // dichtstbijzijnde interactie
  nearest(list, maxD = 1.7) { let best = null, bd = maxD; for (const it of list) { const d = Math.hypot(it.x - this.p.x, it.z - this.p.z); if (Math.abs((it.y ?? this.p.y) - this.p.y) > 1.5) continue; if (d < bd) { bd = d; best = it; } } return best; }
  sit(seat) { this.sitting = seat; this.prevPos = { ...this.p }; this.p.x = seat.x; this.p.z = seat.z; this.p.y = seat.y; this.yaw = seat.yaw ?? (seat.face > 0 ? 0 : Math.PI); this.pitch = -0.05; }
  stand() { if (!this.sitting) return; const s = this.sitting; this.sitting = null; if (s.stand) { this.p.x = s.stand.x; this.p.z = s.stand.z; this.p.y = s.y; return; } this.p.x = s.x + s.face * 0.55; this.p.z = Math.sign(s.z) * 0.1; this.p.y = s.y; } // 10.0: stationszitplaatsen geven een eigen opstaplek
  snapshot() { const s = this.space; return s ? { kind: s.kind, st: s.sv?.st.id, train: s.view?.sim.id, ci: s.ci, p: { ...this.p }, yaw: this.yaw, sitting: !!this.sitting } : null; }
}

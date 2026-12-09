// First-person speler: lopen in stations en treinen met botsingen, trappen, deuren, zitten en liften.
// De speler leeft in de lokale coördinaten van een 'ruimte' (station of rijtuig) en beweegt dus vanzelf mee met de trein.
import { settings } from '../core/settings.js';
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { nearFloors, nearBlocks, inRects } from '../stations/walk.js';
import { floorAt as interiorFloor } from '../trains/interior.js';
import { inHole } from '../stations/vertical.js';
import { ORIGIN } from '../world/origin.js';

const RAD = 0.28, STEP = 0.5, EYE = 1.65;
export class Player {
  constructor() { this.space = null; this.p = { x: 0, y: 0, z: 0 }; this.yaw = 0; this.pitch = 0; this.sitting = null; this.trans = null; this.bob = 0; this.eye = EYE; this.speed = 0; this.prompt = null; this.lift = null; }
  // ---- ruimtes ----
  enterStation(sv, x, y, z, yaw = 0) { this.space = { kind: 'station', sv }; Object.assign(this.p, { x, y, z }); this.yaw = yaw; this.sitting = null; }
  enterCar(view, ci, I, x, y, z, yaw = 0) { this.space = { kind: 'car', view, ci, I, car: view.cars[ci] }; Object.assign(this.p, { x, y, z }); this.yaw = yaw; this.sitting = null; }
  floors() { const s = this.space; return s.kind === 'station' ? s.sv.floors : s.I.floors; }
  blocks() { const s = this.space; return s.kind === 'station' ? nearBlocks(s.sv, this.p.x, this.p.z) : s.I.col; } // 8.1: ruimtelijke index
  floorAt(x, z, y) { if (this.space.kind === 'car') return interiorFloor(this.space.I, x, z, y); let best = null; const H = this.space.sv.holes; for (const f of nearFloors(this.space.sv, x, z)) { if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue; if (f.cuts && inRects(f.cuts, x, z)) continue; /* 8.1: trapgat */ if (H && H.length && inHole(H, x, z, f)) continue; /* 8.0: liftschacht / vide */ let fy = f.y; if (f.ramp) { const r = f.ramp, t = clamp(((r.axis === 'x' ? x : z) - r.a) / (r.b - r.a), 0, 1); fy = r.ya + (r.yb - r.ya) * t; } if (fy <= y + STEP && (best === null || fy > best)) best = fy; } return best; }
  // wereldpositie van het oog
  eyeWorld(out = new THREE.Vector3()) {
    const s = this.space; const ey = this.p.y + (this.sitting ? 1.15 : this.eye) + this.bob;
    if (s.kind === 'station') { const w = s.sv.toWorld(this.p.x, ey, this.p.z); return out.set(w.x - ORIGIN.x, w.y, w.z - ORIGIN.z); }
    s.car.body.updateWorldMatrix(true, false); return out.set(this.p.x, ey, this.p.z).applyMatrix4(s.car.body.matrixWorld);
  }
  lookDirWorld(out = new THREE.Vector3()) {
    const d = new THREE.Vector3(Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.sin(this.yaw) * Math.cos(this.pitch));
    const s = this.space;
    if (s.kind === 'station') { const c = Math.cos(s.sv.yaw), sn = Math.sin(s.sv.yaw); return out.set(d.x * c + d.z * sn, d.y, -d.x * sn + d.z * c); }
    const q = new THREE.Quaternion(); s.car.body.getWorldQuaternion(q); return out.copy(d).applyQuaternion(q);
  }
  // ---- beweging ----
  update(dt, input, ctx) {
    if (!this.space) return;
    if (this.trans) { this.trans.t += dt / this.trans.dur; const k = Math.min(1, this.trans.t); const e = k * k * (3 - 2 * k); this.p.x = this.trans.a.x + (this.trans.b.x - this.trans.a.x) * e; this.p.y = this.trans.a.y + (this.trans.b.y - this.trans.a.y) * e; this.p.z = this.trans.a.z + (this.trans.b.z - this.trans.a.z) * e; if (k >= 1) { const f = this.trans.done; this.trans = null; f && f(); } return; }
    if (this.sitting) { this.bob = 0; return; }
    let fw = input.fw, st = input.st; const run = input.run ? 2.3 : 1;
    const sp = 1.45 * run; const mx = (Math.cos(this.yaw) * fw - Math.sin(this.yaw) * st), mz = (Math.sin(this.yaw) * fw + Math.cos(this.yaw) * st);
    const len = Math.hypot(mx, mz); this.speed = len > 0 ? sp : 0;
    if (len > 0) {
      const dx = mx / len * sp * dt, dz = mz / len * sp * dt;
      this.tryMove(dx, dz, ctx);
      this.bob = Math.sin(performance.now() * 0.011 * run) * 0.025 * (settings.walkBob ?? 0); // 7.0: loopbeweging instelbaar, standaard uit
    } else this.bob *= 0.8;
    // vloer
    const fy = this.floorAt(this.p.x, this.p.z, this.p.y); if (fy !== null) this.p.y += (fy - this.p.y) * Math.min(1, dt * 14);
    // portalen
    if (ctx && ctx.portals) ctx.portals(this, input);
  }
  tryMove(dx, dz, ctx) {
    const nx = this.p.x + dx, nz = this.p.z + dz;
    let x = nx, z = nz;
    const y0 = this.p.y + 0.3, y1 = this.p.y + 1.7;
    for (let it = 0; it < 3; it++) for (const b of this.blocks()) {
      if (b.y1 < y0 || b.y0 > y1) continue; if (b.open) continue; if (ctx && ctx.ignore && ctx.ignore(b)) continue;
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1); const ddx = x - cx, ddz = z - cz; const d2 = ddx * ddx + ddz * ddz;
      if (d2 < RAD * RAD) { if (d2 > 1e-8) { const d = Math.sqrt(d2); x = cx + ddx / d * RAD; z = cz + ddz / d * RAD; } else { // binnenin: duw naar dichtstbijzijnde rand
        const opts = [[b.x0 - RAD, z, x - b.x0], [b.x1 + RAD, z, b.x1 - x], [x, b.z0 - RAD, z - b.z0], [x, b.z1 + RAD, b.z1 - z]].sort((a, c) => a[2] - c[2])[0]; x = opts[0]; z = opts[1]; } }
    }
    const fy = this.floorAt(x, z, this.p.y);
    if (fy === null || fy < this.p.y - 0.65) return false; // geen vloer: niet verder (geen val van perron)
    this.p.x = x; this.p.z = z; return true;
  }
  transition(b, dur, done) { this.trans = { a: { ...this.p }, b, dur, t: 0, done }; }
  // dichtstbijzijnde interactie
  nearest(list, maxD = 1.7) { let best = null, bd = maxD; for (const it of list) { const d = Math.hypot(it.x - this.p.x, it.z - this.p.z); if (Math.abs((it.y ?? this.p.y) - this.p.y) > 1.5) continue; if (d < bd) { bd = d; best = it; } } return best; }
  sit(seat) { this.sitting = seat; this.prevPos = { ...this.p }; this.p.x = seat.x; this.p.z = seat.z; this.p.y = seat.y; this.yaw = seat.face > 0 ? 0 : Math.PI; this.pitch = -0.05; }
  stand() { if (!this.sitting) return; const s = this.sitting; this.sitting = null; this.p.x = s.x + s.face * 0.55; this.p.z = Math.sign(s.z) * 0.1; this.p.y = s.y; }
  snapshot() { const s = this.space; return s ? { kind: s.kind, st: s.sv?.st.id, train: s.view?.sim.id, ci: s.ci, p: { ...this.p }, yaw: this.yaw, sitting: !!this.sitting } : null; }
}

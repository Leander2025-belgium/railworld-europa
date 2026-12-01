// Duitse treinbeïnvloeding (vereenvoudigd maar functioneel): PZB 90 (Zugart O), LZB en SIFA.
import { clamp } from '../core/util.js';

// ---------------- PZB 90 ----------------
export class PZB {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { m1000: null, m500: null, ackDeadline: 0, emergency: false, reason: '', restrictive: false, slowT: 0, befehlHeld: false, lampTime: 0 }); }
  // magneet gepasseerd (active = beperkend)
  magnet(hz, active, st) {
    if (!active) return;
    if (hz === 1000) { this.m1000 = { t: 0, dist: 0 }; this.ackDeadline = 4; this.waitAck = true; }
    else if (hz === 500) { this.m500 = { dist: 0 }; }
    else if (hz === 2000) { if (!(this.befehlHeld && Math.abs(st.v) * 3.6 <= 40)) this.trip('2000 Hz: Halt zeigendes Signal überfahren'); }
  }
  wachsam() { if (this.waitAck) { this.waitAck = false; return true; } return false; }
  frei(v) {
    if (this.emergency && Math.abs(v) < 0.1) { this.emergency = false; this.reason = ''; return 'reset'; }
    if (this.m1000 && this.m1000.dist > 700 && !this.m500) { this.m1000 = null; this.restrictive = false; return 'frei'; }
    if (this.m500 && this.m500.dist > 153) { this.m500 = null; return 'frei'; }
    return null;
  }
  trip(reason) { if (!this.emergency) { this.emergency = true; this.reason = reason; } }
  limit() { // bewaakte snelheid in km/h (Infinity = geen)
    let l = Infinity;
    if (this.m1000) l = this.restrictive ? 45 : Math.max(85, 165 - 80 * clamp(this.m1000.t / 23, 0, 1));
    if (this.m500) { const k = clamp(this.m500.dist / 153, 0, 1); l = Math.min(l, this.restrictive ? 25 : 65 - 20 * k); }
    return l;
  }
  step(dt, st, auto) {
    const v = Math.abs(st.v), dd = v * dt;
    if (this.waitAck) { if (auto) this.waitAck = false; else { this.ackDeadline -= dt; if (this.ackDeadline <= 0) { this.waitAck = false; this.trip('Wachsamkeitstaste nicht betätigt'); } } }
    if (this.m1000) { this.m1000.t += dt; this.m1000.dist += dd; if (v < 10 / 3.6) { this.slowT += dt; if (this.slowT > 15) this.restrictive = true; } else this.slowT = 0; if (this.m1000.dist > 1250 && !this.m500) { this.m1000 = null; this.restrictive = false; } }
    if (this.m500) { this.m500.dist += dd; if (this.m500.dist > 250) this.m500 = null; }
    const lim = this.limit();
    if (v * 3.6 > lim + 1) this.trip(`Geschwindigkeitsüberschreitung (${Math.round(v * 3.6)} > ${Math.round(lim)} km/h)`);
    this.lampTime += dt;
  }
  lamps() { const blink = Math.floor(this.lampTime * 2) % 2 === 0; return { l85: this.m1000 ? (this.restrictive ? blink : blink) : true, l70: this.restrictive && !blink, l55: false, h1000: !!this.m1000, h500: !!this.m500, befehl: this.befehlHeld, emergency: this.emergency }; }
}

// ---------------- LZB ----------------
// Berekent toegestane snelheid uit doelen (seinen op stop, snelheidsdalingen) met remcurve.
export class LZB {
  constructor() { this.on = true; this.active = false; this.target = null; this.vPerm = 0; this.emergency = false; this.service = false; this.end = false; }
  update(st, targets, inArea, equipped) {
    this.end = this.active && !inArea; this.active = equipped && this.on && inArea;
    if (!this.active) { this.service = false; return; }
    const b = 0.5; let best = null, vp = Infinity;
    for (const t of targets) { const vmax = Math.sqrt(Math.max(0, (t.v / 3.6) ** 2 + 2 * b * Math.max(0, t.dist - 30))) * 3.6; if (vmax < vp) { vp = vmax; best = t; } }
    this.vPerm = vp === Infinity ? 200 : vp;
    this.target = best;
    const v = Math.abs(st.v) * 3.6;
    this.service = v > this.vPerm + 5; if (v > this.vPerm + 12) this.emergency = true;
  }
  reset() { this.emergency = false; }
}

// ---------------- SIFA ----------------
export class SIFA {
  constructor() { this.t = 0; this.state = 'ok'; this.enabled = true; }
  activity() { this.t = 0; if (this.state !== 'brake') this.state = 'ok'; }
  ack() { this.t = 0; if (this.state !== 'brake') this.state = 'ok'; }
  step(dt, v) {
    if (!this.enabled || Math.abs(v) < 1) { this.t = 0; if (this.state !== 'brake') this.state = 'ok'; return; }
    this.t += dt;
    if (this.t > 35) this.state = 'brake'; else if (this.t > 32.5) this.state = 'buzzer'; else if (this.t > 30) this.state = 'light';
  }
  release(v) { if (this.state === 'brake' && Math.abs(v) < 0.1) { this.state = 'ok'; this.t = 0; } }
}

// Interactieve stuurcabine: klikbare/sleepbare bediening + werkende instrumenten (canvas-texturen).
import * as THREE from 'three';
import { clamp } from '../core/util.js';

const mats = {};
const M = (k, o) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial(o));
function screen(w, h, pw, ph) { const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); return { m, cv, ctx: cv.getContext('2d'), t }; }

export class Cab {
  constructor(T, spec) {
    this.T = T; this.spec = spec; this.type = spec.traction === 'steam' ? 'steam' : (T.cab || 'loco');
    const g = new THREE.Group(); this.group = g; this.controls = []; this.byId = {};
    const W = T.W, by = T.by;
    // oogpunt en bureaupositie
    const ice = this.type === 'ice'; const front = T.def.noseF ? T.xf + (ice ? Math.min(1.8, T.noseLen * 0.25) : 0.4) : (T.cabX ?? T.L / 2 - 1.0);
    this.eye = new THREE.Vector3(this.type === 'steam' ? -4.7 : front - (ice ? 0.2 : 1.4), this.type === 'steam' ? 3.55 : by + 2.1, this.type === 'steam' ? 0.95 : (ice ? 0 : -0.42));
    this.seatH = 0;
    const ex = this.eye.x, ey = this.eye.y, ez = this.eye.z;
    const dark = M('cabdark', { color: 0x2a2e34, roughness: 0.75, metalness: 0.2 }), panel = M('cabpanel', { color: 0x3a4048, roughness: 0.6, metalness: 0.3 }), wall = M('cabwall', { color: 0xbfc3c4, roughness: 0.85 }), floor = M('cabfloor', { color: 0x2b2f33, roughness: 0.9 });
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); g.add(me); return me; };
    if (this.type !== 'steam') {
      // romp van de cabine
      add(new THREE.BoxGeometry(2.6, 0.05, W - 0.3), floor, ex + 0.3, ey - 1.55, 0);
      add(new THREE.BoxGeometry(0.06, 2.2, W - 0.3), wall, ex - 1.0, ey - 0.45, 0);
      add(new THREE.BoxGeometry(2.4, 0.05, W - 0.3), wall, ex + 0.2, ey + 0.72, 0);
      for (const s of [1, -1]) { add(new THREE.BoxGeometry(2.2, 0.9, 0.05), wall, ex + 0.1, ey - 1.1, s * (W / 2 - 0.15)); add(new THREE.BoxGeometry(2.2, 0.35, 0.05), wall, ex + 0.1, ey + 0.55, s * (W / 2 - 0.15)); add(new THREE.BoxGeometry(0.12, 1.3, 0.12), dark, ex + 1.12, ey - 0.05, s * (W / 2 - 0.3)); }
      // bureau (schuin paneel)
      const desk = add(new THREE.BoxGeometry(0.9, 0.06, W - 0.5), panel, ex + 0.62, ey - 0.62, 0, 0, 0, -0.42);
      add(new THREE.BoxGeometry(0.4, 0.55, W - 0.5), dark, ex + 0.95, ey - 0.95, 0);
      add(new THREE.BoxGeometry(0.06, 0.25, W - 0.5), dark, ex + 1.08, ey - 0.38, 0);
      // stoel
      const seat = new THREE.Group(); seat.position.set(ex - 0.45, ey - 1.55, ez); g.add(seat); this.seat = seat;
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.55), M('seatc', { color: 0x1d2a3a, roughness: 0.9 })); s1.position.set(0, 0.55, 0); seat.add(s1);
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.55), M('seatc', { color: 0x1d2a3a })); s2.position.set(-0.28, 0.95, 0); seat.add(s2);
      // zonneklep
      this.visor = add(new THREE.BoxGeometry(0.02, 0.35, 0.8), M('visor', { color: 0x222222, transparent: true, opacity: 0.85 }), ex + 0.95, ey + 0.55, ez); this.visor.userData.down = 0;
      this.addCtl('visor', this.visor, 'button');
      // instrumenten
      this.speedo = screen(0.22, 0.22, 512, 512); this.speedo.m.position.set(ex + 0.55, ey - 0.5, ez - 0.0); this.orient(this.speedo.m); g.add(this.speedo.m);
      this.brakeG = screen(0.13, 0.13, 256, 256); this.brakeG.m.position.set(ex + 0.55, ey - 0.52, ez + 0.3); this.orient(this.brakeG.m); g.add(this.brakeG.m);
      this.mfd1 = screen(0.27, 0.2, 640, 470); this.mfd1.m.position.set(ex + 0.55, ey - 0.52, ez - 0.38); this.orient(this.mfd1.m); g.add(this.mfd1.m);
      this.mfd2 = screen(0.24, 0.18, 600, 440); this.mfd2.m.position.set(ex + 0.55, ey - 0.5, ez + 0.6); this.orient(this.mfd2.m); g.add(this.mfd2.m);
      this.lamps = screen(0.62, 0.07, 1240, 140); this.lamps.m.position.set(ex + 0.77, ey - 0.42, ez + 0.05); this.orient(this.lamps.m); g.add(this.lamps.m);
      // bediening
      const lever = (id, x, z, col) => { const pivot = new THREE.Group(); pivot.position.set(x, ey - 0.67, z); g.add(pivot); const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), M('lever', { color: 0x777c82, metalness: 0.8, roughness: 0.3 })); rod.position.y = 0.11; pivot.add(rod); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), M('knob' + col, { color: col, roughness: 0.4 })); knob.position.y = 0.23; pivot.add(knob); this.addCtl(id, knob, 'lever', { pivot }); this.addCtl(id, rod, 'lever', { pivot }); return pivot; };
      const button = (id, x, z, col, r = 0.022, lit = false) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 14), new THREE.MeshStandardMaterial({ color: col, emissive: lit ? col : 0x000000, emissiveIntensity: 0.2, roughness: 0.4 })); b.position.set(x, ey - 0.6 + (x - (ex + 0.62)) * -0.45, z); b.rotation.z = -0.42 + Math.PI / 2 * 0; b.rotation.x = 0; b.rotateZ(Math.PI / 2 - 0.42 - Math.PI / 2); g.add(b); this.addCtl(id, b, 'button'); return b; };
      const lx = ex + 0.42;
      if (this.type === 'loco') { this.tracLever = lever('traction', lx, ez + 0.25, 0x222222); this.brakeLever = lever('brake', lx, ez - 0.3, 0xc8102e); this.edLever = lever('edbrake', lx + 0.12, ez - 0.45, 0xf0c400); }
      else this.masterLever = lever('master', lx, ez + (ice ? 0.0 : 0.25), 0x222222);
      if (this.type !== 'loco') this.brakeLever = lever('brake', lx + 0.02, ez - 0.32, 0xc8102e);
      this.revKnob = button('reverser', lx + 0.18, ez + 0.42, 0x666666, 0.035);
      this.btn = {
        mainSwitch: button('mainSwitch', lx + 0.3, ez + 0.55, 0x20a040, 0.022, true), panto: button('panto', lx + 0.3, ez + 0.65, 0x3a6fb5, 0.022, true),
        lights: button('lights', lx + 0.3, ez + 0.75, 0xe0e0e0, 0.02, true), wipers: button('wipers', lx + 0.3, ez + 0.85, 0x9aa0a6, 0.02),
        doorL: button('doorL', lx + 0.25, ez - 0.75, 0x20c050, 0.025, true), doorR: button('doorR', lx + 0.25, ez + 0.95, 0x20c050, 0.025, true), doorClose: button('doorClose', lx + 0.32, ez - 0.75, 0xc0c0c0, 0.025),
        horn: button('horn', lx + 0.1, ez + 0.15, 0xf0c400, 0.03), sifa: button('sifa', lx + 0.02, ez + 0.45, 0x222222, 0.04),
        pzbW: button('pzbWachsam', lx + 0.18, ez - 0.55, 0x1f5fc8, 0.022, true), pzbF: button('pzbFrei', lx + 0.24, ez - 0.55, 0x1f5fc8, 0.022, true), pzbB: button('pzbBefehl', lx + 0.3, ez - 0.55, 0xeeeeee, 0.022, true),
        emg: button('emergency', lx + 0.25, ez - 0.95, 0xd0101a, 0.045), afb: button('afb', lx + 0.1, ez + 0.6, 0x20a0d0, 0.02, true), afbUp: button('afbUp', lx + 0.1, ez + 0.68, 0x888888, 0.016), afbDn: button('afbDown', lx + 0.1, ez + 0.52, 0x888888, 0.016),
        cabLight: button('cabLight', lx - 0.1, ez + 0.85, 0xfff0c0, 0.016), seatUp: button('seatUp', ex - 0.3, ez + 0.42, 0x555555, 0.015), seatDn: button('seatDown', ex - 0.3, ez + 0.36, 0x555555, 0.015)
      };
      this.btn.emg.scale.y = 2.0;
      // ruitenwissers + regenruit
      this.rain = screen(1.6, 0.9, 512, 288); this.rain.m.material = new THREE.MeshBasicMaterial({ map: this.rain.t, transparent: true, depthWrite: false, toneMapped: false }); this.rain.m.position.set(ex + 1.18, ey + 0.05, 0); this.rain.m.rotation.y = -Math.PI / 2; this.rain.m.rotateX(-0.0); g.add(this.rain.m);
      this.wiperArm = new THREE.Group(); this.wiperArm.position.set(ex + 1.16, ey - 0.42, ez - 0.0); g.add(this.wiperArm); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.85, 0.03), M('wiper', { color: 0x111111 })); arm.position.y = 0.42; this.wiperArm.add(arm);
      this.drops = []; this.wipeAng = 0; this.wipeDir = 1;
      this.light = new THREE.PointLight(0xfff0d8, 0, 3.5, 2); this.light.position.set(ex, ey + 0.6, 0); g.add(this.light);
    } else this.buildSteam(add, dark, panel);
    this.hover = null;
  }
  orient(m) { m.position.x += 0.22; m.position.y -= 0.1; m.lookAt(this.eye.x, this.eye.y, this.eye.z + (m.position.z - this.eye.z) * 0.3); }
  addCtl(id, mesh, type, extra = {}) { mesh.userData.ctl = { id, type, ...extra }; this.controls.push(mesh); }
  buildSteam(add, dark, panel) {
    const ex = this.eye.x, ey = this.eye.y, ez = this.eye.z;
    add(new THREE.BoxGeometry(0.1, 1.6, 2.6), M('backhead', { color: 0x151515, roughness: 0.5, metalness: 0.5 }), -3.45, ey - 0.4, 0);
    const fire = add(new THREE.BoxGeometry(0.05, 0.4, 0.55), M('fire', { color: 0x401000, emissive: 0xff5a10, emissiveIntensity: 1.5 }), -3.5, ey - 0.9, 0); this.fireDoor = fire; this.addCtl('firing', fire, 'button');
    this.pressG = screen(0.24, 0.24, 256, 256); this.pressG.m.position.set(-3.52, ey + 0.05, 0.15); this.pressG.m.rotation.y = -Math.PI / 2; this.eyeFix(this.pressG.m);
    this.speedo = screen(0.2, 0.2, 256, 256); this.speedo.m.position.set(-3.52, ey + 0.05, 0.6); this.speedo.m.rotation.y = -Math.PI / 2;
    this.glass = screen(0.08, 0.3, 64, 256); this.glass.m.position.set(-3.52, ey - 0.25, -0.15); this.glass.m.rotation.y = -Math.PI / 2;
    this.mfd1 = screen(0.36, 0.26, 640, 470); this.mfd1.m.position.set(-3.52, ey - 0.3, -0.75); this.mfd1.m.rotation.y = -Math.PI / 2;
    for (const s of [this.pressG, this.speedo, this.glass, this.mfd1]) { this.group.add(s.m); s.m.position.x = -3.38; s.m.rotation.y = Math.PI / 2 * -1; }
    const pivot = new THREE.Group(); pivot.position.set(-3.6, ey - 0.15, 0.5); this.group.add(pivot); const reg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), M('lever', { color: 0x777c82, metalness: 0.8, roughness: 0.3 })); reg.position.y = -0.2; pivot.add(reg); this.addCtl('regulator', reg, 'lever', { pivot }); this.regLever = pivot;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 8, 24), M('wheelc', { color: 0xa8151a, metalness: 0.4 })); wheel.position.set(-3.8, ey - 0.6, 0.85); wheel.rotation.y = Math.PI / 2; this.group.add(wheel); this.addCtl('cutoff', wheel, 'lever', { pivot: wheel, wheel: true }); this.cutWheel = wheel;
    const bp = new THREE.Group(); bp.position.set(-3.75, ey - 0.35, 1.15); this.group.add(bp); const bh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), M('brakeH', { color: 0xc8102e })); bh.position.y = 0.1; bp.add(bh); this.addCtl('brake', bh, 'lever', { pivot: bp }); this.brakeLever = bp;
    for (const [id, z, col] of [['injector', -0.5, 0x8a7a3a], ['blower', -0.65, 0x8a7a3a], ['autoFireman', -0.95, 0x20a040], ['horn', 0.9, 0xf0c400], ['emergency', 1.3, 0xd0101a], ['sifa', 1.05, 0x222222], ['pzbWachsam', 1.4, 0x1f5fc8], ['pzbFrei', 1.5, 0x1f5fc8]]) { const b = add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.2 }), -3.4, ey + 0.35 - (Math.abs(z) > 1 ? 0.25 : 0), z, 0, 0, Math.PI / 2); this.addCtl(id, b, 'button'); }
    this.btn = {}; this.light = new THREE.PointLight(0xffaa60, 0.6, 4, 2); this.light.position.set(-4.5, ey + 0.5, 0); this.group.add(this.light);
  }
  eyeFix() { }
  // --- weergave bijwerken ---
  update(dt, D, info, weather) {
    const ph = info.phys; const v = Math.abs(ph.v) * 3.6;
    if (this.masterLever) this.masterLever.rotation.z = -(D.master) * 0.6;
    if (this.tracLever) this.tracLever.rotation.z = -D.traction * 0.7;
    if (this.brakeLever) this.brakeLever.rotation.z = D.brake * 0.7 + (D.emergencyLever ? 0.3 : 0);
    if (this.edLever) this.edLever.rotation.z = D.ed * 0.6;
    if (this.regLever) this.regLever.rotation.z = -D.traction * 1.0;
    if (this.cutWheel) this.cutWheel.rotation.x = (D.cutoff || 0) * 6;
    if (this.revKnob) this.revKnob.rotation.y = D.reverser * 0.8;
    const lit = (b, on) => { if (b) b.material.emissiveIntensity = on ? 1.6 : 0.1; };
    if (this.btn) { lit(this.btn.mainSwitch, D.mainSwitch); lit(this.btn.panto, D.panto); lit(this.btn.lights, D.lights > 0); lit(this.btn.doorL, D.doorRelease === -1); lit(this.btn.doorR, D.doorRelease === 1); lit(this.btn.afb, D.afb); lit(this.btn.pzbW, info.pzb.waitAck && Math.floor(info.t * 3) % 2 === 0); lit(this.btn.pzbB, info.pzb.befehlHeld); }
    if (this.seat) this.seat.position.y = this.eye.y - 1.55 + this.seatH;
    if (this.visor) { this.visor.position.y = this.eye.y + 0.58; this.visor.scale.y = this.visor.userData.down ? 1 : 0.15; }
    if (this.light) this.light.intensity = D.cabLight ? 1.2 : (this.type === 'steam' ? 0.5 + (info.boiler?.fire ?? 0) * 0.8 : 0);
    if (this.fireDoor) this.fireDoor.material.emissiveIntensity = 0.6 + (info.boiler?.fire ?? 0) * 2.5 + Math.random() * 0.3;
    this.t = (this.t || 0) + dt; if (this.t < 0.1) { this.updateWipers(dt, D, weather); return; } this.t = 0;
    this.drawSpeedo(v, info); if (this.brakeG) this.drawBrake(ph); if (this.mfd1) this.drawEbula(info); if (this.mfd2) this.drawStatus(D, info); if (this.lamps) this.drawLamps(D, info);
    if (this.pressG) this.drawSteam(info.boiler);
    this.updateWipers(dt, D, weather);
  }
  updateWipers(dt, D, weather) {
    if (!this.rain) return; const rain = weather?.rain || 0, snow = weather?.snow || 0;
    if (D.wipers > 0) { this.wipeAng += this.wipeDir * dt * (D.wipers === 1 ? 2.2 : 4); if (this.wipeAng > 1.5) this.wipeDir = -1; if (this.wipeAng < -1.5) this.wipeDir = 1; } else this.wipeAng += (-1.5 - this.wipeAng) * Math.min(1, dt * 3);
    this.wiperArm.rotation.x = this.wipeAng;
    const add = (rain + snow) * dt * 90 * (1 + (this.speedFac || 0)); for (let i = 0; i < add; i++) if (this.drops.length < 600) this.drops.push([Math.random(), Math.random(), 0.004 + Math.random() * 0.012, snow > rain ? 1 : 0]);
    if (D.wipers > 0) { const a = (this.wipeAng + 1.5) / 3; this.drops = this.drops.filter(d => Math.abs(d[0] - a) > 0.06 || d[1] < 0.15); }
    this.rainT = (this.rainT || 0) + dt; if (this.rainT < 0.08) return; this.rainT = 0;
    const c = this.rain.ctx, W = 512, H = 288; c.clearRect(0, 0, W, H);
    for (const d of this.drops) { d[1] += d[3] ? 0 : 0.002; c.fillStyle = d[3] ? 'rgba(240,245,255,0.8)' : 'rgba(200,215,230,0.35)'; c.beginPath(); c.arc(d[0] * W, d[1] * H, d[2] * W, 0, 7); c.fill(); if (!d[3]) { c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.arc(d[0] * W - d[2] * W * 0.3, d[1] * H - d[2] * W * 0.3, d[2] * W * 0.35, 0, 7); c.fill(); } }
    this.drops = this.drops.filter(d => d[1] < 1.05); this.rain.t.needsUpdate = true;
  }
  drawSpeedo(v, info) {
    const s = this.speedo; const c = s.ctx, S = s.cv.width, cx = S / 2, cy = S / 2, R = S * 0.45; const vmax = this.spec.phys.vmax, scale = vmax <= 140 ? 160 : vmax <= 160 ? 180 : vmax <= 200 ? 250 : vmax <= 250 ? 300 : 350;
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * clamp(x / scale, 0, 1);
    c.fillStyle = '#0b0d10'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R + S * 0.03, 0, 7); c.fillStyle = '#16191e'; c.fill();
    if (info.lzb && info.lzb.active) { c.strokeStyle = '#ff2a2a'; c.lineWidth = S * 0.03; c.beginPath(); c.arc(cx, cy, R * 0.92, ang(info.lzb.vPerm), a1); c.stroke(); if (info.lzb.target) { c.strokeStyle = '#ffd000'; c.beginPath(); c.arc(cx, cy, R * 0.86, ang(info.lzb.target.v) - 0.03, ang(info.lzb.target.v) + 0.03); c.stroke(); } }
    else { c.strokeStyle = '#ff2a2a'; c.lineWidth = S * 0.02; c.beginPath(); c.arc(cx, cy, R * 0.92, ang(info.limit), a1); c.stroke(); }
    const major = scale <= 180 ? 20 : 50; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let x = 0; x <= scale; x += 10) { const a = ang(x), mj = x % major === 0; c.strokeStyle = '#e8e8e8'; c.lineWidth = mj ? S * 0.008 : S * 0.004; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98); c.lineTo(cx + Math.cos(a) * R * (mj ? 0.84 : 0.9), cy + Math.sin(a) * R * (mj ? 0.84 : 0.9)); c.stroke(); if (mj) { c.fillStyle = '#fff'; c.font = `bold ${S * 0.06}px Arial`; c.fillText(x, cx + Math.cos(a) * R * 0.7, cy + Math.sin(a) * R * 0.7); } }
    const a = ang(v); c.strokeStyle = '#ff8c1a'; c.lineWidth = S * 0.018; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - Math.cos(a) * R * 0.1, cy - Math.sin(a) * R * 0.1); c.lineTo(cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88); c.stroke();
    c.fillStyle = '#333'; c.beginPath(); c.arc(cx, cy, R * 0.08, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = `bold ${S * 0.12}px Arial`; c.fillText(Math.round(v), cx, cy + R * 0.42); c.font = `${S * 0.045}px Arial`; c.fillStyle = '#aaa'; c.fillText('km/h', cx, cy + R * 0.6);
    if (info.lzb && info.lzb.active && info.lzb.target) { c.fillStyle = '#ffd000'; c.font = `bold ${S * 0.055}px Arial`; c.fillText(`Ziel ${Math.round(info.lzb.target.v)} · ${(info.lzb.target.dist / 1000).toFixed(1)} km`, cx, cy - R * 0.35); }
    s.t.needsUpdate = true;
  }
  drawBrake(ph) {
    const s = this.brakeG, c = s.ctx, S = s.cv.width, cx = S / 2, cy = S / 2, R = S * 0.44; c.fillStyle = '#f2f0e8'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.strokeStyle = '#111'; c.lineWidth = 6; c.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * x / 10; c.fillStyle = '#111'; c.font = `bold ${S * 0.08}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let x = 0; x <= 10; x++) { const a = ang(x); c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); c.lineTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82); c.lineWidth = 3; c.stroke(); if (x % 2 === 0) c.fillText(x, cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66); }
    for (const [val, col] of [[ph.hl, '#c8102e'], [ph.c, '#111']]) { const a = ang(val); c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8); c.stroke(); }
    c.font = `${S * 0.06}px Arial`; c.fillStyle = '#c8102e'; c.fillText('HL ' + ph.hl.toFixed(1), cx, cy + R * 0.42); c.fillStyle = '#111'; c.fillText('C ' + ph.c.toFixed(1) + ' bar', cx, cy + R * 0.6); s.t.needsUpdate = true;
  }
  drawEbula(info) {
    const s = this.mfd1, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#f4f1e6'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0a3d91'; c.fillRect(0, 0, W, 46); c.fillStyle = '#fff'; c.font = 'bold 26px Arial'; c.fillText('EBuLa  ' + (info.trainId || ''), 12, 32); c.textAlign = 'right'; c.fillText(info.clock || '', W - 12, 32); c.textAlign = 'left';
    const rows = info.ebula || []; c.font = '22px Arial';
    rows.slice(0, 9).forEach((r, i) => { const y = 78 + i * 42; c.fillStyle = i === 0 ? '#ffe9a8' : (i % 2 ? '#ebe7da' : '#f4f1e6'); c.fillRect(0, y - 28, W, 42); c.fillStyle = '#111'; c.fillText(r.km, 10, y); c.fillText(r.v ? String(r.v) : '', 110, y); c.font = r.stop ? 'bold 22px Arial' : '22px Arial'; c.fillText(r.name, 180, y); c.font = '22px Arial'; c.textAlign = 'right'; c.fillText(r.arr || '', W - 110, y); c.fillText(r.dep || '', W - 10, y); c.textAlign = 'left'; });
    s.t.needsUpdate = true;
  }
  drawStatus(D, info) {
    const s = this.mfd2, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#0d1a2a'; c.fillRect(0, 0, W, H); const ph = info.phys;
    c.fillStyle = '#9fc0ff'; c.font = 'bold 24px Arial'; c.fillText('Zugkraft / Bremskraft', 14, 34);
    const ft = ph.F.trac / 1000, fb = (ph.F.ed + ph.F.pn) / 1000, fm = this.spec.phys.tractiveKN;
    c.fillStyle = '#20c060'; c.fillRect(14, 50, (W - 28) * clamp(ft / fm, 0, 1), 26); c.fillStyle = '#e04040'; c.fillRect(14, 84, (W - 28) * clamp(fb / (fm * 1.3), 0, 1), 26);
    c.fillStyle = '#fff'; c.font = '22px Arial'; c.fillText(Math.round(ft) + ' kN', 20, 70); c.fillText(Math.round(fb) + ' kN  (ED ' + Math.round(ph.F.ed / 1000) + ')', 20, 104);
    const lines = [
      ['Hauptschalter', D.mainSwitch ? 'EIN' : 'AUS', D.mainSwitch], ['Stromabnehmer', D.panto ? 'GEHOBEN' : 'GESENKT', D.panto], ['Fahrtrichtung', D.reverser > 0 ? 'V' : D.reverser < 0 ? 'R' : '0', D.reverser !== 0],
      ['Türen', info.doors > 0 ? 'OFFEN' : 'ZU', info.doors === 0], ['AFB', D.afb ? D.afbSet + ' km/h' : 'AUS', D.afb], ['Energie', (ph.energyIn - ph.energyRegen).toFixed(1) + ' kWh', true],
      ['Schleuderschutz', ph.asr ? 'AKTIV' : ph.slip ? 'SCHLEUDERN!' : '—', !ph.slip], ['Gleitschutz', ph.wsp ? 'AKTIV' : '—', true]];
    lines.forEach(([k, v, ok], i) => { const y = 150 + i * 34; c.fillStyle = '#9fb0c4'; c.fillText(k, 14, y); c.fillStyle = ok ? '#fff' : '#ffb020'; c.textAlign = 'right'; c.fillText(v, W - 14, y); c.textAlign = 'left'; });
    s.t.needsUpdate = true;
  }
  drawLamps(D, info) {
    const s = this.lamps, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#121418'; c.fillRect(0, 0, W, H);
    const L = info.pzb.lamps; const lz = info.lzb || {};
    const items = [['85', L.l85, '#3a7bff'], ['70', L.l70, '#3a7bff'], ['55', L.l55, '#3a7bff'], ['1000', L.h1000, '#ffd000'], ['500', L.h500, '#ff3030'], ['Befehl', L.befehl, '#ffffff'], ['Ü', lz.active, '#3a7bff'], ['G', lz.service, '#ffd000'], ['Ende', lz.end, '#ffd000'], ['SIFA', info.sifa.state !== 'ok', '#ffffff'], ['HS', !D.mainSwitch, '#ffffff'], ['Tür', info.doors > 0, '#ffd000'], ['PZB', L.emergency, '#ff3030']];
    const w = W / items.length; items.forEach(([t, on, col], i) => { const x = i * w + w / 2; c.beginPath(); c.arc(x, H * 0.45, H * 0.28, 0, 7); c.fillStyle = on ? col : '#2a2d33'; c.fill(); c.fillStyle = on ? '#111' : '#777'; c.font = `bold ${H * 0.2}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, H * 0.45); });
    s.t.needsUpdate = true;
  }
  drawSteam(b) {
    if (!b) return; const g = this.pressG, c = g.ctx, S = 256, cx = 128, cy = 128, R = 110; c.fillStyle = '#f2ead0'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.strokeStyle = '#3a2a1a'; c.lineWidth = 8; c.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * x / 20; c.fillStyle = '#c00'; c.beginPath(); c.arc(cx, cy, R * 0.9, ang(16), ang(16.3)); c.lineWidth = 10; c.strokeStyle = '#c00'; c.stroke();
    c.fillStyle = '#111'; c.font = 'bold 20px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let x = 0; x <= 20; x += 4) c.fillText(x, cx + Math.cos(ang(x)) * R * 0.7, cy + Math.sin(ang(x)) * R * 0.7);
    c.strokeStyle = '#111'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(ang(b.p)) * R * 0.85, cy + Math.sin(ang(b.p)) * R * 0.85); c.stroke(); c.font = '16px Georgia'; c.fillText('Kesseldruck ' + b.p.toFixed(1) + ' bar', cx, cy + 50); g.t.needsUpdate = true;
    const q = this.glass, gc = q.ctx; gc.fillStyle = '#222'; gc.fillRect(0, 0, 64, 256); gc.fillStyle = '#88bbdd'; gc.fillRect(16, 256 - b.water * 240 - 8, 32, b.water * 240); gc.strokeStyle = '#fff'; gc.strokeRect(16, 8, 32, 240); q.t.needsUpdate = true;
  }
  pick(raycaster) { const hits = raycaster.intersectObjects(this.controls, false); return hits.length ? hits[0].object.userData.ctl : null; }
  setHover(ctl) { for (const m of this.controls) { const on = ctl && m.userData.ctl.id === ctl.id; if (m.material.emissive) { if (on) { m.userData._e = m.userData._e ?? m.material.emissiveIntensity; m.material.emissive.setHex(0x335577); } } } this.hover = ctl; }
  dispose() { this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); } }); }
}

// Longitudinale treindynamica (puur).
// Krachten: tractie (begrensd door vermogen, trekkracht en adhesie), luchtweerstand (Davis A+Bv+Cv²),
// helling, boogweerstand (Röckl), pneumatische rem (HL/C-druk met P/G/ep-karakteristiek),
// elektrodynamische rem (met recuperatie), magneetrem bij noodremming, wielslip en glijbeveiliging.
import { clamp } from '../core/util.js';
import { Sander, EnergyMeter, stoppingDistance } from './consist.js';
import { creepStep, creepPeak, adhesionUtil, vmaxTaper, pipeDelay, Delay, adhesiveMass } from './physics98.js';
import { soundProfile } from '../audio/soundEngine2.js';
import { aeroKN } from './wind100.js';
const g = 9.81;
const BRAKE_TAU = { ep: [1.2, 2.0], P: [3.5, 16], G: [20, 45], R: [3.0, 14] }; // [vullen, lossen] in s

export class TrainPhysics {
  constructor(spec, load = 0.5) {
    this.spec = spec;
    const p = spec.phys;
    this.mass = (p.massT + (p.payloadT || 0) * load) * 1000;
    // 9.8: adhesiegewicht volgt de massa (reizigers op aangedreven assen bij treinstellen), zie massDrv-getter
    this.drive = (() => { try { return soundProfile(spec).drive; } catch (e) { return 'igbt'; } })(); this.creep = 0;
    this.pipe = new Delay(pipeDelay(p.brakeSystem || 'P', spec.lengthM || 200)); // 9.8: voortplanting remleiding
    this.v = 0; this.a = 0; this.ctl = { power: 0, brake: 0, emergency: false, reverser: 1, mainSwitch: true, panto: true, edEnabled: true, sanding: false };
    this.F = { trac: 0, ed: 0, pn: 0, res: 0, grade: 0, curve: 0 };
    this.trac = 0; this.hl = 5.0; this.c = 0; this.mgBrake = false;
    this.slip = false; this.slipT = 0; this.asr = false; this.wsp = false;
    this.energyIn = 0; this.energyRegen = 0; this.jerk = 0; this.lastA = 0; this.comfortPenalty = 0;
    this.wheelOmegaFactor = 1;
    this.sander = new Sander(spec); this.meter = new EnergyMeter(); this.adhFactor = 1; // 9.2
  }
  get vkmh() { return this.v * 3.6; }
  get massDrv() { return adhesiveMass(this.spec, this.mass); }
  edMax(v) { const p = this.spec.phys; if (!p.edKN) return 0; const vv = Math.abs(v); const fade = clamp((vv * 3.6 - 3) / 7, 0, 1); return Math.min(p.edKN * 1000, (p.edKW || p.powerKW) * 1000 / Math.max(vv, 0.5)) * fade; }
  tracMax(v) { const p = this.spec.phys; return Math.min(p.tractiveKN * 1000, p.powerKW * 1000 * (p.powerEff ?? 1) / Math.max(Math.abs(v), 0.5)); }
  step(dt, env = {}) {
    const sp = this.spec, p = sp.phys, c = this.ctl, m = this.mass;
    const vk = Math.abs(this.v) * 3.6, dirSign = this.v > 0.01 ? 1 : this.v < -0.01 ? -1 : 0;
    // --- tractie ---
    let powerAvail = true;
    if (sp.traction === 'electric') powerAvail = c.mainSwitch && c.panto && !env.noCatenary;
    if (sp.traction === 'diesel') powerAvail = c.mainSwitch;
    const wantDir = c.reverser;
    let demand = (powerAvail && wantDir !== 0 && !c.emergency && c.brake < 0.02) ? c.power : 0;
    if (this.powerCap != null) demand = Math.min(demand, this.powerCap); // 9.2: defecte tractie-eenheid (gebeurtenis)
    if (env.tractionOverride != null) demand = env.tractionOverride; // stoom
    const tracTau = p.tracTau ?? 0.8;
    this.trac += (demand - this.trac) * clamp(dt / tracTau, 0, 1);
    let Ftr = this.trac * (env.steamForce != null ? env.steamForce : this.tracMax(this.v) * vmaxTaper(this.v, p.vmax)); // 9.8: tractiebegrenzing boven vmax
    if (this.v * wantDir < -0.3) Ftr = 0; // geen tractie tegen de rijrichting in
    // adhesie (Curtius-Kniffler)
    // 9.2: zandstrooiers met voorraad (handmatig of automatisch bij ASR/WSP); factor uit het weer en lokale toestand
    this.sander.step(dt, c.sanding, this.asr || this.slip || this.wsp, this.v, c.power);
    this.adhFactor = this.sander.factor(env.adhesion ?? 1);
    const mu = (0.161 + 7.5 / (vk + 44)) * this.adhFactor;
    const Fadh = mu * this.massDrv * g;
    // 9.8 Physics 3.0: kruipmodel – met kruipregeling begrensd op de benutting van de aandrijfgeneratie (ASR), zonder
    // slipbeveiliging spint de as door tot de machinist de tractie terugneemt (overdraagbare kracht daalt met de slip)
    const cs = creepStep(this.creep, Fadh > 0 ? Ftr / Fadh : 0, dt, !!p.antiSlip, 8, adhesionUtil(this.drive));
    this.creep = cs.x; this.asr = cs.ctrl; this.slip = cs.x > 1.0001; Ftr = Math.min(Ftr, cs.used * Fadh);
    if (this.slip) this.slipT += dt; else this.slipT = 0;
    this.wheelOmegaFactor = this.slip ? 1 + Math.min(1.5, cs.x * creepPeak(this.v) / Math.max(1, Math.abs(this.v)) * 4) : 1;
    // --- remmen ---
    const tau = BRAKE_TAU[p.brakeSystem || 'P'];
    const hlTarget = c.emergency ? 0 : 5.0 - 1.5 * clamp(c.brake, 0, 1);
    const brakeCmd = this.pipe.push(dt, c.emergency ? 2 : clamp(c.brake, 0, 1)); // 9.8: wat het laatste rijtuig ziet (vertraagd)
    const hlRate = c.emergency ? 3.0 : (hlTarget < this.hl ? 0.6 : 0.35) * (p.brakeSystem === 'G' ? 0.5 : 1);
    this.hl += clamp(hlTarget - this.hl, -hlRate * dt * 5, hlRate * dt * 5);
    let demandDecel = c.emergency ? p.emDecel : clamp(c.brake, 0, 1) * p.serviceDecel;
    let Fed = 0;
    if (!c.emergency && c.edEnabled && p.edKN && demandDecel > 0) Fed = Math.min(demandDecel * m, this.edMax(this.v));
    if (c.emergency && p.edKN && p.edInEmergency) Fed = this.edMax(this.v) * 0.6;
    let pnNeed = Math.max(0, demandDecel * m - Fed);
    // 9.8: de luchtrem werkt niet overal tegelijk – vooraan meteen, achteraan na de voortplantingstijd (gemiddelde over de trein)
    const nowN = c.emergency ? 2 : clamp(c.brake, 0, 1), effN = 0.5 * (nowN + brakeCmd); this.pipeFrac = nowN > 0 ? Math.min(1, effN / nowN) : 0;
    if (nowN > 0) pnNeed *= this.pipeFrac; else if (brakeCmd > 0 && brakeCmd <= 1) pnNeed = 0.5 * brakeCmd * p.serviceDecel * m; // lossen: achteraan remt nog even
    const pnMax = c.emergency ? Math.max(p.emDecel, p.pnDecel) : p.pnDecel;
    const cTarget = clamp(pnNeed / (pnMax * m) * 3.8, 0, 3.8);
    const k = cTarget > this.c ? tau[0] : tau[1];
    this.c += (cTarget - this.c) * clamp(dt / (c.emergency ? Math.min(k, 2.5) : k), 0, 1);
    let Fpn = (this.c / 3.8) * pnMax * m;
    this.mgBrake = c.emergency && p.mgBrake && vk > 50;
    if (this.mgBrake) Fpn += 0.25 * m;
    // glijbeveiliging
    let Fbr = Fpn + Fed; const FadhB = mu * 0.95 * m * g; this.wsp = false;
    if (Fbr > FadhB) { if (p.wsp !== false) { Fbr = FadhB; this.wsp = true; } else Fbr = FadhB * 0.7; }
    // --- weerstand ---
    const D = p.davis; const Faero = aeroKN(D[2], vk, env.windHead || 0, env.windCross || 0) * 1000; /* 10.0: luchtweerstand met kop-/zijwind (wind100.js) */ const Fres = Math.max(0, (D[0] + D[1] * vk) * 1000 + Faero) * (vk > 0.5 ? 1 : 0.6);
    const Fgrade = m * g * (env.grade || 0); // positief = bergop in rijrichting (vooruit)
    const R = env.radius || 99999; const Fcurve = R < 4000 && R > 80 ? m * g * 0.65 / (R - 55) : 0;
    // --- integratie ---
    const rho = p.rotFactor ?? 1.08;
    const motive = Ftr * (wantDir || 1) - Fgrade;
    const resist = Fbr + Fres + Fcurve;
    let a;
    if (Math.abs(this.v) < 0.02) {
      if (Math.abs(motive) <= resist) { a = 0; this.v = 0; }
      else a = (motive - Math.sign(motive) * resist) / (m * rho);
    } else a = (motive - dirSign * resist) / (m * rho);
    const vNew = this.v + a * dt;
    if (Math.abs(this.v) > 0.02 && Math.sign(vNew) !== Math.sign(this.v) && Math.abs(motive) <= resist) { this.v = 0; a = 0; } else this.v = vNew;
    this.jerk = (a - this.lastA) / Math.max(dt, 1e-3); this.lastA = a; this.a = a;
    if (Math.abs(this.jerk) > 1.2 && !c.emergency) this.comfortPenalty += (Math.abs(this.jerk) - 1.2) * dt;
    // energie (kWh)
    const vv = Math.abs(this.v);
    if (Ftr > 0) this.energyIn += Ftr * vv * dt / (p.efficiency ?? 0.86) / 3.6e6;
    const auxKW = (this.auxOn === false ? 0 : (p.auxKW ?? 80)) + (this.hvacKW || 0); /* 10.0: klimaatregeling apart (hvac100.js) */ // hulpbedrijven alleen met hoofdschakelaar in
    this.energyIn += auxKW * dt / 3600;
    if (Fed > 0 && p.regen) this.energyRegen += Fed * vv * dt * 0.82 / 3.6e6;
    this.meter.step(dt, Math.max(0, Ftr) * vv, Fed * vv, auxKW, { eff: p.efficiency ?? 0.86, traction: sp.traction, supply: env.supply || 'AC15', regen: !!p.regen });
    this.F = { trac: Ftr, ed: Fed, pn: Fpn, res: Fres, aero: Faero, grade: Fgrade, curve: Fcurve, adh: Fadh };
    return this.v * dt;
  }
  brakingDistance(vTo = 0, decel = null) { const d = decel ?? this.spec.phys.serviceDecel * 0.85; return Math.max(0, (this.v * this.v - vTo * vTo / 12.96) / (2 * d)); }
  // 9.2: remweg met remopbouwtijd (remsysteem, treinlengte), actuele adhesie en helling; vToKmh = doelsnelheid
  stopDistance(vToKmh = 0, grade = 0, emergency = false) { const p = this.spec.phys; let d = emergency ? p.emDecel : p.serviceDecel; d = Math.min(d, (0.161 + 7.5 / (Math.abs(this.v) * 3.6 + 44)) * this.adhFactor * 9.81 * 0.95); return stoppingDistance(this.v, vToKmh / 3.6, d, p.brakeSystem || 'P', this.spec.lengthM || 200, grade); }
  snapshot() { return { v: this.v, hl: this.hl, c: this.c, trac: this.trac, eIn: this.energyIn, eR: this.energyRegen, ctl: { ...this.ctl }, sand: this.sander.kg, em: this.meter.snapshot() }; }
  restore(o) { if (!o) return; this.v = o.v; this.hl = o.hl; this.c = o.c; this.trac = o.trac; this.energyIn = o.eIn || 0; this.energyRegen = o.eR || 0; Object.assign(this.ctl, o.ctl || {}); if (o.sand != null) this.sander.kg = o.sand; this.meter.restore(o.em); }
}

// Stoomlocomotief: ketel, water, kolen, temperatuur (BR 01 benadering)
export class SteamBoiler {
  constructor(o = {}) {
    this.pMax = o.pMax ?? 16; this.p = o.p ?? 14.5; this.water = 0.7; this.coal = o.coalKg ?? 10000; this.tenderWater = o.waterM3 ?? 34;
    this.fire = 0.6; this.firing = 0.5; this.injector = false; this.blower = false; this.safety = false; this.autoFireman = true; this.damaged = false;
    this.regulator = 0; this.cutoff = 0.5; this.steamUse = 0; this.temp = 195;
  }
  // geeft beschikbare trekkracht (N) voor huidige snelheid
  force(v, Fmax) {
    if (this.damaged) return 0;
    const pr = this.p / this.pMax; const cut = Math.abs(this.cutoff);
    const vk = Math.abs(v) * 3.6;
    const speedFactor = 1 / (1 + vk / (40 + 140 * (1 - cut)));
    return Fmax * this.regulator * clamp(pr * 1.05, 0, 1) * clamp(cut * 1.6, 0.15, 1) * (0.45 + 0.55 * speedFactor) * 1.25;
  }
  step(dt, v, F) {
    if (this.autoFireman) {
      const want = this.p < this.pMax * 0.93 ? 0.85 : 0.35; this.firing += (want - this.firing) * dt * 0.3;
      if (this.water < 0.55) this.injector = true; else if (this.water > 0.78) this.injector = false;
    }
    this.fire += ((this.coal > 0 ? this.firing : 0) - this.fire) * dt * 0.05 + (this.blower ? 0.02 * dt : 0);
    this.fire = clamp(this.fire, 0, 1);
    const produce = this.fire * (this.water > 0.08 ? 1 : 0.2) * 1.0;      // bar/s-equivalent * 0.1
    this.steamUse = this.regulator * (0.15 + Math.abs(this.cutoff)) * (0.3 + Math.abs(v) / 25) * 1.1 + (this.safety ? 0.5 : 0) + 0.03;
    this.p += (produce - this.steamUse) * 0.12 * dt;
    if (this.injector && this.tenderWater > 0) { this.water += 0.012 * dt; this.tenderWater -= 0.004 * dt; this.p -= 0.015 * dt; }
    this.water -= this.steamUse * 0.0016 * dt + this.fire * 0.0004 * dt;
    this.coal -= this.fire * 1.6 * dt; if (this.coal < 0) this.coal = 0;
    this.safety = this.p > this.pMax; if (this.p > this.pMax + 0.3) this.p = this.pMax + 0.3;
    this.p = clamp(this.p, 0, this.pMax + 0.3); this.water = clamp(this.water, 0, 1);
    this.temp = 100 + 101 * Math.sqrt(Math.max(this.p, 0) / 16);
    if (this.water < 0.04 && this.fire > 0.3) this.damaged = true; // gesmolten smeltprop
  }
  snapshot() { return { p: this.p, water: this.water, coal: this.coal, tw: this.tenderWater, fire: this.fire, firing: this.firing, af: this.autoFireman, cut: this.cutoff }; }
  restore(o) { if (!o) return; Object.assign(this, { p: o.p, water: o.water, coal: o.coal, tenderWater: o.tw, fire: o.fire, firing: o.firing, autoFireman: o.af, cutoff: o.cut }); }
}

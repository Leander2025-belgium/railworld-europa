// 9.2 Physics 3.0 – aanvullingen op TrainPhysics (puur, zonder three.js):
//  • treinsamenstelling per voertuig (massa incl. reizigers/vracht, aangedreven voertuigen, koppelingstype)
//  • koppelkrachten: multi-massamodel met veer-demper-koppelingen en speling (schroefkoppeling/buffers) of
//    vrijwel stijve automatische koppelingen (Scharfenberg in treinstellen); remgolf langs de trein bij P/G-remmen
//  • adhesietoestand (droog, nat, sneeuw, blad, ijs) en zandstrooiers met voorraad en verbruik
//  • remweg met remopbouwtijd per remsysteem en helling
//  • energiemeter (afname, terugvoeding met ontvankelijkheid van het net, hulpbedrijven, diesel in liter)
//  • spoorligging: plaatsvaste oneffenheden en wisselschokken voor de cabinebeweging
// Waarden zijn ontleend aan openbare vakliteratuur (UIC 544-1, EN 14531, Curtius-Kniffler, typische koppelings-
// stijfheden) of geschat; elke schatting staat bij de constante (zie ook docs/PHYSICS-9.2.md).
import { clamp } from '../core/util.js';

const g = 9.81;

// ---------------- adhesie ----------------
// Factor op de Curtius-Kniffler-adhesiecoëfficiënt. Ordegroottes: droog μ≈0,30–0,35 bij aanzet, nat ≈0,20–0,25,
// sneeuw ≈0,18–0,2, bladeren (vochtige bladfilm) ≈0,05–0,15, ijzel ≈0,1 → factoren hieronder (geschat).
export const ADHESION = { dry: 1, wet: 0.75, snow: 0.62, leaves: 0.42, ice: 0.35 };
// toestand uit het weer (Weather-object of gewone waarden); local = extra factor (gebeurtenis 'slechte adhesie')
export function adhesionState(w = {}, local = 1) {
  const wet = w.wet ?? 0, snow = w.snowCover ?? 0, ice = !!(w.s?.ice || w.ice), autumn = w.season === 'autumn';
  let state = 'dry';
  if (ice) state = 'ice'; else if (autumn && wet > 0.3) state = 'leaves'; else if (snow > 0.3) state = 'snow'; else if (wet > 0.25) state = 'wet';
  // vloeiende overgang: natheid weegt mee binnen de toestand
  let f = ADHESION[state]; if (state === 'wet') f = 1 - (1 - ADHESION.wet) * clamp((wet - 0.25) / 0.5, 0.3, 1);
  if (local < 1) { f *= local; if (f < ADHESION.leaves + 0.02 && state === 'dry') state = 'leaves'; }
  return { state, factor: clamp(f, 0.25, 1) };
}

// ---------------- zandstrooiers ----------------
// Zand herstelt een groot deel van de verloren adhesie (natte rails, bladfilm); op droge rails nauwelijks effect.
// Voorraad: locomotief ±300 kg (4 bakken), treinstel ±150 kg; verbruik ±4 kg/min bij actieve strooiers (geschat,
// typisch 0,5–1,5 kg/min per strooier). Strooien alleen tijdens rijden of aanzetten (zand isoleert spoorstroomkringen).
export class Sander {
  constructor(spec = {}) { const loco = spec.cab === 'loco' || spec.cab === 'tgv'; this.capKg = spec.phys?.sandKg ?? (loco ? 300 : 150); this.kg = this.capKg; this.active = false; this.auto = !!spec.phys?.antiSlip; this.used = 0; }
  // on = handmatig, need = ASR/WSP vraagt zand (automatisch strooien bij moderne voertuigen)
  step(dt, on, need, v, tractionDemand) {
    const want = (on || (this.auto && need)) && this.kg > 0 && (Math.abs(v) > 0.1 || tractionDemand > 0.05);
    this.active = want; if (want) { const d = Math.min(this.kg, 4 / 60 * dt); this.kg -= d; this.used += d; }
    return this.active;
  }
  // effectieve adhesiefactor met zand
  factor(f) { return this.active ? Math.min(1.05, (f + (1 - f) * 0.6) * 1.05) : f; }
  get pct() { return this.capKg ? this.kg / this.capKg : 0; }
}

// ---------------- samenstelling ----------------
const LOCO_RE = /^(hle|br1|br2|vectron|re4|re6|ae|bb|cc|class(66|9\d|86|43)|eu|ep|et2|e4|1[0-2]\d\d|ge4|ar41|hld|rh|loco|g2000|\d{3,4}$)/i;
export function carKind(type, spec) {
  const t = String(type || '').replace(/R$/, '');
  if (/^wag_/.test(t)) return 'wagon';
  if ((spec.cab === 'loco' || spec.cab === 'tgv') && LOCO_RE.test(t)) return 'loco';
  if (spec.cab === 'loco' && /^(hle18|br185|br18\d|vectron|m7ctrl|dosto_ctrl)/.test(t)) return /ctrl/.test(t) ? 'cab' : 'loco';
  return 'car';
}
// Bouwt de voertuiglijst. Massa: locomotieven ±87 t (HLE 18: 90 t, Vectron: 90 t, Class 66: 127 t – geschat 87 t als standaard),
// rest verdeeld naar lengte. Reizigers 80 kg incl. bagage; vracht volgens payloadT × belading.
export function buildConsist(spec, load = 0.5) {
  const p = spec.phys || {}, F = spec.formation?.length ? spec.formation : ['car'];
  const kinds = F.map(t => carKind(t, spec)); const freight = kinds.some(k => k === 'wagon');
  const nLoco = kinds.filter(k => k === 'loco').length;
  const locoT = p.locoT ?? (spec.id === 'gb_class66' ? 127 : 87);
  const payload = (p.payloadT ?? (spec.seats ? spec.seats * 0.08 * 1.25 : 0)) * clamp(load, 0, 1.6);
  const restT = Math.max(p.massT - nLoco * locoT, p.massT * 0.25), nRest = F.length - nLoco;
  const emu = nLoco === 0, adh = clamp(p.adhesionRatio ?? (emu ? 0.5 : 1), 0.05, 1);
  // aangedreven voertuigen: locomotieven; bij treinstellen een verdeling over de voertuigen volgens adhesionRatio
  let poweredIdx = kinds.map((k, i) => k === 'loco' ? i : -1).filter(i => i >= 0);
  if (emu) { const n = Math.max(1, Math.round(F.length * Math.min(1, adh * 1.6))); const step = F.length / n; poweredIdx = Array.from({ length: n }, (_, k) => Math.min(F.length - 1, Math.floor(k * step + step / 2))); }
  const coupler = (i) => { // koppeling tussen voertuig i en i+1
    const a = kinds[i], b = kinds[i + 1];
    if (freight || a === 'wagon' || b === 'wagon') return { type: 'screw', k: 4.0e6, kc: 9.0e6, c: 1.2e6, slack: 0.04, breakKN: 850 };      // UIC-schroefkoppeling, buffers; speling ±40 mm; demping = wrijving in trekhaak/buffers (geschat)
    if (a === 'loco' || b === 'loco' || spec.cab === 'loco') return { type: 'screw', k: 6.0e6, kc: 1.2e7, c: 1.0e6, slack: 0.012, breakKN: 850 }; // reizigersrijtuigen, aangespannen schroefkoppeling
    return { type: 'auto', k: 2.0e7, kc: 2.0e7, c: 1.5e6, slack: 0.002, breakKN: 1500 };                                                      // Scharfenberg/vaste koppeling in treinstellen
  };
  const cars = F.map((t, i) => { const loco = kinds[i] === 'loco'; const m = (loco ? locoT : restT / Math.max(1, nRest)) * 1000; return { type: t, kind: kinds[i], m, mPay: 0, powered: poweredIdx.includes(i) }; });
  // lading: reizigers alleen in reizigersrijtuigen, vracht in wagens
  const carry = cars.filter(c => c.kind !== 'loco'); for (const c of carry) { c.mPay = payload * 1000 / Math.max(1, carry.length); c.m += c.mPay; }
  const links = cars.slice(0, -1).map((_, i) => coupler(i));
  const mass = cars.reduce((a, c) => a + c.m, 0);
  return { cars, links, mass, emptyT: p.massT, payloadT: payload, freight, poweredIdx, lengthM: spec.lengthM };
}

// ---------------- koppelkrachten ----------------
// Relatieve beweging van elk voertuig t.o.v. de starre treinbeweging (die TrainPhysics berekent).
// m_i·(a + ẍ_i) = f_i + T_{i-1} − T_i,   T_i = koppelkracht (trek > 0) uit de verlenging e_i = x_i − x_{i+1}.
// Krachten f_i: tractie op aangedreven voertuigen, ED-rem op aangedreven voertuigen, pneumatische rem per voertuig met
// een remgolf (P: ±250 m/s, G: trager; ep: gelijktijdig), weerstand naar massa met extra luchtweerstand op de kop, helling.
export class CouplerChain {
  constructor(consist, brakeSystem = 'P') {
    this.c = consist; const n = consist.cars.length; this.n = n;
    this.x = new Float64Array(n); this.v = new Float64Array(n); this.T = new Float64Array(Math.max(0, n - 1));
    this.pos = []; let acc = 0; for (let i = 0; i < n; i++) { this.pos.push(acc); acc += (consist.lengthM || n * 25) / n; }
    this.waveSpeed = brakeSystem === 'ep' ? Infinity : brakeSystem === 'G' ? 140 : 250; // m/s (remgolf; G-stand: trager, geschat)
    this.brakeLvl = new Float64Array(n); this.hist = []; this.t = 0;
    this.maxT = 0; this.maxC = 0; this.leadRelA = 0; this.broken = false; this.peakJerk = 0;
  }
  // F = TrainPhysics.F (trac, ed, pn, res, grade); v = snelheid (m/s, met teken); brakeDemand = remvraag 0..1
  step(dt, F, v, brakeDemand) {
    const dirSign = v > 0.05 ? 1 : v < -0.05 ? -1 : 0;
    const C = this.c, n = this.n; if (n < 2) { this.maxT = this.maxC = 0; this.leadRelA = 0; return; }
    this.t += dt; this.hist.push([this.t, brakeDemand]); while (this.hist.length > 2 && this.hist[1][0] < this.t - 6) this.hist.shift();
    const demandAt = (delay) => { if (!Number.isFinite(this.waveSpeed) || delay <= 0) return brakeDemand; const tt = this.t - delay; let v = this.hist[0][1]; for (const [t0, d] of this.hist) { if (t0 > tt) break; v = d; } return v; };
    let wsum = 0; for (let i = 0; i < n; i++) { const tgt = demandAt(this.pos[i] / this.waveSpeed); this.brakeLvl[i] += (tgt - this.brakeLvl[i]) * clamp(dt / 0.6, 0, 1); wsum += this.brakeLvl[i] * C.cars[i].m; }
    const nP = Math.max(1, C.poweredIdx.length), M = C.mass;
    const s = dirSign || 1; const f = new Float64Array(n); const still = !dirSign && Math.abs(F.trac) < 1;
    for (let i = 0; i < n && !still; i++) {
      const car = C.cars[i], share = car.m / M;
      let fi = 0;
      if (car.powered) fi += (F.trac * s - F.ed * s) / nP;                        // tractie/ED-rem langs de rijrichting
      fi -= s * (wsum > 1e-6 ? F.pn * this.brakeLvl[i] * car.m / wsum : F.pn * share);
      fi -= s * F.res * (i === 0 ? 0.35 + share * 0.65 : share * 0.65);         // extra luchtweerstand op het kopvoertuig (geschat 35 %)
      fi -= F.grade * share;
      f[i] = fi;
    }
    const sub = Math.max(1, Math.ceil(dt / (1 / 400))), h = dt / sub; let ftot = 0; for (let i = 0; i < n; i++) ftot += f[i];
    const aRigid = ftot / M; // relatieve beweging t.o.v. de starre versnelling van deze krachtverdeling
    let maxT = 0, maxC = 0, relA0 = 0;
    for (let k = 0; k < sub; k++) {
      for (let i = 0; i < n - 1; i++) {
        const L = C.links[i], e = this.x[i] - this.x[i + 1], ev = this.v[i] - this.v[i + 1];
        let Fs = 0; if (e > L.slack) Fs = L.k * (e - L.slack); else if (e < -L.slack) Fs = L.kc * (e + L.slack);
        const engaged = Math.abs(e) > L.slack; this.T[i] = Fs + (engaged ? L.c : L.c * 0.05) * ev;
      }
      for (let i = 0; i < n; i++) {
        const fin = f[i] + (i > 0 ? this.T[i - 1] : 0) - (i < n - 1 ? this.T[i] : 0);
        const ra = fin / C.cars[i].m - aRigid; this.v[i] += ra * h; this.x[i] += this.v[i] * h; if (i === 0) relA0 = ra;
      }
      // drift van het gezamenlijke zwaartepunt wegnemen (alleen relatieve beweging bijhouden)
      let mx = 0, mv = 0; for (let i = 0; i < n; i++) { mx += C.cars[i].m * this.x[i]; mv += C.cars[i].m * this.v[i]; } mx /= M; mv /= M; for (let i = 0; i < n; i++) { this.x[i] -= mx; this.v[i] -= mv; }
    }
    for (let i = 0; i < n - 1; i++) { maxT = Math.max(maxT, this.T[i]); maxC = Math.min(maxC, this.T[i]); if (this.T[i] / 1000 > C.links[i].breakKN) this.broken = true; }
    this.peakJerk = Math.max(this.peakJerk * Math.exp(-dt), Math.abs(relA0 - this.leadRelA) / Math.max(dt, 1e-3) * 0.02);
    this.maxT = maxT; this.maxC = -maxC; this.leadRelA = relA0;
  }
  forcesKN() { return Array.from(this.T, x => Math.round(x / 100) / 10); }
}

// ---------------- remweg ----------------
// Equivalente aanspreektijd t_e = t_a + t_f/2 (UIC 544-1-benadering): ep ±1,1 s; P ±2–4 s + lengte/remgolf; G ±10–14 s.
export function brakeResponse(system = 'P', lengthM = 200) {
  if (system === 'ep') return 1.1; if (system === 'G') return 10 + lengthM / 140 / 2; if (system === 'R') return 2.2 + lengthM / 250 / 2; return 2.8 + lengthM / 250 / 2;
}
// remweg (m) van v (m/s) naar vTo (m/s) met vertraging decel (m/s²), helling grade (+ = bergop in rijrichting)
export function stoppingDistance(v, vTo = 0, decel = 0.8, system = 'P', lengthM = 200, grade = 0) {
  v = Math.abs(v); vTo = Math.max(0, Math.min(v, vTo)); const a = Math.max(0.05, decel + g * grade);
  return v * brakeResponse(system, lengthM) * 0.5 + (v * v - vTo * vTo) / (2 * a);
}

// ---------------- energie ----------------
// Ontvankelijkheid van het net voor teruggevoed vermogen (geschat): AC 25/15 kV ±0,95, 3 kV DC ±0,7, 1,5 kV DC ±0,45
// (onderstations meestal niet omkeerbaar; terugvoeding alleen als een andere trein afneemt), diesel: 0 (weerstandsrem).
export const SUPPLY = { BE: 'DC3', IT: 'DC3', PL: 'DC3', ES: 'DC3', CZ: 'DC3', NL: 'DC1.5', FR: 'AC25', LU: 'AC25', DE: 'AC15', AT: 'AC15', CH: 'AC15', SE: 'AC15', DK: 'AC25', GB: 'AC25', HU: 'AC25' };
export const RECEPTIVITY = { AC25: 0.95, AC15: 0.95, DC3: 0.7, 'DC1.5': 0.45, none: 0 };
export class EnergyMeter {
  constructor() { this.drawKWh = 0; this.regenKWh = 0; this.auxKWh = 0; this.fuelL = 0; this.peakKW = 0; this.kw = 0; }
  // Ptr = mechanisch tractievermogen (W, ≥0), Pregen = mechanisch ED-remvermogen (W), aux in kW
  step(dt, Ptr, Pregen, auxKW, { eff = 0.86, traction = 'electric', supply = 'AC15', regen = true } = {}) {
    const h = dt / 3600;
    if (traction === 'electric') {
      const draw = Ptr / eff / 1000 + auxKW, back = regen ? Pregen * 0.82 * (RECEPTIVITY[supply] ?? 0.9) / 1000 : 0;
      this.drawKWh += draw * h; this.regenKWh += back * h; this.auxKWh += auxKW * h; this.kw = draw - back;
    } else if (traction === 'diesel') { const mech = Ptr / 1000 + auxKW; this.fuelL += mech * h / (10 * 0.36); this.auxKWh += auxKW * h; this.kw = mech; } // 10 kWh/l, totaalrendement ±36 %
    this.peakKW = Math.max(this.peakKW, this.kw);
  }
  get netKWh() { return this.drawKWh - this.regenKWh; }
  snapshot() { return { d: this.drawKWh, r: this.regenKWh, a: this.auxKWh, f: this.fuelL }; }
  restore(o) { if (!o) return; this.drawKWh = o.d || 0; this.regenKWh = o.r || 0; this.auxKWh = o.a || 0; this.fuelL = o.f || 0; }
}

// ---------------- spoorligging ----------------
// Plaatsvaste oneffenheden (deterministisch per s, zodat dezelfde plek altijd hetzelfde voelt). Amplitude naar spoorklasse:
// hogesnelheidsspoor ±0,6 mm, hoofdspoor ±1,2 mm, zijspoor/emplacement ±3 mm (geschat, orde van EN 13848-niveaus).
export function trackIrregularity(s, cls = 'main') {
  const A = cls === 'hsl' ? 0.0006 : cls === 'yard' ? 0.003 : 0.0012;
  const vert = A * (0.55 * Math.sin(s * 2 * Math.PI / 23.7 + 1.3) + 0.3 * Math.sin(s * 2 * Math.PI / 61.3) + 0.15 * Math.sin(s * 2 * Math.PI / 7.9 + 0.4));
  const lat = A * 0.8 * (0.6 * Math.sin(s * 2 * Math.PI / 31.1 + 2.1) + 0.4 * Math.sin(s * 2 * Math.PI / 13.3));
  return { vert, lat };
}
// Schok bij het berijden van een wissel (tongbegin, puntstuk): korte laterale/verticale impuls, groter in afbuigende stand.
export function switchShock(v, diverging) { const vk = Math.abs(v) * 3.6; return { lat: clamp(vk / 160, 0, 1) * (diverging ? 0.018 : 0.006), vert: clamp(vk / 160, 0, 1) * 0.004 }; }

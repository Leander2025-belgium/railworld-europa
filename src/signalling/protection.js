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

// ---------------- Nationale regels (6.0) ----------------
// Eén bron voor alles wat per land verschilt: beveiligingssysteem, dodemansinrichting (naam + tijden),
// seinvorm, snelheidsaanduiding bij het sein en de naam van elk seinbeeld. Interne seinbeelden blijven
// neutraal genummerd (Hp0 = stop, Ks1 = vrij, Ks2 = verwacht stop, Zs1 = toelating/rijden op zicht).
// Tijden zijn vereenvoudigde, plausibele waarden; geen officiële voorschriften (zie LIMITATIONS.md).
// t1 = lampje, t2 = zoemer/alarm, t3 = noodrem (seconden zonder bediening).
export const NATIONAL = {
  DE: { vig: { name: 'SIFA', t1: 30, t2: 32.5, t3: 35 }, style: 'ks', speedAtSignal: 'Zs3', aspects: { Hp0: 'Hp 0 (Halt)', Ks1: 'Ks 1 (Fahrt)', Ks2: 'Ks 2 (Halt erwarten)', Zs1: 'Zs 1 (Ersatzsignal)' } },
  AT: { vig: { name: 'SIFA', t1: 30, t2: 32.5, t3: 35 }, style: 'at', speedAtSignal: 'aspect', aspects: { Hp0: 'Halt', Ks1: 'Frei', Ks2: 'Vorsicht', Zs1: 'Ersatzsignal' }, speedAspect: 'Frei mit' },
  CH: { vig: { name: 'SIFA', t1: 30, t2: 32.5, t3: 35 }, style: 'ch', speedAtSignal: 'aspect', aspects: { Hp0: 'Halt', Ks1: 'Fahrt', Ks2: 'Warnung', Zs1: 'Hilfssignal' }, speedAspect: 'Fahrbegriff' },
  BE: { vig: { name: 'Dodeman', t1: 60, t2: 62.5, t3: 65 }, style: 'be', speedAtSignal: 'number', aspects: { Hp0: 'Rood', Ks1: 'Groen', Ks2: 'Dubbel geel', Zs1: 'Wit (toelating)' } },
  LU: { vig: { name: 'Veille', t1: 60, t2: 62.5, t3: 65 }, style: 'be', speedAtSignal: 'number', aspects: { Hp0: 'Rouge', Ks1: 'Vert', Ks2: 'Double jaune', Zs1: 'Blanc' } },
  NL: { vig: { name: 'Dodeman', t1: 60, t2: 62.5, t3: 65 }, style: 'nl', speedAtSignal: 'number', aspects: { Hp0: 'Rood', Ks1: 'Groen', Ks2: 'Geel', Zs1: 'Wit (op zicht)' } },
  FR: { vig: { name: 'VACMA', t1: 55, t2: 57.5, t3: 60 }, style: 'fr', speedAtSignal: 'none', aspects: { Hp0: 'Carré / sémaphore', Ks1: 'Voie libre', Ks2: 'Avertissement', Zs1: 'Rouge clignotant (marche à vue)' } },
  DK: { vig: { name: 'Dødmand', t1: 60, t2: 62.5, t3: 65 }, style: 'dk', speedAtSignal: 'aspect', aspects: { Hp0: 'Stop', Ks1: 'Kør', Ks2: 'Kør med forsigtighed', Zs1: 'Hvidt blink (forbikørsel)' }, speedAspect: 'Kør' },
  // 9.2: overige landen (seinvorm vereenvoudigd, zie SYSTEM_INFO in systems.js)
  GB: { vig: { name: 'DSD/DRA', t1: 60, t2: 62.5, t3: 65 }, style: 'gb', speedAtSignal: 'none', aspects: { Hp0: 'Danger (red)', Ks1: 'Clear (green)', Ks2: 'Caution (single yellow)', Zs1: 'Position light (proceed on sight)', YY: 'Preliminary caution (double yellow)' } },
  IT: { vig: { name: 'VACMA', t1: 55, t2: 57.5, t3: 60 }, style: 'it', speedAtSignal: 'none', aspects: { Hp0: 'Via impedita (rosso)', Ks1: 'Via libera (verde)', Ks2: 'Avviso (giallo)', Zs1: 'Avanzamento (bianco)' } },
  ES: { vig: { name: 'Hombre muerto', t1: 55, t2: 57.5, t3: 60 }, style: 'it', speedAtSignal: 'none', aspects: { Hp0: 'Parada', Ks1: 'Vía libre', Ks2: 'Anuncio de parada', Zs1: 'Rebase autorizado' } },
  SE: { vig: { name: 'Förarkontroll', t1: 60, t2: 62.5, t3: 65 }, style: 'se', speedAtSignal: 'none', aspects: { Hp0: 'Stopp', Ks1: 'Kör 80/fri', Ks2: 'Vänta stopp', Zs1: 'Rangering tillåten' } },
  PL: { vig: { name: 'Czuwak', t1: 60, t2: 62.5, t3: 65 }, style: 'osjd', speedAtSignal: 'none', aspects: { Hp0: 'S1 Stój', Ks1: 'S2 Jazda z największą dozwoloną prędkością', Ks2: 'S5 Następny semafor wskazuje Stój', Zs1: 'Sz sygnał zastępczy' } },
  CZ: { vig: { name: 'Živák', t1: 60, t2: 62.5, t3: 65 }, style: 'osjd', speedAtSignal: 'none', aspects: { Hp0: 'Stůj', Ks1: 'Volno', Ks2: 'Výstraha', Zs1: 'Přivolávací návěst' } },
  HU: { vig: { name: 'Éberségi', t1: 60, t2: 62.5, t3: 65 }, style: 'osjd', speedAtSignal: 'none', aspects: { Hp0: 'Megállj', Ks1: 'Szabad', Ks2: 'Megállj várható', Zs1: 'Hívójelzés' } },
};
export function nationalRules(cc) { return NATIONAL[cc] || NATIONAL.DE; }
export function aspectLabel(aspect, cc, speed, pre) { const N = nationalRules(cc); if (pre && aspect === 'Ks1' && N.aspects.YY) aspect = 'YY'; const base = N.aspects[aspect] || aspect; if (!speed || aspect === 'Hp0') return base;
  if (N.speedAtSignal === 'Zs3') return base + ' · Zs 3 ' + speed; if (N.speedAspect && aspect === 'Ks1') return N.speedAspect + ' ' + speed; return base + ' · ' + speed; }

// ---------------- SIFA / dodemansinrichting ----------------
export class SIFA {
  constructor() { this.t = 0; this.state = 'ok'; this.enabled = true; this.configure('DE'); }
  configure(cc) { const v = nationalRules(cc).vig; this.name = v.name; this.t1 = v.t1; this.t2 = v.t2; this.t3 = v.t3; this.cc = cc; }
  activity() { this.t = 0; if (this.state !== 'brake') this.state = 'ok'; }
  ack() { this.t = 0; if (this.state !== 'brake') this.state = 'ok'; }
  step(dt, v) {
    if (!this.enabled || Math.abs(v) < 1) { this.t = 0; if (this.state !== 'brake') this.state = 'ok'; return; }
    this.t += dt;
    if (this.t > this.t3) this.state = 'brake'; else if (this.t > this.t2) this.state = 'buzzer'; else if (this.t > this.t1) this.state = 'light';
  }
  release(v) { if (this.state === 'brake' && Math.abs(v) < 0.1) { this.state = 'ok'; this.t = 0; } }
}

// ---------------- Nationale systemen (v3, vereenvoudigd) ----------------
// Keuze per land (route.countryAt) en spoorwijdte. DE/AT gebruiken PZB/LZB hierboven.
export const ATP_BY_COUNTRY = { DE: 'PZB', AT: 'PZB', BE: 'TBL1+', NL: 'ATB-EG', LU: 'ETCS', DK: 'ATC', CH: 'ZUB', FR: 'KVB' };
export function atpFor(cc, narrow) { if (cc === 'CH' && narrow) return 'ZSI 127'; return ATP_BY_COUNTRY[cc] || 'PZB'; }
const ATB_CODES = [40, 60, 80, 130, 140];
export class NationalATP {
  constructor(sys) { this.sys = sys; this.reset(); }
  reset() { Object.assign(this, { emergency: false, reason: '', waitAck: false, ackDeadline: 0, warn: false, warnT: 0, vPerm: Infinity, code: null, service: false, cautionDist: null, lampT: 0 }); }
  get continuous() { return this.sys === 'ETCS' || this.sys === 'ATC' || this.sys === 'ZSI 127' || this.sys === 'KVB'; }
  trip(r) { if (!this.emergency) { this.emergency = true; this.reason = this.sys + ': ' + r; } }
  // baken/magneet aan een sein: 1000 = voorsein op 'verwachten stop', 500 = 250 m voor rood sein, 2000 = rood sein
  magnet(hz, active, st, befehl) {
    if (!active) return; const vk = Math.abs(st.v) * 3.6;
    if (this.sys === 'TBL1+') {
      if (hz === 1000) { this.waitAck = true; this.ackDeadline = 3; this.cautionDist = 0; }
      if (hz === 500 && vk > 40) this.trip(`snelheid ${Math.round(vk)} > 40 km/h vóór rood sein`);
      if (hz === 2000 && !(befehl && vk <= 40)) this.trip('rood sein gepasseerd');
    } else if (this.sys === 'ATB-EG') { if (hz === 2000 && vk > 40 && !befehl) this.trip('ATB-Vv: rood sein gepasseerd boven 40 km/h'); }
    else if (this.sys === 'ZUB' && hz === 2000 && !befehl) this.trip('Signum/ZUB: Halt überfahren');
    else if (this.continuous && hz === 2000 && !befehl) this.trip('rood sein / End of Authority gepasseerd');
  }
  ack() { if (this.waitAck) { this.waitAck = false; return true; } if (this.warn) { this.warnT = -99; return true; } return false; }
  release(v) { if (this.emergency && Math.abs(v) < 0.1) { this.emergency = false; this.reason = ''; return true; } return false; }
  // lim = actuele lijnsnelheid, targets = [{dist, v}] (snelheidsdalingen en rode seinen)
  step(dt, st, lim, targets, auto) {
    const vk = Math.abs(st.v) * 3.6; this.lampT += dt; this.service = false;
    if (this.waitAck) { if (auto) this.waitAck = false; else if ((this.ackDeadline -= dt) <= 0) { this.waitAck = false; this.trip('gele bevestiging niet gegeven'); } }
    if (this.sys === 'ATB-EG') { // continue snelheidscode; bel bij overschrijding, remmen binnen 2 s of noodrem
      let c = ATB_CODES.find(x => x >= lim) ?? Infinity; for (const t of targets) if (t.dist < 1200) c = Math.min(c, ATB_CODES.find(x => x >= t.v) ?? 40);
      this.code = c; this.vPerm = c;
      if (vk > c + 3) { if (!this.warn) { this.warn = true; this.warnT = 0; } this.warnT += dt; if (this.warnT > 2 && !(st.ctl.brake > 0.3) && !auto) this.trip(`snelheidscode ${c} overschreden`); if (auto) this.service = true; }
      else this.warn = false;
      return;
    }
    if (this.continuous) { // remcurve zoals ETCS/ATC: vPerm uit doelen, eerst bedrijfsremming, daarna noodrem
      const b = this.sys === 'ZSI 127' ? 0.45 : 0.55; let vp = lim;
      for (const t of targets) vp = Math.min(vp, Math.sqrt(Math.max(0, (t.v / 3.6) ** 2 + 2 * b * Math.max(0, t.dist - 25))) * 3.6);
      this.vPerm = vp; this.warn = vk > vp + 2; this.service = vk > vp + 5; if (vk > vp + 12) this.trip(`remcurve overschreden (${Math.round(vk)} > ${Math.round(vp)} km/h)`);
      return;
    }
    if (this.cautionDist != null) { this.cautionDist += Math.abs(st.v) * dt; if (this.cautionDist > 1500) this.cautionDist = null; }
    this.vPerm = Infinity; this.warn = false;
  }
  lamps() { const blink = Math.floor(this.lampT * 2) % 2 === 0; return { sys: this.sys, ack: this.waitAck && blink, warn: this.warn, service: this.service, emergency: this.emergency, code: this.code, vPerm: Number.isFinite(this.vPerm) ? Math.round(this.vPerm) : null }; }
}

// Duitse treinbeïnvloeding (vereenvoudigd maar functioneel): PZB 90 (Zugart O), LZB en SIFA.
import { _t } from '../core/i18n.js';
import { clamp } from '../core/util.js';

// ---------------- PZB 90 (9.6.1: PZB 5.0) ----------------
// Bewakingswaarden per Zugart naar de algemeen gepubliceerde PZB 90-kenmerken (BRH-klassen O > 110, M 66–110, U < 66).
// BENADERINGEN (niet getoetst aan Ril 483.0111): de omschakeltijd 15 s / 10 km/h voor alle Zugarten, de tolerantie +1 km/h,
// de lampenpatronen en de keuze van de Zugart uit de treingegevens (zie LIMITATIONS.md 9.6.1).
export const PZB_ZUGART = {
  O: { lamp: 85, v1000: [165, 85], t1000: 23, v500: [65, 45] },
  M: { lamp: 70, v1000: [125, 70], t1000: 29, v500: [50, 35] },
  U: { lamp: 55, v1000: [105, 55], t1000: 38, v500: [40, 25] },
};
export const PZB_RESTR = { v1000: 45, v500: 25, vUm: 10, tUm: 15, d1000: 1250, dFrei: 700, d500: 250, dCurve500: 153, tAck: 4, tol: 1 };
// Zugart uit de treingegevens: expliciet (phys.pzbZugart), goederen/G-rem → U, snelle reizigerstreinen (≥ 140 km/h of ep-rem) → O, anders M
export function zugartFor(spec) {
  const p = spec?.phys || spec || {}; if (p.pzbZugart && PZB_ZUGART[p.pzbZugart]) return p.pzbZugart;
  if (p.brakeSystem === 'G' || spec?.freight || spec?.kind === 'freight') return 'U';
  if ((p.vmax || 0) >= 140 || p.brakeSystem === 'ep') return 'O'; return 'M';
}
export class PZB {
  constructor(zugart = 'O') { this.zugart = PZB_ZUGART[zugart] ? zugart : 'O'; this.log = []; this.clock = 0; this.reset(); }
  reset() { Object.assign(this, { m1000: null, m500: null, waitAck: false, ackDeadline: 0, emergency: false, reason: '', restrictive: false, slowT: 0, befehlHeld: false, lampTime: 0, suppressed: false, trip0: null }); }
  get Z() { return PZB_ZUGART[this.zugart]; }
  setZugart(z) { if (PZB_ZUGART[z]) this.zugart = z; }
  ev(code, vars = {}) { this.log.push({ t: this.clock, sys: 'PZB', code, ...vars }); if (this.log.length > 40) this.log.shift(); }
  // magneet gepasseerd (active = beperkend). Onder LZB-geleiding worden PZB-beïnvloedingen onderdrukt (zoals in het echte systeem).
  magnet(hz, active, st) {
    if (!active) return; const vk = Math.abs(st.v) * 3.6;
    if (this.suppressed) { this.ev('pzb.suppressed', { hz }); return; }
    if (hz === 1000) { this.m1000 = { t: 0, dist: 0 }; this.slowT = 0; this.ackDeadline = PZB_RESTR.tAck; this.waitAck = true; this.ev('pzb.m1000', { v: Math.round(vk) }); }
    else if (hz === 500) { this.m500 = { dist: 0 }; this.ev('pzb.m500', { v: Math.round(vk) }); }
    else if (hz === 2000) { if (this.befehlHeld && vk <= 40) this.ev('pzb.befehlPass', { v: Math.round(vk) }); else this.trip('2000 Hz: Halt zeigendes Signal überfahren', 'pzb.trip2000', { v: Math.round(vk), lim: 0, zone: '2000' }); }
  }
  wachsam() { if (this.waitAck) { this.waitAck = false; this.ev('pzb.ack'); return true; } return false; }
  // Freitaste: {ok, action ('reset'|'frei'|null), code} – ongeldige bediening heeft geen effect (wordt wel gelogd met reden)
  frei(v) {
    const r = this.canFrei(v); if (!r.ok) { this.ev('pzb.freiInvalid', { why: r.code, rest: r.rest }); return null; }
    if (r.action === 'reset') { this.emergency = false; this.reason = ''; this.ev('pzb.reset'); return 'reset'; }
    this.m1000 = null; this.restrictive = false; this.slowT = 0; this.ev('pzb.frei'); return 'frei';
  }
  canFrei(v) {
    if (this.emergency) return Math.abs(v) < 0.1 ? { ok: true, action: 'reset' } : { ok: false, code: 'pzb.why.moving' };
    if (this.m500) return { ok: false, code: 'pzb.why.in500' };
    if (this.m1000) return this.m1000.dist >= PZB_RESTR.dFrei ? { ok: true, action: 'frei' } : { ok: false, code: 'pzb.why.before700', rest: Math.ceil(PZB_RESTR.dFrei - this.m1000.dist) };
    return { ok: false, code: 'pzb.why.none' };
  }
  trip(reason, code = 'pzb.trip', vars = {}) { if (!this.emergency) { this.emergency = true; this.reason = reason; this.trip0 = { code, ...vars, restrictive: this.restrictive, zugart: this.zugart }; this.ev(code, vars); } }
  // bewaakte snelheid (km/h) + zone en de eindwaarde van de lopende curve; Infinity = geen bewaking
  limitInfo() {
    const Z = this.Z, R = PZB_RESTR; let v = Infinity, zone = null, end = null;
    if (this.suppressed) return { v, zone: 'lzb', end };
    if (this.m1000) { if (this.restrictive) { v = R.v1000; zone = 'r1000'; end = { v: R.v1000, dist: 0 }; }
      else { const [a, b] = Z.v1000, k = Math.min(1, this.m1000.t / Z.t1000); v = Math.max(b, a - (a - b) * k); zone = '1000'; end = { v: b, sec: Math.max(0, Z.t1000 - this.m1000.t) }; } }
    if (this.m500) { const k = Math.min(1, this.m500.dist / R.dCurve500); const [a, b] = Z.v500; const w = this.restrictive ? R.v500 : a - (a - b) * k; if (w < v) { v = w; zone = this.restrictive ? 'r500' : '500'; end = { v: this.restrictive ? R.v500 : b, dist: Math.max(0, R.dCurve500 - this.m500.dist) }; } }
    return { v, zone, end, restDist: this.m1000 ? Math.max(0, R.d1000 - this.m1000.dist) : this.m500 ? Math.max(0, R.d500 - this.m500.dist) : 0 };
  }
  limit() { return this.limitInfo().v; }
  step(dt, st, auto) {
    const v = Math.abs(st.v), dd = v * dt, R = PZB_RESTR; this.lampTime += dt;
    if (this.waitAck) { if (auto) { this.waitAck = false; this.ev('pzb.autoAck'); } else { this.ackDeadline -= dt; if (this.ackDeadline <= 0) { this.waitAck = false; this.trip('Wachsamkeitstaste nicht betätigt', 'pzb.tripAck', { v: Math.round(v * 3.6) }); } } }
    if (this.suppressed) return;
    if (this.m1000) { this.m1000.t += dt; this.m1000.dist += dd; }
    if (this.m500) { this.m500.dist += dd; }
    if ((this.m1000 || this.m500) && !this.restrictive) { if (v * 3.6 < R.vUm) { this.slowT += dt; if (this.slowT > R.tUm) { this.restrictive = true; this.ev('pzb.restr'); } } else this.slowT = 0; }
    if (this.m500 && this.m500.dist > R.d500) { this.m500 = null; this.ev('pzb.end500'); }
    if (this.m1000 && this.m1000.dist > R.d1000 && !this.m500) { this.m1000 = null; if (this.restrictive) this.ev('pzb.restrEnd'); this.restrictive = false; this.ev('pzb.end1000'); }
    if (!this.m1000 && !this.m500 && this.restrictive) this.restrictive = false;
    const L = this.limitInfo();
    if (v * 3.6 > L.v + R.tol) this.trip(`Geschwindigkeitsüberschreitung (${Math.round(v * 3.6)} > ${Math.round(L.v)} km/h)`, 'pzb.tripOver', { v: Math.round(v * 3.6), lim: Math.round(L.v), zone: L.zone });
  }
  // lampen: Zugart-lamp vast in de grondstand, knippert tijdens 1000/500 Hz-bewaking; restrictief: 70/85 wisselend;
  // 1000 Hz-lamp de eerste 700 m, 500 Hz-lamp tijdens de 500 Hz-bewaking; Befehl wit zolang de toets ingedrukt is.
  lamps() {
    const blink = Math.floor(this.lampTime * 2) % 2 === 0, z = this.Z.lamp, mon = !!(this.m1000 || this.m500) && !this.suppressed;
    const L = { l85: false, l70: false, l55: false };
    if (this.restrictive && mon) { L.l85 = blink; L.l70 = !blink; }
    else L['l' + z] = mon ? blink : !this.suppressed;
    return { ...L, h1000: !!(this.m1000 && this.m1000.dist < PZB_RESTR.dFrei) && !this.suppressed, h500: !!this.m500 && !this.suppressed, befehl: this.befehlHeld, emergency: this.emergency, zugart: this.zugart,
      pattern: this.emergency ? 'trip' : this.suppressed ? 'lzb' : this.restrictive && mon ? 'restr' : this.m500 ? '500' : this.m1000 ? '1000' : 'base' };
  }
  snapshot() { return { z: this.zugart, m1000: this.m1000 && { ...this.m1000 }, m500: this.m500 && { ...this.m500 }, restrictive: this.restrictive, slowT: this.slowT, waitAck: this.waitAck, ackDeadline: this.ackDeadline, emergency: this.emergency, reason: this.reason, trip0: this.trip0, log: this.log.slice(-20) }; }
  restore(o) { if (!o) return; this.zugart = PZB_ZUGART[o.z] ? o.z : this.zugart; Object.assign(this, { m1000: o.m1000 || null, m500: o.m500 || null, restrictive: !!o.restrictive, slowT: o.slowT || 0, waitAck: !!o.waitAck, ackDeadline: o.ackDeadline || 0, emergency: !!o.emergency, reason: o.reason || '', trip0: o.trip0 || null, log: o.log || [] }); }
}

// ---------------- LZB ----------------
// Berekent toegestane snelheid uit doelen (seinen op stop, snelheidsdalingen) met remcurve.
export class LZB {
  constructor() { this.on = true; this.active = false; this.target = null; this.vPerm = 0; this.emergency = false; this.service = false; this.end = false; }
  update(st, targets, inArea, equipped, bTrain = Infinity) {
    this.end = this.active && !inArea; this.active = equipped && this.on && inArea;
    if (!this.active) { this.service = false; return; }
    const b = Math.min(0.5, bTrain); let best = null, vp = Infinity; this.b = b;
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
  AT: { vig: { name: 'SIFA', t1: 30, t2: 32.5, t3: 35 }, style: 'at', speedAtSignal: 'aspect', aspects: { Hp0: 'Halt', Ks1: 'Frei', Ks2: 'Vorsicht', Zs1: 'Ersatzsignal' }, speedAspect: _t('Frei mit') },
  CH: { vig: { name: 'SIFA', t1: 30, t2: 32.5, t3: 35 }, style: 'ch', speedAtSignal: 'aspect', aspects: { Hp0: 'Halt', Ks1: 'Fahrt', Ks2: 'Warnung', Zs1: 'Hilfssignal' }, speedAspect: 'Fahrbegriff' },
  BE: { vig: { name: 'Dodeman', t1: 60, t2: 62.5, t3: 65 }, style: 'be', speedAtSignal: 'number', aspects: { Hp0: 'Rood', Ks1: 'Groen', Ks2: _t('Dubbel geel'), Zs1: _t('Wit (toelating)') } },
  LU: { vig: { name: 'Veille', t1: 60, t2: 62.5, t3: 65 }, style: 'be', speedAtSignal: 'number', aspects: { Hp0: 'Rouge', Ks1: 'Vert', Ks2: 'Double jaune', Zs1: 'Blanc' } },
  NL: { vig: { name: 'Dodeman', t1: 60, t2: 62.5, t3: 65 }, style: 'nl', speedAtSignal: 'number', aspects: { Hp0: 'Rood', Ks1: 'Groen', Ks2: 'Geel', Zs1: _t('Wit (op zicht)') } },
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
      if (hz === 500 && vk > 40) this.trip(`snelheid ${Math.round(vk)} > ${_t('40 km/h vóór rood sein')}`);
      if (hz === 2000 && !(befehl && vk <= 40)) this.trip(_t('rood sein gepasseerd'));
    } else if (this.sys === 'ATB-EG') { if (hz === 2000 && vk > 40 && !befehl) this.trip(_t('ATB-Vv: rood sein gepasseerd boven 40 km/h')); }
    else if (this.sys === 'ZUB' && hz === 2000 && !befehl) this.trip('Signum/ZUB: Halt überfahren');
    else if (this.continuous && hz === 2000 && !befehl) this.trip(_t('rood sein / End of Authority gepasseerd'));
  }
  ack() { if (this.waitAck) { this.waitAck = false; return true; } if (this.warn) { this.warnT = -99; return true; } return false; }
  release(v) { if (this.emergency && Math.abs(v) < 0.1) { this.emergency = false; this.reason = ''; return true; } return false; }
  // lim = actuele lijnsnelheid, targets = [{dist, v}] (snelheidsdalingen en rode seinen)
  step(dt, st, lim, targets, auto) {
    const vk = Math.abs(st.v) * 3.6; this.lampT += dt; this.service = false;
    if (this.waitAck) { if (auto) this.waitAck = false; else if ((this.ackDeadline -= dt) <= 0) { this.waitAck = false; this.trip(_t('gele bevestiging niet gegeven')); } }
    if (this.sys === 'ATB-EG') { // continue snelheidscode; bel bij overschrijding, remmen binnen 2 s of noodrem
      let c = ATB_CODES.find(x => x >= lim) ?? Infinity; for (const t of targets) if (t.dist < 1200) c = Math.min(c, ATB_CODES.find(x => x >= t.v) ?? 40);
      this.code = c; this.vPerm = c;
      if (vk > c + 3) { if (!this.warn) { this.warn = true; this.warnT = 0; } this.warnT += dt; if (this.warnT > 2 && !(st.ctl.brake > 0.3) && !auto) this.trip(`snelheidscode ${c} overschreden`); if (auto) this.service = true; }
      else this.warn = false;
      return;
    }
    if (this.continuous) { // remcurve zoals ETCS/ATC: vPerm uit doelen, eerst bedrijfsremming, daarna noodrem
      const b0 = this.sys === 'ZSI 127' ? 0.45 : 0.55, b = Number.isFinite(this.bTrain) && this.bTrain > 0 ? Math.min(b0, this.bTrain * 0.9) : b0; let vp = lim;
      for (const t of targets) vp = Math.min(vp, Math.sqrt(Math.max(0, (t.v / 3.6) ** 2 + 2 * b * Math.max(0, t.dist - 25))) * 3.6);
      this.vPerm = vp; this.warn = vk > vp + 2; this.service = vk > vp + 5; if (vk > vp + 12) this.trip(`${_t('remcurve overschreden (')}${Math.round(vk)} > ${Math.round(vp)} km/h)`);
      return;
    }
    if (this.cautionDist != null) { this.cautionDist += Math.abs(st.v) * dt; if (this.cautionDist > 1500) this.cautionDist = null; }
    this.vPerm = Infinity; this.warn = false;
  }
  lamps() { const blink = Math.floor(this.lampT * 2) % 2 === 0; return { sys: this.sys, ack: this.waitAck && blink, warn: this.warn, service: this.service, emergency: this.emergency, code: this.code, vPerm: Number.isFinite(this.vPerm) ? Math.round(this.vPerm) : null }; }
}

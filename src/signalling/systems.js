// 9.2 Railway Signalling 3.0 – landspecifieke treinbeïnvloeding.
// Register met per systeem het implementatieniveau, zodat volledig gemodelleerde systemen en vereenvoudigde
// simulaties duidelijk van elkaar te onderscheiden zijn (ook in het spel en in LIMITATIONS.md).
//   'uitgebreid'    = alle hoofdfuncties die de speler merkt (waarschuwen, bevestigen, bewaken, ingrijpen)
//   'vereenvoudigd' = het principe (intermitterend of continu, bevestigen, ingrijpen) met benaderde tijden/snelheden
// Geen enkel systeem is een gecertificeerde nabootsing; tijden en curves zijn plausibele, gedocumenteerde benaderingen.
import { _t , trMap } from '../core/i18n.js';
import { clamp } from '../core/util.js';

export const SYSTEM_INFO = {
  'PZB':      { cc: 'DE/AT', type: 'intermitterend', level: 'uitgebreid', what: '1000/500/2000 Hz, Wachsam, Frei, Befehl, bewaakte snelheden Zugart O, restriktiv' },
  'LZB':      { cc: 'DE/AT/ES', type: 'continu', level: 'vereenvoudigd', what: 'remcurve naar doelen tot 9 km, bedrijfs- en noodremming' },
  'TBL1+':    { cc: 'BE', type: 'intermitterend', level: 'uitgebreid', what: 'bevestiging (3 s) bij beperkend voorsein met geheugenlamp tot het hoofdsein, 40 km/h-controle bij het baken 300 m vóór rood, noodrem bij rood sein (behalve toelating ≤ 40), herbewapenen pas bij stilstand' },
  'ATB-EG':   { cc: 'NL', type: 'continu (codes)', level: 'uitgebreid', what: 'snelheidscodes 40/60/80/130/140, gong bij hogere code, bel bij lagere code, remcriterium (≥ 0,35 m/s² of remkraan ≥ 30 % binnen 2 s), remingreep tot onder de code met opheffen via bevestiging, ATB-Vv-remcurve vóór rood' },
  'ZUB':      { cc: 'CH', type: 'intermitterend', level: 'uitgebreid', what: 'Signum-waarschuwing bij Warnung (bevestigen binnen 4 s), ZUB-remcurve naar Halt met vrijgavesnelheid 40/25 km/h, overschrijding +5 waarschuwing en +10 noodrem, Signum-Haltstopp' },
  'ZSI 127':  { cc: 'CH (smalspoor)', type: 'continu', level: 'vereenvoudigd', what: 'remcurve' },
  'KVB':      { cc: 'FR/LU', type: 'continu (remcurve)', level: 'uitgebreid', what: 'lijnsnelheid en remcurven naar snelheidsdalingen en het gesloten sein (vrijgavesnelheid 30 km/h, laatste 150 m 10 km/h), VISU-display 000/00/b/FU, survitesse +5 alarm, +10 noodrem (FU), herbewapenen bij stilstand' },
  'TVM 430':  { cc: 'FR/BE (LGV/HSL)', type: 'cabinesignalisatie', level: 'uitgebreid', what: 'bloksnelheden 300/270/230/170/80/000 in de cabine, aankondiging (knipperend), bewaking en noodrem' },
  'ETCS L2':  { cc: 'EU-HSL', type: 'cabinesignalisatie', level: 'uitgebreid', what: 'Movement Authority tot het volgende rode sein, MRSP, remcurves P/W/SBI/EBI, releasesnelheid, DMI, bedrijfs- en noodremming' },
  'AWS/TPWS': { cc: 'GB', type: 'intermitterend', level: 'uitgebreid', what: 'AWS: bel bij groen, hoorn bij beperkend sein met bevestiging binnen 2,7 s; TPWS: OSS (snelheidssensor vóór rood) en TSS (rood sein)' },
  'SCMT':     { cc: 'IT', type: 'intermitterend (balises)', level: 'vereenvoudigd', what: 'remcurve na beperkende balise, stop bij rood' },
  'ATC-2':    { cc: 'SE', type: 'intermitterend (balises)', level: 'vereenvoudigd', what: 'remcurve met doelsnelheid, stop bij rood' },
  'ATC':      { cc: 'DK', type: 'intermitterend (balises)', level: 'vereenvoudigd', what: 'remcurve' },
  'SHP':      { cc: 'PL', type: 'intermitterend', level: 'vereenvoudigd', what: 'waakzaamheidscontrole bij elk voorsein (bevestigen binnen 5 s), anders noodrem' },
  'LS':       { cc: 'CZ', type: 'continu (codes)', level: 'vereenvoudigd', what: 'cabinecodes vrij/verwacht/stop, bevestigen bij beperkende code' },
  'EVM':      { cc: 'HU', type: 'continu (codes)', level: 'vereenvoudigd', what: 'snelheidscodes, bevestigen bij beperking' },
  'ASFA':     { cc: 'ES', type: 'intermitterend', level: 'vereenvoudigd', what: 'bevestiging binnen 3 s bij voorsein in waarschuwing, snelheidsbewaking, stop bij rood' },
};

const NAT = { DE: 'PZB', AT: 'PZB', BE: 'TBL1+', NL: 'ATB-EG', LU: 'KVB', CH: 'ZUB', FR: 'KVB', GB: 'AWS/TPWS', IT: 'SCMT', SE: 'ATC-2', DK: 'ATC', PL: 'SHP', CZ: 'LS', HU: 'EVM', ES: 'ASFA' };
// Keuze per positie: hogesnelheidsdelen (lijnsnelheid ≥ 220 km/h, of ≥ 200 km/h waar de route ETCS vermeldt) gebruiken
// cabinesignalisatie: TVM 430 in FR en op de Belgische HSL 1 (route vermeldt TVM), anders ETCS L2 als de trein het heeft.
// Overal anders het nationale systeem; DE/AT blijven PZB (LZB/ETCS daarboven via LZB-gebieden).
export function atpForPosition(cc, { narrow = false, protection = '', lineKmh = 0, trainEtcs = false } = {}) {
  if (cc === 'CH' && narrow) return 'ZSI 127';
  const prot = String(protection || '');
  if ((cc === 'FR' || cc === 'BE') && /TVM/.test(prot) && lineKmh >= 220) return 'TVM 430';
  if (cc !== 'DE' && cc !== 'AT' && /ETCS/.test(prot) && lineKmh >= 200 && trainEtcs) return 'ETCS L2';
  if (cc === 'IT' && /ETCS L2/.test(prot) && trainEtcs) return 'ETCS L2';
  return NAT[cc] || 'PZB';
}
export const NEW_SYSTEMS = new Set(['TBL1+', 'ATB-EG', 'KVB', 'ZUB', 'TVM 430', 'ETCS L2', 'AWS/TPWS', 'SCMT', 'ATC-2', 'SHP', 'LS', 'EVM', 'ASFA']);

// ---------------- ETCS-remcurven ----------------
// Vereenvoudigde ETCS-supervisie (naar SUBSET-026 hfst. 3.13, sterk benaderd): EBD naar het Supervised Location (EoA + overlap),
// verschuivingen in tijd voor EBI (2 s), SBI (4 s), W (6 s) en P (8 s); plafondbewaking met dV-marges; releasesnelheid 40 km/h.
const kmh = (ms) => ms * 3.6;
export function etcsMargins(vk) { const t = clamp((vk - 110) / 100, 0, 1); return { w: 4 + t * 1, sbi: 5.5 + t * 4.5, ebi: 7.5 + t * 7.5 }; }
export function etcsCurves(targets, lim, b = 0.6) {
  // targets: [{dist, v (km/h), eoa?}] ; resultaat: snelheden (km/h) op de huidige positie voor de curves
  let P = lim, W = lim + etcsMargins(lim).w, SBI = lim + etcsMargins(lim).sbi, EBI = lim + etcsMargins(lim).ebi, tgt = null, rel = null;
  for (const t of targets) {
    const svl = t.eoa ? t.dist + 50 : t.dist; const vt = (t.v || 0) / 3.6;
    const at = (shiftS) => { // snelheid v waarbij v·shift + afstand tot curve = svl → los op voor v (vast punt, 3 iteraties)
      let v = Math.sqrt(vt * vt + 2 * b * Math.max(0, svl)); for (let k = 0; k < 3; k++) v = Math.sqrt(vt * vt + 2 * b * Math.max(0, svl - v * shiftS)); return kmh(v); };
    const p = at(8), w = at(6), sbi = at(4), ebi = at(2);
    if (p < P) { P = p; W = Math.min(W, w); SBI = Math.min(SBI, sbi); EBI = Math.min(EBI, ebi); tgt = t; }
    if (t.eoa) rel = 40;
  }
  if (rel != null && tgt?.eoa && tgt.dist < 450 && tgt.dist > 0) { P = Math.max(P, rel); W = Math.max(W, rel + 2); SBI = Math.max(SBI, rel + 3); EBI = Math.max(EBI, rel + 5); }
  return { P, W, SBI, EBI, target: tgt, release: rel };
}

// ---------------- ATP 9.2 ----------------
// Zelfde interface als NationalATP (protection.js): magnet(), ack(), release(), step(), lamps(), emergency/service/waitAck/vPerm.
const TVM_STEPS = [300, 270, 230, 170, 80, 0];
const LS_CODES = trMap({ free: 'vrij', caution: 'verwacht stop', stop: 'stop' });
export const ATB_CODES = [40, 60, 80, 130, 140];
// remcurve-snelheid (km/h) op afstand d (m) tot een doel met doelsnelheid vt (km/h) en vertraging b (m/s²)
export const curveKmh = (d, vt, b) => kmh(Math.sqrt((vt / 3.6) ** 2 + 2 * b * Math.max(0, d)));
export class ATP92 {
  constructor(sys) { this.sys = sys; this.reset(); this.info = SYSTEM_INFO[sys]; }
  reset() { Object.assign(this, { emergency: false, reason: '', waitAck: false, ackDeadline: 0, warn: false, warnT: 0, vPerm: Infinity, service: false, lampT: 0, code: null, aws: null, awsT: 0, curveT: null, curveDist: 0, dmi: null, lastBell: 0, sounds: [], mem: null, vv: null, atbLatch: false, atbBellT: 0, prevV: null, decel: 0, kvb: '---', zub: null }); }
  get continuous() { return this.sys === 'ETCS L2' || this.sys === 'TVM 430' || this.sys === 'LS' || this.sys === 'EVM'; }
  // 9.6.1: remcurve nooit strenger dan wat de trein werkelijk kan remmen (treingegevens, zoals ETCS/LZB/KVB met treinremgegevens)
  bt(b) { return Number.isFinite(this.bTrain) && this.bTrain > 0 ? Math.min(b, this.bTrain * 0.9) : b; }
  trip(r) { if (!this.emergency) { this.emergency = true; this.reason = this.sys + ': ' + r; this.sounds.push('trip'); } }
  // magneet/baken; sg = het hoofdsein waar het om gaat (met .aspect, .pre); active = beperkend volgens de baan
  magnet(hz, active, st, befehl, sg) {
    const vk = Math.abs(st.v) * 3.6, asp = sg?.aspect;
    switch (this.sys) {
      case 'AWS/TPWS':
        if (hz === 500 && sg) { // AWS-magneet ±180 m (hier 250 m) vóór elk sein + TPWS-OSS vóór rood
          if (asp === 'Ks1' && !sg.pre) { this.sounds.push('bell'); this.aws = 'clear'; }
          else { this.sounds.push('horn'); this.aws = 'warn'; this.waitAck = true; this.ackDeadline = 2.7; }
          if (asp === 'Hp0' && vk > 40 && !befehl) this.trip(_t('TPWS OSS: {v} km/h vóór rood sein', { v: Math.round(vk) }));
        }
        if (hz === 2000 && active && !befehl) this.trip(_t('TPWS TSS: sein op gevaar gepasseerd (SPAD)'));
        break;
      case 'SCMT': case 'ATC-2':
        if (hz === 1000 && active) { this.curveT = 0; this.curveDist = 0; this.sounds.push('beep'); }
        if (hz === 2000 && active && !befehl) this.trip(_t('stop bij rood sein'));
        break;
      case 'SHP': // waakzaamheidscontrole bij elk voorsein, ongeacht het seinbeeld
        if (hz === 1000) { this.waitAck = true; this.ackDeadline = 5; this.sounds.push('beep'); }
        if (hz === 2000 && active && !befehl) this.trip(_t('rood sein gepasseerd'));
        break;
      case 'ASFA':
        if (hz === 1000 && active) { this.waitAck = true; this.ackDeadline = 3; this.curveT = 0; this.curveDist = 0; this.sounds.push('beep'); }
        if (hz === 500 && active && vk > 60) this.trip(`${Math.round(vk)} > ${_t('60 km/h bij baken vóór rood')}`);
        if (hz === 2000 && active && !befehl) this.trip(_t('rood sein gepasseerd'));
        break;
      case 'TBL1+':
        if (hz === 1000 && active) { this.waitAck = true; this.ackDeadline = 3; this.mem = { dist: 0 }; this.sounds.push('beep'); } // beperkend voorsein: bevestigen + geheugen
        if (hz === 500 && active && vk > 40 && !befehl) this.trip(`snelheid ${Math.round(vk)} > ${_t('40 km/h bij baken vóór rood sein')}`);
        if (hz === 2000) { if (active && !(befehl && vk <= 40)) this.trip(_t('rood sein gepasseerd')); if (!active) this.mem = null; }
        break;
      case 'ATB-EG':
        if (hz === 500 && active) this.vv = { sg }; // ATB-Vv: remcurve naar het rode sein
        if (hz === 2000) { if (active && vk > 40 && !befehl) this.trip(_t('ATB-Vv: rood sein gepasseerd boven 40 km/h')); this.vv = null; }
        break;
      case 'ZUB':
        if (hz === 1000 && active) { this.waitAck = true; this.ackDeadline = 4; this.zub = { dist: 0 }; this.sounds.push('horn'); } // Signum-Warnung
        if (hz === 2000) { if (active && !befehl) this.trip('Signum/ZUB: Halt überfahren'); this.zub = null; }
        break;
      case 'KVB':
        if (hz === 2000 && active && !befehl) this.trip('KVB: franchissement du signal fermé (FU)');
        break;
      case 'LS': case 'EVM': case 'TVM 430': case 'ETCS L2':
        if (hz === 2000 && active && !befehl) this.trip(this.sys === 'ETCS L2' ? _t('End of Authority gepasseerd (trip)') : _t('rood/000 gepasseerd'));
        break;
    }
  }
  ack() { if (this.sys === 'ATB-EG' && this.atbLatch) { if (this.overCode) return false; this.atbLatch = false; this.sounds.push('beep'); return true; } if (this.waitAck) { this.waitAck = false; if (this.sys === 'AWS/TPWS') this.aws = 'ack'; return true; } if (this.warn) { this.warnT = -99; return true; } return false; }
  release(v) { if (this.emergency && Math.abs(v) < 0.1) { this.emergency = false; this.reason = ''; return true; } return false; }
  step(dt, st, lim, targets, auto) {
    const vk = Math.abs(st.v) * 3.6; this.lampT += dt; this.service = false; this.warn = false;
    if (this.waitAck) { if (auto) this.ack(); else if ((this.ackDeadline -= dt) <= 0) { this.waitAck = false; this.trip(this.sys === 'AWS/TPWS' ? _t('AWS-waarschuwing niet bevestigd') : _t('bevestiging niet gegeven')); } }
    const red = targets.filter(t => t.kind === 'signal' && t.v === 0).sort((a, b) => a.dist - b.dist)[0] || null;
    if (this.prevV != null && dt > 0) this.decel += (((this.prevV - Math.abs(st.v)) / dt) - this.decel) * Math.min(1, dt * 3); this.prevV = Math.abs(st.v);
    switch (this.sys) {
      case 'TBL1+': { // intermitterend: tussen de bakens geen bewaking; geheugenlamp na bevestiging tot het hoofdsein
        if (this.mem) { this.mem.dist += Math.abs(st.v) * dt; if (this.mem.dist > 2500) this.mem = null; }
        this.vPerm = red && red.dist < 320 && this.mem ? 40 : Infinity; this.warn = !!(this.mem && red && red.dist < 320 && vk > 40);
        this.code = this.mem ? 'geel' : null; break;
      }
      case 'ATB-EG': { // continue code; remcriterium na de bel; remingreep (bedrijfsrem vol) tot onder de code, opheffen met bevestigen
        const prev = this.code; let c = ATB_CODES.find(x => x >= lim) ?? 140; for (const t of targets) if (t.dist < 1200) c = Math.min(c, ATB_CODES.find(x => x >= t.v) ?? 40);
        if (prev != null && c > prev) this.sounds.push('gong'); this.code = c;
        let vp = c; if (this.vv && red) vp = Math.min(vp, Math.max(40, curveKmh(red.dist - 30, 0, this.bt(0.5)))); if (this.vv && !red) this.vv = null; // ATB-Vv
        this.vPerm = vp; this.overCode = vk > vp + 3;
        if (this.overCode && !this.atbLatch) { if (this.atbBellT === 0) this.sounds.push('bell'); this.atbBellT += dt; this.warn = true;
          const ok = this.decel >= 0.35 || (st.ctl?.brake ?? 0) >= 0.3; if (auto) this.service = true;
          else if (this.atbBellT > 2 && !ok) { this.atbLatch = true; this.sounds.push('trip'); this.reason = _t('ATB-EG: remingreep (remcriterium niet gehaald, code ') + c + ')'; } }
        else if (!this.overCode) this.atbBellT = 0;
        if (this.atbLatch) { this.service = true; this.warn = true; this.waitAck = false; } // na onder de code: bevestigen (ack) heft de ingreep op
        if (this.vv && red && vk > curveKmh(red.dist - 10, 0, this.bt(0.5)) + 10 && vk > 40) this.trip(`${_t('ATB-Vv: remcurve vóór rood overschreden (')}${Math.round(vk)} km/h)`);
        break;
      }
      case 'KVB': { // remcurven naar alle doelen; gesloten sein: vrijgavesnelheid 30 km/h, laatste 150 m 10 km/h
        let vp = lim, gov = null;
        for (const t of targets) { let v = curveKmh(t.dist - 20, t.v, this.bt(0.6)); if (t.kind === 'signal' && t.v === 0) v = Math.max(v, t.dist > 150 ? 30 : 10); if (v < vp) { vp = v; gov = t; } }
        this.vPerm = vp; const over = vk - vp;
        this.kvb = this.emergency ? 'FU' : over > 5 ? 'b' : red && red.dist < 1600 ? (red.dist > 150 ? '000' : '00') : '---'; // gesloten sein aangekondigd (na voorsein) / binnen 150 m
        if (over > 5 && !this.warn) this.sounds.push('beep'); this.warn = over > 5; if (auto && over > 0) this.service = true;
        if (over > 10) this.trip(`survitesse ${Math.round(vk)} > ${Math.round(vp)} km/h (FU)`);
        this.code = this.kvb; break;
      }
      case 'ZUB': { // na Signum-Warnung: remcurve naar Halt met vrijgave 40 km/h (> 120 m) en 25 km/h (laatste 120 m)
        let vp = lim;
        if (this.zub) { this.zub.dist += Math.abs(st.v) * dt; if (red) vp = Math.min(vp, Math.max(red.dist > 120 ? 40 : 25, curveKmh(red.dist - 20, 0, this.bt(0.55)))); else if (this.zub.dist > 2000) this.zub = null; }
        this.vPerm = vp; this.warn = vk > vp + 5; if (auto && vk > vp) this.service = true;
        if (vk > vp + 10) this.trip(`${'ZUB-Bremskurve überschritten ('}${Math.round(vk)} > ${Math.round(vp)} km/h)`);
        this.code = this.zub ? 'Warnung' : null; break;
      }
      case 'TVM 430': {
        // 9.6.1: cabinesignalisatie als bewaakte remcurve. De toegestane snelheid volgt een remcurve (b = 0,5 m/s², begrensd op het
        // remvermogen van de trein) naar het eerste rode sein (vrijgave 30 km/h, '000' = rijden op zicht) en naar lagere snelheden;
        // de getoonde code is die snelheid afgerond naar de TVM-trap (300/270/230/170/80/000). De code die over 1500 m geldt
        // wordt aangekondigd (knipperend). Vroeger: vaste blokken van 1500 m → bij een plots rood sein sprong de code meerdere
        // trappen tegelijk omlaag zonder remcurve (onterechte noodremming). Benadering, geen echte TVM-blokindeling.
        const b = this.bt(0.5), capV = Math.min(Math.max(lim, 80), 300);
        const vAt = (ahead) => { let vp = capV;
          if (red) { const d = red.dist - ahead; vp = Math.min(vp, Math.max(d > 200 ? 30 : 0, curveKmh(d - 30, 0, b))); } // laatste 200 m: curve tot stilstand vóór rood
          for (const t of targets) if (t.kind !== 'signal') vp = Math.min(vp, Math.max(t.v, curveKmh(t.dist - ahead, t.v, b)));
          return vp; };
        const step = (v) => TVM_STEPS.find(x => x <= v + 0.5) ?? 0;
        const vp = vAt(0), code = vp <= 30.5 && red ? 0 : step(vp), nxt = red && vAt(1500) <= 30.5 ? 0 : step(vAt(1500));
        this.code = code; this.ann = nxt < code; this.vPerm = vp;
        this.warn = vk > vp + 2; this.service = !auto && vk > vp + 8; if (vk > vp + 15) this.trip(_t('snelheid {v} > {p} km/h ({c})', { v: Math.round(vk), p: Math.round(vp), c: 'TVM ' + code })); if (auto && vk > vp) this.service = true;
        break;
      }
      case 'ETCS L2': {
        const tg = targets.map(t => ({ ...t, eoa: t.kind === 'signal' && t.v === 0 }));
        const c = etcsCurves(tg, lim, this.bt(0.6)); this.vPerm = c.P;
        const status = c.target ? (c.release != null && c.target.eoa && c.target.dist < 450 ? 'RSM' : 'TSM') : 'CSM';
        let col = 'white'; if (vk > c.P) col = 'orange'; if (vk > c.W) col = 'orange'; if (vk > c.SBI) col = 'red';
        if (vk > c.W) this.warn = true; if (vk > c.SBI) this.svcLatch = true; if (this.svcLatch && vk <= c.P) this.svcLatch = false; this.service = !!this.svcLatch; // bedrijfsremming tot onder de P-curve
        if (tg.some(t => t.eoa && t.dist < -5) && vk > 0.5) this.trip(_t('End of Authority gepasseerd (trip)'));
        if (vk > c.EBI) this.trip(`${_t('EBI-curve overschreden (')}${Math.round(vk)} > ${Math.round(c.EBI)} km/h)`);
        if (auto && vk > c.P) this.service = true;
        this.dmi = { mode: 'FS', level: 2, status, vPerm: Math.round(c.P), vWarn: Math.round(c.W), vSbi: Math.round(c.SBI), vEbi: Math.round(c.EBI), vTarget: c.target ? Math.round(c.target.v) : null, distTarget: c.target ? Math.round(c.target.dist) : null, release: c.release, color: col, planning: tg.slice().sort((a, b) => a.dist - b.dist).slice(0, 6).map(t => ({ dist: Math.round(t.dist), v: Math.round(t.v), eoa: t.eoa })) };
        break;
      }
      case 'SCMT': case 'ATC-2': case 'ASFA': {
        // na een beperkende baken: bewaakte remcurve naar het rode sein (of 1500 m), daarna terug naar de lijnsnelheid
        let vp = lim;
        if (this.curveT != null) { this.curveT += dt; this.curveDist += Math.abs(st.v) * dt; const b = this.bt(this.sys === 'ASFA' ? 0.5 : 0.55);
          if (red) vp = Math.min(vp, Math.max(red.dist > 60 ? 15 : 0, kmh(Math.sqrt(Math.max(0, 2 * b * Math.max(0, red.dist - 20)))))); else if (this.curveDist > 1500) this.curveT = null;
          if (this.sys === 'ASFA') vp = Math.min(vp, 160); }
        this.vPerm = vp; this.warn = vk > vp + 3; if (vk > vp + 5) this.svcLatch = true; if (this.svcLatch && vk <= vp) this.svcLatch = false; this.service = !!this.svcLatch || (auto && vk > vp);
        if (vk > vp + 15) this.trip(_t('snelheid {v} > {p} km/h', { v: Math.round(vk), p: Math.round(vp) }));
        break;
      }
      case 'LS': case 'EVM': {
        // continue codes: vrij / verwacht stop (≤ 1500 m tot rood) / stop; bevestigen bij elke overgang naar een beperkende code
        const code = !red ? 'free' : red.dist < 400 ? 'stop' : red.dist < 1600 ? 'caution' : 'free';
        if (code !== 'free' && this.code !== code && this.code != null) { this.waitAck = true; this.ackDeadline = this.sys === 'LS' ? 4 : 3.5; this.sounds.push('beep'); }
        this.code = code; let vp = lim; if (code === 'caution') vp = Math.min(vp, 120); if (code === 'stop') vp = Math.min(vp, 40);
        this.vPerm = vp; this.warn = vk > vp + 3; if (vk > vp + 10) this.trip(_t('snelheid {v} > {p} km/h ({c})', { v: Math.round(vk), p: vp, c: LS_CODES[code] })); if (auto && vk > vp) this.service = true;
        break;
      }
      default: this.vPerm = Infinity;
    }
  }
  takeSounds() { const s = this.sounds; this.sounds = []; return s; }
  lamps() { const blink = Math.floor(this.lampT * 2) % 2 === 0; return { sys: this.sys, level: this.info?.level, ack: this.waitAck && blink, warn: this.warn, service: this.service, emergency: this.emergency, code: this.code, ann: !!this.ann, aws: this.aws, vPerm: Number.isFinite(this.vPerm) ? Math.round(this.vPerm) : null, dmi: this.dmi, mem: !!this.mem, kvb: this.sys === 'KVB' ? (this.emergency ? 'FU' : this.kvb) : undefined, latch: !!this.atbLatch }; }
}

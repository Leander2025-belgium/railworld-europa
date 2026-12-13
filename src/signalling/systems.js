// 9.2 Railway Signalling 3.0 – landspecifieke treinbeïnvloeding.
// Register met per systeem het implementatieniveau, zodat volledig gemodelleerde systemen en vereenvoudigde
// simulaties duidelijk van elkaar te onderscheiden zijn (ook in het spel en in LIMITATIONS.md).
//   'uitgebreid'    = alle hoofdfuncties die de speler merkt (waarschuwen, bevestigen, bewaken, ingrijpen)
//   'vereenvoudigd' = het principe (intermitterend of continu, bevestigen, ingrijpen) met benaderde tijden/snelheden
// Geen enkel systeem is een gecertificeerde nabootsing; tijden en curves zijn plausibele, gedocumenteerde benaderingen.
import { clamp } from '../core/util.js';

export const SYSTEM_INFO = {
  'PZB':      { cc: 'DE/AT', type: 'intermitterend', level: 'uitgebreid', what: '1000/500/2000 Hz, Wachsam, Frei, Befehl, bewaakte snelheden Zugart O, restriktiv' },
  'LZB':      { cc: 'DE/AT/ES', type: 'continu', level: 'vereenvoudigd', what: 'remcurve naar doelen tot 9 km, bedrijfs- en noodremming' },
  'TBL1+':    { cc: 'BE', type: 'intermitterend', level: 'vereenvoudigd', what: 'bevestiging bij beperkend voorsein, 40 km/h-bewaking vóór rood, stop bij rood sein' },
  'ATB-EG':   { cc: 'NL', type: 'continu (codes)', level: 'vereenvoudigd', what: 'snelheidscodes 40/60/80/130/140, bel bij overschrijding, remmen binnen 2 s' },
  'ZUB':      { cc: 'CH', type: 'intermitterend', level: 'vereenvoudigd', what: 'Signum-stop bij Halt' },
  'ZSI 127':  { cc: 'CH (smalspoor)', type: 'continu', level: 'vereenvoudigd', what: 'remcurve' },
  'KVB':      { cc: 'FR/LU', type: 'continu (remcurve)', level: 'vereenvoudigd', what: 'remcurve naar doelen, noodrem bij overschrijding' },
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
export const NEW_SYSTEMS = new Set(['TVM 430', 'ETCS L2', 'AWS/TPWS', 'SCMT', 'ATC-2', 'SHP', 'LS', 'EVM', 'ASFA']);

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
const LS_CODES = { free: 'vrij', caution: 'verwacht stop', stop: 'stop' };
export class ATP92 {
  constructor(sys) { this.sys = sys; this.reset(); this.info = SYSTEM_INFO[sys]; }
  reset() { Object.assign(this, { emergency: false, reason: '', waitAck: false, ackDeadline: 0, warn: false, warnT: 0, vPerm: Infinity, service: false, lampT: 0, code: null, aws: null, awsT: 0, curveT: null, curveDist: 0, dmi: null, lastBell: 0, sounds: [] }); }
  get continuous() { return this.sys === 'ETCS L2' || this.sys === 'TVM 430' || this.sys === 'LS' || this.sys === 'EVM'; }
  trip(r) { if (!this.emergency) { this.emergency = true; this.reason = this.sys + ': ' + r; this.sounds.push('trip'); } }
  // magneet/baken; sg = het hoofdsein waar het om gaat (met .aspect, .pre); active = beperkend volgens de baan
  magnet(hz, active, st, befehl, sg) {
    const vk = Math.abs(st.v) * 3.6, asp = sg?.aspect;
    switch (this.sys) {
      case 'AWS/TPWS':
        if (hz === 500 && sg) { // AWS-magneet ±180 m (hier 250 m) vóór elk sein + TPWS-OSS vóór rood
          if (asp === 'Ks1' && !sg.pre) { this.sounds.push('bell'); this.aws = 'clear'; }
          else { this.sounds.push('horn'); this.aws = 'warn'; this.waitAck = true; this.ackDeadline = 2.7; }
          if (asp === 'Hp0' && vk > 40 && !befehl) this.trip(`TPWS OSS: ${Math.round(vk)} km/h vóór rood sein`);
        }
        if (hz === 2000 && active && !befehl) this.trip('TPWS TSS: sein op gevaar gepasseerd (SPAD)');
        break;
      case 'SCMT': case 'ATC-2':
        if (hz === 1000 && active) { this.curveT = 0; this.curveDist = 0; this.sounds.push('beep'); }
        if (hz === 2000 && active && !befehl) this.trip('stop bij rood sein');
        break;
      case 'SHP': // waakzaamheidscontrole bij elk voorsein, ongeacht het seinbeeld
        if (hz === 1000) { this.waitAck = true; this.ackDeadline = 5; this.sounds.push('beep'); }
        if (hz === 2000 && active && !befehl) this.trip('rood sein gepasseerd');
        break;
      case 'ASFA':
        if (hz === 1000 && active) { this.waitAck = true; this.ackDeadline = 3; this.curveT = 0; this.curveDist = 0; this.sounds.push('beep'); }
        if (hz === 500 && active && vk > 60) this.trip(`${Math.round(vk)} > 60 km/h bij baken vóór rood`);
        if (hz === 2000 && active && !befehl) this.trip('rood sein gepasseerd');
        break;
      case 'LS': case 'EVM': case 'TVM 430': case 'ETCS L2':
        if (hz === 2000 && active && !befehl) this.trip(this.sys === 'ETCS L2' ? 'End of Authority gepasseerd (trip)' : 'rood/000 gepasseerd');
        break;
    }
  }
  ack() { if (this.waitAck) { this.waitAck = false; if (this.sys === 'AWS/TPWS') this.aws = 'ack'; return true; } if (this.warn) { this.warnT = -99; return true; } return false; }
  release(v) { if (this.emergency && Math.abs(v) < 0.1) { this.emergency = false; this.reason = ''; return true; } return false; }
  step(dt, st, lim, targets, auto) {
    const vk = Math.abs(st.v) * 3.6; this.lampT += dt; this.service = false; this.warn = false;
    if (this.waitAck) { if (auto) this.ack(); else if ((this.ackDeadline -= dt) <= 0) { this.waitAck = false; this.trip(this.sys === 'AWS/TPWS' ? 'AWS-waarschuwing niet bevestigd' : 'bevestiging niet gegeven'); } }
    const red = targets.filter(t => t.kind === 'signal' && t.v === 0).sort((a, b) => a.dist - b.dist)[0] || null;
    switch (this.sys) {
      case 'TVM 430': {
        // cabinesignalisatie: aantal vrije blokken van ±1500 m tot het eerste rode sein bepaalt de bloksnelheid
        const cap = TVM_STEPS.find(x => x <= Math.max(lim, 80)) ?? 80; let code = Math.min(cap, 300), ann = false;
        if (red) { const nb = Math.floor(red.dist / 1500); const k = clamp(TVM_STEPS.length - 1 - nb, 0, TVM_STEPS.length - 1); code = Math.min(code, TVM_STEPS[k]); ann = k < TVM_STEPS.length - 1 && red.dist % 1500 < 400; }
        for (const t of targets) if (t.kind !== 'signal' && t.dist < 1500) code = Math.min(code, Math.max(80, TVM_STEPS.find(x => x <= t.v) ?? 80));
        this.code = code; this.ann = ann; const vp = code === 0 ? 30 : code; this.vPerm = vp;
        this.warn = vk > vp + 2; this.service = !auto && vk > vp + 8; if (vk > vp + 15) this.trip(`snelheid ${Math.round(vk)} > ${code} km/h (TVM)`); if (auto && vk > vp) this.service = true;
        break;
      }
      case 'ETCS L2': {
        const tg = targets.map(t => ({ ...t, eoa: t.kind === 'signal' && t.v === 0 }));
        const c = etcsCurves(tg, lim); this.vPerm = c.P;
        const status = c.target ? (c.release != null && c.target.eoa && c.target.dist < 450 ? 'RSM' : 'TSM') : 'CSM';
        let col = 'white'; if (vk > c.P) col = 'orange'; if (vk > c.W) col = 'orange'; if (vk > c.SBI) col = 'red';
        if (vk > c.W) this.warn = true; if (vk > c.SBI) this.svcLatch = true; if (this.svcLatch && vk <= c.P) this.svcLatch = false; this.service = !!this.svcLatch; // bedrijfsremming tot onder de P-curve
        if (tg.some(t => t.eoa && t.dist < -5) && vk > 0.5) this.trip('End of Authority gepasseerd (trip)');
        if (vk > c.EBI) this.trip(`EBI-curve overschreden (${Math.round(vk)} > ${Math.round(c.EBI)} km/h)`);
        if (auto && vk > c.P) this.service = true;
        this.dmi = { mode: 'FS', level: 2, status, vPerm: Math.round(c.P), vWarn: Math.round(c.W), vSbi: Math.round(c.SBI), vEbi: Math.round(c.EBI), vTarget: c.target ? Math.round(c.target.v) : null, distTarget: c.target ? Math.round(c.target.dist) : null, release: c.release, color: col, planning: tg.slice().sort((a, b) => a.dist - b.dist).slice(0, 6).map(t => ({ dist: Math.round(t.dist), v: Math.round(t.v), eoa: t.eoa })) };
        break;
      }
      case 'SCMT': case 'ATC-2': case 'ASFA': {
        // na een beperkende baken: bewaakte remcurve naar het rode sein (of 1500 m), daarna terug naar de lijnsnelheid
        let vp = lim;
        if (this.curveT != null) { this.curveT += dt; this.curveDist += Math.abs(st.v) * dt; const b = this.sys === 'ASFA' ? 0.5 : 0.55;
          if (red) vp = Math.min(vp, Math.max(red.dist > 60 ? 15 : 0, kmh(Math.sqrt(Math.max(0, 2 * b * Math.max(0, red.dist - 20)))))); else if (this.curveDist > 1500) this.curveT = null;
          if (this.sys === 'ASFA') vp = Math.min(vp, 160); }
        this.vPerm = vp; this.warn = vk > vp + 3; if (vk > vp + 5) this.svcLatch = true; if (this.svcLatch && vk <= vp) this.svcLatch = false; this.service = !!this.svcLatch || (auto && vk > vp);
        if (vk > vp + 15) this.trip(`snelheid ${Math.round(vk)} > ${Math.round(vp)} km/h`);
        break;
      }
      case 'LS': case 'EVM': {
        // continue codes: vrij / verwacht stop (≤ 1500 m tot rood) / stop; bevestigen bij elke overgang naar een beperkende code
        const code = !red ? 'free' : red.dist < 400 ? 'stop' : red.dist < 1600 ? 'caution' : 'free';
        if (code !== 'free' && this.code !== code && this.code != null) { this.waitAck = true; this.ackDeadline = this.sys === 'LS' ? 4 : 3.5; this.sounds.push('beep'); }
        this.code = code; let vp = lim; if (code === 'caution') vp = Math.min(vp, 120); if (code === 'stop') vp = Math.min(vp, 40);
        this.vPerm = vp; this.warn = vk > vp + 3; if (vk > vp + 10) this.trip(`snelheid ${Math.round(vk)} > ${vp} km/h (${LS_CODES[code]})`); if (auto && vk > vp) this.service = true;
        break;
      }
      default: this.vPerm = Infinity;
    }
  }
  takeSounds() { const s = this.sounds; this.sounds = []; return s; }
  lamps() { const blink = Math.floor(this.lampT * 2) % 2 === 0; return { sys: this.sys, level: this.info?.level, ack: this.waitAck && blink, warn: this.warn, service: this.service, emergency: this.emergency, code: this.code, ann: !!this.ann, aws: this.aws, vPerm: Number.isFinite(this.vPerm) ? Math.round(this.vPerm) : null, dmi: this.dmi }; }
}

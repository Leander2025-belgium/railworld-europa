// 9.6.1 Unified Speed Authority Engine – één bron voor de werkelijk toegestane snelheid.
// Combineert de statische regels (baanvak, trein-vmax, tijdelijke beperkingen, wissels, rangeren, tegenspoor, Zs1, treinlengte)
// met de bewaking van het actieve beveiligingssysteem (PZB-curven, LZB, ETCS, TBL1+, ATB, KVB, TVM, ZUB, AWS/TPWS, …).
// HUD, cabine, AI-/autopiloot-machinist, AFB en remassistent lezen allemaal dit resultaat; niets anders bepaalt "toegestaan".
// Pure module (geen DOM/THREE) zodat ze in Node getest kan worden.
import { currentLimitWhy, targetsAhead } from '../traffic/driverAI.js';
import { PZB_RESTR, PZB_ZUGART } from './protection.js';

export const AI_MARGIN = 3; // AI/autopiloot/AFB blijven zoveel km/h onder een bewaakte curve
// marge tussen toegestane snelheid en ingreep (km/h) per systeem – zoals in protection.js / systems.js geïmplementeerd
const INTERV = { PZB: PZB_RESTR.tol, LZB: 12, 'ETCS L2': null, KVB: 10, ZUB: 10, 'TVM 430': 15, 'ATB-EG': 3, 'TBL1+': 0, 'AWS/TPWS': 0, SCMT: 15, 'ATC-2': 15, ASFA: 15, LS: 10, EVM: 10, 'ZSI 127': 12, ATC: 12 };

// treingebonden haalbare bedrijfsremvertraging (m/s²): massa t.o.v. remgewicht, adhesie (regen/sneeuw/zand), afdalende helling
export function brakeCapability(t) {
  const ph = t.phys, spec = t.spec.phys; const down = 9.81 * Math.max(0, -(t.gradeNow || 0));
  const mRatio = ph.mass > 0 ? Math.min(1, spec.massT * 1000 / ph.mass) : 1; const vk = Math.abs(ph.v) * 3.6;
  const adh = (0.161 + 7.5 / (vk + 44)) * (ph.adhFactor ?? 1) * 9.81 * 0.95;
  return Math.max(0.1, Math.min(spec.serviceDecel * mRatio, adh) - down);
}

// bewaking van het actieve systeem → plafond (cap), ingreepdrempel, reden en doelen voor de AI
export function protectionAuthority(prot, t) {
  const { pzb, lzb, nat, sys } = prot || {}; const v = Math.abs(t.phys.v);
  if (lzb?.active && Number.isFinite(lzb.vPerm)) {
    const tg = lzb.target; return { sys: 'LZB', cap: lzb.vPerm, interv: lzb.vPerm + INTERV.LZB, zone: 'lzb', why: tg ? { code: 'auth.lzbTarget', v: Math.round(tg.v), dist: Math.round(tg.dist) } : { code: 'auth.lzb' }, targets: [] };
  }
  if (nat) { const L = nat.lamps ? nat.lamps() : {}; const cap = Number.isFinite(nat.vPerm) ? nat.vPerm : Infinity;
    const iv = nat.sys === 'ETCS L2' && L.dmi ? L.dmi.vEbi : (INTERV[nat.sys] != null ? cap + INTERV[nat.sys] : cap + 10);
    return { sys: nat.sys, cap, interv: iv, zone: L.code != null ? String(L.code) : null, why: cap < Infinity ? { code: 'auth.nat', sys: nat.sys, c: L.code ?? '' } : null, targets: [] }; }
  if (pzb && (!sys || sys === 'PZB')) {
    const L = pzb.limitInfo(); if (!Number.isFinite(L.v)) return { sys: 'PZB', cap: Infinity, interv: Infinity, zone: L.zone, why: null, targets: [] };
    const targets = [];
    if (L.zone === '1000' && L.end && L.end.sec > 0) targets.push({ dist: Math.max(1, L.end.sec * (v + L.end.v / 3.6) / 2), v: L.end.v, kind: 'pzb' });
    if (L.zone === '500' && L.end && L.end.dist > 0) targets.push({ dist: Math.max(1, L.end.dist), v: L.end.v, kind: 'pzb' });
    return { sys: 'PZB', cap: L.v, interv: L.v + INTERV.PZB, zone: L.zone, why: { code: 'auth.pzb.' + L.zone, z: pzb.zugart, end: L.end ? Math.round(L.end.v) : null, rest: Math.round(L.restDist || 0), sec: L.end?.sec != null ? Math.ceil(L.end.sec) : null }, targets };
  }
  return { sys: sys || null, cap: Infinity, interv: Infinity, zone: null, why: null, targets: [] };
}

// PZB: een hoofdsein op stop vóór de trein betekent een actieve 500 Hz-magneet 250 m ervoor. De Authority kondigt die
// instapsnelheid (Zugart O 65 / M 50 / U 40, restrictief 25 km/h) vooraf aan als doel, zodat wie de HUD volgt nooit te snel
// over de 500 Hz-magneet rijdt (9.6.1: Zugart U kreeg anders een onterechte dwangremming bij het naderen van rood).
export const SIG_OFF = 12; // targetsAhead meldt een rood sein 12 m vóór de seinpaal; magneten/bakens liggen 250 m vóór de seinpaal
export function pzbSignalTargets(pzb, ahead) {
  if (!pzb || pzb.suppressed || pzb.m500) return []; const v500 = pzb.restrictive ? PZB_RESTR.v500 : PZB_ZUGART[pzb.zugart].v500[0];
  return ahead.filter(g => g.kind === 'signal' && g.v === 0 && g.dist + SIG_OFF > PZB_RESTR.d500 + 5).map(g => ({ dist: g.dist + SIG_OFF - PZB_RESTR.d500, v: v500, kind: 'pzb500' }));
}

// Andere systemen met een snelheidscontrole bij het naderen van een rood sein, vooraf aangekondigd als doel:
// - baken 250 m vóór het sein (zelfde positie als PZB 500 Hz): TBL1+ 40 km/h, AWS/TPWS (TPWS-OSS) 40 km/h, ASFA 60 km/h;
// - codebanden van LS (CZ) en EVM (HU): 'verwacht stop' 120 km/h vanaf 1600 m, 'stop' 40 km/h vanaf 400 m vóór rood.
// Zonder deze aankondiging toonde de HUD de lagere snelheid pas als ze al gold (TBL1+: 320 m vóór rood) – te laat om af te remmen.
export const BEACON_KMH = { 'TBL1+': 40, 'AWS/TPWS': 40, ASFA: 60 };
const CODE_BANDS = { LS: [[1600, 120], [400, 40]], EVM: [[1600, 120], [400, 40]] };
export function beaconTargets(sys, ahead) {
  const out = []; const bv = BEACON_KMH[sys], bands = CODE_BANDS[sys]; if (bv == null && !bands) return out;
  for (const g of ahead) { if (g.kind !== 'signal' || g.v !== 0) continue;
    if (bv != null && g.dist + SIG_OFF > PZB_RESTR.d500 + 5) out.push({ dist: g.dist + SIG_OFF - PZB_RESTR.d500, v: bv, kind: 'beacon' });
    if (bands) for (const [d, v] of bands) if (g.dist > d + 5) out.push({ dist: g.dist - d, v, kind: 'code' }); }
  return out;
}

// Remcurve van het actieve continue systeem (vertraging b0, afstand vóór het doel, tijdverschuiving): zelfde waarden als in
// protection.js/systems.js (bt(): begrensd op 90 % van het remvermogen van de trein). AI, remmoment en remassistent plannen
// nooit scherper dan deze curve, anders zou wie de HUD volgt door de bewaking worden ingehaald.
const CURVES = { LZB: [0.5, 30, 0], KVB: [0.6, 20, 0], ZUB: [0.55, 20, 0], 'ETCS L2': [0.6, 0, 8], 'ATB-EG': [0.5, 30, 0], SCMT: [0.55, 20, 0], 'ATC-2': [0.55, 20, 0], ASFA: [0.5, 20, 0], ATC: [0.55, 25, 0], 'ZSI 127': [0.45, 25, 0], ETCS: [0.55, 25, 0], 'TVM 430': [0.5, 0, 0] };
export function curveFor(sys, bTrain) { const c = CURVES[sys]; if (!c) return null; const b = Number.isFinite(bTrain) && bTrain > 0 ? Math.min(c[0], bTrain * 0.9) : c[0]; return { b: b * 0.95, off: c[1], shift: c[2] }; }

// hoofdfunctie. prot = { pzb, lzb, nat, sys }. Resultaat in km/h en meter.
export function speedAuthority(ctx, t, prot, { free = false, range = 6000 } = {}) {
  const st = currentLimitWhy(ctx, t), vk = Math.abs(t.phys.v) * 3.6, sources = [];
  const add = (key, v, why, extra) => { if (Number.isFinite(v) && v < 999) sources.push({ key, v: Math.round(v * 10) / 10, why: why || null, ...extra }); };
  const line = st.front?.kind === 'lzbLine' || st.front?.kind === 'line' ? st.front.v : ctx.route.lineLimit(t.sFront);
  add('line', line, { code: 'auth.line' }); add('train', t.spec.phys.vmax, { code: 'auth.train' });
  if (st.kind !== 'line' && st.kind !== 'train' && st.kind !== 'none') add(st.kind, st.v, { code: 'auth.' + st.kind, name: st.name || '', why: st.why || '' });
  else if (st.v < line && st.v < t.spec.phys.vmax) add('rear', st.v, { code: 'auth.rear', off: Math.round(st.off || 0) }); // staart nog in een lagere baanvakzone
  const P = protectionAuthority(prot, t); if (P.cap < Infinity) add('atp', P.cap, P.why, { sys: P.sys, zone: P.zone });
  let gov = sources[0]; for (const s of sources) if (s.v < gov.v) gov = s;
  const vStatic = Math.min(st.v, t.spec.phys.vmax), v = free ? vStatic : Math.min(vStatic, P.cap);
  if (free) gov = sources.filter(s => s.key !== 'atp').reduce((a, b) => b.v < a.v ? b : a, sources[0]);
  // komende wijzigingen (dalingen, rood sein, halte, bewakingscurve)
  const base = targetsAhead(ctx, t, range);
  if (!free) P.targets = P.targets.concat(P.sys === 'PZB' && prot?.pzb ? pzbSignalTargets(prot.pzb, base) : beaconTargets(P.sys, base));
  const bTrain = brakeCapability(t), curve = free ? null : curveFor(P.sys, bTrain);
  const ahead = base.concat(free ? [] : P.targets);
  let next = null; for (const g of ahead) if (g.v < v - 0.5 && g.dist > 0 && (!next || g.dist < next.dist)) next = g;
  // remmoment: voor elk doel de werkelijke remweg (fysica: remopbouw, adhesie, helling) → het doel dat het eerst remmen vraagt
  let brake = null; const grade = t.gradeNow || 0;
  for (const g of ahead) { if (g.v >= vk - 0.5 || g.dist <= 0) continue; const need = t.phys.stopDistance ? t.phys.stopDistance(g.v, grade) : (t.phys.v ** 2 - (g.v / 3.6) ** 2) / (2 * 0.6);
    const vt = g.v / 3.6, needC = curve && g.kind !== 'stop' ? Math.max(0, (t.phys.v ** 2 - vt * vt) / (2 * curve.b)) + curve.off + Math.abs(t.phys.v) * curve.shift : 0;
    const margin = g.v > 0 ? 40 : 15; const inM = g.dist - margin - Math.max(need, needC); if (!brake || inM < brake.inM) brake = { inM, dist: g.dist, v: g.v, kind: g.kind, need: Math.max(need, needC) }; }
  const clear = st.clear > 0 && st.front ? { dist: Math.round(st.clear), v: Math.min(st.front.v, t.spec.phys.vmax) } : null;
  return { v, vk, interv: free ? Infinity : Math.min(P.interv, Infinity), sys: P.sys, protCap: P.cap, line, train: t.spec.phys.vmax, sources: sources.sort((a, b) => a.v - b.v), governing: gov, next, brake, clear, free, protTargets: P.targets, bTrain, curve };
}

// AI/autopiloot/AFB: plafond iets onder de bewaakte snelheid + de bewakingsdoelen (zelfde gegevens als de HUD)
export function aiAuthority(auth) { if (!auth || auth.free) return null; return { cap: Number.isFinite(auth.protCap) ? Math.max(5, auth.protCap - AI_MARGIN) : Infinity, targets: auth.protTargets.map(g => ({ ...g, v: Math.max(0, g.v - AI_MARGIN) })), curve: auth.curve || null }; }

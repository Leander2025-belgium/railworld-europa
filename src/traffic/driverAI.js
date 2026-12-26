// Snelheidsbeperkingen, beperkingen vooruit en de AI-machinist (puur).
import { clamp } from '../core/util.js';
import { LB } from '../world/routeCore.js';

// Lijst van snelheidsdalingen in rijrichting (voor snelle vooruitblik)
export function buildDrops(route) {
  const out = {};
  for (const d of [1, -1]) for (const lzb of [0, 1]) {
    const arr = []; const nb = route.limLine.length; let prev = null;
    const val = b => { const l = route.limLine[b], z = route.limLzb[b]; return lzb && z > 0 ? z : l; };
    if (d > 0) for (let b = 0; b < nb; b++) { const v = val(b); if (prev !== null && v < prev) arr.push({ s: b * LB, v }); prev = v; }
    else for (let b = nb - 1; b >= 0; b--) { const v = val(b); if (prev !== null && v < prev) arr.push({ s: (b + 1) * LB, v }); prev = v; }
    out[d + ':' + lzb] = arr;
  }
  return out;
}
// beperkende snelheid op positie s (km/h) voor een trein
export function limitAt(ctx, t, s) {
  const r = ctx.route; const lzbOk = t.lzbActive && r.lzbLimit(s) > 0;
  let v = lzbOk ? r.lzbLimit(s) : r.lineLimit(s);
  v = Math.min(v, t.spec.phys.vmax);
  for (const st of ctx.infra.stations) {
    if (Math.abs(st.s - s) > st.platLen / 2 + st.maxTrans + 40) continue;
    const tr = t.assign[st.id]; if (tr && !tr.main) { const u = t.dir * s; if (u >= t.dir * tr.sA - 20 && u <= t.dir * tr.sD + 20) v = Math.min(v, st.layout === 'hbf' ? 60 : 80); }
  }
  for (const z of ctx.tsr) if (s >= z.s0 && s <= z.s1) v = Math.min(v, z.v);
  if (t.zs1Until != null && t.dir * (t.zs1Until - s) > -5) v = Math.min(v, 40);
  return v;
}
// 9.6.1: zelfde regels als limitAt, maar met de bron (welke regel beperkt) – voor de Speed Authority Engine
export function limitAtWhy(ctx, t, s) {
  const r = ctx.route; const lzbOk = t.lzbActive && r.lzbLimit(s) > 0; let best = { v: lzbOk ? r.lzbLimit(s) : r.lineLimit(s), kind: lzbOk ? 'lzbLine' : 'line', s };
  const take = (v, kind, extra) => { if (v < best.v) best = { v, kind, s, ...extra }; };
  take(t.spec.phys.vmax, 'train');
  for (const st of ctx.infra.stations) { if (Math.abs(st.s - s) > st.platLen / 2 + st.maxTrans + 40) continue;
    const tr = t.assign[st.id]; if (tr && !tr.main) { const u = t.dir * s; if (u >= t.dir * tr.sA - 20 && u <= t.dir * tr.sD + 20) take(st.layout === 'hbf' ? 60 : 80, 'switch', { name: st.name }); } }
  for (const z of ctx.tsr) if (s >= z.s0 && s <= z.s1) take(z.v, 'tsr', { why: z.why || z.reason || '' });
  if (t.zs1Until != null && t.dir * (t.zs1Until - s) > -5) take(40, 'zs1');
  return best;
}
// beperkende snelheid over de hele treinlengte met bron; clear = afstand tot de staart een lagere zone verlaten heeft (of 0)
export function currentLimitWhy(ctx, t) {
  let best = { v: 999, kind: 'none' }; if (t.siding || t.shunting) best = { v: 40, kind: 'shunt' };
  if (ctx.net && ctx.net.wrongLine(t) && 40 < best.v) best = { v: 40, kind: 'wrongLine' };
  const n = Math.ceil(t.len / LB); let front = null;
  for (let k = 0; k <= n; k++) { const off = Math.min(k * LB, t.len), w = limitAtWhy(ctx, t, t.sFront - t.dir * off); if (k === 0) front = w; if (w.v < best.v) best = { ...w, off }; }
  // vrijmaken: als de kop al in een hogere zone zit, de afstand die de staart nog moet afleggen
  let clear = 0; if (front && best.off > 0 && front.v > best.v) clear = t.len - best.off + LB;
  return { ...best, front, clear };
}
export function currentLimit(ctx, t) { let v = t.siding || t.shunting ? 40 : 999; // 9.2: zijspoor/rangeerbeweging max. 40 km/h
  if (ctx.net && ctx.net.wrongLine(t)) v = Math.min(v, 40); // 9.2: overloopwissel / tegenspoor op bevel (WRONG_KMH)
  const n = Math.ceil(t.len / LB); for (let k = 0; k <= n; k++) v = Math.min(v, limitAt(ctx, t, t.sFront - t.dir * Math.min(k * LB, t.len))); return v; }

// doelen vooruit: [{dist, v(km/h), kind}]
export function targetsAhead(ctx, t, range = 7000) {
  const out = []; const d = t.dir, s0 = t.sFront;
  const drops = ctx.drops[d + ':' + (t.lzbActive ? 1 : 0)];
  for (const p of drops) { const dist = d * (p.s - s0); if (dist <= 0 || dist > range) continue; out.push({ dist, v: Math.min(p.v, t.spec.phys.vmax), kind: 'limit' }); }
  for (const st of ctx.infra.stations) { const tr = t.assign[st.id]; if (!tr || tr.main) continue; const dist = d * (tr.sA - s0); if (dist > 0 && dist < range) out.push({ dist, v: st.layout === 'hbf' ? 60 : 80, kind: 'switch' }); }
  for (const z of ctx.tsr) { const edge = d > 0 ? z.s0 : z.s1; const dist = d * (edge - s0); if (dist > 0 && dist < range) out.push({ dist, v: z.v, kind: 'tsr' }); }
  if (t.stopTarget != null) { const dist = d * (t.stopTarget - s0); if (dist > -30 && dist < range + 2000) out.push({ dist, v: 0, kind: 'stop' }); }
  if (ctx.ilk && !t.ignoreSignals) {
    for (const { sg, dist } of ctx.infra.mainSignalsAhead(s0, d, t.assign, range + 1500)) {
      if (dist <= 0) continue; // 9.6.1: sein al gepasseerd (valt op stop doordat de eigen trein het blok bezet) – geen doel meer (vals ETCS-EoA/remcurve naar 0)
      if (sg.aspect === 'Hp0' || (sg.aspect === 'Zs1' && t.zs1Signal !== sg.id)) { out.push({ dist: dist - 12, v: 0, kind: 'signal', sg }); break; }
    }
  }
  if (t.endS != null) { const dist = d * (t.endS - s0); if (dist < range + 2000) out.push({ dist: dist + 400, v: 0, kind: 'end' }); }
  // 9.2 netwerk: AI-treinen stoppen vóór een afbuigend liggende zijspoorwissel of een voertuig dat het profiel raakt;
  // in een zijspoor: stootjuk als doel (eind van het spoor)
  if (ctx.net) { if (!t.player) { for (const x of ctx.net.targetsFor(t, ctx.allTrains ? ctx.allTrains() : [])) out.push(x); }
    else if (t.siding) { const sp = t.siding, into = Math.sign(sp.stubS - sp.swS), mv = (Math.sign(t.phys?.v || 0) || (t.phys?.ctl?.reverser ?? 1) || 1) * d, lead = mv === d ? s0 : s0 - d * t.len;
      if (mv === into) { out.push({ dist: Math.abs(sp.stubS - lead) - 3, v: 0, kind: 'end' });
        for (const c of ctx.net.cuts) if (c.siding === sp) { const e = into * (c.sNear - lead); if (e > -0.5) out.push({ dist: Math.max(0, e - 1), v: 3, kind: 'cut' }); } } // koppelsnelheid ≤ 3 km/h
      else if (!ctx.net.exitClear(sp, ctx.allTrains ? ctx.allTrains() : [], t)) out.push({ dist: Math.max(0, Math.abs(sp.swS - lead) - 20), v: 0, kind: 'signal', why: 'dwergsein' }); } }
  return out;
}

// steilste afdalende helling (positief getal) over de geschatte remweg vooruit; elke ~2 s herberekend per trein
export function aheadDown(ctx, t, v) {
  const r = ctx?.route; if (!r?.grade || !(v > 3)) return 0;
  if (t._dnC != null && Math.abs((t._dnS ?? 0) - t.sFront) < 60) return t._dnC;
  const reach = Math.min(3000, v * v / (2 * 0.2) + 200); let m = 0;
  for (let d = 0; d <= reach; d += 100) { const g = -r.grade(t.sFront + t.dir * d) * t.dir; if (g > m) m = g; }
  t._dnC = m; t._dnS = t.sFront; return m;
}
// AI-hendel: geeft {power, brake} (0..1)
export function aiControl(ctx, t, opts = {}) {
  const ph = t.phys, v = Math.max(0, ph.v * 1), spec = t.spec.phys;
  if (ph.v < -0.05) return { power: 0, brake: 1 }; // terugrollen voorkomen (bv. vastgelopen op een helling)
  // werkelijk haalbare vertraging: remkracht is gedimensioneerd op de leeg-massa; beladen massa en afdalende helling verminderen ze
  // 9.6.2: steilste afdaling binnen de remweg vooruit (niet alleen de huidige helling). Een zware goederentrein die bergop
  // nadert en net vóór het rode sein de afdaling in rijdt, plande anders met te veel remvermogen (Bern–Lausanne, Vauderens).
  const down = 9.81 * Math.max(0, -(t.gradeNow || 0), aheadDown(ctx, t, v)), mRatio = ph.mass > 0 ? Math.min(1, spec.massT * 1000 / ph.mass) : 1;
  // 10.0 RC: de ondergrenzen 0,15/0,12 gelden alleen zolang de trein met volle bedrijfsrem ook werkelijk zo veel haalt. Een zware
  // goederentrein (689 t, 3,5 % bij Ronco Scrivia) haalt netto maar ~0,06 m/s²: dan wordt met 85 % van die echte waarde gepland
  // (anders begon de AI te laat te remmen en kroop hij door rood). Treinen die genoeg remvermogen hebben, rijden ongewijzigd.
  // werkelijk maximum van de bedrijfsrem zoals de fysica het levert: luchtrem (pnDecel) + elektrische rem (edMax), begrensd door serviceDecel
  const edA = ph.edMax && spec.edKN ? ph.edMax(ph.v) / Math.max(1, ph.mass) : 0;
  const cap = Math.min(spec.serviceDecel * mRatio, (spec.pnDecel ?? spec.serviceDecel) + edA) - down;
  const effDec = Math.max(Math.min(0.15, Math.max(0.03, cap)), cap);
  const bOwn = Math.max(Math.min(0.12, Math.max(0.03, cap * 0.85)), Math.min(0.55, spec.serviceDecel * 0.6 * mRatio) - down) * (ctx.adhesion < 0.8 ? 0.75 : 1);
  const A = t.atpAuth, C = A?.curve; // 9.6.1: nooit scherper plannen dan de remcurve van de actieve beveiliging // 9.6.1: bewaakte snelheid van de treinbeveiliging (PZB-curve, LZB, nationaal systeem) – zelfde bron als de HUD
  const vl = Math.max(0, Math.min(opts.vCap ?? currentLimit(ctx, t), A?.cap ?? Infinity) / 3.6 - 0.6);
  const lag = ({ ep: 0.8, P: 2.2, G: 9, R: 2 })[spec.brakeSystem || 'P'] * (ph.c < 0.5 ? 1 : 0.4); // remopbouwtijd
  let target = vl, areq = 0, stopReq = 0;
  for (const g of (A?.targets?.length ? targetsAhead(ctx, t, opts.range ?? (spec.serviceDecel < 0.6 ? 9000 : 6500)).concat(A.targets) : targetsAhead(ctx, t, opts.range ?? (spec.serviceDecel < 0.6 ? 9000 : 6500)))) {
    const vt = Math.max(0, g.v / 3.6 - (g.v > 0 ? 0.7 : 0));
    const cv = C && g.kind !== 'stop', bPlan = cv ? Math.min(bOwn, C.b) : bOwn;
    const margin = (g.v > 0 ? 40 : 1.0) + v * lag + (cv ? C.off + v * C.shift : 0);
    const dist = Math.max(0, g.dist - margin);
    const vb = Math.sqrt(vt * vt + 2 * bPlan * dist);
    if (vb < target) target = vb;
    if (v > vt) areq = Math.max(areq, (v * v - vt * vt) / (2 * Math.max(dist, 0.5)));
    if (g.v === 0 && g.dist < 0.5 && v < 0.6) return { power: 0, brake: 1 };
    if (g.v === 0 && g.dist < 300 && v > 0.3) stopReq = Math.max(stopReq, v * v / (2 * Math.max(0.3, g.dist - 0.5)));
  }
  // 10.0 RC: noodrem als de volle bedrijfsrem gemeten niet volstaat om vóór een stoppunt te stoppen (bv. zware goederentrein op 3,5 %:
  // de elektrische rem valt bij lage snelheid weg en de G-luchtrem bouwt traag op). Zo doet een echte machinist het ook.
  if (stopReq > 0 && ph.ctl?.brake >= 0.95 && -(ph.a || 0) < stopReq * 0.95) return { power: 0, brake: 1, emergency: true };
  if (opts.hold) return { power: 0, brake: 1 };
  if (target < 1.0) {
    // eindnadering: kruipen tot het doel
    const stop = targetsAhead(ctx, t, 400).filter(g => g.v === 0).sort((a, b) => a.dist - b.dist)[0];
    if (stop && stop.dist > 2.5) target = Math.max(target, 1.2); else if (stop && stop.dist > 0.6) target = Math.max(target, 0.45);
  }
  if (v > target + 0.25) return { power: 0, brake: clamp(Math.max(areq, (v - target) * 0.5) / effDec * 1.15, 0.05, 1) };
  if (v < target - 0.35) return { power: clamp((target - v) * 0.4 + 0.15, 0.05, 1), brake: 0 };
  const res = (spec.davis[0] + spec.davis[1] * v * 3.6 + spec.davis[2] * (v * 3.6) ** 2) * 1000 + ph.mass * 9.81 * (t.gradeNow || 0);
  const avail = ph.tracMax(ph.v) || 1; return { power: clamp(res / avail, 0, 1), brake: res < 0 ? clamp(-res / (ph.mass * spec.serviceDecel), 0, 0.4) : 0 };
}

// 9.6.1 Vlootsimulatie met beveiliging: elke treinsessie in de verkeerssimulatie krijgt de beveiliging van het land waar hij rijdt
// (PZB 5.0 of het nationale systeem, wissel per positie zoals in de cabine), gevoed met de echte magneetgebeurtenissen.
// De AI rijdt volgens de Speed Authority (aiAuthority) – dezelfde gegevens als HUD/cabine. Telt dwangremmingen per systeem,
// systeemwissels en controleert de invariant "toegestaan (HUD) ≤ wat de beveiliging toelaat" bij elke stap.
import { buildWorld, buildTraffic } from './simHarness.mjs';
import { PZB, zugartFor, NationalATP } from '../src/signalling/protection.js';
import { ATP92, NEW_SYSTEMS, atpForPosition } from '../src/signalling/systems.js';
import { speedAuthority, aiAuthority } from '../src/signalling/authority.js';
import { currentLimit, targetsAhead } from '../src/traffic/driverAI.js';

export function runProtectedFleet(id, seconds, { aware = true, start = 7 * 3600, dt = 0.25, maxTrains = Infinity, trace = false } = {}) {
  const w = buildWorld(id); const { tr } = buildTraffic(w, start); const S = new Map();
  const out = { route: id, trips: [], bySys: {}, sysChanges: 0, violations: [], steps: 0, trains: 0, magnets: 0 };
  const sysAt = (t) => { const cc = w.route.countryAt ? w.route.countryAt(t.sFront) : 'DE';
    return atpForPosition(cc, { narrow: w.route.gauge < 1.2, protection: w.route.data?.protection, lineKmh: w.route.lineLimit(t.sFront), trainEtcs: !!t.spec.etcs || (t.spec.protect || []).some(x => /ETCS/.test(x)) }); };
  let clock = 0;
  const get = (t) => { let p = S.get(t); if (!p) { if (S.size >= maxTrains) return null; p = { pzb: new PZB(aware ? zugartFor(t.spec) : 'O'), nat: null, sys: null, auth: null, swT: -1e9, quietT: -1e9, born: clock }; S.set(t, p); out.trains++; } return p; };
  const sync = (t, p) => { const sys = sysAt(t); if (sys !== p.sys) { if (p.sys) { out.sysChanges++; p.swT = clock; } p.sys = sys; p.nat = sys === 'PZB' ? null : NEW_SYSTEMS.has(sys) ? new ATP92(sys) : new NationalATP(sys); p.pzb.reset(); } };
  tr.on((type, d) => { if (type !== 'magnet') return; const p = get(d.train); if (!p) return; out.magnets++; sync(d.train, p);
    if (p.nat) { const sg = d.m.signal || null; p.nat.magnet(d.m.hz, d.active, d.train.phys, false, sg); } else p.pzb.magnet(d.m.hz, d.active, d.train.phys); });
  for (let s = 0; s < seconds; s += dt) { clock = s;
    for (const t of tr.trains) { const p = get(t); if (!p) continue; sync(t, p); const ph = t.phys;
      const wasP = p.pzb.emergency, wasN = p.nat?.emergency;
      if (p.nat) { p.nat.bTrain = p.auth?.bTrain; p.nat.step(dt, ph, currentLimit(w.ctx, t), targetsAhead(w.ctx, t, 6000).filter(x => x.kind !== 'stop'), true); }
      else p.pzb.step(dt, ph, true);
      const a = speedAuthority(w.ctx, t, { pzb: p.nat ? null : p.pzb, lzb: null, nat: p.nat, sys: p.sys }); p.auth = a; out.steps++;
      if (trace) { (p.tr ||= []).push([Math.round(clock), Math.round(t.sFront), Math.round(Math.abs(ph.v) * 3.6), Math.round(a.protCap), Math.round(a.v), a.next ? `${a.next.kind}:${Math.round(a.next.v)}@${Math.round(a.next.dist)}` : '-', p.sys, t.state]); if (p.tr.length > 40) p.tr.shift(); }
      if (aware) { t.atpAuth = aiAuthority(a); if (!p.nat && p.pzb.canFrei(ph.v).ok && !p.pzb.emergency) { const sg = w.infra.mainSignalsAhead(t.sFront, t.dir, t.assign, 3000)[0]; if (!sg || sg.sg.aspect !== 'Hp0') p.pzb.frei(ph.v); } }
      // invariant: de getoonde toegestane snelheid ligt nooit boven de bewaakte snelheid van het actieve systeem
      if (a.v > a.protCap + 1e-6 || (!p.nat && a.v > p.pzb.limit() + 1e-6)) out.violations.push({ t: t.id, sys: p.sys, v: a.v, cap: a.protCap });
      const tripped = (!p.nat && p.pzb.emergency && !wasP) || (p.nat && p.nat.emergency && !wasN);
      // een incident telt één keer (de echte cabine remt dan tot stilstand); daarna 60 s niet opnieuw tellen
      // warmStart zet treinen midden in de rit op snelheid neer; de eerste 20 s na het inschakelen tellen niet (geen echte rit)
      if (tripped && (clock - p.quietT < 60 || clock - p.born < 20)) { if (p.nat) p.nat.reset(); else p.pzb.reset(); continue; }
      if (tripped) { p.quietT = clock; const r = p.nat ? p.nat.reason : p.pzb.reason; out.trips.push({ sinceSwitch: Math.round(clock - p.swT), t: t.id, spec: t.spec.id, sys: p.sys, s: Math.round(t.sFront), v: Math.round(Math.abs(ph.v) * 3.6), reason: r, lim: Math.round(a.protCap), trace: trace ? p.tr.filter((_, i, A) => i % 4 === 3 || i === A.length - 1) : undefined });
        out.bySys[p.sys] = (out.bySys[p.sys] || 0) + 1; if (p.nat) p.nat.reset(); else p.pzb.reset(); }
    }
    tr.step(dt);
  }
  return out;
}

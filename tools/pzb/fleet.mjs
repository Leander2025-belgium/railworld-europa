// PZB-vlootanalyse: elke trein in de verkeerssimulatie krijgt een PZB-instantie die de echte magneetgebeurtenissen krijgt.
// De AI rijdt volgens currentLimit (= wat de HUD als toegestaan toont). Gebruik:
//   node --import ./tests/three-loader.mjs tools/pzb/fleet.mjs <route> [uren] [--pzb-aware]
import { buildWorld, buildTraffic } from '../../tests/simHarness.mjs';
import { PZB, zugartFor } from '../../src/signalling/protection.js';
import { speedAuthority, aiAuthority } from '../../src/signalling/authority.js';
const AWARE = process.argv.includes('--aware');
const [id = 'munchen-garmisch', hrs = '1'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const w = buildWorld(id); const { tr } = buildTraffic(w, 7 * 3600);
const P = new Map(); const trips = []; let mags = 0, act = 0;
const pz = (t) => { let p = P.get(t); if (!p) { p = new PZB(AWARE ? zugartFor(t.spec) : 'O'); P.set(t, p); t.pzb = p; } return p; };
tr.on((type, d) => { if (type !== 'magnet') return; mags++; if (d.active) act++; const p = pz(d.train); p.magnet(d.m.hz, d.active, d.train.phys); });
let restrSeen = 0;
for (let s = 0; s < +hrs * 3600; s += 0.25) {
  for (const t of tr.trains) { const p = pz(t); const was = p.emergency; p.step(0.25, t.phys, true);
    if (AWARE) { const a = speedAuthority(w.ctx, t, { pzb: p, sys: 'PZB' }); t.atpAuth = aiAuthority(a);
      if (p.canFrei(t.phys.v).ok && !p.emergency) { const sg = w.infra.mainSignalsAhead(t.sFront, t.dir, t.assign, 3000)[0]; if (!sg || sg.sg.aspect !== 'Hp0') p.frei(t.phys.v); } } if (p.restrictive) restrSeen++;
    if (p.emergency && !was) { trips.push({ t: t.id, spec: t.spec.id, s: Math.round(t.sFront), v: Math.round(Math.abs(t.phys.v) * 3.6), reason: p.reason, restrictive: !!p.restrictive, lim: Math.round(p.limit()) }); p.reset(); } }
  tr.step(0.25);
}
const by = {}; for (const x of trips) { const k = x.reason.replace(/\(.*\)/, '').trim() + (x.restrictive ? ' [restriktiv]' : ''); by[k] = (by[k] || 0) + 1; }
const byLim = {}; for (const x of trips) { const k = (x.restrictive ? "R" : "") + x.lim; byLim[k] = (byLim[k] || 0) + 1; }
console.log(JSON.stringify({ byLim, route: id, hours: +hrs, trains: P.size, magnets: mags, active: act, trips: trips.length, byReason: by, sample: trips.slice(0, 6) }, null, 1));

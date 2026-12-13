// 9.2 Network 3.0: echte overloopwissels (OSM via Overture) tussen de hoofdsporen, tegenspoor met vastgelegd traject.
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld } from './simHarness.mjs';
import { SidingNet, THROW_S } from '../src/railway/network.js';
import { MAIN_LAT, crossoverLat } from '../src/world/routeCore.js';
import { currentLimit } from '../src/traffic/driverAI.js';

const w = buildWorld('oostende-brussel');
const runSwitch = (n, sec = THROW_S + 0.2) => { for (let t = 0; t < sec; t += 0.1) n.step(0.1); };
const drive = (n, t, to, step = 2) => { const ev = []; const sg = Math.sign(to - t.sFront); while (sg * (to - t.sFront) > 0) { const p = t.sFront; t.sFront += sg * Math.min(step, Math.abs(to - t.sFront)); ev.push(...n.updateTrain(t, p)); } return ev; };

test('overloopwissels komen uit de echte routedata en verbinden de twee hoofdsporen', () => {
  const X = w.route.crossovers; assert.ok(X.length >= 5, `aantal ${X.length}`);
  for (const x of X) { assert.equal(x.sideA, -x.sideB); assert.ok(Math.abs(x.sB - x.sA) >= 15 && Math.abs(x.sB - x.sA) <= 200, `${x.id} lengte`);
    assert.ok(Math.abs(crossoverLat(x, x.sA) - x.sideA * MAIN_LAT) < 1e-6 && Math.abs(crossoverLat(x, x.sB) - x.sideB * MAIN_LAT) < 1e-6);
    for (const st of w.route.stations) assert.ok(Math.abs(st.s - x.sA) >= 400, `${x.id} niet in station ${st.id}`); }
});

// zoek een overloop waarbij een trein in richting d van zijn eigen spoor naar het andere spoor gaat, met een terugweg zonder station
function pick(n, d) {
  for (const x of n.xos) { const e = n.xoEntry(x, d); if (e.from !== d) continue; const me = { id: 'P', dir: d, len: 100, sFront: e.entry - d * 300, player: true, phys: { v: 0 } };
    const r = n.reserveFor(x, me, d, [me]); if (r.res) return { x, e, me, r }; }
  return null;
}

test('overlopen naar tegenspoor: traject vastgelegd, tegentreinen vastgehouden, terug naar het eigen spoor', () => {
  for (const d of [1, -1]) {
    const n = new SidingNet(w.route); const P = pick(n, d); assert.ok(P, `geen bruikbare overloop voor richting ${d}`); const { x, e, me } = P;
    // tegentrein op het andere spoor ver weg (buiten 3 km): mag; vlakbij: geweigerd
    const far = { id: 'T1', dir: -d, len: 200, sFront: P.r.res && (d > 0 ? P.r.res.hi : P.r.res.lo) + (-d) * -6000, phys: { v: 30 } };
    const near = { id: 'T2', dir: -d, len: 200, sFront: (d > 0 ? P.r.res.hi : P.r.res.lo) - (-d) * 1000, phys: { v: 30 } };
    assert.match(n.throwSwitch(x, [me, near], 'P', 1) || '', /tegentrein/);
    assert.equal(n.throwSwitch(x, [me, far], 'P', 1), null); runSwitch(n); assert.equal(x.set, 'diverging'); assert.ok(n.res && n.res.by === 'P');
    // de tegentrein krijgt een stopdoel vóór het vastgelegde traject en kan er niet in geplaatst worden
    const tg = n.targetsFor(far, [me, far]).find(t => t.why === 'tegenspoor vastgelegd'); assert.ok(tg && tg.v === 0, 'tegentrein gestopt');
    assert.ok(n.blocks(-d, n.res.lo + 10, n.res.lo + 50), 'geen plaatsing in het traject');
    // overlopen
    const ev = drive(n, me, e.exit + d * 30);
    assert.ok(ev.some(v => v.type === 'xoEnter' && v.wrong), 'xoEnter'); assert.ok(n.wrongLine(me), 'op tegenspoor');
    assert.equal(n.sideAt(me, me.sFront), -d); assert.ok(Math.abs(n.latFor(me, me.sFront) + d * MAIN_LAT) < 1e-6, 'laterale ligging = ander hoofdspoor');
    assert.ok(currentLimit({ ...w.ctx, net: n }, { ...me, siding: null, shunting: false, assign: {}, spec: { phys: { vmax: 200 } } }) <= 40, 'max. 40 km/h');
    assert.equal(n.leadOnOwn(me), false, 'seinen van het eigen spoor gelden niet');
    // terug: de overloop terug ligt vóór de trein
    const back = n.nextSwitch(me, 30000, 1); assert.equal(back, n.res.xout, 'volgende wissel = overloop terug');
    const eb = n.xoEntry(back, d); drive(n, me, eb.entry - d * 50);
    assert.equal(n.throwSwitch(back, [me, far], 'P', 1), null); runSwitch(n);
    const ev2 = drive(n, me, eb.exit + d * (me.len + 50));
    assert.ok(ev2.some(v => v.type === 'xoEnter' && !v.wrong), 'terug op eigen spoor'); assert.ok(ev2.some(v => v.type === 'resReleased'), 'traject vrijgegeven');
    assert.equal(n.res, null); assert.equal(n.wrongLine(me), false); assert.equal(n.leadOnOwn(me), true);
  }
});

test('openrijden van een omgelegde overloopwissel op het eigen spoor geeft een noodremming-gebeurtenis', () => {
  const n = new SidingNet(w.route); const x = n.xos[Math.floor(n.xos.length / 2)]; x.target = 1; runSwitch(n);
  // trein op het doelspoor (sideB) rijdt langs het eind sB in de richting weg van de overloop
  // trein op het doelspoor (sideB) rijdt in de richting sA→sB langs sB: de overloop sluit hier achter hem aan → openrijden
  const d = x.sideB, u = Math.sign(x.sB - x.sA), sm = u;
  const t = { id: 'Q', dir: d, len: 80, sFront: x.sB - sm * 100, player: true };
  if (sm !== d) { t.sFront = x.sB - sm * 100 + d * t.len; } // achteruit: staart voorop
  const ev = drive(n, t, t.sFront + sm * 250); assert.ok(ev.some(v => v.type === 'trailedThrough' && v.sw === x), JSON.stringify(ev.map(v => v.type)));
});

test('AI-treinen stoppen vóór een omgelegde overloopwissel (flankbescherming); bezette wissel kan niet om', () => {
  const n = new SidingNet(w.route); const x = n.xos[0]; const d = x.sideA;
  const ai = { id: 'A', dir: d, len: 150, sFront: x.sA - d * 1500, phys: { v: 0 } };
  assert.equal(n.throwSwitch(x, [ai], 'P', 1), null); runSwitch(n); assert.equal(x.set, 'diverging');
  assert.ok(n.targetsFor(ai, [ai]).some(t => t.why === 'overloopwissel'), 'stopdoel');
  const occ = { id: 'B', dir: d, len: 150, sFront: (x.sA + x.sB) / 2 + d * 60, phys: { v: 0 } };
  assert.equal(n.canThrowXo(x, [occ], 'P'), 'wissel bezet');
});

test('tegenspoor door een station mag alleen zonder halte van de trein daar', () => {
  const n = new SidingNet(w.route), d = 1;
  for (const x of n.xos) { const e = n.xoEntry(x, d); if (e.from !== d) continue; const me = { id: 'P', dir: d, len: 100, sFront: e.entry - 300 };
    const r = n.reserveFor(x, me, d, [me]); if (!r.res) continue;
    const st = w.route.stations.find(st => st.s > r.res.lo && st.s < r.res.hi); if (!st) continue;
    const me2 = { ...me, run: { stops: [{ station: st.id }] }, stopIdx: 0 };
    assert.match(n.reserveFor(x, me2, d, [me2]).why || '', /halte/); return; }
  assert.fail('geen traject door een station gevonden');
});

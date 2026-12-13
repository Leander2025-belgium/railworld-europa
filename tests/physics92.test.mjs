// 9.2 Physics 3.0 – samenstelling, koppelkrachten, adhesie/zand, remweg, energie, spoorligging
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildConsist, CouplerChain, adhesionState, Sander, stoppingDistance, EnergyMeter, trackIrregularity, ADHESION } from '../src/physics/consist.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';

const TRAINS = JSON.parse(fs.readFileSync(new URL('../data/trains.json', import.meta.url))).trains;
const T = (id) => TRAINS.find(t => t.id === id);

test('samenstelling: massa incl. reizigers, aangedreven voertuigen, koppelingstypes', () => {
  const m7 = buildConsist(T('nmbs_m7'), 0.5);
  assert.equal(m7.cars.length, 6);
  assert.ok(m7.cars[5].powered && m7.cars[5].kind === 'loco', 'HLE 18 aan het einde van de M7-trekduwtrein is aangedreven');
  assert.equal(m7.cars.filter(c => c.powered).length, 1);
  const p = T('nmbs_m7').phys; assert.ok(Math.abs(m7.mass - (p.massT + p.payloadT * 0.5) * 1000) < 1, 'massa = leeg + reizigers');
  assert.ok(m7.cars.slice(0, 5).every(c => c.mPay > 0) && m7.cars[5].mPay === 0, 'reizigers niet in de locomotief');
  const ice = buildConsist(T('ice3'), 0.5); assert.ok(ice.cars.filter(c => c.powered).length >= 3, 'ICE 3: verdeelde aandrijving');
  assert.ok(ice.links.every(l => l.type === 'auto'), 'treinstel: automatische koppelingen');
  const fr = buildConsist(T('lineas_hle13'), 1); assert.ok(fr.freight && fr.links.every(l => l.type === 'screw'));
  assert.ok(fr.links[0].slack >= 0.03, 'goederentrein: buffer-/koppelspeling');
});

test('koppelkrachten: trekkracht achter de locomotief ≈ kracht om de rest van de trein te versnellen', () => {
  const sp = T('lineas_hle13'), C = buildConsist(sp, 1), ch = new CouplerChain(C, 'G');
  const Ftr = 250e3, F = { trac: Ftr, ed: 0, pn: 0, res: 0, grade: 0 };
  for (let i = 0; i < 60 * 20; i++) ch.step(1 / 60, F, 5, 0);
  const expect = Ftr * (C.mass - C.cars[0].m) / C.mass;
  assert.ok(Math.abs(ch.T[0] - expect) / expect < 0.05, `T0 ${Math.round(ch.T[0])} ≈ ${Math.round(expect)}`);
  // laatste koppeling draagt alleen de laatste wagen
  const last = Ftr * C.cars.at(-1).m / C.mass; assert.ok(Math.abs(ch.T.at(-1) - last) / last < 0.08);
  assert.ok(!ch.broken);
});

test('remgolf: P/G-rem geeft oploop (druk) in een goederentrein, ep nauwelijks', () => {
  const run = (sys) => { const sp = T('lineas_hle13'), C = buildConsist(sp, 1), ch = new CouplerChain(C, sys); let maxC = 0;
    for (let i = 0; i < 60 * 15; i++) { const br = i > 60 ? 1 : 0; ch.step(1 / 60, { trac: 0, ed: 0, pn: br * C.mass * 0.5, res: 0, grade: 0 }, 15, br); maxC = Math.max(maxC, ch.maxC); } return maxC; };
  const g = run('G'), ep = run('ep');
  assert.ok(g > 50e3, `G-rem: oploopkracht ${Math.round(g / 1000)} kN`);
  assert.ok(ep < g * 0.2, `ep ${Math.round(ep / 1000)} kN ≪ G ${Math.round(g / 1000)} kN`);
});

test('adhesie: toestanden uit het weer en zandstrooiers met voorraad', () => {
  assert.equal(adhesionState({ wet: 0 }).state, 'dry');
  assert.equal(adhesionState({ wet: 0.6 }).state, 'wet');
  assert.equal(adhesionState({ wet: 0.6, season: 'autumn' }).state, 'leaves');
  assert.equal(adhesionState({ s: { ice: true } }).state, 'ice');
  assert.ok(adhesionState({ wet: 0.6, season: 'autumn' }).factor < adhesionState({ wet: 0.6 }).factor);
  const sd = new Sander({ cab: 'loco', phys: {} }); assert.equal(sd.capKg, 300);
  assert.ok(sd.step(1, true, false, 10, 0.5)); assert.ok(sd.factor(ADHESION.leaves) > 0.7, 'zand herstelt adhesie op bladeren');
  assert.ok(sd.factor(1) <= 1.05, 'op droge rails nauwelijks effect');
  sd.kg = 0.01; sd.step(10, true, false, 10, 0.5); assert.equal(sd.step(1, true, false, 10, 0.5), false, 'lege zandbak strooit niet');
  const s2 = new Sander({ cab: 'emu', phys: {} }); assert.equal(s2.step(1, true, false, 0, 0), false, 'niet strooien bij stilstand zonder tractie');
});

test('aanzetten bij bladeren: zonder zand trager, met zand sneller (TrainPhysics)', () => {
  const t100 = (adh, sand) => { const ph = new TrainPhysics(T('nmbs_hle18'), 0.8); ph.sander.auto = false; ph.ctl.power = 1; ph.ctl.brake = 0; ph.ctl.sanding = sand; let t = 0;
    while (ph.v < 100 / 3.6 && t < 600) { ph.step(1 / 30, { adhesion: adh }); t += 1 / 30; } return t; };
  const dry = t100(1, false), leaves = t100(ADHESION.leaves, false), leavesSand = t100(ADHESION.leaves, true);
  assert.ok(leaves > dry * 1.1, `bladeren ${leaves.toFixed(1)} s > droog ${dry.toFixed(1)} s`);
  assert.ok(leavesSand < leaves, `met zand ${leavesSand.toFixed(1)} s < zonder ${leaves.toFixed(1)} s`);
});

test('remweg: remopbouwtijd per remsysteem en helling', () => {
  const v = 160 / 3.6; const ep = stoppingDistance(v, 0, 0.9, 'ep', 200), P = stoppingDistance(v, 0, 0.9, 'P', 200), G = stoppingDistance(v, 0, 0.9, 'G', 600);
  assert.ok(ep > v * v / 1.8 && ep < v * v / 1.8 + 40, `ep ${ep.toFixed(0)} m`);
  assert.ok(P > ep && G > P);
  assert.ok(stoppingDistance(v, 0, 0.9, 'P', 200, 0.01) < P, 'bergop korter'); assert.ok(stoppingDistance(v, 0, 0.9, 'P', 200, -0.01) > P, 'bergaf langer');
  const ph = new TrainPhysics(T('nmbs_am08'), 0.5); ph.v = 120 / 3.6; const d = ph.stopDistance(0, 0); assert.ok(d > 400 && d < 900, `AM08 120 km/h: ${d.toFixed(0)} m`);
});

test('energie: terugvoeding hangt af van het net; diesel in liter', () => {
  const run = (supply) => { const m = new EnergyMeter(); for (let i = 0; i < 3600; i++) m.step(1, 0, 1e6, 0, { supply }); return m.regenKWh; };
  assert.ok(run('AC15') > run('DC3') && run('DC3') > run('DC1.5'));
  const d = new EnergyMeter(); d.step(3600, 1e6, 0, 0, { traction: 'diesel' }); assert.ok(d.fuelL > 250 && d.fuelL < 300, `1 MWh mechanisch ≈ ${d.fuelL.toFixed(0)} l diesel`);
  const ph = new TrainPhysics(T('nmbs_m7'), 0.5); ph.ctl.power = 1; for (let i = 0; i < 900; i++) ph.step(1 / 30, { supply: 'DC3' }); assert.ok(ph.meter.drawKWh > 0);
});

test('spoorligging: plaatsvast en naar spoorklasse', () => {
  assert.deepEqual(trackIrregularity(1234.5), trackIrregularity(1234.5));
  let mh = 0, my = 0; for (let s = 0; s < 500; s += 0.5) { mh = Math.max(mh, Math.abs(trackIrregularity(s, 'hsl').vert)); my = Math.max(my, Math.abs(trackIrregularity(s, 'yard').vert)); }
  assert.ok(my > mh * 3 && mh < 0.001);
});

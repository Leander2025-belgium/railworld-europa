// 9.7 The Living Railway — Living Passengers 7.0: persistent reizigersregister (headless, echte routes)
import test from 'node:test';
import assert from 'node:assert/strict';
import { carPlan, PaxLedger } from '../src/passengers/ledger.js';
import { buildWorld, buildTraffic, readJSON } from './simHarness.mjs';

const specs = Object.fromEntries(readJSON('data/trains.json').trains.map(s => [s.id, s]));

test('carPlan: zitplaatsen per wagen, geen zitplaatsen in locomotief/motorwagen/restaurant, 1e klasse herkend', () => {
  const m7 = carPlan(specs.nmbs_m7); // m7ctrl, m7, m7, m7, m7a, hle18R
  assert.equal(m7.reduce((a, c) => a + c.seats, 0), 640);
  assert.ok(!m7.some(c => c.ci === 5), 'locomotief HLE18 heeft geen reizigers');
  assert.ok(m7.find(c => c.ci === 4).first, 'M7 Ax = 1e klasse');
  const ice1 = carPlan(specs.ice1); assert.equal(ice1.reduce((a, c) => a + c.seats, 0), 703);
  assert.ok(!ice1.some(c => /pc/.test(specs.ice1.formation[c.ci])), 'ICE-motorwagens dragen geen reizigers');
  const dining = ice1.filter(c => c.dining); assert.ok(dining.length >= 1 && dining.every(c => c.seats === 0));
  assert.deepEqual(carPlan(specs.br185), []);
});

function sim(route, hours, start = 7 * 3600) {
  const w = buildWorld(route); const { tr } = buildTraffic(w, start);
  const ev = { spad: 0, doorsOpen: 0 }; tr.on(ty => { if (ty in ev) ev[ty]++; });
  for (let i = 0; i < hours * 7200; i++) tr.step(0.5);
  return { tr, ev };
}

test('reizigers blijven bestaan: identiteit tijdens de rit, uitstappen alleen aan hun bestemming of overstap', () => {
  const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 7 * 3600);
  const t = tr.trains.find(x => x.spec.id === 'nmbs_m7' && x.pax?.length) || tr.trains.find(x => x.pax?.length);
  assert.ok(t, 'reizigerstrein aanwezig'); const ids = new Map(t.pax.map(p => [p.id, p]));
  let wrong = 0, alighted = 0;
  tr.on((ty, d) => { if (ty === 'doorsOpen' && d === t) for (const p of d.lastAlight) { alighted++; const st = t.run.stops[t.stopIdx].station; const final = t.stopIdx >= t.run.stops.length - 1 && !t.run.endEdge; if (!final && p.d !== st && p.o !== st) wrong++; } });
  for (let i = 0; i < 7200 && !t.inactive; i++) tr.step(0.5);
  assert.equal(wrong, 0, 'niemand stapt uit buiten zijn bestemming/overstap'); assert.ok(alighted > 0);
  // wie nog aan boord is van de oorspronkelijke reizigers behield dezelfde identiteit (zelfde object, zelfde bestemming)
  for (const p of t.pax || []) if (ids.has(p.id)) assert.equal(ids.get(p.id), p);
});

test('bezetting: geen dubbele zitplaatsen, staanplaatsen bij volle trein, comfort daalt met staande reizigers', () => {
  const { tr } = sim('oostende-brussel', 1);
  for (const t of tr.trains) { if (!t.pax?.length) continue; const seen = new Set();
    for (const p of t.pax) { if (p.state !== 'seated') continue; const k = p.car + ':' + p.seat; assert.ok(!seen.has(k), 'dubbele zitplaats ' + k); seen.add(k); }
    const o = tr.ledger.occupancy(t); assert.equal(o.seated + o.standing, o.total); assert.ok(o.seated <= o.seats);
    if (o.standing > 0) { // staan alleen als de 2e-klaszitplaatsen vol zijn (1e klasse blijft voor 1e-klasreizigers)
      const sec = t._plan.filter(c => !c.first && !c.dining), cap2 = sec.reduce((a, c) => a + c.seats, 0), used2 = sec.reduce((a, c) => a + (t._occ.get(c.ci)?.used.size || 0), 0);
      assert.ok(used2 >= cap2, 'staan alleen als 2e klasse vol is: ' + JSON.stringify(o) + ' ' + used2 + '/' + cap2); }
    assert.ok(o.comfort >= 0 && o.comfort <= 1); }
  const L = new PaxLedger({ ctx: { infra: { stationById: {} } }, runs: [], trains: [] });
  const t = { uid: 1, spec: specs.nmbs_am80, run: { stops: [], freight: false }, load: 0.5, phys: { mass: 0 } }; L.seed(t, true);
  const c0 = L.occupancy(t).comfort; for (let i = 0; i < 260; i++) L.boardPax(t, { id: i, o: 'x', d: 'y', cls: 2, kg: 80, state: 'platform' });
  const o = L.occupancy(t); assert.ok(o.standing > 0 && o.comfort < c0, JSON.stringify(o));
});

test('treinmassa volgt de werkelijke bezetting; goederentreinen ongewijzigd', () => {
  const L = new PaxLedger({ ctx: { infra: { stationById: {} } }, runs: [], trains: [] });
  const spec = specs.nmbs_am80; const m0 = (spec.phys.massT + spec.phys.payloadT * 0.5) * 1000;
  const t = { uid: 2, spec, run: { stops: [] }, load: 0.5, phys: { mass: m0 } }; L.seed(t, true);
  assert.ok(Math.abs(t.phys.mass - spec.phys.massT * 1000) < 1, 'lege trein = leeggewicht');
  for (let i = 0; i < 100; i++) L.boardPax(t, { id: i, o: 'x', d: 'y', cls: 2, kg: 80, state: 'platform' });
  const per = spec.phys.payloadT * 1000 / spec.seats; assert.ok(Math.abs(t.phys.mass - (spec.phys.massT * 1000 + 100 * per)) < 1);
  const f = { uid: 3, spec: specs.br185, run: { stops: [], freight: true }, load: 1, phys: { mass: 1234567 } }; L.seed(f); assert.equal(f.phys.mass, 1234567);
});

test('halteertijd hangt af van in- en uitstappers per deur; overstappers nemen een aansluitende trein', () => {
  const { tr, ev } = sim('oostende-brussel', 2);
  assert.equal(ev.spad, 0);
  const s = tr.ledger.summary(); assert.ok(s.boarded > 1000 && s.alighted > 1000, JSON.stringify(s));
  assert.ok(s.transfers > 0 && s.transferOk > 0, 'overstappen werkt: ' + JSON.stringify(s));
  const flows = tr.trains.map(t => t.paxFlow).filter(Boolean); assert.ok(flows.length > 3);
  for (const f of flows) assert.equal(f.s, Math.round(8 + (f.alight + f.board) / f.doors));
  // vertrektijd respecteert minstens de reizigersstroom (AI-treinen)
  assert.ok(flows.some(f => f.s > 25), 'drukke haltes verlengen de halteertijd');
});

test('determinisme: zelfde startsituatie → zelfde reizigers (eigen RNG, verkeers-RNG onaangetast)', () => {
  const a = sim('oostende-brussel', 0.5).tr.ledger.summary(), b = sim('oostende-brussel', 0.5).tr.ledger.summary();
  assert.deepEqual(a, b);
});

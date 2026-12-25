// 10.0 verkeersleiding: aansluiting bewaken en vertragingsbeheer op het echte gesimuleerde verkeer
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld, buildTraffic } from './simHarness.mjs';
import { TrafficControl, HOLD } from '../src/traffic/control100.js';
function run(tr, C, secs, late, only) { for (let i = 0; i < secs; i++) { tr.step(1); if (late) for (const t of tr.trains) if (!t.run.freight && t.state === 'run' && (!only || only(t))) t.delay = Math.max(t.delay || 0, late); C.update(1); } }
test('aansluiting: vertrekkende trein wacht op vertraagde aanvoertrein, hoogstens de maximale wachttijd', () => {
  const w = buildWorld('brussel-koeln'); const { tr } = buildTraffic(w, 7 * 3600); const C = new TrafficControl(tr);
  run(tr, C, 3600, 300, (t) => t.stopIdx % 2 === 0); // een deel van de rijdende treinen 5 min te laat (aanvoer), de rest op tijd
  const holds = C.log.filter(d => d.kind === 'holdConnection'); assert.ok(holds.length > 0, 'geen enkele aansluiting bewaakt');
  for (const d of holds) { assert.ok(d.wait > 0 && d.wait <= d.max, JSON.stringify(d)); assert.ok([HOLD.normal, HOLD.longDistance, HOLD.lastRun].includes(d.max)); assert.match(TrafficControl.text(d), /wacht in .* op /); }
});
test('vertragingsbeheer: zwaar vertraagde trein wordt ingekort, met logboek en geplande bestemming', () => {
  const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 8 * 3600); const C = new TrafficControl(tr, { cutDelay: 1500 });
  const t = tr.trains.find(x => !x.run.freight && x.state === 'run' && x.run.stops.length - x.stopIdx >= 6); assert.ok(t, 'geen geschikte trein');
  const before = t.run.stops.length; t.delay = 1800; C.update(5);
  const cut = C.log.find(d => d.kind === 'shortTurnDelay'); assert.ok(cut, 'niet ingekort'); assert.equal(cut.train, t.id);
  assert.ok(t.run.stops.length < before && t.run.destPlanned && t.run.dest === cut.name); assert.match(TrafficControl.text(cut), /eindigt in .* i\.p\.v\./);
  t.delay = 0; const t2 = tr.trains.find(x => x !== t && !x.run.freight && x.state === 'run' && x.run.stops.length - x.stopIdx >= 6); if (t2) { t2.delay = 2000; C.update(5); assert.equal(C.log.filter(d => d.kind === 'shortTurnDelay').length, 1, 'hoogstens één inkorting per 20 min'); }
});
test('uitgeschakeld: geen beslissingen', () => { const w = buildWorld('brussel-antwerpen'); const { tr } = buildTraffic(w, 7 * 3600); const C = new TrafficControl(tr, { enabled: false }); run(tr, C, 600, 3000); assert.equal(C.log.length, 0); });

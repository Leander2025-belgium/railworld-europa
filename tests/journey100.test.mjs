// 10.0 Passenger Experience 3.0: deur → (te voet / Kusttram) → station → trein, met alternatieven en reismeldingen.
// Echte Kusttram-sporen en -haltes (stadsdata Oostende), echte route-infrastructuur; treinen uit een kleine testdienstregeling.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import * as THREE from 'three';
import { routeCtx } from '../tools/stationcheck.mjs';
import { CityData } from '../src/city/cityData.js';
import { Kusttram } from '../src/city/kusttram.js';
import { planOut, stationAccess, journeyAlerts, CHANGE_TRAIN, cityStation } from '../src/gameplay/transitPlan.js';

function world() {
  const { R, infra } = routeCtx('oostende-brussel'); const C = new CityData('oostende', JSON.parse(fs.readFileSync('data/world/city/oostende.json', 'utf8')), R); C.ctx = { H: () => 0 };
  const k = new Kusttram(C, new THREE.Scene(), 'summer'); C.tram = k; const byId = {}; for (const s of infra.stations) byId[s.id] = s; infra.stationById = byId;
  const ost = infra.stations.find(s => /oostende/i.test(s.name) && s.passenger), brg = infra.stations.find(s => /^brugge$/i.test(s.name)) || infra.stations.find(s => /brugge/i.test(s.name));
  const g = { time: 10 * 3600, infra, route: R, world: { city: { trams: [k], cities: [C] } }, player: null, traffic: { byId: new Map() }, runs: [] };
  const trains = [0, 1800, 3600].map((o, i) => ({ id: 'IC' + (2100 + i), dep: 10 * 3600 + 900 + o, arr: 10 * 3600 + 900 + o + 900, track: 5 }));
  const ui = { plan: (f, t) => f === ost.id && t === brg.id ? trains.filter(x => x.dep >= g.time).map(x => ({ dep: x.dep, arr: x.arr, legs: [{ train: x.id, track: x.track }] })) : [] };
  return { g, ui, C, k, ost, brg, trains };
}

test('10.0 reis: thuis in Oostende → (tram of te voet) → station → trein naar Brugge, met overstapmarge en alternatieven', { timeout: 300000 }, () => {
  const { g, ui, C, k, ost, brg } = world(); const cs = cityStation(g, C); assert.equal(cs.st.id, ost.id, 'station van de stad');
  // vertrek bij een verre Kusttramhalte (westen): tram is sneller dan wandelen
  const far = k.stopNames().map(s => ({ s, d: Math.hypot(s.x - cs.x, s.z - cs.z) })).filter(a => a.d > 2500 && a.d < 4500).sort((a, b) => b.d - a.d)[0]; assert.ok(far, 'verre halte');
  g.player = { space: { kind: 'city' }, p: { x: far.s.x + 20, z: far.s.z } };
  const r = planOut(g, ui, brg.id); assert.ok(!r.error, r.error);
  const kinds = r.legs.map(l => l.kind); assert.ok(kinds.includes('tram') && kinds.at(-1) === 'train' && kinds[0] === 'walk', kinds.join('→'));
  const tram = r.legs.filter(l => l.kind === 'tram').at(-1), walkSt = r.legs[r.legs.indexOf(tram) + 1], train = r.legs.at(-1);
  assert.ok(walkSt.kind === 'walk' && walkSt.to === ost.name, 'laatste stuk te voet naar het station'); assert.ok(train.dep >= walkSt.arr + CHANGE_TRAIN, 'minstens 3 min overstap');
  for (let i = 1; i < r.legs.length; i++) assert.ok(r.legs[i].dep >= r.legs[i - 1].arr - 1e-6, 'tijden lopen op');
  assert.ok(r.alternatives.length >= 1 && r.alternatives.every(a => a.dep > train.dep), 'latere treinen als alternatief');
  // dichtbij het station: te voet, geen tram
  g.player.p = { x: cs.x + 150, z: cs.z }; const n = planOut(g, ui, brg.id); assert.deepEqual(n.legs.map(l => l.kind), ['walk', 'train']);
  // te laat voor alle treinen → duidelijke fout
  g.time = 13 * 3600; const late = planOut(g, ui, brg.id); assert.ok(late.error);
});

test('10.0 reismeldingen: vertraging, spoorwijziging, afschaffing elk één keer gemeld', () => {
  const w = { train: 'IC2100', track: 5, delay: 0 };
  assert.deepEqual(journeyAlerts(w, [{ train: 'IC2100', track: 5, delay: 30 }]), []);
  const a = journeyAlerts(w, [{ train: 'IC2100', track: 7, delay: 300 }]); assert.deepEqual(a.map(x => x.kind).sort(), ['delay', 'track']); assert.equal(w.track, 7);
  assert.deepEqual(journeyAlerts(w, [{ train: 'IC2100', track: 7, delay: 330 }]), [], 'kleine schommeling: geen nieuwe melding');
  const c = journeyAlerts(w, [{ train: 'IC2100', track: 7, delay: 330, cancelled: true }]); assert.deepEqual(c.map(x => x.kind), ['cancel']); assert.deepEqual(journeyAlerts(w, [{ train: 'IC2100', track: 7, delay: 330, cancelled: true }]), []);
});

test('10.0 stationstoegang zonder tramnet: alleen te voet', () => {
  const r = stationAccess(null, { x: 0, z: 0 }, 300, 400, 100); assert.equal(r.legs.length, 1); assert.ok(Math.abs(r.arr - (100 + 500 * 1.3 / 1.3)) < 1e-6);
});

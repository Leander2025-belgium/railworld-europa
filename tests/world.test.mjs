// v3: echte wereld — netwerkgraaf, routering, gegenereerde routes, DEM, tunnels/bruggen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RailNetwork } from '../src/world/network.js';
import { Route } from '../src/world/routeCore.js';
import { buildWorld, buildTraffic } from './simHarness.mjs';
const rd = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const index = rd('data/routes/index.json').routes;

test('route-index: 8 speelbare routes, alle bestanden aanwezig', () => {
  assert.ok(index.length >= 8);
  for (const r of index) { assert.ok(fs.existsSync(new URL(`../data/routes/${r.id}.json`, import.meta.url)), r.id); assert.ok(fs.existsSync(new URL(`../data/timetables/${r.id}.json`, import.meta.url)), r.id + ' dienstregeling'); }
  const cc = new Set(index.flatMap(r => r.countries)); for (const c of ['DE', 'BE', 'NL', 'LU', 'DK', 'AT', 'CH']) assert.ok(cc.has(c), 'land ' + c);
});
for (const id of ['albula', 'brussel-koeln', 'garmisch-innsbruck']) test(`route ${id}: exacte geometrie, hellingen, stations`, () => {
  const R = new Route(rd(`data/routes/${id}.json`)); assert.ok(R.exact);
  let mg = 0; for (let s = 300; s < R.L - 300; s += 40) mg = Math.max(mg, Math.abs(R.grade(s)));
  assert.ok(mg < (R.gauge < 1.2 ? 0.046 : 0.042), 'max helling ' + mg);
  let prev = -1; for (const st of R.stations) { assert.ok(st.s > prev, 'stations oplopend: ' + st.id); prev = st.s; }
});
test('Albula: echte hoogtes en kunstwerken', () => {
  const R = new Route(rd('data/routes/albula.json'));
  const el = id => R.elev(R.stations.find(s => s.id.includes(id)).s);
  assert.ok(Math.abs(el('thusis') - 697) < 40, 'Thusis ' + el('thusis'));
  assert.ok(el('preda') > 1700 && el('preda') < 1850, 'Preda ' + el('preda'));
  const t = R.tunnels.find(t => /albula/i.test(t.name || '')); assert.ok(t && t.s1 - t.s0 > 5000, 'Albulatunnel');
  assert.ok(R.tunnelDepth((t.s0 + t.s1) / 2) > 0.9); assert.equal(R.tunnelDepth(t.s0 - 500), 0);
  assert.ok(R.bridges.some(b => /landwasser/i.test(b.name || '')), 'Landwasserviadukt');
  assert.equal(R.gauge, 1.0);
});
test('Brussel–Keulen: landsgrens BE→DE', () => {
  const R = new Route(rd('data/routes/brussel-koeln.json'));
  assert.equal(R.countryAt(10000), 'BE'); assert.equal(R.countryAt(R.L - 5000), 'DE');
});
test('netwerkgraaf: routering Luxemburg-net (echte OSM-data)', () => {
  const net = new RailNetwork([rd('data/world/network/LU.json')]);
  assert.ok(net.edges.length > 100);
  // Luxembourg gare → Ettelbruck
  const a = net.candidates(6.1335, 49.6000, 400, ['standard_gauge']), b = net.candidates(6.1040, 49.8470, 400, ['standard_gauge']);
  assert.ok(a.length && b.length, 'kandidaten');
  const r = net.route(a, b, { classes: ['standard_gauge'] }); assert.ok(r, 'route gevonden');
  const as = net.assemble(r.legs); assert.ok(as.length > 26000 && as.length < 40000, 'lengte ' + as.length);
});

import { NationalATP, atpFor } from '../src/signalling/protection.js';
test('beveiliging per land: keuze', () => {
  assert.equal(atpFor('BE'), 'TBL1+'); assert.equal(atpFor('NL'), 'ATB-EG'); assert.equal(atpFor('DE'), 'PZB'); assert.equal(atpFor('CH', true), 'ZSI 127'); assert.equal(atpFor('DK'), 'ATC');
});
test('TBL1+: geen bevestiging na geel → noodrem; rood gepasseerd → noodrem', () => {
  const a = new NationalATP('TBL1+'), st = { v: 30, ctl: { brake: 0 } };
  a.magnet(1000, true, st); for (let i = 0; i < 40; i++) a.step(0.1, st, 160, [], false); assert.ok(a.emergency, 'na 4 s zonder bevestiging');
  const b = new NationalATP('TBL1+'); b.magnet(1000, true, st); b.step(1, st, 160, [], false); assert.ok(b.ack()); for (let i = 0; i < 40; i++) b.step(0.1, st, 160, [], false); assert.ok(!b.emergency);
  b.magnet(2000, true, st); assert.ok(b.emergency);
});
test('ATB-EG: snelheidscode overschreden zonder remmen → ingreep', () => {
  const a = new NationalATP('ATB-EG'), st = { v: 100 / 3.6, ctl: { brake: 0 } };
  for (let i = 0; i < 30; i++) a.step(0.1, st, 80, [], false); assert.equal(a.code, 80); assert.ok(a.emergency);
  const b = new NationalATP('ATB-EG'), st2 = { v: 100 / 3.6, ctl: { brake: 0.6 } }; for (let i = 0; i < 30; i++) b.step(0.1, st2, 80, [], false); assert.ok(!b.emergency, 'remmen binnen 2 s voorkomt ingreep');
});
test('ETCS/ATC: remcurve naar rood sein', () => {
  const a = new NationalATP('ATC'), st = { v: 120 / 3.6, ctl: { brake: 0 } };
  a.step(0.1, st, 160, [{ dist: 2000, v: 0 }], false); assert.ok(!a.service, 'ver weg: vrij');
  a.step(0.1, st, 160, [{ dist: 500, v: 0 }], false); assert.ok(a.vPerm < 120 && (a.service || a.emergency), 'dichtbij: ingreep, vPerm ' + a.vPerm);
});

for (const id of ['oostende-brussel', 'brussel-koeln', 'antwerpen-rotterdam', 'luxembourg-troisvierges', 'kobenhavn-odense', 'garmisch-innsbruck', 'albula']) test(`verkeer ${id}: 1 uur zonder roodseinpassage of botsing`, () => {
  const w2 = buildWorld(id); const { tr } = buildTraffic(w2, 8 * 3600); let spad = 0, overlap = 0, arrivals = 0;
  tr.on((type) => { if (type === 'spad') spad++; if (type === 'arrive') arrivals++; });
  for (let k = 0; k < 3600 / 0.25; k++) { tr.step(0.25); if (k % 80 === 0) for (const d of [1, -1]) { const ts = tr.trains.filter(t => t.dir === d).sort((a, b) => d * (a.sFront - b.sFront)); for (let i = 1; i < ts.length; i++) { const gap = d * (ts[i].rearS - ts[i - 1].sFront); const st = w2.infra.stations.find(s => Math.abs(s.s - ts[i].sFront) < s.platLen / 2 + s.maxTrans + 300 && ts[i].assign[s.id] && ts[i - 1].assign[s.id] && ts[i].assign[s.id] !== ts[i - 1].assign[s.id]); if (gap < 0 && !st) overlap++; } } }
  assert.equal(spad, 0, 'roodseinpassages'); assert.equal(overlap, 0, 'overlappingen'); assert.ok(arrivals > 5, 'aankomsten ' + arrivals); console.log(`# ${id}: ${arrivals} aankomsten, 0 SPAD, 0 overlap`);
});

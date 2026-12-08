// P3-tests (7.2): uitdagingen (geldige stations, compatibele treinen, juiste richting), doel-evaluatie, scenario-validatie
// en JSON-export/import, willekeurige dienst, livreien (opslag, toepassing, sjabloonsleutel, geen GLB bij eigen livrei).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs';
import { compat } from '../src/core/compat.js';
import { CHALLENGES, evaluateGoals, passed, sanitizeScenario, exportJSON, importJSON, randomService, toStartCfg, saveScenario, loadScenarios, deleteScenario, recordResult, bestScores } from '../src/gameplay/scenarios.js';
import { applyLiveries, setLivery, customLiveries, liveryKey, cleanLivery } from '../src/trains/liveries.js';
import { mulberry } from '../src/core/util.js';

const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const IDX = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
const TRAINS = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains;

test('uitdagingen: bestaande route, stations in rijrichting, toegelaten trein, minstens één doel', () => {
  assert.ok(CHALLENGES.length >= 8); const ids = new Set();
  for (const c of CHALLENGES) { assert.ok(!ids.has(c.id)); ids.add(c.id); const ri = IDX.find(r => r.id === c.route); assert.ok(ri, c.route);
    const R = JSON.parse(fs.readFileSync(`data/routes/${c.route}.json`, 'utf8')); const order = R.waypoints.map(w => w.station).filter(Boolean);
    assert.ok(order.includes(c.from) && order.includes(c.to), c.id); assert.ok(order.indexOf(c.to) > order.indexOf(c.from), c.id + ' richting');
    assert.ok(compat(TRAINS.find(t => t.id === c.trainId), ri).ok, c.id + ' trein'); assert.ok(Object.keys(c.goals).length >= 1);
    const cfg = toStartCfg(c); assert.equal(cfg.mode, 'driver'); assert.deepEqual(cfg.scenario.goals, c.goals); }
});
test('doelen: evaluatie op het ritrapport', () => {
  const rep = { total: 80, punct: 95, accuracy: 70, safety: 100, energy: 60, comfort: 90, stops: [{}, {}, {}], events: [{ kind: 'emergency' }] };
  const r = evaluateGoals({ minTotal: 75, minPunct: 90, minStops: 3, maxSpad: 0, maxEmergency: 0 }, rep);
  assert.deepEqual(r.map(x => x.ok), [true, true, true, true, false]); assert.equal(passed(r), false);
  assert.equal(passed(evaluateGoals({ minTotal: 75 }, rep)), true); assert.equal(passed([]), false);
});
test('scenario: validatie, export/import, opslag en beste score', () => {
  assert.throws(() => sanitizeScenario({ name: 'x' })); const s = sanitizeScenario({ name: '<b>x</b>', route: 'gotthard', from: 'arth-goldau', weather: 'meteoor', time: 99999999, goals: { minTotal: 500, hack: 1 } });
  assert.equal(s.weather, 'clear'); assert.equal(s.time, 86399); assert.deepEqual(s.goals, { minTotal: 100 });
  const back = importJSON(exportJSON(s)); assert.deepEqual(back, s); assert.throws(() => importJSON('{"format":"railworld-scenario","scenario":{}}'));
  saveScenario(s); assert.equal(loadScenarios().length, 1); saveScenario({ ...s, name: 'y' }); assert.equal(loadScenarios()[0].name, 'y'); deleteScenario(s.id); assert.equal(loadScenarios().length, 0);
  recordResult('ch-x', { total: 60 }, false); recordResult('ch-x', { total: 50 }, true); assert.deepEqual([bestScores()['ch-x'].total, bestScores()['ch-x'].ok], [60, true]);
});
test('willekeurige dienst: altijd een toegelaten personentrein op een bestaande route', () => {
  const rng = mulberry(77);
  for (let i = 0; i < 60; i++) { const c = randomService(IDX, TRAINS, rng); assert.ok(c); const ri = IDX.find(r => r.id === c.route); const tr = TRAINS.find(t => t.id === c.trainId);
    assert.ok(ri && !ri.journey); assert.ok(compat(tr, ri).ok, c.route + ' ' + c.trainId); assert.notEqual(tr.cat, 'freight'); assert.ok(c.time >= 5 * 3600 && c.time < 24 * 3600); }
});
test('livreien: opslaan, toepassen en terugzetten; eigen sleutel (8.0: GLB wordt herkleurd, zie p80)', () => {
  const T = JSON.parse(JSON.stringify(TRAINS.slice(0, 3))); const id = T[0].id, orig = { ...T[0].livery };
  assert.deepEqual(cleanLivery({ body: '#ABCDEF', stripe: 'red', x: '#000000' }), { body: '#abcdef' });
  setLivery(id, { body: '#112233', stripe: '#445566', front: '#778899', window: '#000000' }); applyLiveries(T, customLiveries());
  assert.equal(T[0].livery.body, '#112233'); assert.ok(T[0].customLivery); assert.match(liveryKey(T[0]), /#112233/); assert.equal(liveryKey(T[1]), '');
  setLivery(id, null); applyLiveries(T, customLiveries()); assert.deepEqual(T[0].livery, orig); assert.ok(!T[0].customLivery);
});

// 10.0 Cab 5.0 – klimaatregeling: opwarmen, regelen, aanslag op de voorruit, verbruik en afhankelijkheid van de energievoorziening
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { CabClimate, MODES, SALOON_KW } from '../src/gameplay/hvac100.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';
import { DRIVER_KEYS } from '../src/ui/keyControls.js';
import fs from 'node:fs';
const run = (c, s, env) => { for (let t = 0; t < s; t += 1) c.step(1, env); return c; };

test('winter, koude trein: verwarming brengt de cabine naar het setpoint, zonder energie niet', () => {
  const c = run(new CabClimate({ outside: -2, mode: 'auto' }), 1800, { outside: -2, energy: true }); assert.ok(Math.abs(c.T - 21) < 1.2, `T=${c.T}`);
  const d = run(new CabClimate({ outside: -2, mode: 'auto' }), 1800, { outside: -2, energy: false, battery: true }); assert.ok(d.T < 0, `zonder hoofdschakelaar T=${d.T}`);
});
test('zomer: airco koelt, ventilatie alleen benadert de buitentemperatuur', () => {
  const c = new CabClimate({ outside: 32, mode: 'cool' }); c.T = 32; run(c, 1800, { outside: 32, energy: true }); assert.ok(c.T < 26, `airco T=${c.T}`);
  const v = new CabClimate({ outside: 32, mode: 'vent' }); v.T = 32; run(v, 1800, { outside: 32, energy: true }); assert.ok(v.T > 30, `ventilatie T=${v.T}`);
});
test('voorruitaanslag: ontstaat bij koud en vochtig weer zonder ontwaseming en verdwijnt met verwarming', () => {
  const c = new CabClimate({ outside: 2, mode: 'off' }); c.T = 15; run(c, 300, { outside: 2, humid: 0.9, energy: true }); assert.ok(c.fog > 0.5, `fog=${c.fog}`);
  c.mode = 'heat'; run(c, 90, { outside: 2, humid: 0.9, energy: true }); assert.ok(c.fog < 0.05, `na ontwasemen fog=${c.fog}`);
  const w = new CabClimate({ outside: 20, mode: 'off' }); run(w, 600, { outside: 20, humid: 1, energy: true }); assert.ok(w.fog < 0.01, 'geen aanslag bij 20 °C');
});
test('verbruik: winter > tussenseizoen, uit = 0, reizigersruimte schaalt met het aantal rijtuigen', () => {
  const k = (out, mode, cars = 4) => new CabClimate({ outside: out, mode, cars }).step(1, { outside: out, energy: true }).kw;
  assert.ok(k(-5, 'auto') > k(15, 'auto')); assert.equal(k(-5, 'off'), 0); assert.ok(k(-5, 'auto', 8) > k(-5, 'auto', 4) * 1.8); assert.ok(k(-20, 'auto', 1) <= 4 + 0.3 + SALOON_KW + 1e-9);
});
test('modi rouleren in vaste volgorde; setpoint begrensd 16–26 °C', () => { const c = new CabClimate(); const seen = []; for (let i = 0; i < MODES.length; i++) seen.push(c.cycle()); assert.deepEqual([...seen].sort(), [...MODES].sort()); assert.equal(c.setSetpoint(40), 26); assert.equal(c.setSetpoint(0), 16); });
test('fysica: klimaatverbruik telt in het energieverbruik van de hulpbedrijven', () => {
  const all = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const list = Array.isArray(all) ? all : all.trains || Object.values(all); const sp = list.find(t => t.id === 'nmbs_m7') || list[0];
  const e = (kw) => { const P = new TrainPhysics(sp); P.hvacKW = kw; for (let i = 0; i < 360; i++) P.step(10, { grade: 0, radius: 99999, adhesion: 1 }); return P.energyIn; };
  const d = e(100) - e(0); assert.ok(Math.abs(d - 100) < 1, `1 uur × 100 kW = ${d} kWh`);
});
test('toetsen: klimaat op X, setpoint op ] en [', () => { assert.equal(DRIVER_KEYS.KeyX, 'hvac'); assert.equal(DRIVER_KEYS.BracketRight, 'hvacUp'); assert.equal(DRIVER_KEYS.BracketLeft, 'hvacDown'); });
test('i18n: nieuwe klimaatteksten in nl/en/de/fr', () => { for (const l of ['nl', 'en', 'de', 'fr']) { const d = JSON.parse(fs.readFileSync(`data/i18n/${l}.json`, 'utf8')); for (const k of ['msg.hvac.auto', 'msg.hvacSet', 'ctl.hvac']) assert.ok(d[k], `${l}:${k}`); } });
test('i18n: de/fr hebben alle sleutels van nl; cabinebediening (ctl.*) is vertaald in en/de/fr', () => {
  const L = (l) => JSON.parse(fs.readFileSync(`data/i18n/${l}.json`, 'utf8')); const nl = L('nl');
  for (const l of ['en', 'de', 'fr']) { const d = L(l); const miss = Object.keys(nl).filter(k => !(k in d)); assert.deepEqual(miss, [], `${l} ontbreekt`);
    const dutch = Object.keys(nl).filter(k => k.startsWith('ctl.') && !/afb(Up|Down)|injector|pzb(Wachsam|Frei|Befehl)/.test(k) && d[k] === nl[k]); assert.deepEqual(dutch, [], `${l}: nog Nederlands`); }
});

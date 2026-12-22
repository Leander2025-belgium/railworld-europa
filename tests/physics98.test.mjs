// 9.8 Railway Physics 3.0 + Weather 3.0 – wielslip (kruipmodel), adhesiebenutting per aandrijving, zand, voortplanting
// van de remleiding, belading/helling, tractiebegrenzing, toestand van de spoorstaaf, Wheaterflow-waarnemingen, voorruit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adhCurve, solveBelowPeak, creepStep, adhesionUtil, vmaxTaper, pipeDelay, Delay, adhesiveMass, isLocoHauled } from '../src/physics/physics98.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';
import { Weather, liveFields } from '../src/weather/weather.js';
import { coalesce } from '../src/trains/windshield.js';
import { readJSON } from './simHarness.mjs';

const specs = Object.fromEntries(readJSON('data/trains.json').trains.map(s => [s.id, s]));
const clone = o => JSON.parse(JSON.stringify(o));
const run = (ph, secs, env = {}, dt = 0.05) => { for (let i = 0; i < secs / dt; i++) ph.step(dt, env); return ph; };

test('kruipcurve: piek bij x=1, inverse klopt, doorslippen zonder slipbeveiliging en herstel na tractie terugnemen', () => {
  assert.equal(adhCurve(1), 1); assert.ok(Math.abs(adhCurve(3) - 0.6) < 1e-12); for (const r of [0.1, 0.5, 0.9, 0.99]) assert.ok(Math.abs(adhCurve(solveBelowPeak(r)) - r) < 1e-9);
  let x = 0, used = []; for (let i = 0; i < 40; i++) { const r = creepStep(x, 1.2, 0.05, false); x = r.x; used.push(r.used); }
  assert.ok(x > 1.5, 'as spint door: x=' + x.toFixed(2)); assert.ok(used.at(-1) < used[0] && used.at(-1) < 0.9, 'overgedragen kracht daalt met de slip');
  for (let i = 0; i < 200 && x > 1; i++) x = creepStep(x, 0.3, 0.05, false).x; assert.ok(x <= 1, 'na terugnemen van de tractie weer gekleefd');
  const asr = creepStep(0, 1.5, 0.05, true, 8, 0.88); assert.equal(asr.used, 0.88); assert.equal(asr.ctrl, true);
  assert.deepEqual(creepStep(0, 0.5, 0.05, true, 8, 0.88).used, 0.5);
});

test('slip in de trein: klassieke loc zonder slipbeveiliging slipt op natte staven, met kruipregeling niet; benutting per aandrijfgeneratie', () => {
  const old = clone(specs.br103); assert.equal(old.phys.antiSlip, false);
  const a = new TrainPhysics(old, 0.5); a.ctl.power = 1; let slipped = false; for (let i = 0; i < 200; i++) { a.step(0.05, { adhesion: 0.55 }); slipped ||= a.slip; }
  assert.ok(slipped && a.slipT > 0, 'BR 103 slipt bij volle tractie op natte staven'); assert.ok(a.wheelOmegaFactor > 1);
  a.ctl.power = 0; run(a, 6, { adhesion: 0.55 }); assert.equal(a.slip, false, 'herstel na afschakelen van de tractie');
  const igbt = new TrainPhysics(specs.ec, 0.5), dc = new TrainPhysics(specs.db_br111, 0.5); igbt.ctl.power = dc.ctl.power = 1;
  run(igbt, 2, { adhesion: 0.6 }); run(dc, 2, { adhesion: 0.6 });
  assert.ok(igbt.asr && dc.asr, 'beide adhesiebegrensd');
  assert.ok(Math.abs(igbt.F.trac / igbt.F.adh - adhesionUtil('igbt')) < 1e-6 && Math.abs(dc.F.trac / dc.F.adh - adhesionUtil('dc')) < 1e-6, 'benutting: draaistroom ' + adhesionUtil('igbt') + ', gelijkstroom ' + adhesionUtil('dc'));
  assert.ok(adhesionUtil(igbt.drive) > adhesionUtil(dc.drive));
});

test('zand verhoogt de overdraagbare kracht op natte staven', () => {
  const mk = sand => { const p = new TrainPhysics(clone(specs.db_br111), 0.5); p.ctl.power = 1; p.ctl.sanding = sand; p.sander.auto = false; return run(p, 4, { adhesion: 0.55 }); };
  const no = mk(false), yes = mk(true); assert.ok(yes.F.adh > no.F.adh * 1.15 && yes.v > no.v, JSON.stringify({ no: no.v, yes: yes.v }));
  assert.ok(yes.sander.kg < yes.sander.capKg, 'zandverbruik');
});

test('remleiding: lange goederentrein in G remt trager op dan elektropneumatisch; lossen achteraan vertraagd', () => {
  assert.equal(pipeDelay('G', 700), 3.5); assert.equal(pipeDelay('P', 250), 1); assert.ok(pipeDelay('ep', 700) < 0.2);
  const d = new Delay(1); const out = []; for (let i = 0; i < 30; i++) out.push(d.push(0.1, i >= 5 ? 1 : 0)); assert.equal(out[14], 0); assert.equal(out[15], 1, 'stap (t=0,6 s) komt na 1 s aan (t=1,6 s)');
  const base = clone(specs.br185 || specs.db_br111); base.lengthM = 700;
  const g = clone(base); g.phys.brakeSystem = 'G'; const e = clone(base); e.phys.brakeSystem = 'ep'; e.phys.edKN = 0; g.phys.edKN = 0;
  const brake = sp => { const p = new TrainPhysics(sp, 1); p.v = 20; p.ctl.brake = 1; for (let i = 0; i < 20; i++) p.step(0.05, {}); return p; };
  const pg = brake(g), pe = brake(e); assert.ok(pg.pipeFrac < 0.8 && pe.pipeFrac > 0.95, JSON.stringify({ G: pg.pipeFrac, ep: pe.pipeFrac })); assert.ok(pg.v > pe.v, 'na 1 s heeft de G-trein minder snelheid verloren');
});

test('belading en helling: volle treinstellen trekken trager op maar hebben meer adhesiegewicht; locs niet; bergop trager', () => {
  const am = specs.nmbs_am08; assert.equal(isLocoHauled(am), false); assert.equal(isLocoHauled(specs.ec), true); assert.equal(isLocoHauled(specs.ice1), true);
  const e = new TrainPhysics(am, 0), f = new TrainPhysics(am, 1);
  assert.ok(f.massDrv > e.massDrv, 'reizigers op aangedreven assen'); const le = new TrainPhysics(specs.ec, 0), lf = new TrainPhysics(specs.ec, 1); assert.equal(lf.massDrv, le.massDrv, 'locomotiefgewicht verandert niet');
  e.ctl.power = f.ctl.power = 1; run(e, 30); run(f, 30); assert.ok(e.v > f.v * 1.03, JSON.stringify({ leeg: e.v, vol: f.v }));
  // ledger.sync wijzigt phys.mass → adhesiegewicht volgt automatisch
  const s = new TrainPhysics(am, 0); const m0 = s.massDrv; s.mass += 20000; assert.ok(Math.abs(s.massDrv - m0 - 20000 * am.phys.adhesionRatio) < 1e-6);
  assert.equal(adhesiveMass(specs.ec, 1e9), (specs.ec.phys.adhesionRatio ?? 1) * specs.ec.phys.massT * 1000);
  const flat = new TrainPhysics(am, 0.5), up = new TrainPhysics(am, 0.5); flat.ctl.power = up.ctl.power = 1; run(flat, 30); run(up, 30, { grade: 0.02 }); assert.ok(up.v < flat.v * 0.9);
});

test('tractiebegrenzing: geen trekkracht meer boven vmax + 8 km/h', () => {
  assert.equal(vmaxTaper(100 / 3.6, 160), 1); assert.equal(vmaxTaper(168 / 3.6, 160), 0); assert.ok(Math.abs(vmaxTaper(164 / 3.6, 160) - 0.5) < 1e-9);
  const p = new TrainPhysics(specs.nmbs_am08, 0); p.v = 170 / 3.6; p.ctl.power = 1; run(p, 3); assert.equal(Math.round(p.F.trac), 0); assert.ok(p.v < 170 / 3.6, 'rolt uit');
});

test('Weather 3.0: eerste lichte regen na droogte is het gladst, zware regen spoelt schoon, ijs bij vorst op natte staven', () => {
  const dry = new Weather({ season: 'summer', type: 'clear', dynamic: false }); dry.film = 1; dry.update(1);
  const drizzle = new Weather({ season: 'summer', type: 'drizzle', dynamic: false }); drizzle.film = 1; for (let i = 0; i < 300; i++) drizzle.update(1);
  const heavy = new Weather({ season: 'summer', type: 'heavyRain', dynamic: false }); heavy.film = 1; for (let i = 0; i < 1800; i++) heavy.update(1);
  assert.ok(drizzle.greasy > 0.5 && heavy.film < 0.1, JSON.stringify({ greasy: drizzle.greasy, washed: heavy.film }));
  assert.ok(drizzle.adhesion() < heavy.adhesion() && heavy.adhesion() < dry.adhesion(), JSON.stringify({ dry: dry.adhesion(), drizzle: drizzle.adhesion(), heavy: heavy.adhesion() }));
  const fr = new Weather({ season: 'winter', type: 'lightRain', dynamic: false }); fr.applyLive({ temp: -2 }); for (let i = 0; i < 60; i++) fr.update(1); assert.ok(fr.frozen && fr.adhesion() <= 0.5);
  const film0 = new Weather({ season: 'summer', type: 'clear', dynamic: false }); film0.film = 0; for (let i = 0; i < 3600; i++) film0.update(1); assert.ok(film0.film > 0.1, 'droogte bouwt film op');
});

test('Weather 3.0: Wheaterflow-waarnemingen (via de Live Hub) – neerslag, zicht, sneeuwhoogte, temperatuur', () => {
  const v = liveFields({ type: 'lightRain', temp: 3.5, precipRate: 6, visibility: 300, snowDepth: 0, meta: { source: 'wheaterflow' } }, 'lightRain');
  assert.equal(v.source, 'Wheaterflow via Live Hub'); assert.equal(v.precipRate, 6); assert.equal(v.visibility, 300);
  assert.equal(liveFields({ temp: 'x' }, 'clear').temp, null, 'onbekend blijft null');
  const w = new Weather({ season: 'autumn', type: 'lightRain', dynamic: false }); w.applyLive(v);
  assert.equal(w.s.rain, 0.75); assert.equal(w.s.vis, 300); assert.ok(w.s.fog >= 0.7); assert.equal(w.tempC, 3.5);
  const s = new Weather({ season: 'winter', type: 'snow', dynamic: false }); s.applyLive({ snowDepth: 15, temp: -4 }); assert.equal(s.snowCover, 1);
  s.applyLive({ snowDepth: 3 }); assert.ok(Math.abs(s.snowCover - 0.2) < 1e-9);
});

test('voorruit: druppels vloeien samen met behoud van volume en worden groter (gaan lopen)', () => {
  const drops = [{ x: 0.5, y: 0.5, r: 0.004, snow: false }]; const nd = { x: 0.503, y: 0.5, r: 0.004, snow: false };
  assert.equal(coalesce(drops, nd), true); assert.ok(Math.abs(drops[0].r ** 3 - 2 * 0.004 ** 3) < 1e-15); assert.ok(drops[0].r > 0.0045, 'groot genoeg om te lopen');
  assert.equal(coalesce(drops, { x: 0.9, y: 0.9, r: 0.003, snow: false }), false); assert.equal(coalesce(drops, { x: 0.5, y: 0.5, r: 0.003, snow: true }), false, 'sneeuw versmelt niet met water');
});

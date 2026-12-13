// 9.2 Railway Network Engine 3.0: berijdbare zijsporen met echte aansluiting, wissels, conflicten, koppelen.
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld } from './simHarness.mjs';
import { SidingNet, THROW_S } from '../src/railway/network.js';
import { MAIN_LAT } from '../src/world/routeCore.js';

const w = buildWorld('oostende-brussel');
const mk = () => { const n = new SidingNet(w.route); n.placeCuts(); return n; };
const runSwitch = (n, sec = THROW_S + 0.2) => { for (let t = 0; t < sec; t += 0.1) n.step(0.1); };

test('alleen zijsporen met een echte wisselaansluiting worden berijdbaar', () => {
  const n = mk(); const total = w.route.sidings.length, withSw = w.route.sidings.filter(s => s.sw && (s.sw[0] || s.sw[1])).length;
  assert.ok(n.sidings.length > 0 && n.sidings.length <= withSw && withSw < total, `${n.sidings.length}/${withSw}/${total}`);
  for (const sp of n.sidings) { const l = n.latAt(sp, sp.swS); assert.ok(Math.abs(l - sp.side * MAIN_LAT) < 0.6, `${sp.id} wisselkant ligt op het hoofdspoor (${l})`); }
});

test('inrijden in een zijspoor via afbuigende wissel, stootjuk en uitrijden', () => {
  const n = mk(); const sp = n.sidings.find(s => s.side === -1 && s.len > 300) || n.sidings[0];
  const into = Math.sign(sp.stubS - sp.swS), d = sp.side; // trein rijdt op het hoofdspoor van die kant
  // kop rijdt in de richting van het zijspoor: rijrichting d moet gelijk zijn aan into, anders achteruit (staart voorop)
  const t = { id: 'P', dir: d, len: 60, sFront: 0, player: true };
  const motion = d === into ? 1 : -1;  // 1 = vooruit, -1 = achteruit
  const lead = s => motion > 0 ? s : s - d * t.len; // positie van het voorste voertuig in de bewegingsrichting
  t.sFront = sp.swS - into * 40 + (motion > 0 ? 0 : d * t.len);
  assert.equal(n.throwSwitch(sp.sw, [t], 'P'), null); runSwitch(n); assert.equal(sp.sw.set, 'diverging');
  let entered = false, buffer = false, locked = null;
  for (let i = 0; i < 2000 && !buffer; i++) { const p = t.sFront; t.sFront += into * 1; for (const e of n.updateTrain(t, p)) { if (e.type === 'enter') entered = true; if (e.type === 'buffer') buffer = true; }
    if (entered && locked == null) locked = n.canThrow(sp.sw, [t], 'X'); }
  assert.ok(entered && t.siding === sp, 'ingereden'); assert.ok(buffer, 'stootjuk gemeld');
  assert.ok(Math.abs(lead(t.sFront) - sp.stubS) < 3, 'stootjuk bij het doodlopende eind');
  assert.ok(Math.abs(n.latFor(t, lead(t.sFront)) - sp.side * MAIN_LAT) > 3, 'voertuig ligt naast het hoofdspoor');
  // wissel mag niet om terwijl de trein op de wissel staat (spoorstroomkring)
  assert.ok(locked, 'wissel vergrendeld bij bezetting');
  let exited = false; for (let i = 0; i < 3000 && !exited; i++) { const p = t.sFront; t.sFront -= into * 1; for (const e of n.updateTrain(t, p)) if (e.type === 'exit') exited = true; }
  assert.ok(exited && !t.siding, 'uitgereden');
});

test('rechtdoor liggende wissel: trein blijft op het hoofdspoor', () => {
  const n = mk(); const sp = n.sidings[0], into = Math.sign(sp.stubS - sp.swS);
  const t = { id: 'P', dir: sp.side, len: 50, sFront: sp.swS - into * 30 };
  if (sp.side !== into) t.sFront += sp.side * t.len;
  for (let i = 0; i < 200; i++) { const p = t.sFront; t.sFront += into; assert.ok(!n.updateTrain(t, p).some(e => e.type === 'enter')); }
  assert.equal(t.siding, undefined);
});

test('wisselvergrendeling bij een naderende trein en conflictdoel voor AI', () => {
  const n = mk(); const sw = n.switches[0];
  const ai = { id: 'IC1', dir: sw.side, len: 200, sFront: sw.s - sw.side * 1200 };
  assert.match(n.canThrow(sw, [ai], 'P') || '', /nadert/);
  // zonder naderende trein mag het wel; tijdens de omloop krijgt een AI-trein een stopdoel vóór de wissel
  const far = { ...ai, sFront: sw.s - sw.side * 6000 };
  assert.equal(n.throwSwitch(sw, [far], 'P'), null); n.step(0.5); assert.equal(sw.set, 'moving');
  const near = { ...ai, sFront: sw.s - sw.side * 1500 };
  const tg = n.targetsFor(near, []); assert.equal(tg.length >= 1, true); assert.ok(tg[0].dist < 1500 && tg[0].v === 0);
  // terug rechtdoor → geen doel
  n.throwSwitch(sw, [far], 'P'); runSwitch(n); assert.equal(sw.set, 'straight'); assert.equal(n.targetsFor(near, []).length, 0);
});

test('een trein die het profiel raakt blokkeert het hoofdspoor voor AI-treinen', () => {
  const n = mk(); const sp = n.sidings[0], into = Math.sign(sp.stubS - sp.swS);
  const p = { id: 'P', dir: sp.side, len: 40, sFront: sp.swS + into * 10, siding: sp };
  if (sp.side !== into) p.sFront += sp.side * p.len - into * 50; // staart vlak bij de wissel
  assert.ok(n.fouls(p), 'deels op de wissel');
  const ai = { id: 'IC', dir: sp.side, len: 200, sFront: sp.swS - sp.side * 2000 };
  assert.ok(n.targetsFor(ai, [p]).length >= 1, 'AI stopt');
  const deep = { ...p, sFront: sp.stubS - into * 5 + (sp.side !== into ? sp.side * p.len : 0) };
  assert.equal(n.fouls(deep), false, 'diep in het zijspoor: vrij');
});

test('koppelen aan opgestelde wagens en weer ontkoppelen', () => {
  const n = mk(); assert.ok(n.cuts.length >= 1, 'opgestelde wagens'); const c = n.cuts[0], sp = c.siding;
  const t = { id: 'P', dir: c.into, len: 20, sFront: c.sNear - c.into * 1, siding: sp };
  assert.equal(n.couplable(t, 2), null, 'te snel');
  const hit = n.couplable(t, 0.3); assert.ok(hit && hit.end === 'front');
  const r = n.couple(t, ['loco'], hit); assert.equal(r.formation.length, 1 + c.formation.length); assert.equal(r.n, c.formation.length);
  assert.ok(Math.abs(r.frontShift - (c.len + 1)) < 1e-6); assert.equal(r.addLen, r.frontShift); assert.equal(n.cuts.includes(c), false);
  t.len += r.addLen; t.sFront += t.dir * r.frontShift;
  const u = n.uncouple(t, r.formation, 7 - 0 > 0 ? c.formation.length : 2, () => 19.5, 'front'); assert.ok(Math.abs(u.removeLen - c.len) < 1e-6, 'ontkoppelde lengte = lengte van de wagens'); assert.equal(u.formation.length, 1); assert.equal(u.cut.formation.length, c.formation.length);
  assert.ok(Math.abs(u.cut.sFar - c.sFar) < 1e-6, 'ontkoppelde wagens staan waar ze stonden'); assert.equal(n.uncouple({ ...t, siding: null }, r.formation, 1, () => 19.5), null, 'niet op het hoofdspoor');
  assert.ok(n.cuts.includes(u.cut));
});

test('tegen opgestelde wagens rijden wordt gedetecteerd', () => {
  const n = mk(); const c = n.cuts[0];
  const t = { id: 'P', dir: c.into, len: 20, sFront: c.sNear - c.into * 3, siding: c.siding };
  let hit = null; for (let i = 0; i < 10 && !hit; i++) { const p = t.sFront; t.sFront += t.dir; hit = n.updateTrain(t, p).find(e => e.type === 'cut'); }
  assert.ok(hit && hit.cut === c);
});

// 9.7 P1: grafiek & weer, Trains 7.0 – logica achter de shaders (headless; de beelden zelf staan in docs/tests-9.7/p1)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { FX, updateSurfaceFx, applySurfaceFx } from '../src/weather/surfaceFx.js';
import { GRIME, grimeKind, applyGrime, setGrime } from '../src/rendering/grime.js';
import { windowRects, seePaint, setSeePaint } from '../src/trains/seePaint.js';

test('wolkenschaduw: sterkst bij half bewolkt, uit bij helder-zonder-wolken, volledig bewolkt en nacht; drijft met de wind', () => {
  const w = (cloud, wind = 0.4) => ({ s: { cloud, wind } });
  updateSurfaceFx(w(0.0), 100, 0); assert.equal(FX.uCsh.value[3], 0);
  updateSurfaceFx(w(0.7), 100, 0); assert.ok(FX.uCsh.value[3] > 0.7); const x1 = FX.uCsh.value[0];
  updateSurfaceFx(w(0.7), 200, 0); assert.ok(Math.abs(FX.uCsh.value[0] - x1) > 500, 'patroon verschuift met de tijd');
  updateSurfaceFx(w(1.0), 100, 0); assert.equal(FX.uCsh.value[3], 0, 'volledig bewolkt: geen afzonderlijke schaduwvlekken');
  updateSurfaceFx(w(0.7), 100, 1); assert.equal(FX.uCsh.value[3], 0, "'s nachts geen wolkenschaduw");
  updateSurfaceFx({ s: { cloud: 0.5 }, wet: 0.8 }, 0, 0); assert.equal(FX.uWet.value, 0.8);
});

test('natte materialen: shadercode bevat natheid, plassen alleen waar gevraagd, cache-sleutel verschilt', () => {
  const a = applySurfaceFx(new THREE.MeshStandardMaterial(), { puddle: true }), b = applySurfaceFx(new THREE.MeshStandardMaterial());
  assert.deepEqual(a.userData.fx, { puddle: true, snow: true, damp: true }); assert.deepEqual(b.userData.fx, { puddle: false, snow: true, damp: true });
  assert.notEqual(a.customProgramCacheKey(), b.customProgramCacheKey());
  const sh = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <roughnessmap_fragment>\n#include <lights_fragment_end>' }; a.onBeforeCompile(sh);
  assert.match(sh.fragmentShader, /uWet \* mix/); assert.match(sh.fragmentShader, /reflectedLight\.directDiffuse \*= 1\.0 - sh/); assert.ok(sh.uniforms.uCsh === FX.uCsh);
});

test('treinvervuiling: alleen lak/onderbouw, niveau begrensd, shader gebruikt het lokale stelsel', () => {
  assert.equal(grimeKind('paint'), 1); assert.equal(grimeKind('bogie'), 2); assert.equal(grimeKind('glass'), 0);
  const g = new THREE.MeshStandardMaterial(); g.name = 'glass'; applyGrime(g); assert.equal(g.userData.grime, undefined);
  const m = new THREE.MeshStandardMaterial(); m.name = 'paint'; applyGrime(m); const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <roughnessmap_fragment>' }; m.onBeforeCompile(sh);
  assert.match(sh.vertexShader, /vGrP = position/); assert.ok(sh.uniforms.uGrime === GRIME.level);
  setGrime(3); assert.equal(GRIME.level.value, 1); setGrime(-1); assert.equal(GRIME.level.value, 0); setGrime(0.35);
});

test('doorkijk M7: raamrechthoeken uit het echte GLB-model, lak wisselt heen en terug', () => {
  const glb = fs.readFileSync('assets/trains/nmbs_m7/m7.glb'); const len = glb.readUInt32LE(12); const j = JSON.parse(glb.subarray(20, 20 + len).toString());
  const ex = j.nodes.find(n => n.name === 'nmbs_m7:m7').extras; assert.equal(ex.windows.length, 16);
  const R = windowRects(ex); assert.equal(R.length, 16); for (const r of R) { assert.ok(r.z > 0.5 && r.w > 0.3, 'halve breedte/hoogte'); assert.ok(r.y > 1 && r.y < 4); }
  const base = new THREE.MeshStandardMaterial({ vertexColors: true }); base.name = 'paint'; applyGrime(base);
  const see = seePaint(base, ex); assert.ok(see && see !== base); assert.equal(seePaint(base, ex), see, 'gecachet per model'); assert.equal(see.userData.winCut.R.length, 16);
  const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <clipping_planes_fragment>\n#include <roughnessmap_fragment>' }; see.onBeforeCompile(sh);
  assert.match(sh.fragmentShader, /#define WIN_N 16/); assert.match(sh.fragmentShader, /discard/);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), base); mesh.userData.basePaint = base; const c = { paint: [mesh], T: { glb: ex } };
  setSeePaint(c, true); assert.equal(mesh.material, see); setSeePaint(c, false); assert.equal(mesh.material, base);
  assert.equal(seePaint(base, { id: 'x', windows: [] }), null, 'geen ruiten → geen variant');
});

import { departureBlockers, DepartureWatch } from '../src/gameplay/departure.js';
import { cropFor, rowDir, CROPS } from '../src/world/crops.js';
test('Cab 7.0: vertrekblokkades in volgorde en met concrete oorzaak; wachter meldt pas na 1,5 s en niet elke frame', () => {
  const ok = { powered: true, electric: true, panto: true, mainSwitch: true, bp: 5, reverser: 1, brake: 0 };
  assert.deepEqual(departureBlockers(ok), []);
  assert.deepEqual(departureBlockers({ ...ok, doorsOpen: true, reverser: 0 }).map(b => b.k), ['doors', 'reverser']);
  assert.equal(departureBlockers({ ...ok, panto: false }).at(0).k, 'panto');
  assert.equal(departureBlockers({ ...ok, bp: 3.2 })[0].bp, '3.2');
  assert.equal(departureBlockers({ ...ok, brake: 0.42 })[0].p, 42);
  assert.equal(departureBlockers({ ...ok, power: 0.8 })[0].k, 'grade');
  const w = new DepartureWatch(), st = { ...ok, doorsOpen: true }; let n = 0;
  for (let i = 0; i < 100; i++) if (w.step(0.1, i * 0.1, 0.5, 0, st)) n++; // 10 s tractie, stilstand
  assert.equal(n, 2, 'na 1,5 s en opnieuw na 8 s');
  assert.equal(w.step(0.1, 20, 0.5, 2, st), null, 'rijdt: geen melding');
});
test('Landscape 5.0: gewas per perceel en seizoen, rijrichting loodrecht op de rijnormaal', () => {
  assert.equal(cropFor(1, 'summer'), 'maize'); assert.equal(cropFor(0, 'summer'), 'wheat'); assert.equal(cropFor(6, 'summer'), null);
  assert.equal(cropFor(3, 'autumn'), 'maizeDry'); assert.equal(cropFor(0, 'winter'), null); assert.equal(cropFor(4, 'spring'), 'wheatYoung');
  for (let v = 0; v < 32; v++) { const d = rowDir(v); assert.ok(Math.abs(d.nx * d.dx + d.nz * d.dz) < 1e-9); }
  assert.ok(CROPS.maize.h > 2 && CROPS.beet.h < 0.6);
});

import { generateTimetable, dayPattern, dayTypeOf } from '../src/traffic/timetable.js';
import { buildWorld, buildTraffic, readJSON } from './simHarness.mjs';
test('Dienstregeling: werkdag/zaterdag/zondag (patroon) – zondag minder ritten, goederen sterk verminderd, GTFS-ritten ongewijzigd', () => {
  assert.equal(dayTypeOf(1), 'weekday'); assert.equal(dayTypeOf(3), 'saturday'); assert.equal(dayTypeOf(4), 'sunday'); // 1-3 jan 2026: do, vr, za… (dag 3 = zaterdag)
  assert.equal(dayPattern({ every: 30 }, 'sunday').everyMul, 2); assert.equal(dayPattern({ every: 60, freight: true }, 'sunday').keep, 0.3);
  const w = buildWorld('brussel-koeln'), tt = readJSON('data/timetables/brussel-koeln.json'); // 10.0: hamburg-hannover heeft nu een echte GTFS-dienstregeling (één dienstdag); het patroon wordt getest op een gegenereerde route
  const n = (d) => generateTimetable(w.ctx, tt, w.catalog, { seed: 7, dayType: d }); const A = n('weekday'), S = n('saturday'), Z = n('sunday');
  const cnt = (R, f) => R.filter(f).length; const fr = r => r.freight, pa = r => !r.freight;
  assert.ok(cnt(Z, pa) < cnt(A, pa), `zondag minder reizigersritten (${cnt(Z, pa)} < ${cnt(A, pa)})`); assert.ok(cnt(S, pa) <= cnt(A, pa));
  if (cnt(A, fr)) { assert.ok(cnt(Z, fr) < cnt(S, fr) && cnt(S, fr) < cnt(A, fr), `goederen ${cnt(A, fr)}/${cnt(S, fr)}/${cnt(Z, fr)}`); }
});
test('Zondag 1 uur: geen SPAD, treinen rijden (Hamburg–Hannover)', () => {
  const w = buildWorld('hamburg-hannover'); const { tr } = buildTraffic(w, 8 * 3600, { dayType: 'sunday' }); const ev = { spad: 0, arrive: 0 };
  tr.on(ty => { if (ty in ev) ev[ty]++; }); for (let i = 0; i < 7200; i++) tr.step(0.5);
  assert.equal(ev.spad, 0); assert.ok(tr.trains.length > 0);
});
test('Ingekorte rit: bestemming wijzigt, trein eindigt aan nieuwe halte zonder SPAD', async () => {
  const { Disruptions } = await import('../src/traffic/events.js');
  const w = buildWorld('hamburg-hannover'); const { tr } = buildTraffic(w, 8 * 3600); let spad = 0; tr.on(ty => { if (ty === 'spad') spad++; });
  for (let i = 0; i < 1200; i++) tr.step(0.5);
  const D = new Disruptions(tr, { enabled: false }); D.forceStart('shortTurn');
  const e = D.active.find(x => x.kind === 'shortTurn'); assert.ok(e, 'shortTurn gestart');
  const t = tr.byId.get(e.train); assert.ok(t.run.destPlanned); assert.equal(t.run.dest, e.name); assert.equal(t.run.stops[t.run.stops.length - 1].station, e.station);
  for (let i = 0; i < 7200 && !t.inactive; i++) tr.step(0.5);
  const st = w.ctx.infra.stationById[e.station]; assert.ok(t.inactive, 'trein beëindigd'); assert.ok(Math.abs(st.s - t.sFront) < 600, 'eindigt bij de nieuwe eindhalte');
  assert.equal(spad, 0);
});

// ---- Sound 6.0 ----
import { ROOMS, roomFor, makeIRData } from '../src/audio/acoustics.js';
import { soundCatalog, SYNTH } from '../src/audio/catalog.js';
test('Sound 6.0: ruimte per positie en nagalmtijd volgens het model (hal lang, cabine kort, buiten geen)', () => {
  assert.equal(roomFor({ space: 'cab', tunnel: 1 }), 'cab'); assert.equal(roomFor({ space: 'interior' }), 'coach'); assert.equal(roomFor({ space: 'outside', tunnel: 0.8 }), 'tunnel');
  assert.equal(roomFor({ space: 'outside' }), 'open'); assert.equal(roomFor({ space: 'station', hall: true }), 'hall'); assert.equal(roomFor({ space: 'station', under: true, hall: true }), 'underpass'); assert.equal(roomFor({ space: 'station' }), 'platform');
  assert.equal(makeIRData('open'), null);
  const rate = 8000, energyTail = (d, t0) => { let e = 0; for (let i = Math.floor(t0 * rate); i < d.length; i++) e += d[i] * d[i]; return e; };
  const hall = makeIRData('hall', rate), cab = makeIRData('cab', rate);
  assert.ok(hall[0].length > cab[0].length * 8); assert.equal(hall.length, 2); assert.notDeepEqual(hall[0].slice(0, 400), hall[1].slice(0, 400));
  const e0 = energyTail(hall[0], 0), e1 = energyTail(hall[0], ROOMS.hall.rt60 / 2); assert.ok(e1 / e0 < 0.05 && e1 > 0, 'verval: ' + e1 / e0);
  assert.deepEqual(makeIRData('hall', rate)[0].slice(0, 50), hall[0].slice(0, 50)); // deterministisch
});
test('Sound 6.0: geluidsbronnen eerlijk gelabeld (opnames met licentie, rest synthetisch)', () => {
  const man = JSON.parse(fs.readFileSync('assets/audio/manifest.json', 'utf8')); const c = soundCatalog(man);
  assert.equal(c.recorded.length, man.sounds.length); for (const r of c.recorded) { assert.ok(r.license && r.author); }
  assert.equal(c.synthetic.length, SYNTH.length); assert.ok(c.synthetic.find(s => s.id === 'acoustics').label.includes('synthetisch'));
  assert.equal(c.synthetic.find(s => s.id === 'rain').replacedBy, 'rain_roof'); assert.equal(c.synthetic.find(s => s.id === 'flange').replacedBy, null);
});

// ---- Stations 5.0 ----
import { sectorLetters, exitText, signStyle, platformDetails } from '../src/stations/details50.js';
test('Stations 5.0: sectoren volgens perronlengte, uitgangsborden in de landstaal, geen bord in het trapgat', () => {
  assert.deepEqual(sectorLetters(120), ['A', 'B']); assert.deepEqual(sectorLetters(330), ['A', 'B', 'C', 'D', 'E', 'F']); assert.equal(sectorLetters(2000).length, 7);
  assert.equal(exitText('BE'), 'Uitgang · Sortie'); assert.equal(exitText('NL'), 'Uitgang'); assert.equal(exitText('XX'), 'Ausgang'); assert.equal(signStyle('NL').bg, '#ffc917');
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(k) ? () => ({ addColorStop() { } }) : () => { } , set: () => true }) }) };
  const sv = { st: { platLen: 300 }, cc: 'BE', textures: [], group: new THREE.Group(), blocks: [], block(...a) { this.blocks.push(a); } };
  const out = platformDetails(sv, { lat0: 4, lat1: 12 }, 0.76, { canopyLen: 165, stairX: -24, lift: true });
  assert.equal(out.exits, 2); assert.ok(out.sectors.length >= 4); for (const s of out.sectors) assert.ok(Math.abs(s.x + 24) >= 8);
  const xs = out.sectors.map(s => s.x); assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  for (const b of sv.blocks) assert.ok(b[2] >= 4 && b[3] <= 12, 'paal op het perron');
});

// ---- Weather 5.0 ----
import { showerFactor, fogBank, leafFactor, STORM_LEAD } from '../src/weather/weather5.js';
import { Weather } from '../src/weather/weather.js';
import { adhesionState } from '../src/physics/consist.js';
test('Weather 5.0: lokale buien wisselen af langs de route en drijven met de wind; niet bij helder weer', () => {
  const xs = []; for (let s = 0; s < 60000; s += 250) xs.push(showerFactor('heavyRain', s, 0, 0.6));
  assert.ok(Math.min(...xs) < 0.2 && Math.max(...xs) > 0.9, 'buien en opklaringen'); const wet = xs.filter(x => x > 0.5).length / xs.length; assert.ok(wet > 0.15 && wet < 0.85, 'aandeel ' + wet);
  assert.equal(showerFactor('clear', 1234, 50), 1); assert.equal(showerFactor('drizzle', 1234, 50), 1);
  const a = showerFactor('lightRain', 5000, 0, 0.5), b = showerFactor('lightRain', 5000 + 600 * (3 + 0.5 * 12), 600, 0.5); assert.ok(Math.abs(a - b) < 1e-9, 'patroon verschuift met de wind');
});
test('Weather 5.0: regen ter plaatse volgt de bui; smeltende sneeuw maakt nat; naderend onweer wordt gemeld', () => {
  let sDry = null, sWet = null; const span = (s, f) => { for (let t = 0; t <= 60; t += 5) if (!f(showerFactor('heavyRain', s, t, 0.7))) return false; return true; };
  for (let s = 0; s < 200000 && (sDry == null || sWet == null); s += 100) { if (sDry == null && span(s, f => f < 0.12)) sDry = s; if (sWet == null && span(s, f => f > 0.95)) sWet = s; }
  const w1 = new Weather({ type: 'heavyRain', dynamic: false }), w2 = new Weather({ type: 'heavyRain', dynamic: false });
  for (let i = 0; i < 120; i++) { w1.update(0.5, { s: sDry, hour: 12 }); w2.update(0.5, { s: sWet, hour: 12 }); }
  assert.ok(w1.s.rain < 0.35 && w2.s.rain > 0.85, `${w1.s.rain} ${w2.s.rain}`);
  const m = new Weather({ type: 'clear', season: 'spring', dynamic: false }); m.snowCover = 0.8; m.wet = 0; for (let i = 0; i < 600; i++) m.update(1); assert.ok(m.snowCover < 0.6 && m.wet > 0.15, 'smelt');
  const d = new Weather({ type: 'clear', season: 'summer', dynamic: true, seed: 3 }); let warned = null; d.onIncoming = (ty, sec) => { warned ??= { ty, sec }; };
  d.pickNext = () => 'thunder'; d.next = STORM_LEAD + 5; for (let i = 0; i < 20; i++) d.update(1);
  assert.ok(warned && warned.ty === 'thunder' && warned.sec > 200, JSON.stringify(warned)); assert.equal(d.type, 'clear'); const darkBefore = d.s.dark;
  for (let i = 0; i < 300; i++) d.update(1); assert.equal(d.type, 'thunder'); assert.ok(darkBefore > 0, 'lucht betrekt al vooraf');
});
test('Weather 5.0: mistbanken op koude ochtenden; bladfilm plaatselijk in de herfst, nat erger, met adhesiegevolg', () => {
  assert.equal(fogBank('clear', 'summer', 7, 1000), 0); assert.equal(fogBank('clear', 'autumn', 15, 1000), 0);
  const fb = []; for (let s = 0; s < 40000; s += 200) fb.push(fogBank('clear', 'autumn', 7, s)); assert.ok(Math.max(...fb) > 0.9 && fb.filter(x => x === 0).length > fb.length * 0.4);
  const lf = []; for (let s = 0; s < 60000; s += 50) lf.push(leafFactor('autumn', 0.6, s)); const share = lf.filter(x => x < 1).length / lf.length;
  assert.ok(share > 0.05 && share < 0.35, 'aandeel ' + share); assert.ok(Math.min(...lf) < 0.65); assert.equal(leafFactor('summer', 1, 123), 1);
  let sMin = 0, vMin = 1; for (let s = 0; s < 60000; s += 50) { const v = leafFactor('autumn', 0.6, s); if (v < vMin) { vMin = v; sMin = s; } } assert.ok(leafFactor('autumn', 0, sMin) > vMin, 'droog minder erg');
  const A = adhesionState({ wet: 0, snowCover: 0, season: 'autumn', s: {} }, leafFactor('autumn', 0, sMin)); assert.ok(A.factor < 1);
});

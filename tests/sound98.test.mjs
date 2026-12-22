// 9.8 Sound Engine 2.0: aandrijvingsprofielen, spoorgeluid op echte wissel-/sein-posities, Doppler, weer,
// audiostreaming en het licentieregister van alle opnames.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { soundProfile, motorTones, rotorHz, gtoCarrier, trackContext, trackEvents, axleOffsets, flangeSqueal, brakeSqueal, compressorTone, PassByTracker, dopplerFactor, airLowpass, weatherAmbience, room98, neededSamples, tapChanges } from '../src/audio/soundEngine2.js';
import { ROOMS, makeIRData } from '../src/audio/acoustics.js';
import { SampleBank } from '../src/audio/samples.js';
import { buildWorld } from './simHarness.mjs';

const trains = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const T = Array.isArray(trains) ? trains : (trains.trains || Object.values(trains));
const byId = Object.fromEntries(T.map(t => [t.id, t]));

test('9.8 geluidsprofiel: elk treintype krijgt een aandrijving, compressor, remmen en deuren', () => {
  const drives = new Set(['igbt', 'gto', 'dc', 'diesel_hyd', 'diesel_el', 'steam']);
  for (const t of T) { const p = soundProfile(t); assert.ok(drives.has(p.drive), t.id + ' ' + p.drive); assert.ok(['piston', 'screw', 'steam_pump'].includes(p.compressor)); assert.ok(['tread', 'disc', 'mixed'].includes(p.brakes)); }
  assert.equal(soundProfile(byId.ice1).drive, 'gto'); assert.equal(soundProfile(byId.br103).drive, 'dc'); assert.equal(soundProfile(byId.ice3).drive, 'igbt');
  assert.equal(soundProfile(byId.br01).drive, 'steam'); assert.equal(soundProfile(byId.lint).drive, 'diesel_hyd'); assert.equal(soundProfile(byId.gb_class66).drive, 'diesel_el');
  assert.equal(soundProfile(byId.br103).compressor, 'piston'); assert.equal(soundProfile(byId.mireo).compressor, 'screw');
  const counts = {}; for (const t of T) { const d = soundProfile(t).drive; counts[d] = (counts[d] || 0) + 1; } assert.ok(Object.keys(counts).length >= 5, JSON.stringify(counts));
});

test('9.8 motorgeluid: GTO-toonladder trapt, IGBT-draaiveld volgt de snelheid, diesel volgt het toerental', () => {
  const g = soundProfile(byId.ice1), i = soundProfile(byId.ice3), d = soundProfile(byId.lint), dc = soundProfile(byId.br103);
  // GTO: draaggolf springt terug bij elke patroonwissel (zaagtand) en blijft in het hoorbare 200–1500 Hz-gebied
  let jumps = 0, prev = gtoCarrier(g, 14); for (let k = 15; k < 160; k++) { const c = gtoCarrier(g, k); if (c < prev - 30) jumps++; prev = c; assert.ok(c > 100 && c < 3000, 'gto ' + k + ' ' + c); }
  assert.ok(jumps >= 4, 'toonladder-sprongen ' + jumps);
  const s6 = (p, v) => motorTones(p, v, 0.8).find(t => t.kind === 'slot6').f; assert.ok(s6(i, 120) > s6(i, 60) * 1.9 && s6(i, 60) > s6(i, 30) * 1.9);
  assert.ok(Math.abs(rotorHz(i, 100) - 100 / 3.6 / (Math.PI * i.wheelD) * i.gear * i.poles) < 1e-9);
  const fire = (tr) => motorTones(d, 40, tr).find(t => t.kind === 'firing').f; assert.ok(fire(1) > fire(0) * 2, 'diesel toerental');
  assert.ok(motorTones(dc, 80, 0.5).some(t => t.kind === 'gear')); assert.equal(tapChanges(0, 0.5), 16); assert.equal(tapChanges(0.5, 0.5), 0);
  assert.deepEqual(motorTones(soundProfile(byId.br01), 50, 1), []);
  assert.ok(compressorTone(dc, true).pulseHz > 0 && compressorTone(i, true).pulseHz === 0 && compressorTone(i, false) === null);
});

test('9.8 spoorgeluid: elke as tikt op ECHTE wissels (OSM) en geïsoleerde lassen (seinen) van Oostende–Brussel', () => {
  const w = buildWorld('oostende-brussel'); const ctx = trackContext(w.route, w.infra, { vmax: 160 });
  assert.ok(ctx.cwr, 'hoofdlijn: langgelast'); assert.ok(ctx.points.length >= 20, 'wissels ' + ctx.points.length); assert.ok(ctx.irj.length >= 20, 'lassen ' + ctx.irj.length);
  // rit van 0 tot einde met 100 km/u in stappen van 1/60 s
  const v = 100 / 3.6, dt = 1 / 60, off = axleOffsets(); const ev = []; let s = 60;
  while (s < w.route.L - 10) { const n = s + v * dt; for (const e of trackEvents(ctx, s, n, off)) ev.push({ ...e, t: (s + e.u * (n - s)) / v }); s = n; }
  const frogs = ev.filter(e => e.kind === 'frog'), inRange = ctx.points.filter(p => p > 60 - off[3] && p < s - off[0]);
  assert.equal(frogs.length, inRange.length * 4, 'vier assen per wissel'); assert.equal(ev.filter(e => e.kind === 'joint').length, 0, 'geen voegen op LGS');
  // ritme: assen 0 en 1 (zelfde draaistel) raken dezelfde wissel 2,5 m / v na elkaar
  const p0 = inRange[0], a0 = frogs.find(e => e.axle === 0 && Math.abs((e.t * v - off[0]) - p0) < 0.5), a1 = frogs.find(e => e.axle === 1 && Math.abs((e.t * v - off[1]) - p0) < 0.5);
  assert.ok(a0 && a1 && Math.abs((a1.t - a0.t) - 2.5 / v) < 0.02, 'draaistelritme');
  // tegenrichting via gespiegelde lijst (zoals game.trackEv98)
  const neg = { ...ctx, points: ctx.points.map(x => -x).sort((a, b) => a - b), irj: ctx.irj.map(x => -x).sort((a, b) => a - b) };
  assert.equal(trackEvents(neg, -p0 - 5 + off[0], -p0 + 5 + off[0], off).filter(e => e.kind === 'frog' && e.axle === 0).length, 1);
});

test('9.8 spoorgeluid: gevoegd spoor (≤ 80 km/u) geeft om de 30 m het klassieke da-dam', () => {
  const ctx = { points: [], irj: [], bridges: [], cwr: false, jointSpacing: 30 }; const ev = trackEvents(ctx, 100, 400, axleOffsets());
  assert.equal(ev.length, 40); assert.ok(ev.every(e => e.kind === 'joint'));
});

test('9.8 bogen en remmen: flenspiepen alleen in krappe bogen en minder op nat spoor; blokremmen piepen meer', () => {
  assert.equal(flangeSqueal(800, 40).g, 0); assert.equal(flangeSqueal(300, 5).g, 0); const dry = flangeSqueal(250, 40), wet = flangeSqueal(250, 40, 1); assert.ok(dry.g > 0.3 && wet.g < dry.g * 0.5);
  const tread = brakeSqueal(soundProfile(byId.br103), 10, 0.8), disc = brakeSqueal(soundProfile(byId.ice3), 10, 0.8); assert.ok(tread.g > disc.g && disc.g > 0); assert.equal(brakeSqueal(soundProfile(byId.ice3), 60, 1).g, 0);
});

test('9.8 Doppler: radiale snelheid uit de afstandsverandering; toon hoger bij naderen, lager bij wegrijden', () => {
  const pb = new PassByTracker(0.05), v = 40, dt = 1 / 60; let x = -400, before, after, nearLp = 0, minD = 1e9;
  for (let k = 0; k < 1500; k++) { x += v * dt; const d = Math.hypot(x, 8); const r = pb.update('ai', d, dt); if (d < minD) { minD = d; nearLp = r.lp; } if (x > -250 && x < -240) before = r; if (x > 240 && x < 250) after = r; }
  assert.ok(Math.abs(before.factor - 343 / 303) < 0.01, 'naderen ' + before.factor); assert.ok(Math.abs(after.factor - 343 / 383) < 0.01, 'wegrijden ' + after.factor);
  assert.ok(dopplerFactor(0) === 1 && airLowpass(50) > airLowpass(1500)); assert.ok(nearLp > 15000, 'dichtbij: weinig luchtdemping');
});

test('9.8 weer en ruimtes: wind/vlagen, onweer, sneeuwdemping; cabine/rijtuig in tunnel en dubbeldeks', () => {
  const calm = weatherAmbience({ windKmh: 5 }, 10), storm = weatherAmbience({ windKmh: 70, rain: 1, storm: true }, 10);
  assert.ok(storm.wind > calm.wind && storm.thunderPerMin > 0 && calm.thunderPerMin === 0); assert.ok(weatherAmbience({ snowCover: 1 }).snowDamp > 0);
  assert.equal(room98({ space: 'cab', tunnel: 1 }), 'cab_tunnel'); assert.equal(room98({ space: 'interior', deck: 1 }), 'coach_upper'); assert.equal(room98({ space: 'interior', deck: -1 }), 'coach_lower'); assert.equal(room98({ space: 'station', hall: true }), 'hall');
  for (const r of ['cab_tunnel', 'coach_tunnel', 'coach_upper', 'coach_lower']) { assert.ok(ROOMS[r]); const ir = makeIRData(r, 8000); assert.ok(ir && ir[0].length > 100); }
});

test('9.8 audiostreaming: alleen nodige opnames laden, ongebruikte na een tijd vrijgeven', async () => {
  const man = JSON.parse(fs.readFileSync('assets/audio/manifest.json', 'utf8')); const fetched = [];
  const oldFetch = globalThis.fetch; globalThis.fetch = async (u) => { fetched.push(String(u)); if (String(u).endsWith('manifest.json')) return { ok: true, json: async () => man }; return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const ctx = { decodeAudioData: async () => ({ duration: 2, length: 96000, numberOfChannels: 1 }) }; const S = new SampleBank();
    assert.ok(await S.load(ctx, 'assets/audio/', { stream: true })); assert.equal(S.buf.size, 0); assert.equal(fetched.length, 1);
    const need = neededSamples({ prof: soundProfile(byId.lint), space: 'cab', rain: 0.5 }); assert.ok(need.has('diesel_idle') && need.has('rain_window') && !need.has('traction_motor'));
    S.ensure(need, 0); await Promise.all([...S.pending.values()]); const loaded = [...S.buf.keys()];
    assert.ok(loaded.includes('diesel_idle') && !loaded.includes('tram_interior') && !loaded.includes('platform_ambience'), loaded.join());
    S.ensure(neededSamples({ prof: soundProfile(byId.ice3), space: 'interior' }), 200, 90); await Promise.all([...S.pending.values()]);
    assert.ok(!S.buf.has('diesel_idle') && S.buf.has('traction_motor') && S.stats.evictions >= 1);
  } finally { globalThis.fetch = oldFetch; }
});

test('9.8 licentieregister: alle opnames toegelaten, SHA-256 klopt, bron geregistreerd en in CREDITS.md', () => {
  const out = execFileSync('python3', ['tools/audio/verify_licenses.py'], { encoding: 'utf8' }); const rep = JSON.parse(out);
  assert.equal(rep.problems, 0); assert.ok(rep.sounds.length >= 18, 'opnames ' + rep.sounds.length);
  for (const id of ['rain_window', 'thunder', 'steam_release', 'tram_interior', 'tram_doors', 'ride_loco', 'arrival_platform', 'platform_ambience']) assert.ok(rep.sounds.some(s => s.id === id), id);
  const man = JSON.parse(fs.readFileSync('assets/audio/manifest.json', 'utf8')); for (const s of man.sounds) assert.ok(!/-(nc|nd)\b/i.test(s.license) && !s.shareAlike, s.id + ' ' + s.license);
});

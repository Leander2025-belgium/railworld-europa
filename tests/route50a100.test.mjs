// 10.0 Belgian Railway Experience 5.0: echte derde/vierde sporen op L50A (OSM via Overture) en gewassen die niet over het spoor groeien.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from 'three';
import { Route } from '../src/world/routeCore.js';
import { buildCrops, SEG_LEN } from '../src/world/crops.js';
import { LC } from '../src/world/landcover.js';
const rd = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));

// dekking door zijsporen met |lat| in [a, b] binnen [s0, s1], gemeten buiten de stationszones (±420 m; daar bouwt het
// station zelf zijn sporen en laat de generator zijsporen bewust weg). Geeft [gedekt km, in aanmerking komend km].
function cover(R, s0, s1, a, b) {
  let m = 0, el = 0; for (let s = s0; s < s1; s += 50) { if (R.stations.some(st => Math.abs(st.s - s) < 420)) continue; el += 50;
    if (R.sidings.some(sd => s >= sd.s0 && s <= sd.s1 && (() => { const i = sd.S.findIndex(x => x >= s); const l = Math.abs(sd.Lt[Math.max(0, i)]); return l >= a && l <= b; })())) m += 50; }
  return [m / 1000, el / 1000];
}
const share = ([m, el]) => m / el;

test('10.0 L50A: vier sporen Denderleeuw–Brussel en derde spoor Brugge–Aalter zijn echt aanwezig (OSM)', () => {
  const R = new Route(rd('data/routes/oostende-brussel.json'));
  // vóór 10.0 viel elke OSM-rand met een brug volledig weg (randen van 9–14 km) → deze sporen ontbraken
  const dB = cover(R, 99000, 111000, 6, 24), bA = cover(R, 31000, 42000, 6, 14), aG = cover(R, 53000, 60000, 6, 20), gD = cover(R, 66000, 90000, 6, 24);
  assert.ok(dB[0] >= 10 && share(dB) >= 0.9, 'Denderleeuw–Brussel: ' + dB);
  assert.ok(bA[0] >= 8 && share(bA) >= 0.9, 'Brugge–Aalter: ' + bA);
  assert.ok(aG[0] >= 4 && share(aG) >= 0.9, 'aanloop Gent: ' + aG);
  // en geen verzonnen sporen buiten de echte meersporige stukken (Gent–Denderleeuw open lijn is tweesporig volgens OSM)
  assert.ok(gD[0] < 1.5, 'Gent–Denderleeuw tweesporig: ' + gD);
});

test('10.0 zijsporengenerator: randen met brug worden niet meer volledig overgeslagen, tunnelsegmenten wel', () => {
  const src = fs.readFileSync(new URL('../tools/routegen/sidings.mjs', import.meta.url), 'utf8');
  assert.ok(!/e\.tun\?\.length \|\| e\.bri\?\.length\) continue/.test(src), 'oude uitsluiting staat er nog');
  assert.match(src, /onBT\(ptSeg\[j\]\)/);
});

test('10.0 gewassen: geen rijsegment binnen de spoorcorridor, ook niet bij schuine rijen', () => {
  // recht tracé langs +x; lateraal = +z. Elk perceel is akker; corridor = 8 m.
  const CORR = 8; const ch = { s0: 0, s1: 300, bx: 0, bz: 0, sample: (s, lat) => ({ wx: s, wz: lat, y: 0, yaw: 0 }) };
  const W = { lc: { has: () => true, at: () => LC.farmland, variant: () => 2 + 8 * 4 /* 'beet', schuine rij (45°) */ } };
  const g = new THREE.Group();
  const out = buildCrops(W, ch, g, { density: 1, season: 'summer', blocked: (x, z, s, lat) => Math.abs(lat) < CORR });
  assert.ok(out.length && out[0].count > 50, 'gewassen geplaatst');
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  let worst = 1e9;
  for (const im of out) for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.decompose(p, q, sc); const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const near = Math.abs(p.z) - SEG_LEN / 2 * Math.abs(dir.z); worst = Math.min(worst, near); }
  assert.ok(worst >= CORR - 0.05, 'dichtste rijpunt ' + worst.toFixed(2) + ' m');
});

test('10.0 WebGPU-wind: buiging uit de geometriepositie (vóór instancing), niet uit positionLocal', () => {
  const src = fs.readFileSync(new URL('../src/rendering/nodeMats.js', import.meta.url), 'utf8');
  const crop = src.slice(src.indexOf('if (u.wind && u.windCrop)'), src.indexOf('if (u.windLeafy && m.map'));
  assert.match(crop, /g = T\.positionGeometry/);
  assert.ok(!/max\(p\.y/.test(crop), 'buiging mag niet uit positionLocal.y komen (absolute hoogte na instancing)');
});

test('10.0 geluidsschermen: buiten de echte parallelle sporen, anders 7,6 m', async () => {
  const { noiseBarrierLat } = await import('../src/railway/trackMesh.js');
  const { sidingLat } = await import('../src/world/routeCore.js');
  const R = new Route(rd('data/routes/oostende-brussel.json'));
  let checked = 0;
  for (const sd of R.sidings) { if (sd.s1 - sd.s0 < 300) continue; const s = (sd.s0 + sd.s1) / 2, l = Math.abs(sidingLat(sd, s));
    assert.ok(noiseBarrierLat(R, s, sd.side) >= l + 3.4 - 1e-6, `s=${s.toFixed(0)}: scherm ${noiseBarrierLat(R, s, sd.side).toFixed(1)} m, spoor ${l.toFixed(1)} m`); checked++; }
  assert.ok(checked >= 10, 'zijsporen gecontroleerd: ' + checked);
  assert.equal(noiseBarrierLat(R, 75000, 1), 7.6); assert.equal(noiseBarrierLat(R, 75000, -1), 7.6); // tweesporige open lijn
});

test('10.0 L50A: echte haltes Maria-Aalter, Hansbeke, Landegem, Drongen (iRail CC0) op het tracé, in volgorde', () => {
  const d = rd('data/routes/oostende-brussel.json'); const R = new Route(d);
  const ids = R.stations.map(s => s.id), at = id => ids.indexOf(id);
  for (const id of ['maria-aalter', 'hansbeke', 'landegem', 'drongen']) { const st = R.stations.find(s => s.id === id); assert.ok(st, id); assert.match(st.source, /iRail/); assert.equal(st.wikidata, null, 'geen verzonnen wikidata'); }
  assert.ok(at('beernem') < at('maria-aalter') && at('maria-aalter') < at('aalter'));
  assert.ok(at('bellem') < at('hansbeke') && at('hansbeke') < at('landegem') && at('landegem') < at('drongen') && at('drongen') < at('gent-sint-pieters'));
  const s = id => R.stations.find(x => x.id === id).s; for (let i = 1; i < R.stations.length; i++) assert.ok(R.stations[i].s > R.stations[i - 1].s + 1500, 'oplopend: ' + ids[i]);
  assert.ok(Math.abs(R.L - 118462) < 5, 'tracélengte ongewijzigd: ' + R.L); assert.ok(s('drongen') > 59000 && s('drongen') < 60500);
});

test('10.0 dienstregeling: stoppatronen volgens iRail (IC niet in kleine haltes, L wel, geen fictieve ICE Oostende–Frankfurt)', async () => {
  const { buildWorld } = await import('./simHarness.mjs'); const { generateTimetable } = await import('../src/traffic/timetable.js');
  const tt = rd('data/timetables/oostende-brussel.json'); const ids = tt.lines.map(l => l.id);
  assert.ok(!ids.includes('EUR'), 'fictieve ICE verwijderd'); assert.match(tt.note, /iRail/);
  const w = buildWorld('oostende-brussel'); const runs = generateTimetable(w.ctx, tt, w.catalog, { seed: 7 });
  const stopsOf = id => runs.filter(r => r.line === id || r.lineId === id || r.line?.id === id);
  const any = runs.find(r => r.stops); assert.ok(any, 'ritten met haltes');
  const lineOf = r => r.line?.id ?? r.lineId ?? r.line;
  const byLine = id => runs.filter(r => lineOf(r) === id); assert.ok(byLine('L').length >= 20 && byLine('IC01').length >= 20, 'ritten L/IC01');
  const names = r => r.stops.map(x => x.station);
  for (const r of byLine('IC01')) { const n = names(r); for (const small of ['oostkamp', 'beernem', 'bellem', 'hansbeke', 'aalter']) assert.ok(!n.includes(small), 'IC01 stopt niet in ' + small); }
  for (const r of byLine('L')) { const n = names(r); for (const h of ['oostkamp', 'maria-aalter', 'hansbeke', 'landegem', 'drongen']) assert.ok(n.includes(h), 'L stopt in ' + h); assert.ok(!n.includes('brussel-zuid'), 'L verlaat de route bij Gent'); }
  for (const r of [...byLine('IC03'), ...byLine('ICKL')]) assert.ok(names(r).includes('aalter'), 'IC Blankenberge/Knokke stopt in Aalter');
  // treinen die de route verlaten rijden na hun laatste halte niet als spooktrein door naar de routerand
  for (const r of byLine('IC02').filter(r => r.dir > 0)) { const last = r.stops[r.stops.length - 1]; assert.equal(last.station, 'gent-sint-pieters'); assert.equal(last.dep, null, 'IC02 eindigt op dit tracé in Gent'); }
});

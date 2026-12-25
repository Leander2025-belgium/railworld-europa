// 10.0 Belgian Railway Experience 5.0: echte derde/vierde sporen op L50A (OSM via Overture) en gewassen die niet over het spoor groeien.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from 'three';
import { Route } from '../src/world/routeCore.js';
import { buildCrops, SEG_LEN } from '../src/world/crops.js';
import { LC } from '../src/world/landcover.js';
const rd = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));

// dekking (km) door zijsporen met |lat| in [a, b] binnen [s0, s1]
function cover(R, s0, s1, a, b) {
  let m = 0; for (let s = s0; s < s1; s += 50) if (R.sidings.some(sd => s >= sd.s0 && s <= sd.s1 && (() => { const i = sd.S.findIndex(x => x >= s); const l = Math.abs(sd.Lt[Math.max(0, i)]); return l >= a && l <= b; })())) m += 50;
  return m / 1000;
}

test('10.0 L50A: vier sporen Denderleeuw–Brussel en derde spoor Brugge–Aalter zijn echt aanwezig (OSM)', () => {
  const R = new Route(rd('data/routes/oostende-brussel.json'));
  // vóór 10.0 viel elke OSM-rand met een brug volledig weg (randen van 9–14 km) → deze sporen ontbraken
  assert.ok(cover(R, 99000, 111000, 6, 24) >= 10, 'Denderleeuw–Brussel: ' + cover(R, 99000, 111000, 6, 24) + ' km');
  assert.ok(cover(R, 31000, 42000, 6, 14) >= 9, 'Brugge–Aalter: ' + cover(R, 31000, 42000, 6, 14) + ' km');
  assert.ok(cover(R, 53000, 60000, 6, 20) >= 6, 'aanloop Gent: ' + cover(R, 53000, 60000, 6, 20) + ' km');
  // en geen verzonnen sporen buiten de echte meersporige stukken (Aalter–Gent open lijn is tweesporig)
  assert.ok(cover(R, 66000, 90000, 6, 24) < 1.5, 'Gent–Denderleeuw tweesporig: ' + cover(R, 66000, 90000, 6, 24) + ' km');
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

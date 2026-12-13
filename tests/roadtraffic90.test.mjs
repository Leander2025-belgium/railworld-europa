// 9.0 wegverkeer: polylijn-hulpfuncties, rechts rijden, afstand houden, keren aan het einde.
import test from 'node:test'; import assert from 'node:assert/strict';
import { polyLen, polyAt, spawnRoadTraffic, updateRoadTraffic } from '../src/world/roadTraffic.js';
import * as THREE from 'three';
test('polylijn: lengte en punt op afstand', () => {
  const P = [[0, 0], [100, 0], [100, 50]]; assert.equal(polyLen(P), 150); const cum = [0, 100, 150];
  const a = polyAt(P, cum, 50); assert.equal(a.x, 50); assert.equal(a.z, 0); const b = polyAt(P, cum, 125); assert.equal(b.x, 100); assert.equal(b.z, 25); assert.ok(Math.abs(b.h - Math.PI / 2) < 1e-9);
});
test('verkeer: rechts rijden, volgafstand, keren', () => {
  const g = new THREE.Group(), dyn = { disposables: [] }, ch = { i: 3, bx: 0, bz: 0 };
  const n = spawnRoadTraffic({}, ch, g, dyn, [{ P: [[0, 0], [2000, 0]], cls: 'primary', hts: [0, 0] }], 1); assert.ok(n >= 20, 'voertuigen: ' + n);
  const R = dyn.road, m = new THREE.Matrix4(), p = new THREE.Vector3();
  for (let k = 0; k < 600; k++) updateRoadTraffic(R, 0.1); // 60 s
  for (const c of R.V) { c.im.getMatrixAt(c.ii, m); p.setFromMatrixPosition(m);
    // rijrichting +x → rechterkant is +z (three.js: x oost, z zuid, y omhoog); rijrichting −x → −z
    if (c.wait <= 0) assert.ok(Math.sign(p.z) === c.dir, 'rechts rijden: dir ' + c.dir + ' z ' + p.z.toFixed(2)); }
  for (const dir of [1, -1]) { const cs = R.V.filter(c => c.dir === dir && c.wait <= 0).sort((a, b) => a.d - b.d); for (let i = 1; i < cs.length; i++) assert.ok(cs[i].d - cs[i - 1].d >= cs[i].half + cs[i - 1].half - 0.5, 'geen overlap'); }
  assert.ok(R.V.every(c => c.d >= 0 && c.d <= 2000), 'blijft op de weg');
});

// 10.1 F1.3: schaduwproxy's – stadsmeshes worden in de schaduwpass als één positie-only mesh per zijde getekend
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { buildShadowProxies, proxyable, SHADOW_LAYER, enableShadowLayer, uploadHookWebGPU } from '../src/rendering/shadowProxy.js';
import { Batch } from '../src/rendering/geo.js';
import { freeAfterUpload, compactNormals } from '../src/rendering/gpuOnly.js';
const mk = (mat, x, seg) => { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); g.translate(x, 0, 10); if (seg) g.userData.seg = seg; const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; };
test('proxy vervangt de schaduwdraw calls, behoudt geometrie en segmenten', () => {
  const grp = new THREE.Group(), a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial(), glass = new THREE.MeshStandardMaterial({ transparent: true });
  const m1 = mk(a, 10, [['h1', 0, 36]]), m2 = mk(b, 15, [['h2', 0, 36]]), m3 = mk(glass, 19); m3.castShadow = false; grp.add(m1, m2, m3);
  assert.equal(proxyable(m1), true); assert.equal(proxyable(m3), false);
  const P = buildShadowProxies(grp); assert.equal(P.length, 1); const p = P[0];
  assert.equal(p.geometry.attributes.position.count, 72); assert.equal(Object.keys(p.geometry.attributes).join(), 'position');
  assert.ok(p.layers.isEnabled(SHADOW_LAYER) && !p.layers.isEnabled(0), 'alleen op de schaduwlaag');
  assert.equal(m1.castShadow, false); assert.equal(m2.castShadow, false); assert.equal(p.castShadow, true);
  assert.deepEqual(p.geometry.userData.seg.map(s => s[0]).sort(), ['h1', 'h2']); assert.equal(p.geometry.userData.owned, true);
  const L = new THREE.DirectionalLight(); enableShadowLayer(L); assert.ok(L.shadow.camera.layers.isEnabled(SHADOW_LAYER));
});
test('ruimtelijke blokken: verre meshes krijgen een eigen proxy (frustum culling in de schaduwpass blijft werken)', () => {
  const grp = new THREE.Group(), a = new THREE.MeshStandardMaterial(); grp.add(mk(a, 10), mk(a, 20), mk(a, 210));
  const P = buildShadowProxies(grp, { cell: 80 }); assert.equal(P.length, 2); assert.deepEqual(P.map(p => p.geometry.attributes.position.count).sort((x, y) => x - y), [36, 72]);
  for (const p of P) assert.ok(p.geometry.boundingSphere.radius < 10);
});
test('te weinig meshes: geen proxy, schaduw blijft ongewijzigd', () => {
  const grp = new THREE.Group(), m = mk(new THREE.MeshStandardMaterial(), 0); grp.add(m);
  assert.equal(buildShadowProxies(grp).length, 0); assert.equal(m.castShadow, true);
});
test('Batch.boxSides: zijden per materiaal in de batch, zelfde driehoeken als boxByMat', () => {
  const B = new Batch(), d = new THREE.MeshStandardMaterial(), f = new THREE.MeshStandardMaterial(), grp = new THREE.Group();
  B.boxSides([d, d, d, d, f, f], 1, 2, 3, 3.2, 0.56, 0.06); const ms = B.build(grp);
  assert.equal(ms.length, 2); const tri = ms.map(m => m.geometry.attributes.position.count / 3).sort(); assert.deepEqual(tri, [4, 8]);
});
test('CPU-kopie van de proxy wordt na upload vrijgegeven (WebGL-callback en WebGPU-haak), count en type blijven', () => {
  const grp = new THREE.Group(), a = new THREE.MeshStandardMaterial(); grp.add(mk(a, 10), mk(a, 20)); const [p] = buildShadowProxies(grp); const pos = p.geometry.attributes.position;
  const seen = []; const core = { info: { createAttribute: (x) => seen.push(x.array.length) } }; uploadHookWebGPU(core); core.info.createAttribute(pos);
  assert.deepEqual(seen, [216], 'info leest de grootte vóór het vrijgeven'); assert.equal(pos.array.length, 0); assert.ok(pos.array instanceof Float32Array); assert.equal(pos.count, 72);
  const other = new THREE.BufferAttribute(new Float32Array(9), 3); core.info.createAttribute(other); assert.equal(other.array.length, 9, 'gewone attributen blijven ongemoeid');
});
test('freeAfterUpload: alle attributen + index (WebGL-callback), begrenzingsbol vooraf berekend', () => {
  const g = new THREE.BoxGeometry(2, 2, 2); freeAfterUpload(g); assert.ok(g.boundingSphere && g.userData.gpuOnly);
  for (const a of [...Object.values(g.attributes), g.index]) { const n = a.count, C = a.array.constructor; a.onUploadCallback(); assert.equal(a.array.length, 0); assert.ok(a.array instanceof C); assert.equal(a.count, n); }
});
test('compactNormals: Int8 genormaliseerd, hoekfout < 0,5°, andere attributen ongemoeid', () => {
  const g = new THREE.SphereGeometry(1, 24, 16); const ref = g.attributes.normal.array.slice(); compactNormals(g); const n = g.attributes.normal;
  assert.ok(n.array instanceof Int8Array && n.normalized && n.itemSize === 3); let worst = 0;
  for (let i = 0; i < n.count; i++) { const a = new THREE.Vector3(ref[i * 3], ref[i * 3 + 1], ref[i * 3 + 2]), b = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)).normalize(); worst = Math.max(worst, a.angleTo(b)); }
  assert.ok(worst * 180 / Math.PI < 0.5, 'hoekfout ' + (worst * 180 / Math.PI).toFixed(3) + '°'); assert.ok(g.attributes.position.array instanceof Float32Array);
});

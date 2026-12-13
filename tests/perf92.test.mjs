// 9.2: meshopt-gecomprimeerde modellen worden door de spellader correct gelezen (zelfde geometrie als het origineel)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs';
import { makeGLTFLoader } from '../src/rendering/gltf.js';
const parse = (buf) => new Promise((res, rej) => makeGLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
const stats = (g) => { let meshes = 0, verts = 0; const box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (!o.isMesh) return; meshes++; const p = o.geometry.attributes.position; verts += p.count; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); for (let i = 0; i < 3; i++) { box.min[i] = Math.min(box.min[i], b.min.getComponent(i)); box.max[i] = Math.max(box.max[i], b.max.getComponent(i)); } }); return { meshes, verts, box }; };
test('meshopt-GLB = origineel (aantal meshes, hoekpunten, afmetingen binnen 1 mm)', async () => {
  const a = stats(await parse(fs.readFileSync('assets/trains/br187/br187.glb'))), b = stats(await parse(fs.readFileSync('tests/fixtures/br187.meshopt.glb')));
  assert.equal(b.meshes, a.meshes); assert.ok(b.verts <= a.verts && b.verts > a.verts * 0.9, `${a.verts} → ${b.verts}`);
  for (let i = 0; i < 3; i++) { assert.ok(Math.abs(a.box.min[i] - b.box.min[i]) < 1e-3); assert.ok(Math.abs(a.box.max[i] - b.box.max[i]) < 1e-3); }
});

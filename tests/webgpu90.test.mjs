// 9.0: rendererkeuze en TSL-materiaalconversie (zonder GPU: alleen logica en node-grafen)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const store = new Map();
globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { plannedBackend, RENDERERS } = await import('../src/rendering/backend.js');

test('rendererkeuze: drie opties', () => { assert.deepEqual(RENDERERS, ['auto', 'webgpu', 'webgl2']); });
test('plannedBackend: WebGL2 gekozen → nooit WebGPU', () => { assert.equal(plannedBackend('webgl2').gpu, false); });
test('plannedBackend: WebGPU gekozen → WebGPU proberen', () => { assert.equal(plannedBackend('webgpu').gpu, true); });
test('plannedBackend: automatisch → WebGPU proberen, na apparaatverlies WebGL2', () => {
  store.clear(); assert.equal(plannedBackend('auto').gpu, true);
  store.set('rw.webgpuLost', '1'); const p = plannedBackend('auto'); assert.equal(p.gpu, false); assert.match(p.why, /verloor/);
  assert.equal(plannedBackend('webgpu').gpu, true, 'expliciete keuze blijft WebGPU proberen'); store.clear();
});

test('needsNode/MatConverter: gemarkeerde materialen worden node-materialen met dezelfde basiswaarden', async () => {
  const mod = await import('../src/rendering/nodeMats.js');
  const { needsNode, MatConverter } = mod;
  const plain = new THREE.MeshStandardMaterial({ color: 0x336699, roughness: 0.7 });
  assert.equal(needsNode(plain), false);
  const wind = new THREE.MeshStandardMaterial({ color: 0x228833 }); wind.userData.wind = 0.3;
  assert.equal(needsNode(wind), true);
  const conv = new MatConverter();
  const n = conv.conv(wind);
  assert.ok(n && n.isNodeMaterial, 'node-materiaal');
  assert.equal(n.color.getHex(), 0x228833); assert.ok(n.positionNode, 'windverplaatsing in de vertexgraaf');
  const again = conv.conv(wind); assert.equal(again, n, 'cache');
});

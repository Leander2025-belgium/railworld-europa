// 10.1-fix: gecachte scanmaterialen moeten na het herladen van de fototexturen (nieuw spel, nieuwe renderer) naar de nieuwe
// texturen wijzen. Vroeger bleven ze naar die van het vorige spel wijzen (CPU-data al vrijgegeven) en bleven de nieuwe
// ongebruikt in het geheugen (+60 MB per herstart in de 4-uurs WebGL2-soak).
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { scanState, scannedMaterial, rebindTriplanar } from '../src/rendering/scanned.js';
const set = () => ({ diff: new THREE.Texture(), nor: new THREE.Texture(), arm: new THREE.Texture(), res: '1k', dim: 2 });
test('scanmaterialen volgen de herladen texturen (geen verwijzing naar het vorige spel)', () => {
  const a = set(); scanState.sets.set('brick', a); const m = scannedMaterial('brick', { tint: 0xffffff }); assert.equal(m.userData.tri.triDiff.value, a.diff);
  const b = set(); scanState.sets.set('brick', b); const v = m.version; rebindTriplanar();
  assert.equal(m.userData.tri.triDiff.value, b.diff); assert.equal(m.userData.tri.triNor.value, b.nor); assert.equal(m.userData.tri.triArm.value, b.arm); assert.ok(m.version > v, 'materiaal opnieuw opgebouwd');
  scanState.sets.delete('brick'); rebindTriplanar(); assert.equal(m.userData.tri.triDiff.value, b.diff, 'zonder nieuwe set blijft de oude staan');
});

test('WebGPU-dispose loopt door als één attribuut nooit een GPU-buffer kreeg (geen afgebroken opruiming)', async () => {
  const { hardenDisposeWebGPU } = await import('../src/rendering/gpuOnly.js');
  const deleted = []; const core = { _attributes: { delete(a) { if (a.bad) throw new TypeError("Cannot read properties of undefined (reading 'destroy')"); deleted.push(a.id); return {}; } } };
  hardenDisposeWebGPU(core); hardenDisposeWebGPU(core); // tweemaal: niet dubbel omwikkelen
  for (const a of [{ id: 1 }, { id: 2, bad: true }, { id: 3 }]) core._attributes.delete(a);
  assert.deepEqual(deleted, [1, 3]); assert.equal(core._disposeErrors, 1);
});

test('MatConverter.release haalt de dispose-luisteraars van gedeelde (gecachte) materialen weg', async () => {
  const { MatConverter } = await import('../src/rendering/nodeMats.js');
  const shared = new THREE.MeshStandardMaterial(); const before = shared._listeners?.dispose?.length || 0;
  const c = new MatConverter({}); c.cache.set(shared, shared); // geen echte omzetting nodig: we testen de registratie
  const fn = () => {}; shared.addEventListener('dispose', fn); c.listen.push([new WeakRef(shared), fn]);
  assert.equal(shared._listeners.dispose.length, before + 1); c.release();
  assert.equal(shared._listeners.dispose?.length || 0, before); assert.equal(c.listen.length, 0); assert.equal(c.cache.has(shared), false);
});

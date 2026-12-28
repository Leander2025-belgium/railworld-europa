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

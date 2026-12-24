import { test } from 'node:test'; import assert from 'node:assert/strict';
import { lightVolumeIntensity, lightVolumeGeometry, lightVolumeMaterial, setLightVolumes, LV } from '../src/rendering/lightVolume.js';
import { needsNode } from '../src/rendering/nodeMats.js';

test('lichtkegels: alleen bij nacht, sterker met mist/regen/sneeuw, begrensd', () => {
  assert.equal(lightVolumeIntensity(0, 1, 1, 1), 0, 'overdag niets');
  const clear = lightVolumeIntensity(1, 0, 0, 0), fog = lightVolumeIntensity(1, 0.45, 0, 0), rain = lightVolumeIntensity(1, 0.45, 1, 0);
  assert.ok(clear > 0 && clear < 0.1, 'helder: nauwelijks'); assert.ok(fog > 5 * clear, 'mist: duidelijk'); assert.ok(rain > fog); assert.ok(lightVolumeIntensity(1, 1, 1, 1) <= 0.9);
  assert.ok(lightVolumeIntensity(0.4, 0.5, 0, 0) < lightVolumeIntensity(1, 0.5, 0, 0), 'schemering zwakker');
});
test('lichtkegels: geometrie onder de armatuur, materiaal additief, WebGPU-omzetting gemarkeerd', () => {
  const g = lightVolumeGeometry(); g.computeBoundingBox(); const b = g.boundingBox;
  assert.ok(b.min.y > -0.01 && b.max.y < 6.0 && b.max.y > 5.8, 'van grond tot lamp'); assert.ok(Math.abs((b.min.x + b.max.x) / 2 - 1.15) < 0.01, 'onder de armatuur');
  const m = lightVolumeMaterial(); assert.equal(m.depthWrite, false); assert.equal(m.transparent, true); assert.ok(needsNode(m), 'WebGPU zet om naar TSL');
  setLightVolumes(0); assert.equal(m.visible, false, 'onzichtbaar = geen draw call'); setLightVolumes(0.5); assert.equal(m.visible, true); assert.equal(LV.i.value, 0.5);
});

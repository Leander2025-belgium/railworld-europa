// RC2+ Graphics: cascaded shadow maps alleen in WebGPU-profielen Ultra en hoger, uitschakelbaar, en de addon is meegeleverd.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { PROFILES } from '../src/core/settings.js';
import { csmOn } from '../src/rendering/taa.js';
test('csm: alleen Ultra, Cinematic, Foto en Extreem; Hoog en lager zonder CSM (tekenaanroepbudget t.o.v. 9.8)', () => {
  for (const k of ['ultra', 'cinematic', 'photo', 'extreme']) assert.equal(PROFILES[k]?.csm, true, k);
  for (const k of ['high', 'medium', 'low']) assert.ok(!PROFILES[k]?.csm, k);
});
test('csm: csmOn volgt profiel, schaduwen en de instelling Uit', () => {
  assert.equal(csmOn(PROFILES.ultra, {}), true);
  assert.equal(csmOn(PROFILES.ultra, { csm: 'off' }), false);
  assert.equal(csmOn({ ...PROFILES.ultra, shadows: 0 }, {}), false);
  assert.equal(csmOn(PROFILES.high, {}), false);
});
test('csm: three.js-addon meegeleverd en door de WebGPU-renderer gebruikt; WebGL2 ongemoeid', () => {
  for (const f of ['vendor/three/addons/csm/CSMShadowNode.js', 'vendor/three/addons/csm/CSMFrustum.js']) assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
  const gpu = fs.readFileSync(new URL('../src/rendering/rendererGPU.js', import.meta.url), 'utf8');
  assert.match(gpu, /CSMShadowNode/); assert.match(gpu, /csmOn\(/);
  const gl = fs.readFileSync(new URL('../src/rendering/renderer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(gl, /CSMShadowNode/);
});

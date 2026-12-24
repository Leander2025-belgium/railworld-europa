// 10.0 Next Generation – rendering: parameters van de schermruimte-effecten (natte reflecties, bewegingsonscherpte), profielen, adaptieve terugval
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { postParams, postAfter, MB_LEVELS, MB_MAX, POST100_GLSL, SSR_STEPS, MB_SAMPLES } from '../src/rendering/post100.js';
import { PROFILES, adaptOverrides } from '../src/core/settings.js';

const rig = (g = { motionBlur: true, ssr: true }) => { const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000); camera.position.set(0, 2, 0); camera.updateMatrixWorld(); return { camera, g, frameDt: 1 / 60, wetF: 0.8 }; };

test('bewegingsonscherpte: eerste frame en camerasprong geven geen vervaging, normale beweging wel', () => {
  const r = rig(), s = { motionBlur: 'normal' }; let P = postParams(r, s); assert.equal(P.mbNow, 0, 'eerste frame'); postAfter(P);
  r.camera.position.z -= 300 / 3.6 / 60; P = postParams(r, s, P); assert.equal(P.mbNow, MB_LEVELS.normal, '300 km/h is geen sprong'); assert.ok(!P.prevVP.equals(P.curVP), 'vorige matrix verschilt'); postAfter(P);
  r.camera.position.x += 500; P = postParams(r, s, P); assert.equal(P.mbNow, 0, 'teleport 500 m'); postAfter(P);
  r.paused = true; r.camera.position.z -= 1; P = postParams(r, s, P); assert.equal(P.mbNow, 0, 'pauze');
});
test('bewegingsonscherpte: instelling uit/subtiel/normaal, en uit wanneer het profiel het niet toelaat', () => {
  for (const [k, v] of Object.entries(MB_LEVELS)) { const r = rig(); let P = postParams(r, { motionBlur: k }); postAfter(P); r.camera.position.z -= 1; P = postParams(r, { motionBlur: k }, P); assert.equal(P.mbNow, v, k); }
  const r = rig({ motionBlur: false }); let P = postParams(r, { motionBlur: 'normal' }); postAfter(P); r.camera.position.z -= 1; P = postParams(r, { motionBlur: 'normal' }, P); assert.equal(P.mbNow, 0);
});
// schermverschuiving (NDC) van een wereldpunt tussen de huidige en de 'vorige' (1/60 s geleden) projectie = effectieve vervaging
const blurOf = (P, w = new THREE.Vector3(3, 1.5, -40)) => { const a = w.clone().applyMatrix4(P.curVP), b = w.clone().applyMatrix4(P.prevVP); return Math.hypot(a.x - b.x, a.y - b.y) * P.shutter; };
test('sluitertijd: effectieve vervaging hangt niet af van de framerate (1/60 s)', () => {
  const res = [30, 60, 120].map(fps => { const r = rig(), s = { motionBlur: 'normal' }; r.camera.position.z = 160 / 3.6 / fps; r.camera.updateMatrixWorld(); r.simAcc = 1 / fps; let P = postParams(r, s); postAfter(P);
    r.simAcc = 1 / fps; r.camera.position.z = 0; r.camera.updateMatrixWorld(); P = postParams(r, s, P); return blurOf(P); });
  assert.ok(res[0] > 0); for (const v of res) assert.ok(Math.abs(v - res[1]) / res[1] < 0.02, res.join(' / '));
});
test('natte reflecties: volgen weer.wet en de instelling', () => {
  const r = rig(); assert.equal(postParams(r, {}).wet, 0.8); assert.equal(postParams(r, { wetReflections: false }).wet, 0); r.wetF = 3; assert.equal(postParams(r, {}).wet, 1);
});
test('profielen: SSR vanaf Hoog, niet op batterij/laag/mobiel; adaptieve trap 1 schakelt SSR uit, trap 3 ook bewegingsonscherpte', () => {
  for (const k of ['high', 'ultra', 'cinematic', 'extreme', 'm4quality']) assert.equal(PROFILES[k].ssr, true, k);
  for (const k of ['battery', 'verylow', 'low', 'mobile', 'mobileSaver', 'm4battery']) { assert.ok(!PROFILES[k].ssr, k); assert.ok(!PROFILES[k].motionBlur, k); }
  assert.equal(adaptOverrides(PROFILES.ultra, 1).ssr, false); assert.equal(adaptOverrides(PROFILES.ultra, 1).motionBlur, true); assert.equal(adaptOverrides(PROFILES.ultra, 3).motionBlur, false);
});
test('shader: begrensde lussen en maximale vervaging zitten in de GLSL-code', () => {
  const fs = POST100_GLSL.fragmentShader; assert.match(fs, new RegExp(`i < ${SSR_STEPS}`)); assert.match(fs, new RegExp(`i < ${MB_SAMPLES}`)); assert.match(fs, new RegExp(MB_MAX.toFixed(3).replace('.', '\\.')));
});
test('post100: testhaak mbTestShift geeft vaste sluitertijd (niet overschreven door dt)', () => {
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const r = { camera: cam, g: { motionBlur: true }, frameDt: 0.1, wetF: 0, mbTestShift: new THREE.Vector3(0, 0, -0.74) }, out = {};
  postParams(r, { motionBlur: 'normal' }, out); postParams(r, { motionBlur: 'normal' }, out);
  assert.equal(out.shutter, 1); assert.equal(out.mbNow, 1);
});
test('10.0 bewegingsonscherpte bij overgeslagen frames (bezette GPU-wachtrij): simulatietijd telt op, geen valse sprong', () => {
  const one = (simDt) => { const r = rig(), s = { motionBlur: 'normal' }; r.camera.position.z = 160 / 3.6 * simDt; r.camera.updateMatrixWorld(); r.simAcc = 1 / 60; let P = postParams(r, s); postAfter(P);
    for (let k = 0; k < Math.round(simDt / 0.1); k++) r.simAcc += 0.1; // game-frames van 0,1 s die de renderer oversloeg
    r.camera.position.z = 0; r.camera.updateMatrixWorld(); P = postParams(r, s, P); return { P, b: blurOf(P), r }; };
  const ref = (() => { const r = rig(), s = { motionBlur: 'normal' }; r.camera.position.z = 160 / 3.6 / 60; r.camera.updateMatrixWorld(); r.simAcc = 1 / 60; let P = postParams(r, s); postAfter(P); r.simAcc = 1 / 60; r.camera.position.z = 0; r.camera.updateMatrixWorld(); P = postParams(r, s, P); return blurOf(P); })();
  for (const d of [0.2, 2]) { const { P, b, r } = one(d); assert.equal(P.mbNow, MB_LEVELS.normal, d + ' s: rijden over meerdere frames is geen teleport'); assert.ok(Math.abs(b - ref) / ref < 0.02, b + ' vs ' + ref); assert.equal(r.simAcc, 0, 'teller wordt na het renderen gewist');
    postAfter(P); r.simAcc = 1 / 60; r.camera.position.z -= 500; r.camera.updateMatrixWorld(); const Q = postParams(r, { motionBlur: 'normal' }, P); assert.equal(Q.mbNow, 0, 'echte sprong blijft een sprong'); }
});

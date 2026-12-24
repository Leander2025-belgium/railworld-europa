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

test('10.0 boom-LOD per chunk: impostors op afstand, hysterese, alleen bij wisseling', async () => {
  const { treeLodSwitch } = await import('../src/world/vegetation.js');
  const near = [{ visible: true }, { visible: true }], far = [{ visible: false }], tl = { near, far, isFar: false };
  assert.equal(treeLodSwitch(tl, 300), false); assert.equal(near[0].visible, true);
  assert.equal(treeLodSwitch(tl, 750), true); assert.ok(tl.isFar && !near[0].visible && !near[1].visible && far[0].visible);
  assert.equal(treeLodSwitch(tl, 650), false, 'binnen hysterese blijft impostor'); assert.equal(treeLodSwitch(tl, 600), true); assert.ok(!tl.isFar && near[0].visible && !far[0].visible);
  assert.equal(treeLodSwitch({ near, far: [], isFar: false }, 5000), false, 'zonder impostors niets wisselen');
});

test('10.0 boxByMat: vlakken per materiaal gegroepeerd (bord = 2 draw calls), zelfde driehoeken', async () => {
  const THREE = await import('three'); const { boxByMat } = await import('../src/rendering/geo.js');
  const d = new THREE.MeshBasicMaterial(), f = new THREE.MeshBasicMaterial(); const m = boxByMat(0.06, 0.7, 0.7, [d, d, d, d, f, f]);
  assert.equal(m.material.length, 2); assert.equal(m.geometry.groups.length, 2); assert.equal(m.geometry.index.count, 36);
  assert.deepEqual(m.geometry.groups.map(g => [g.start, g.count, g.materialIndex]), [[0, 24, 0], [24, 12, 1]]);
  const one = boxByMat(1, 1, 1, Array(6).fill(d)); assert.equal(one.material, d); assert.equal(one.geometry.groups.length, 0);
});

test('10.0 wegverkeer: zichtbaarheid op afstand, alleen bij wisseling', async () => {
  const { roadTrafficVisible } = await import('../src/world/roadTraffic.js');
  const R = { meshes: [{ visible: true }, { visible: true }] };
  assert.equal(roadTrafficVisible(R, 400), true); assert.equal(R.meshes[0].visible, true);
  assert.equal(roadTrafficVisible(R, 1600), false); assert.ok(!R.meshes[0].visible && !R.meshes[1].visible);
  assert.equal(roadTrafficVisible(R, 1000), true); assert.ok(R.meshes[1].visible);
});

test('10.0 rooktest: wereld-, stations- en weergavemodules laden zonder syntax-/importfouten', async () => {
  for (const f of ['../src/world/world.js', '../src/stations/stations.js', '../src/stations/details50.js', '../src/world/roadTraffic.js', '../src/world/vegetation.js', '../src/world/osmFeatures.js', '../src/rendering/lightVolume.js', '../src/gameplay/game.js']) {
    await assert.doesNotReject(import(f), f);
  }
});

test('10.0 regenrimpels: uniforms volgen het weer, shader bevat rimpelcode in plassen', async () => {
  const THREE = await import('three'); const { applySurfaceFx, updateSurfaceFx, FX } = await import('../src/weather/surfaceFx.js');
  updateSurfaceFx({ s: { rain: 0.8, cloud: 0.9, wind: 0.5 }, wet: 0.7 }, 100, 0); assert.equal(FX.uRain.value, 0.8); assert.ok(FX.uFxT.value >= 0 && FX.uFxT.value < 1000);
  updateSurfaceFx({ s: { rain: 0 }, wet: 0 }, 100, 0); assert.equal(FX.uRain.value, 0);
  const m = applySurfaceFx(new THREE.MeshStandardMaterial(), { puddle: true }); const sh = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>' };
  m.onBeforeCompile(sh); assert.ok(sh.fragmentShader.includes('fxRipple(fxP, uFxT)') && sh.uniforms.uRain === FX.uRain);
  assert.ok(sh.fragmentShader.indexOf('fxPm = pm') < sh.fragmentShader.indexOf('fxRipple(fxP, uFxT)'), 'masker vóór de normaalstap');
  const m2 = applySurfaceFx(new THREE.MeshStandardMaterial(), { puddle: false }); const sh2 = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>' };
  m2.onBeforeCompile(sh2); assert.ok(!sh2.fragmentShader.includes('fxRipple(fxP, uFxT)'), 'zonder plassen geen rimpels');
});

test('10.0 Seamless World Engine: voorbereiden pas kort voor het einde van het deel (met vertraging, over middernacht)', async () => {
  const { seamlessDue, SEAMLESS_LEAD } = await import('../src/gameplay/seamless.js');
  assert.equal(seamlessDue(36000, 30000), false); assert.equal(seamlessDue(36000, 36000 - SEAMLESS_LEAD + 1), true);
  assert.equal(seamlessDue(36000, 35000, 600), false, 'vertraging schuift het moment op'); assert.equal(seamlessDue(36000, 36100), true, 'al aangekomen');
  assert.equal(seamlessDue(100, 86300), true, 'over middernacht'); assert.equal(seamlessDue(null, 1), false);
});

test('10.0 opspattend water: alleen op nat spoor en bij snelheid; nevel blijft achter en naast de trein', async () => {
  const { sprayLevel, Precip } = await import('../src/weather/weather.js');
  assert.equal(sprayLevel(0.1, 40), 0, 'droog'); assert.equal(sprayLevel(0.9, 3), 0, 'stilstand'); assert.equal(sprayLevel(0.9, 45), 1); assert.ok(sprayLevel(0.5, 20) > 0 && sprayLevel(0.5, 20) < 1);
  const THREE = await import('three'); const sc = new THREE.Scene(), P = new Precip(sc, 2000), w = { s: { rain: 0, snow: 0, wind: 0 } };
  const pts = new Float32Array(15); for (let i = 0; i < 5; i++) { pts[3 * i] = -25 * i; pts[3 * i + 1] = 2; } // trein rijdt in +x
  P.update(0.016, { position: new THREE.Vector3(0, 3, 10) }, w, null, 1, { spray: { pts, v: 44, wet: 0.9 } });
  const n = P.spray.geometry.instanceCount; assert.ok(n > 50, 'nevel zichtbaar: ' + n); assert.ok(P.spray.visible);
  let ok = true; for (let i = 0; i < n; i++) { const x = P.prpos[3 * i], y = P.prpos[3 * i + 1], z = P.prpos[3 * i + 2]; if (y < -0.5 || y > 2 || Math.abs(z) < 1.2 || Math.abs(z) > 4 || x > 12) ok = false; }
  assert.ok(ok, 'laag bij het spoor, naast de trein, niet ver vóór de kop');
  P.update(0.016, { position: new THREE.Vector3(0, 3, 10) }, w, null, 1, { spray: { pts, v: 44, wet: 0.1 } }); assert.equal(P.spray.geometry.instanceCount, 0); assert.equal(P.spray.visible, false);
});

test('10.0 wegverkeer: voertuigen volgen het terrein op hun eigen positie (geen zweven in dips tussen OSM-hoekpunten)', async () => {
  const THREE = await import('three'); const { spawnRoadTraffic } = await import('../src/world/roadTraffic.js');
  const gh = (x) => -Math.max(0, 1 - Math.abs(x - 100) / 30) * 1.2; // dip van 1,2 m rond x = 100 tussen twee hoekpunten (0 en 200)
  const P = [[0, 0], [200, 0]], g = new THREE.Group(), dyn = { disposables: [] };
  const n = spawnRoadTraffic({}, { i: 3, bx: 0, bz: 0 }, g, dyn, [{ P, cls: 'primary', hts: P.map(([x, z]) => gh(x, z)), gh }], 3); assert.ok(n > 0);
  const R = dyn.road, M = new THREE.Matrix4(), v = new THREE.Vector3(); let worst = 0;
  for (const c of R.V) { c.im.getMatrixAt(c.ii, M); v.setFromMatrixPosition(M); worst = Math.max(worst, Math.abs(v.y - 0.07 - gh(v.x, v.z))); }
  assert.ok(worst < 0.15, 'max. afwijking t.o.v. het terrein ' + worst.toFixed(2) + ' m');
});

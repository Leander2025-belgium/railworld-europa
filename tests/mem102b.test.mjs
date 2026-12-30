// 10.2 Memory Engine 4.0: geheugeninventaris, GPU-schatting voor het adaptieve budget (ook zonder performance.memory),
// fotoscansets op aanvraag en kortere stationsafstanden in het 4 GB-profiel.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three'; import fs from 'node:fs';
import { memScan, sysOf } from '../src/core/memScan.js';
import { sceneGpuMB, MEM_PROFILES, memProfile, MEM_STATE } from '../src/core/memory.js';
import { MemoryGuard } from '../src/core/perf98.js';
import { scanState, scannedMaterial, placeholder, bindSet, scanLazyInfo } from '../src/rendering/scanned.js';

const box = (n = 1) => new THREE.BoxGeometry(n, n, n);
test('memScan: unieke geometrie telt één keer, per subsysteem, duplicaten op inhoud', () => {
  const sc = new THREE.Scene(); const g = box(); const a = new THREE.Group(); a.name = 'chunk_1'; const b = new THREE.Group(); b.name = 'train:ICE';
  a.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial()), new THREE.Mesh(g, new THREE.MeshBasicMaterial())); // gedeeld
  b.add(new THREE.Mesh(box(), new THREE.MeshBasicMaterial())); // zelfde inhoud, ander object → duplicaat (maar < 4 kB: niet gemeld)
  sc.add(a, b); const r = memScan(sc);
  assert.equal(r.meshes, 3); assert.equal(r.geometries, 2); assert.deepEqual(r.bySys.map(x => x.sys).sort(), ['treinen', 'wereld']);
  assert.equal(sysOf('crowdLo'), 'personen'); assert.equal(sysOf('osm'), 'stad/gebouwen');
});
test('sceneGpuMB: geometrie + texturen (ook triplanaire uniforms) in MB, gedeelde bronnen één keer', () => {
  const sc = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 262144), 3)); // 3 MB
  const tex = new THREE.DataTexture(new Uint8Array(512 * 512 * 4), 512, 512); tex.generateMipmaps = false; // 1 MB
  const m1 = new THREE.MeshBasicMaterial({ map: tex }), m2 = new THREE.MeshBasicMaterial({ map: tex }); m2.userData.tri = { triDiff: { value: tex }, triNor: { value: null }, triArm: { value: null } };
  sc.add(new THREE.Mesh(g, m1), new THREE.Mesh(g, m2)); const r = sceneGpuMB(sc); assert.equal(r.geoMB, 3); assert.equal(r.texMB, 1); assert.equal(r.totalMB, 4);
});
test('MemoryGuard grijpt in op de GPU-schatting, ook zonder heapwaarde (Safari/iOS)', () => {
  const acts = []; const G = new MemoryGuard({ budget: { heapMB: 700, gpuMB: 450, textures: 600, geometries: 6000 }, every: 1, cooldown: 0, onPressure: (s, o) => acts.push([s, o.join()]) });
  G.update(1, () => ({ heapMB: null, textures: 10, geometries: 10, gpuMB: 300 })); assert.equal(acts.length, 0);
  G.update(1, () => ({ heapMB: null, textures: 10, geometries: 10, gpuMB: 520 })); assert.deepEqual(acts[0], ['evict', 'gpu']);
});
test('4 GB-profiel: stations dichterbij laden/opruimen, onder druk nog korter (met ondergrens)', () => {
  assert.ok(MEM_PROFILES['4'].stWake < MEM_PROFILES['8'].stWake && MEM_PROFILES['4'].stSleep < MEM_PROFILES['8'].stSleep);
  for (const id in MEM_PROFILES) { const P = MEM_PROFILES[id]; assert.ok(P.stWake < P.stSleep, id + ': hysterese'); assert.ok(P.gpuMB > 0); }
  const p0 = MEM_STATE.pressure; MEM_STATE.pressure = 2; const P = memProfile(); MEM_STATE.pressure = p0; assert.ok(P.stWake >= 1200 && P.stSleep >= 1800 && P.stWake < P.stSleep);
});
test('fotoscanset op aanvraag: materiaal start met neutrale texturen en krijgt de echte zonder heropbouw', () => {
  const set = { lazy: true, n: 'cobble', F: {}, base: 'http://x/', res: '1k', dim: 1, diff: placeholder('diff'), nor: placeholder('nor'), arm: placeholder('arm'), loadP: Promise.resolve() }; // loadP: geen echte download in Node
  scanState.sets.set('cobble', set); const m = scannedMaterial('cobble'); assert.ok(m.userData.tri.triDiff.value.userData.placeholder);
  const node = { value: m.userData.tri.triDiff.value }; m.userData.tri._tn = { triDiff: [node], triNor: [], triArm: [] }; // WebGPU-texture-node
  const real = { diff: new THREE.Texture(), nor: new THREE.Texture(), arm: new THREE.Texture() }; Object.assign(set, real, { lazy: false });
  const v = m.version; bindSet('cobble');
  assert.equal(m.userData.tri.triDiff.value, real.diff); assert.equal(m.userData.tri.triArm.value, real.arm); assert.equal(node.value, real.diff, 'WebGPU-node ingewisseld');
  assert.equal(m.version, v, 'geen materiaalheropbouw (geen nieuwe shader/pijplijn)'); assert.ok(m.uniformsNeedUpdate);
  assert.ok(scanLazyInfo().loaded >= 1); scanState.sets.delete('cobble');
});
test('het spel wacht vóór het eerste beeld op de fotoscansets van de startwereld; borden op afstand slapen', () => {
  const g = fs.readFileSync(new URL('../src/gameplay/game.js', import.meta.url), 'utf8');
  assert.ok(g.indexOf('scanPending()') > 0 && g.indexOf('scanPending()') < g.indexOf("mark('worldAround')"), 'wachten vóór worldAround');
  assert.match(g, /sleepDisplays\?\.\(true\)/); assert.match(g, /d > 900/); assert.match(g, /d < 700/);
  const st = fs.readFileSync(new URL('../src/stations/stations.js', import.meta.url), 'utf8'); assert.match(st, /if \(this\._dispSleep && d\.mat\) continue/);
  const o = fs.readFileSync(new URL('../src/world/osmFeatures.js', import.meta.url), 'utf8'); assert.match(o, /acc\.clear\(\)/);
});

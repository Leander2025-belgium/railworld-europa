// 10.2 Instant Loading 2.0: warme start (renderer van de vorige rit hergebruiken, oude wereld gefaseerd vrijgeven).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { warmKey, canWarm, releaseForWarm, finishWarm } from '../src/rendering/warmStart.js';

const spy = (o) => { o._d = 0; o.addEventListener('dispose', () => o._d++); return o; };
test('canWarm: alleen bij dezelfde backend/MSAA, levende context en zonder uitschakeling', () => {
  const k = warmKey({ renderer: 'webgpu' }, { msaa: true }, false); assert.equal(k, 'webgpu|1'); assert.equal(warmKey({ renderer: 'webgpu' }, { msaa: true }, true), 'safe|1');
  const prev = { _warmKey: k, r: { renderer: { isWebGPURenderer: true } } };
  assert.ok(canWarm(prev, k, {})); assert.ok(!canWarm(prev, 'webgl2|1', {}), 'andere renderer'); assert.ok(!canWarm(prev, 'webgpu|0', {}), 'MSAA gewijzigd');
  assert.ok(!canWarm(prev, k, { warmStart: false }), 'uit te schakelen'); assert.ok(!canWarm({ ...prev, _lost: true }, k, {}), 'context verloren');
  assert.ok(!canWarm({ _warmKey: k, r: { renderer: { isWebGLRenderer: true, getContext: () => ({ isContextLost: () => true }) } } }, k, {}));
  assert.ok(!canWarm(null, k, {}));
});
test('releaseForWarm: geometrie/texturen meteen vrij, materialen en gpuOnly-bronnen pas na de start; gedeelde blijven', () => {
  const sc = new THREE.Scene(); const tex = spy(new THREE.DataTexture(new Uint8Array(4), 1, 1)), gpuTex = spy(new THREE.DataTexture(new Uint8Array(4), 1, 1)); gpuTex.userData.gpuOnly = true;
  const shared = spy(new THREE.MeshStandardMaterial()), own = spy(new THREE.MeshStandardMaterial({ map: tex })), other = spy(new THREE.MeshBasicMaterial({ map: gpuTex }));
  const g1 = spy(new THREE.BoxGeometry()), g2 = spy(new THREE.BoxGeometry()); g2.userData.gpuOnly = true;
  sc.add(new THREE.Mesh(g1, own), new THREE.Mesh(g2, other), new THREE.Mesh(g1, shared));
  const later = releaseForWarm(sc);
  assert.equal(g1._d, 1); assert.equal(tex._d, 1); assert.equal(g2._d, 0, 'gpuOnly: CPU-kopie weg, nog niet vrij'); assert.equal(gpuTex._d, 0);
  for (const m of [shared, own, other]) assert.equal(m._d, 0, 'materialen houden de shaders vast tot na de start');
  const next = new THREE.Scene(); next.add(new THREE.Mesh(new THREE.BoxGeometry(), shared));
  const n = finishWarm(later, next); assert.equal(n, 4); assert.equal(shared._d, 0, 'door de nieuwe rit gebruikt'); assert.equal(own._d, 1); assert.equal(other._d, 1); assert.equal(g2._d, 1); assert.equal(gpuTex._d, 1);
  assert.equal(finishWarm(later, next), 0, 'idempotent');
});
test('main.js: warme start ingebouwd, fallback = volledige vrijgave; laadmeting kent koud/gecacht/warm', () => {
  const m = fs.readFileSync('src/main.js', 'utf8'); assert.match(m, /canWarm\(prev, wKey, settings\)/); assert.match(m, /releaseForWarm\(prev\.scene\)/); assert.match(m, /finishWarm\(warmLater, g\.scene\)/);
  assert.match(m, /if \(!warmR\) try \{ prev\.dispose\(\); prev\.r\?\.renderer\?\.dispose/);
  assert.match(fs.readFileSync('tests/e2e/load102.cjs', 'utf8'), /once\('warm', _p\)/); assert.match(fs.readFileSync('tools/bench/load102report.mjs', 'utf8'), /'cold', 'cached', 'warm'/);
});

// 10.1 Stability Engine 7.0: regressietests voor de WebGPU-tunnelstart (omgevingskaart blijft één vaste textuur).
import test from 'node:test'; import assert from 'node:assert/strict';
import { RendererGPU } from '../src/rendering/rendererGPU.js';
function stub() {
  const calls = []; let n = 0;
  const pmrem = { fromScene(scene, sigma, near, far, opt = {}) { calls.push(opt); return opt.renderTarget || { id: ++n, texture: { id: 'tex' + n }, dispose() { this.disposed = true; } }; } };
  const r = { pmrem, envScene: {}, scene: { environment: null, environmentIntensity: 1 }, skyU: { cloudCover: { value: 0 } }, nightF: 0, dayF: 1, envTime: -1e9, envIntensity: () => 0.8 };
  return { r, calls };
}
test('webgpu omgevingskaart: elke update schrijft in hetzelfde render target, de textuur van scene.environment wisselt niet', () => {
  const { r, calls } = stub(); const up = RendererGPU.prototype.updateEnv;
  up.call(r, true); const tex = r.scene.environment, rt = r.envRT; assert.ok(tex);
  for (let i = 0; i < 5; i++) { r.nightF = i % 2; up.call(r, true); }
  assert.equal(r.scene.environment, tex, 'zelfde textuur'); assert.equal(r.envRT, rt, 'zelfde target'); assert.ok(!rt.disposed, 'niet vrijgegeven');
  assert.equal(calls[0].renderTarget, undefined); for (const c of calls.slice(1)) assert.equal(c.renderTarget, rt);
  assert.equal(r.scene.environmentIntensity, 0.8);
});
test('webgpu omgevingskaart: zonder force en zonder lichtwijziging binnen 8 s geen nieuwe opname', () => {
  const { r, calls } = stub(); const up = RendererGPU.prototype.updateEnv; up.call(r, true); up.call(r, false); assert.equal(calls.length, 1);
  r.nightF = 1; up.call(r, false); assert.equal(calls.length, 2);
});
import { EyeAdapt } from '../src/rendering/eyeAdapt.js';
test('oogaanpassing: eerste meting van een rit geldt meteen (start in een tunnel), daarna traag', () => {
  const e = new EyeAdapt(); e.setLum(0.12); assert.ok(e.k > 1.5, 'donkere start: direct hogere belichting, k=' + e.k); const k0 = e.k;
  e.setLum(0.9); assert.equal(e.k, k0, 'tweede meting: geen sprong'); assert.ok(e.target < k0);
  e.lum0 = null; e.setLum(0.9); assert.equal(e.k, e.target, 'na reset (nieuwe rit) weer direct'); assert.ok(e.k < k0);
});
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
test('versie: één bron (package.json) – spel, desktop, platformserver, website, handleidingen en README zijn gelijk', () => {
  const out = execFileSync(process.execPath, ['tools/version-sync.mjs', '--check'], { encoding: 'utf8' }); assert.match(out, /alles gelijk/);
  const V = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  assert.ok(fs.readFileSync('index.html', 'utf8').includes(`content="${V}"`)); assert.ok(fs.readFileSync('INSTALL.md', 'utf8').startsWith(`# RailWorld Europe ${V}`));
  for (const f of ['INSTALL.md', 'INSTALL-macOS.md']) assert.ok(!/RAILWORLD-EUROPE-(9\.|10\.0)/.test(fs.readFileSync(f, 'utf8')), f + ' noemt geen oude versie als download');
});
test('versie: hub meldt de API-versie apart van de spelversie', async () => {
  const { createHub, APP_VERSION } = await import('../server/hub/hub.mjs'); assert.equal(APP_VERSION, JSON.parse(fs.readFileSync('package.json', 'utf8')).version);
});

test('10.1 benchmark: soort rendering wordt herkend en het rapport scheidt echte hardware van software/virtueel', async () => {
  const B = await import('../src/core/benchmark.js'); const R = await import('../tools/bench/report101.mjs');
  assert.equal(B.classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'), 'software');
  assert.equal(B.classifyGpu('llvmpipe (LLVM 17.0.6, 256 bits)'), 'software');
  assert.equal(B.classifyGpu('Microsoft Basic Render Driver'), 'software');
  assert.equal(B.classifyGpu('SVGA3D; build: RELEASE'), 'virtual');
  assert.equal(B.classifyGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)'), 'hardware');
  assert.equal(B.classifyGpu('apple metal-3 Apple M4 Pro'), 'hardware');
  assert.equal(B.classifyGpu('?'), 'unknown'); assert.equal(B.classifyGpu(''), 'unknown');
  const mk = (gpu, fps) => ({ gpu, screen: { w: 1280, h: 720, dpr: 1 }, results: [{ profile: 'm4balanced', renderer: 'webgl2', gpu, stats: { frames: 100, avgFps: fps, low1Fps: fps / 2, p95: 20 }, cpuMs: { p50: 5 } }] });
  const rows = R.summarize([{ file: 'a', rep: mk('google swiftshader', 1) }, { file: 'b', rep: mk('ANGLE (AMD, Radeon RX 6600)', 90) }]);
  assert.deepEqual(rows.map(r => r.hw), ['hardware', 'software']);
  const md = R.toMarkdown(rows, '10.1.0'); assert.match(md, /## echte GPU/); assert.match(md, /## softwarerendering/);
  assert.doesNotMatch(R.toMarkdown(R.summarize([{ file: 'a', rep: mk('google swiftshader', 1) }])), /## echte GPU/);
  assert.match(R.toMarkdown(R.summarize([{ file: 'a', rep: mk('google swiftshader', 1) }])), /geen metingen op echte hardware/);
});

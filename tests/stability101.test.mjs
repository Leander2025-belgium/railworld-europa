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

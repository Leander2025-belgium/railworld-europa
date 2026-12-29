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
test('oogaanpassing WebGPU: zonder eerdere meting wordt al bij het eerste beeld gemeten (geen wachttijd bij lage beeldsnelheid)', async () => {
  // eindvalidatie 10.1: onder softwarerendering kwamen de eerste WebGPU-beelden pas na 8–15 s aan een meting (≥3 beelden à max. 0,2 s + 0,5 s drempel);
  // tot dan bleef k = 1 en was een start in een tunnel bij nacht bijna zwart. WebGL2 en WebGPU moeten de eerste meting meteen doen.
  const reads = []; const rd = { readRenderTargetPixelsAsync: (rt, x, y, w, h) => { reads.push([w, h]); return Promise.resolve(new Uint8Array(w * h * 4).fill(30)); } };
  const e = new EyeAdapt(); e.meterGPU(rd, { width: 800, height: 450 }, 1.15, null); assert.equal(reads.length, 1, 'eerste beeld: meteen een meting');
  await new Promise((r) => setTimeout(r, 0)); assert.ok(e.lum0 != null && e.k > 1.5, 'donkere tunnel: belichting meteen omhoog, k=' + e.k);
  e.meterGPU(rd, { width: 800, height: 450 }, 1.15, null); assert.equal(reads.length, 1, 'daarna weer om de 0,5 s (niet elk beeld)');
  const gl = { canvas: { width: 800, height: 450 }, FRAMEBUFFER: 0, RGBA: 0, UNSIGNED_BYTE: 0, bindFramebuffer() {}, readPixels(x, y, w, h, f, t, buf) { gl.n = (gl.n || 0) + 1; buf.fill(30); } };
  const e2 = new EyeAdapt(); e2.meter({ getContext: () => gl }); assert.equal(gl.n, 1, 'WebGL2: ook meteen bij het eerste beeld'); assert.ok(e2.k > 1.5);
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

// 10.1 F1.3: automatische kwaliteitsaanpassing op basis van frametijd
import { autoQuality, newAQState } from '../src/core/autoQuality.js';
function simAQ(frames, dtOf, { level = 0, res = 1, cap = 60, adaptive = true } = {}) {
  const D = newAQState(), R = { s: res }, io = { res: () => R.s, setRes: (f) => { f = Math.max(0.5, Math.min(1, f)); if (Math.abs(f - R.s) >= 0.02) R.s = f; }, level, dynRes: true, adaptive };
  const log = []; let t = 0; for (let i = 0; i < frames; i++) { const dt = dtOf(t); t += dt; io.level = autoQuality(D, dt, cap, io); log.push([t, R.s, io.level]); }
  return { res: R.s, level: io.level, log };
}
test('autoQuality: aanhoudend trage frames → eerst resolutie omlaag, daarna pas een kwaliteitstrap', () => {
  const r = simAQ(30 * 20, () => 1 / 30); // 20 s aan 30 fps tegen een doel van 60
  const firstLevel = r.log.find(x => x[2] > 0); const resAtFirstLevel = firstLevel?.[1];
  assert.ok(firstLevel, 'kwaliteitstrap verlaagd'); assert.ok(resAtFirstLevel <= 0.61, 'pas op minimale resolutie (' + resAtFirstLevel + ')');
  assert.ok(r.log.find(x => x[1] < 1)[0] < firstLevel[0], 'resolutie zakt vóór de kwaliteitstrap'); assert.ok(r.level <= 3);
});
test('autoQuality: snelle frames herstellen resolutie en (na lange rust) kwaliteit; korte pieken veranderen niets', () => {
  const up = simAQ(120 * 40, () => 1 / 120, { level: 2, res: 0.5 }); assert.equal(up.res, 1); assert.ok(up.level < 2, 'kwaliteit terug omhoog na rust');
  const firstUp = up.log.find(x => x[2] < 2); const resFull = up.log.find(x => x[1] >= 0.99); assert.ok(resFull[0] <= firstUp[0], 'eerst volle resolutie, dan kwaliteit');
  const spike = simAQ(60 * 10, (t) => (Math.floor(t * 10) % 50 === 0 ? 1 / 20 : 1 / 60)); assert.equal(spike.level, 0); assert.equal(spike.res, 1);
  const off = simAQ(30 * 20, () => 1 / 30, { adaptive: false }); assert.equal(off.level, 0, 'adaptief uit: alleen resolutie');
});

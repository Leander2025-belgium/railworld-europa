// 9.8 Performance 4.0 – automatisch beginprofiel en geheugenbeheer (headless; geen echte hardwaremeting)
import test from 'node:test';
import assert from 'node:assert/strict';
import { gpuClass, autoProfile, memoryBudget, MemoryGuard, deviceInfo } from '../src/core/perf98.js';
import { PROFILES } from '../src/core/settings.js';

test('GPU-klasse uit de echte rendererstrings', () => {
  const c = { 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)': 'software', 'llvmpipe (LLVM 15.0.7, 256 bits)': 'software', 'Apple M2': 'apple', 'Apple GPU': 'apple',
    'Adreno (TM) 740': 'mobile', 'Mali-G78': 'mobile', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)': 'discrete', 'AMD Radeon RX 6700 XT': 'discrete',
    'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)': 'integrated', 'Intel Iris Xe Graphics': 'integrated', 'AMD Radeon(TM) Graphics': 'integrated', '': 'unknown' };
  for (const [g, k] of Object.entries(c)) assert.equal(gpuClass(g), k, g);
});
test('beginprofiel: bestaat altijd en past bij het toestel', () => {
  const P = (i) => autoProfile(i).profile;
  assert.equal(P({ gpu: 'SwiftShader' }), 'verylow');
  assert.equal(P({ gpu: 'NVIDIA GeForce RTX 4070', memoryGB: 8, cores: 16 }), 'ultra'); assert.equal(P({ gpu: 'NVIDIA GeForce RTX 4070', memoryGB: 4, cores: 4 }), 'high');
  assert.equal(P({ gpu: 'Intel(R) UHD Graphics 620', memoryGB: 8, cores: 8 }), 'medium'); assert.equal(P({ gpu: 'Intel(R) UHD Graphics 620', memoryGB: 4, cores: 4 }), 'low');
  assert.equal(P({ gpu: 'Intel Iris Xe', memoryGB: 16, cores: 8, w: 3840, h: 2160, dpr: 1 }), 'low', '4K op geïntegreerde GPU: stap terug');
  assert.equal(P({ gpu: 'Apple GPU', mobile: false }), 'm4balanced'); assert.equal(P({ gpu: 'Apple GPU', mobile: true }), 'mobile', 'iPhone (Safari meldt geen geheugen)');
  assert.equal(P({ gpu: 'Adreno (TM) 740', mobile: true, memoryGB: 8 }), 'mobileQuality'); assert.equal(P({ gpu: 'Mali-G52', mobile: true, memoryGB: 2 }), 'mobileSaver');
  assert.equal(P({ gpu: 'Apple GPU', mobile: true, tablet: true }), 'tablet'); assert.equal(P({ gpu: 'NVIDIA GeForce RTX 4070', saveData: true }), 'battery');
  for (const g of ['SwiftShader', 'Apple M3 Max', 'Mali', 'RTX', 'Intel', '', 'x']) for (const mobile of [false, true]) for (const memoryGB of [null, 2, 4, 8, 16]) assert.ok(PROFILES[P({ gpu: g, mobile, memoryGB })], g);
  const info = deviceInfo(); assert.equal(typeof info.mobile, 'boolean', 'werkt ook zonder DOM');
});
test('geheugenbewaking: eerst opnames vrijgeven, dan kwaliteit omlaag; afkoeltijd; niets onder het budget', () => {
  const B = memoryBudget({ memoryGB: 4, mobile: true }, 4096 * 1048576); assert.equal(B.heapMB, 1024); assert.equal(B.textures, 600);
  assert.equal(memoryBudget({}, null).heapMB, 2048);
  const acts = []; const G = new MemoryGuard({ budget: { heapMB: 500, textures: 100, geometries: 1000 }, every: 5, cooldown: 30, onPressure: (s, o) => acts.push(s + ':' + o.join('+')) });
  let m = { heapMB: 300, textures: 50, geometries: 100 }; for (let i = 0; i < 20; i++) G.update(1, () => m); assert.deepEqual(acts, []); assert.equal(G.stats.checks, 4);
  m = { heapMB: 700, textures: 50, geometries: 100 }; for (let i = 0; i < 10; i++) G.update(1, () => m); assert.deepEqual(acts, ['evict:heap']);
  for (let i = 0; i < 20; i++) G.update(1, () => m); assert.equal(acts.length, 1, 'afkoeltijd 30 s');
  for (let i = 0; i < 15; i++) G.update(1, () => m); assert.deepEqual(acts, ['evict:heap', 'adapt:heap']);
  m = { heapMB: null, textures: 200, geometries: 100 }; for (let i = 0; i < 40; i++) G.update(1, () => m); assert.equal(acts[2], 'adapt:textures', 'zonder heap-meting (Safari/Firefox): alleen GPU-objecten');
});

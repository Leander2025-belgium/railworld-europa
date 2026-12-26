// 10.0 RC2 Graphics Engine 6.0: TAA-parameters (rendereronafhankelijk)
import test from 'node:test'; import assert from 'node:assert/strict';
import { halton, TAA_OFFSETS, TAA_N, taaOn } from '../src/rendering/taa.js';
import { PROFILES } from '../src/core/settings.js';
test('Halton(2,3)-jitter: 16 verschillende sub-pixelverschuivingen binnen ±0,5 px, gemiddelde ≈ 0', () => {
  assert.equal(TAA_OFFSETS.length, TAA_N); assert.equal(halton(1, 2), 0.5); assert.equal(halton(2, 3), 2 / 3); assert.equal(halton(4, 2), 0.125);
  for (const [x, y] of TAA_OFFSETS) assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
  assert.equal(new Set(TAA_OFFSETS.map(o => o.join())).size, TAA_N);
  const mx = TAA_OFFSETS.reduce((s, o) => s + o[0], 0) / TAA_N; assert.ok(Math.abs(mx) < 0.05);
});
test('TAA alleen in hoge profielen en uit te schakelen door de speler', () => {
  for (const p of ['high', 'ultra', 'cinematic']) assert.ok(taaOn(PROFILES[p], {}), p);
  for (const p of ['battery', 'verylow', 'low', 'medium']) assert.ok(!taaOn(PROFILES[p], {}), p);
  assert.ok(!taaOn(PROFILES.ultra, { taa: 'off' }));
});

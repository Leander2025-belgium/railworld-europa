import test from 'node:test'; import assert from 'node:assert/strict';
import { corridorMask } from '../src/world/osmFeatures.js';
// rechte route langs +x; corridor 6,9 m, station tussen s=400..600 met 20 m halve breedte aan beide kanten
const W = { route: { L: 2000, frame(s, F) { F.x = s; F.z = 0; F.tx = 1; F.tz = 0; } },
  terrain: { corridorHalf: (s) => (s > 400 && s < 600 ? 20 : 6.9) } };
test('corridormasker: stationssporen grind, open land niet', () => {
  const C = 8, x0 = 0, z0 = -200, nx = 125, nz = 50; const M = corridorMask(W, { s0: 0, s1: 1000 }, x0, z0, nx, nz, C);
  const at = (x, z) => M[Math.floor((z - z0) / C) * nx + Math.floor((x - x0) / C)];
  assert.equal(at(100, 0), 1); assert.equal(at(500, 14), 1); assert.equal(at(500, -14), 1);
  assert.equal(at(100, 14), 0); assert.equal(at(500, 40), 0); assert.equal(at(100, -60), 0);
});
import { dilateRgb } from '../src/world/osmFeatures.js';
test('dilateRgb: lege randcellen krijgen buurkleur, alfa blijft 0', () => {
  const nx = 4, nz = 1, d = new Uint8Array(16); d.filled = new Uint8Array([1, 0, 0, 0]); d.set([80, 120, 40, 40], 0);
  dilateRgb(d, nx, nz, 2); assert.deepEqual([...d.slice(4, 8)], [80, 120, 40, 0]); assert.deepEqual([...d.slice(8, 12)], [80, 120, 40, 0]); assert.deepEqual([...d.slice(12, 16)], [0, 0, 0, 0]);
});

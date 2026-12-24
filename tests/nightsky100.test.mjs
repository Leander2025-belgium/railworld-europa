// 10.0 nachthemel: ephemeris (maanfasen 2026 volgens gepubliceerde tijden), uitlijning met de spelzon, sterrenrotatie
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { nightSky, moonLight, daysJ2000, skyRows, moonEq, sunEq, NIGHT_GLSL } from '../src/rendering/nightSky.js';
import { sunDirection } from '../src/weather/weather.js';
test('dagen sinds J2000', () => { assert.equal(daysJ2000(2000, 1, 12), 0); assert.equal(daysJ2000(2001, 1, 12), 366); assert.equal(daysJ2000(1999, 365, 12), -1); });
test('maanfasen 2026: volle maan 3 jan en 1 mei, nieuwe maan 18 jan (verlichte fractie)', () => {
  const at = (doy, ut) => nightSky(doy, (ut + 1.6) * 3600, 51, 2026).illum;
  assert.ok(at(3, 10) > 0.98, 'volle maan 3 jan: ' + at(3, 10)); assert.ok(at(18, 20) < 0.02, 'nieuwe maan 18 jan: ' + at(18, 20)); assert.ok(at(121, 17.4) > 0.98, 'volle maan 1 mei');
  const q = at(26, 4.8); assert.ok(q > 0.4 && q < 0.6, 'eerste kwartier 26 jan: ' + q);
});
test('uitgelijnd met de spelzon (zelfde richting binnen ~2°) en rotatie orthonormaal', () => {
  for (const [doy, t] of [[172, 12 * 3600], [80, 9 * 3600], [355, 15 * 3600]]) { const ns = nightSky(doy, t, 53), s = sunDirection(doy, t, 53); const c = ns.sun[0] * s.x + ns.sun[1] * s.y + ns.sun[2] * s.z; assert.ok(c > Math.cos(2.5 * Math.PI / 180), doy + ': ' + Math.acos(c) * 180 / Math.PI); }
  const R = skyRows(1.234, 51 * Math.PI / 180); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const d = R[i][0] * R[j][0] + R[i][1] * R[j][1] + R[i][2] * R[j][2]; assert.ok(Math.abs(d - (i === j ? 1 : 0)) < 1e-9); }
});
test('hemelpool staat op de breedtegraad boven het noorden en draait niet; sterren draaien 15°/uur', () => {
  const a = nightSky(100, 22 * 3600, 51), b = nightSky(100, 23 * 3600, 51); const pole = a.rows[2]; // lokaal = rij 2 (P)
  assert.ok(Math.abs(Math.asin(pole[1]) * 180 / Math.PI - 51) < 1e-6 && pole[2] < 0, 'pool boven het noorden');
  let dl = b.lst - a.lst; dl = ((dl % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); assert.ok(Math.abs(dl * 180 / Math.PI - 15.04) < 0.2, 'sterrentijd ' + dl * 180 / Math.PI);
});
test('maanlicht: 0 bij nieuwe maan of onder de horizon, sterk bij volle maan hoog aan de hemel', () => {
  assert.ok(moonLight({ illum: 1, moon: [0, 0.7, 0.7] }) > 0.99); assert.equal(moonLight({ illum: 1, moon: [0, -0.3, 0.95] }), 0); assert.ok(moonLight({ illum: 0.01, moon: [0, 0.7, 0.7] }) < 0.001);
  assert.match(NIGHT_GLSL, /vec3 nightSkyCol\(vec3 d, float time, float night, float T\)/);
});

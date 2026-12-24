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
// 10.0 schaduwen (src/rendering/shadows.js)
import { shadowCenter, lightBasis } from '../src/rendering/shadows.js';
const P = { x: 0.4, y: 0.7, z: -0.3 }, B = lightBasis(P), dt = (a, b) => a[0] * b.x + a[1] * b.y + a[2] * b.z;
test('schaduwvak: middelpunt op hele texels in lichtruimte, stabiel bij kleine camerabewegingen', () => {
  const a = shadowCenter({ x: 100.0, y: 5, z: 50 }, { x: 1, y: 0, z: 0 }, P, 120, 2048), t = a.texel;
  for (const ax of [B.x, B.y]) { const q = dt(ax, a) / t; assert.ok(Math.abs(q - Math.round(q)) < 1e-6, 'op texelraster'); }
  let same = 0; for (let i = 1; i <= 20; i++) { const b = shadowCenter({ x: 100 + i * t * 0.02, y: 5, z: 50 }, { x: 1, y: 0, z: 0 }, P, 120, 2048); if (Math.abs(dt(B.x, b) - dt(B.x, a)) < 1e-9 && Math.abs(dt(B.y, b) - dt(B.y, a)) < 1e-9) same++; }
  assert.ok(same >= 15, 'subtexelbeweging verschuift het raster niet: ' + same);
});
test('schaduwvak schuift naar voren in de kijkrichting (horizontaal), niet bij recht omlaag kijken', () => {
  const c = shadowCenter({ x: 0, y: 3, z: 0 }, { x: 0, y: -0.2, z: -0.98 }, P, 120, 1e9); assert.ok(c.z < -55 && c.z > -65 && Math.abs(c.x) < 1, JSON.stringify(c));
  const d = shadowCenter({ x: 0, y: 3, z: 0 }, { x: 0, y: -1, z: 0 }, P, 120, 1e9); assert.ok(Math.hypot(d.x, d.z) < 1e-6);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const r = [B.x, B.y, B.z]; const v = r[i][0] * r[j][0] + r[i][1] * r[j][1] + r[i][2] * r[j][2]; assert.ok(Math.abs(v - (i === j ? 1 : 0)) < 1e-9); }
});
// 10.0 variabele mist (atmosphere.js)
import { fogVariation } from '../src/rendering/atmosphere.js';
test('mist: grondmist bij windstille vochtige zonsopgang, niet midden op een droge winderige dag; mistbanken bij mist', () => {
  const dawn = fogVariation(0, 0.04, 1, 0.9), noon = fogVariation(0, 0.8, 1, 0.9), windy = fogVariation(0, 0.04, 12, 0.9), fog = fogVariation(1, 0.5, 3, 0.9);
  assert.ok(dawn.ground > 0.003 && dawn.bank > 0.3, JSON.stringify(dawn)); assert.equal(noon.ground, 0); assert.equal(noon.bank, 0);
  assert.equal(windy.ground, 0); assert.ok(fog.ground >= 0.012 && fog.bank > 0.85, JSON.stringify(fog));
  const dry = fogVariation(0, 0.04, 1, 0.4); assert.equal(dry.ground, 0);
});

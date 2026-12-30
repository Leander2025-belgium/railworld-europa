// 10.2 Mobile HD / Ultra Mobile: 60 FPS of stabiele 30, scherpe cabine bij dynamische resolutie, snelle keuzes op mobiel.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { effectiveCap, newCapState, resFloorFor, FPSCAP } from '../src/core/fpsCap.js';
import * as S from '../src/core/settings.js';

test('Ultra Mobile: blijft op 60 als het toestel het volhoudt', () => {
  const st = newCapState(); let cap = 60; for (let i = 0; i < 60 * 30; i++) cap = effectiveCap(st, 1 / 60, 60, true); assert.equal(cap, 60); assert.equal(st.switches, 0);
});
test('Ultra Mobile: valt na enkele seconden onder 50 bps terug op stabiele 30, probeert later opnieuw', () => {
  const st = newCapState(); let cap = 60, t = 0; while (cap === 60 && t < 30) { cap = effectiveCap(st, 1 / 42, 60, true); t += 1 / 42; }
  assert.equal(cap, 30); assert.ok(t > FPSCAP.downSec && t < FPSCAP.downSec + 4, 'na ~' + FPSCAP.downSec + ' s');
  // op 30 tot de proef
  let T = 0; while (cap === 30 && T < FPSCAP.probeSec + 5) { cap = effectiveCap(st, 1 / 30, 60, true); T += 1 / 30; } assert.equal(cap, 60); assert.ok(T >= FPSCAP.probeSec);
  // proef mislukt (nog steeds traag) → snel terug naar 30
  let P = 0; while (cap === 60 && P < 30) { cap = effectiveCap(st, 1 / 42, 60, true); P += 1 / 42; } assert.equal(cap, 30); assert.ok(P < FPSCAP.probeHead + 2, 'proef kort: ' + P.toFixed(1) + ' s');
});
test('zonder fps30Fallback of met een andere limiet verandert er niets', () => {
  const st = newCapState(); for (let i = 0; i < 600; i++) assert.equal(effectiveCap(st, 1 / 20, 60, false), 60);
  for (let i = 0; i < 600; i++) assert.equal(effectiveCap(st, 1 / 20, 30, true), 30);
});
test('cabine op mobiele profielen: resolutie niet onder 90 %; elders de profielgrens', () => {
  assert.equal(resFloorFor('mobileHD', 'cab', 0.8), 0.9); assert.equal(resFloorFor('mobileHD', 'chase', 0.8), 0.8);
  assert.equal(resFloorFor('mobile', 'cab', 0), 0.9); assert.equal(resFloorFor('high', 'cab', 0), 0);
});
test('profiel Ultra Mobile: MSAA, 2 renderpixels/CSS-pixel, 60 FPS met terugval, vertaald in alle talen', () => {
  const P = S.PROFILES.mobileUltra; assert.ok(P.msaa && P.pixelRatio === 2 && P.fpsCap === 60 && P.fps30Fallback && P.dynRes && P.resFloor >= 0.7);
  assert.ok(!P.bloom && !P.ssr && !P.taa && !P.motionBlur, 'geen dure nabewerking op telefoons'); assert.equal(S.mainProfileOf('mobileUltra'), 'mobile');
  for (const l of ['nl', 'en', 'fr', 'de', 'da']) assert.ok(JSON.parse(fs.readFileSync(`data/i18n/${l}.json`, 'utf8'))['prof.mobileUltra'], l);
});
test('snelle keuzes op mobiel: beeldkwaliteit en energiebesparing in "Bediening aanpassen"; hoofdlus gebruikt de 60/30-logica', () => {
  const m = fs.readFileSync('src/ui/mobile.js', 'utf8'); assert.match(m, /id="mobProf"/); assert.match(m, /id="mobEco"/); assert.match(m, /'mobileUltra'/);
  const main = fs.readFileSync('src/main.js', 'utf8'); assert.match(main, /effectiveCap\(/); assert.match(main, /resFloorFor\(settings\.profile, g\.camMode/);
});

// 10.1 Train Experience 7.0 – regressietest voor de interieur-/stroomafnemersgaten die de functiematrix vond
// (docs/trains-101-matrix.md). Aanwezigheid volgt de echte treinen; de plaats in het rijtuig is schematisch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../tools/trains/matrix101.mjs';
const M = Object.fromEntries((await build()).map((r) => [r.id, r]));
test('Train Experience 7.0: elke prioriteitstrein heeft 1e en 2e klas, toiletten en stoelnummers zonder dubbels', () => {
  for (const [id, r] of Object.entries(M)) { assert.ok(!r.missing, id + ' ontbreekt');
    assert.ok(r.interior.first, id + ': geen 1e klas'); assert.ok(r.interior.second, id + ': geen 2e klas');
    assert.ok(r.interior.toilet, id + ': geen toilet'); assert.ok(r.interior.seatNumbers, id + ': stoelnummers onvolledig'); assert.equal(r.interior.duplicateSeatNumbers, 0, id + ': dubbele stoelnummers'); }
});
test('Train Experience 7.0: TGV Duplex heeft dubbeldeks zitplaatsen in alle reizigersrijtuigen (was 4 per 2e-klasrijtuig)', () => {
  const r = M.tgv_duplex; assert.ok(r.interior.seats >= 250, 'zitplaatsen ' + r.interior.seats);
  for (const c of r.carsDetail.filter((c) => c.interior && c.interior !== 'bistro')) assert.ok(c.seats >= 20, c.code + ': ' + c.seats);
});
test('Train Experience 7.0: ICE 3/ICE 3neo hebben stroomafnemers op de transformatorrijtuigen; ICE 4-cabine heeft zijpanelen', () => {
  assert.equal(M.ice3.anim.pantographs, 2); assert.equal(M.ice408.anim.pantographs, 2);
  assert.ok(M.ice4.cabin.screens.includes('ETCS') && M.ice4.cabin.screens.includes('GSM-R'));
});

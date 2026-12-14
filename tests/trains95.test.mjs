// 9.5 §4: Eurostar e320 en NS VIRM hebben een eigen geometrie (geen ICE 3- of KISS-rijtuigen meer).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const CAT = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const MAN = JSON.parse(fs.readFileSync('assets/trains/manifest.json', 'utf8')).models;
for (const [id, banned, codes] of [['eurostar', /^ice3/, ['e320e', 'e320m', 'e320b']], ['ns_virm', /^kiss/, ['virme', 'virmm']]]) {
  test(`${id}: eigen rijtuigcodes, modellen en maten`, () => {
    const t = CAT.trains.find(x => x.id === id); assert.ok(t);
    assert.ok(!t.formation.some(c => banned.test(c)), 'formatie gebruikt geen gedeelde rijtuigcodes meer');
    for (const c of codes) { assert.ok(CAT.carLengths[c] > 20, c + ' lengte'); const m = MAN.find(x => x.key === `${id}:${c}`); assert.ok(m, 'model ' + c); assert.ok(fs.existsSync('assets/trains/' + m.file));
      assert.ok(!MAN.some(x => x.key !== m.key && x.sha256 === m.sha256 && !x.key.startsWith(id + ':')), c + ': geen kopie van een ander treinmodel'); }
    const sum = t.formation.reduce((s, c) => s + CAT.carLengths[c], 0); assert.ok(Math.abs(sum - t.lengthM) < 0.5, `lengte ${sum} ≈ ${t.lengthM}`);
  });
}
test('Eurostar e320: 16 rijtuigen ≈ 390 m (Class 374); VIRM-6 ≈ 162 m', () => {
  const e = CAT.trains.find(x => x.id === 'eurostar'), v = CAT.trains.find(x => x.id === 'ns_virm');
  assert.equal(e.formation.length, 16); assert.ok(Math.abs(e.lengthM - 389.5) < 1); assert.equal(v.formation.length, 6); assert.ok(Math.abs(v.lengthM - 162.2) < 1);
});
test('Eurostar-kop is geometrisch anders dan de ICE 3-kop', () => {
  const a = MAN.find(x => x.key === 'eurostar:e320e'), b = MAN.find(x => x.key === 'ice3:ice3e');
  assert.notEqual(a.sha256, b.sha256); assert.notDeepEqual(a.triangles, b.triangles); assert.notEqual(a.lengthM, b.lengthM);
});

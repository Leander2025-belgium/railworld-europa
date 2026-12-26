// 10.0 RC2 Station Experience 6.0: betreedbare hallen in de gedeelde gebouwmodule voor de grote Europese stations
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.document = globalThis.document || { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) }), style: {} }) };
await import('../src/stations/landmarks.js');
const { BLD90 } = await import('../src/stations/landmarks90.js');
const { HALL6, HALL100, hall6Of, hall6Layout, hall6Text } = await import('../src/stations/hall100.js');
test('HALL6: 24 stations, maten gelijk aan het gebouw in landmarks90, terrein vlak onder doorgaande stations', () => {
  assert.ok(Object.keys(HALL6).length >= 24);
  for (const [k, v] of Object.entries(HALL6)) { const o = BLD90[k]; if (o) { assert.equal(v.len, o.bld.len, k); assert.equal(v.dep, o.bld.dep, k); assert.equal(!!v.term, !!o.terminus, k + ' kopstation'); }
    assert.ok(HALL100[k] && HALL100[k].len === v.len, k + ' terreinvlak'); assert.ok(['nl', 'nlen', 'bi', 'de', 'fr', 'it', 'lu'].includes(v.lang), k); }
  assert.equal(hall6Of('route:koln-hbf'), HALL6['koln-hauptbahnhof']); assert.equal(hall6Of('oostende'), null);
});
test('hall6Layout: deuren vrij van middenrisaliet en torens, hal stopt vóór eindtorens', () => {
  for (const [k, o] of Object.entries(BLD90)) { if (!HALL6[k]) continue; const b = o.bld, L = hall6Layout(b);
    assert.ok(L.doorsIn.length >= 1, k + ' spoorzijde'); assert.ok(o.terminus || L.doorsOut.length >= 1, k + ' pleinzijde');
    for (const a of [...L.doorsIn, ...L.doorsOut]) { if (b.centre) assert.ok(Math.abs(a) > b.centre.w / 2 + 2, k + ' deur in risaliet ' + a); assert.ok(Math.abs(a) < L.len / 2 - 3, k + ' deur buiten hal');
      for (const t of b.towers || []) assert.ok(Math.abs(a - t.at * b.len / 2) > (t.w ?? 7) / 2 + 2, k + ' deur in toren'); }
    assert.ok(L.len <= b.len && L.len > b.len * 0.5, k + ' hallengte'); }
});
test('meertalige bewegwijzering en winkels per taal', () => { for (const l of ['de', 'fr', 'it', 'nlen', 'lu']) { const t = hall6Text(l); assert.ok(t.shops.length >= 3 && t.cafe); } });

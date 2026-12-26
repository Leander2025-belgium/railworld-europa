// RC2 Memory Engine 2.0: JS-heap, GPU-objecten en procesgeheugen worden apart gerapporteerd; procesgeheugen alleen in de desktopapp.
import test from 'node:test'; import assert from 'node:assert/strict';
import { memDiag, refreshProcMem, PROC_MEM, autoProfileId } from '../src/core/memory.js';
import { memDiagText } from '../src/ui/memDiagText.js';
test('zonder desktopapp: procesgeheugen = null (niet verzonnen)', async () => {
  PROC_MEM.last = null; assert.equal(await refreshProcMem({}), null);
  const D = memDiag(null); assert.equal(D.process, null); assert.ok('jsHeap' in D && 'gpu' in D);
  assert.match(memDiagText(D), /—/);
});
test('desktopapp: procesgeheugen per procestype, systeemgeheugen kiest het profiel', async () => {
  const env = { __RW_HOST: { systemMemoryGB: 16, memory: async () => ({ totalMB: 1830, byType: { Browser: 210, Tab: 1400, GPU: 220 }, systemGB: 16 }) }, navigator: { userAgent: 'Electron' } };
  const m = await refreshProcMem(env); assert.equal(m.totalMB, 1830);
  const D = memDiag(null); assert.equal(D.process.totalMB, 1830); assert.equal(D.process.byType.GPU, 220);
  assert.match(memDiagText(D), /1830 MB/);
  assert.equal(autoProfileId(env), '16');
  PROC_MEM.last = null;
});
test('kapotte bron wordt genegeerd', async () => { PROC_MEM.last = null; assert.equal(await refreshProcMem({ __RW_HOST: { memory: async () => { throw new Error('x'); } } }), null); });

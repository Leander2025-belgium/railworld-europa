// 9.4 F15: wereldpakket-downloads lopen niet meer vast (stilstand-bewaking, herhalen, geen herhaling bij 4xx, voortgang per blok)
import test from 'node:test'; import assert from 'node:assert/strict';
import { fetchBytes } from '../src/world/packs.js';
const stream = (chunks, hangAfter = Infinity) => new ReadableStream({ async pull(c) { if (!chunks.length || hangAfter-- <= 0) { if (hangAfter < 0 && chunks.length) return new Promise(() => { }); c.close(); return; } c.enqueue(chunks.shift()); } });
test('normaal: alle blokken + voortgang', async () => {
  const seen = []; globalThis.fetch = async () => new Response(stream([new Uint8Array([1, 2]), new Uint8Array([3])]));
  const { buf } = await fetchBytes('x', { onBytes: n => seen.push(n) }); assert.deepEqual([...new Uint8Array(buf)], [1, 2, 3]); assert.deepEqual(seen, [2, 3]);
});
test('stilgevallen verbinding: afgebroken en opnieuw geprobeerd', async () => {
  let n = 0; globalThis.fetch = async (u, o) => { n++; if (n < 2) { const s = stream([new Uint8Array([9])], 1); o.signal.addEventListener('abort', () => { }); return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([9])); o.signal.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError'))); } })); } return new Response(stream([new Uint8Array([7])])); };
  const t0 = Date.now(); const { buf } = await fetchBytes('x', { stallMs: 150, tries: 3 }); assert.deepEqual([...new Uint8Array(buf)], [7]); assert.equal(n, 2); assert.ok(Date.now() - t0 < 3000);
});
test('altijd stil: duidelijke fout na de pogingen', async () => {
  globalThis.fetch = async (u, o) => new Response(new ReadableStream({ start(c) { o.signal.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError'))); } }));
  await assert.rejects(fetchBytes('x', { stallMs: 80, tries: 2 }), /stilgevallen/);
});
test('403 (geen licentie) wordt niet herhaald; pauze breekt meteen af', async () => {
  let n = 0; globalThis.fetch = async () => { n++; return new Response('nee', { status: 403 }); };
  await assert.rejects(fetchBytes('x', { tries: 3 }), /HTTP 403/); assert.equal(n, 1);
  const ac = new AbortController(); globalThis.fetch = async (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError'))));
  const p = fetchBytes('x', { signal: ac.signal, stallMs: 10000 }); setTimeout(() => ac.abort(), 50); await assert.rejects(p, (e) => e.name === 'AbortError');
});

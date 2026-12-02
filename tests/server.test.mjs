// Server/Control Center: handler wordt rechtstreeks aangeroepen met nep-verzoeken (geen netwerkpoort nodig).
import test from 'node:test'; import assert from 'node:assert/strict';
import { handle, status, regions, startJob } from '../server.mjs';
function call(url, { method = 'GET', remote = '127.0.0.1', body = null, enc = '' } = {}) {
  return new Promise(res => { const req = { url, method, headers: { 'accept-encoding': enc }, socket: { remoteAddress: remote }, async *[Symbol.asyncIterator]() { if (body) yield body; } };
    const out = { code: 0, headers: {}, writeHead(c, h) { this.code = c; this.headers = h; }, end(d) { this.data = d; res(this); } }; handle(req, out); });
}
test('server: spel en Control Center worden geserveerd', async () => {
  const a = await call('/'); assert.equal(a.code, 200); assert.match(String(a.data), /<html/i);
  const c = await call('/control'); assert.equal(c.code, 200); assert.match(String(c.data), /Control Center/);
  const g = await call('/data/routes/index.json', { enc: 'gzip' }); assert.equal(g.code, 200); assert.equal(g.headers['Content-Encoding'], 'gzip');
});
test('server: pad-traversal en cache geblokkeerd', async () => {
  assert.equal((await call('/../../etc/passwd')).code === 200, false);
  assert.equal((await call('/%2e%2e/%2e%2e/etc/passwd')).code === 200, false);
  assert.equal((await call('/tools/cache/dem/x.png')).code, 403);
});
test('server: status en regio’s bevatten echte meetwaarden', () => {
  const s = status(); assert.ok(s.cpu.cores > 0 && s.ram.totalMB > 0 && s.data.worldMB > 1);
  const r = regions(); assert.equal(r.countries.length, 8); assert.equal(r.countries.find(c => c.cc === 'FR').status, 'imported'); assert.equal(r.countries.find(c => c.cc === 'BE').status, 'playable');
});
test('server: importtaken gevalideerd (alleen localhost, bekende route)', () => {
  assert.equal(startJob({ type: 'routegen', id: 'albula' }, '10.0.0.5').code, 403);
  assert.equal(startJob({ type: 'routegen', id: '../x; rm -rf' }, '127.0.0.1').code, 400);
  assert.equal(startJob({ type: 'shell', id: 'albula' }, '127.0.0.1').code, 400);
});

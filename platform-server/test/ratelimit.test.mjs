// Brute-force-bescherming met de echte (productie)limieten: na 10 aanmeldpogingen per IP volgt 429.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import { startTestServer, client } from './helpers.mjs';
let srv; before(async () => { srv = await startTestServer({ RATE_LIMIT_ROUTE_SCALE: '1' }); }); after(async () => { await srv?.stop(); });
test('aanmeldlimiet per IP (10 pogingen, daarna 429 met Retry-After)', async () => {
  const c = client(srv.url); const codes = [];
  for (let i = 0; i < 12; i++) { const r = await c.post('/api/auth/login', { login: 'x' + i, password: 'yyyyyyyyyy' }); codes.push(r.status); if (r.status === 429) assert.ok(+r.headers.get('retry-after') >= 1); }
  assert.deepEqual(codes.slice(0, 10), Array(10).fill(401)); assert.equal(codes[10], 429);
});

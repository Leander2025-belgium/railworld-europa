// 10.2: tijdelijke, beveiligde testversie (tools/testbuild/serve-test.mjs) – sleutel verplicht, beheer dicht, eigen origin.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import { spawn } from 'node:child_process';
import { makeHandler, BLOCKED } from '../tools/testbuild/serve-test.mjs';

const get = (port, path, headers = {}) => new Promise((ok, bad) => { http.get({ host: '127.0.0.1', port, path, headers }, (r) => { let b = ''; r.on('data', d => b += d); r.on('end', () => ok({ code: r.statusCode, h: r.headers, b })); }).on('error', bad); });
test('zonder geldige sleutel: 401; met sleutel: cookie (HttpOnly, SameSite=Strict) en de sleutel verdwijnt uit de adresbalk; beheer blijft dicht', async () => {
  const token = 'Abcdefghijklmnop0123456789xyzXYZ', seen = [];
  const srv = http.createServer(makeHandler({ token, handle: (req, res) => { seen.push(req.url); res.end('spel'); } })); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  try {
    assert.equal((await get(port, '/')).code, 401); assert.equal((await get(port, '/?k=fout')).code, 401); assert.equal((await get(port, '/', { cookie: 'rw_test_k=fout' })).code, 401);
    // alleen manifest en iconen zonder sleutel (installeren als app); de rest van de map blijft dicht, ook via een omweg
    assert.equal((await get(port, '/manifest.webmanifest')).code, 200); assert.equal((await get(port, '/icons/icon-192.png')).code, 200);
    for (const q of ['/icons/../index.html', '/icons/%2e%2e/index.html', '/icons/x.js', '/index.html', '/src/main.js']) assert.equal((await get(port, q)).code, 401, q);
    const r = await get(port, '/index.html?k=' + token + '&lang=nl'); assert.equal(r.code, 302); assert.equal(r.h.location, '/index.html?lang=nl');
    assert.match(r.h['set-cookie'][0], /^rw_test_k=Abcdefghijklmnop0123456789xyzXYZ; Path=\/; HttpOnly; SameSite=Strict; Max-Age=28800$/); // zonder HTTPS geen Secure-vlag (localhost)
    const ck = { cookie: 'andere=1; rw_test_k=' + token };
    assert.equal((await get(port, '/src/main.js', ck)).b, 'spel'); assert.equal((await get(port, '/api/v1/sources', ck)).code, 200);
    for (const p of ['/control', '/control/', '/tools/control/index.html', '/api/jobs', '/api/status', '/api/assets', '/api/regions', '/%63ontrol']) assert.equal((await get(port, p, ck)).code, 403, p);
    assert.equal((await get(port, '/', ck)).h['referrer-policy'], 'no-referrer'); assert.ok(!seen.some(u => /control|api\/(jobs|status)/.test(u)));
  } finally { srv.close(); }
  assert.throws(() => makeHandler({ token: 'kort', handle: () => { } })); assert.ok(BLOCKED.length >= 3);
  assert.match(makeHandlerCookie(), /; Secure$/);
});
function makeHandlerCookie() { let ck = ''; const h = makeHandler({ token: 'x'.repeat(22), handle: () => { }, secure: true, maxAgeS: 60 }); h({ url: '/?k=' + 'x'.repeat(22), headers: {} }, { setHeader() { }, writeHead: (c, hd) => { ck = hd['Set-Cookie']; }, end() { } }); return ck; }
test('startscript: --lan zonder certificaat weigert (geen onbeveiligde wifi-toegang); geen vaste sleutel in de broncode', async () => {
  const src = fs.readFileSync('tools/testbuild/serve-test.mjs', 'utf8'); assert.match(src, /crypto\.randomBytes\(16\)/); assert.ok(!/token\s*=\s*['"`][A-Za-z0-9_-]{8,}/.test(src));
  const r = await new Promise(ok => { const c = spawn(process.execPath, ['tools/testbuild/serve-test.mjs', '--lan'], { stdio: ['ignore', 'pipe', 'pipe'] }); let e = ''; c.stderr.on('data', d => e += d); c.on('exit', code => ok({ code, e })); });
  assert.equal(r.code, 2); assert.match(r.e, /certificaat/);
});
test('--bind: alleen privé-/Tailscale-adressen, met certificaat; nooit publiek', async () => {
  const { args, privateAddr } = await import('../tools/testbuild/serve-test.mjs');
  for (const ip of ['100.101.102.103', '192.168.1.20', '10.0.0.5', '172.20.1.1', '127.0.0.1', 'fd7a:115c:a1e0::1']) assert.ok(privateAddr(ip), ip);
  for (const ip of ['0.0.0.0', '8.8.8.8', '100.128.0.1', '172.32.0.1', '81.2.3.4', '2a02::1', '300.1.1.1', '']) assert.ok(!privateAddr(ip), ip);
  assert.throws(() => args(['--bind', '81.2.3.4', '--cert', 'c', '--key', 'k']), /publiek/);
  assert.throws(() => args(['--bind', '100.101.102.103']), /certificaat/);
  assert.throws(() => args(['--bind', '100.101.102.103', '--lan', '--cert', 'c', '--key', 'k']), /samen/);
  assert.equal(args(['--bind', '100.101.102.103', '--cert', 'c', '--key', 'k']).bind, '100.101.102.103');
  assert.equal(args(['--port', '8102']).bind, null);
});

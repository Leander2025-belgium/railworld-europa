// 9.7: multiplayerclient – time-out bij een vastgelopen handshake en herverbinden daarna (Node 22 heeft een globale WebSocket)
import test from 'node:test'; import assert from 'node:assert/strict'; import net from 'node:net';
import { MpClient } from '../src/net/mpClient.js';
test('9.7 mpClient: vastgelopen handshake → time-out (code timeout) i.p.v. eeuwig "connecting"', async () => {
  const socks = []; const srv = net.createServer(s => socks.push(s)); await new Promise(r => srv.listen(0, '127.0.0.1', r)); // neemt aan, antwoordt nooit
  try {
    const c = new MpClient(`ws://127.0.0.1:${srv.address().port}/mp`, { openTimeout: 300 }); const t0 = Date.now();
    await assert.rejects(c.join('ABCDEF', 'Test'), e => e.code === 'timeout'); assert.ok(Date.now() - t0 < 2000);
    assert.equal(c.ws, null, 'vastgelopen socket losgekoppeld');
  } finally { socks.forEach(s => s.destroy()); srv.close(); }
});
test('9.7 mpClient: na een mislukte poging blijft de client opnieuw proberen (toestand reconnecting)', async () => {
  const socks = []; const srv = net.createServer(s => { socks.push(s); setTimeout(() => s.destroy(), 50); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); // verbreekt meteen
  try {
    const c = new MpClient(`ws://127.0.0.1:${srv.address().port}/mp`, { openTimeout: 1000 }); c.code = 'ABCDEF'; c.me = { id: 'p1', token: 'x' };
    globalThis.window ??= undefined; c.state = 'reconnecting'; c.retry = 0; c.attempt();
    await new Promise(r => setTimeout(r, 400)); assert.equal(c.state, 'reconnecting', 'blijft opnieuw proberen'); c.leave = () => {}; c.closedByUser = true; clearTimeout(c.tm);
  } finally { socks.forEach(s => s.destroy()); srv.close(); }
});

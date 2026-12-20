// WebSocket-transport voor de Hub. Standaard alleen op 127.0.0.1; toegelaten origins via MP_ALLOWED_ORIGINS.
import http from 'node:http';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';
import { Hub } from './sessions.mjs';
export const VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { return 'onbekend'; } })();
export function loadTrains(file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return new Map(j.trains.map(t => [t.id, { vmax: t.vmax || t.phys?.vmax || 160 }])); } catch (e) { return null; } }
export function startServer(opts = {}) {
  const port = opts.port ?? 8096, host = opts.host ?? '127.0.0.1', origins = (opts.origins || []).filter(Boolean), perIp = opts.perIp ?? 16;
  const hub = opts.hub || new Hub({ trains: opts.trains, maxSessions: opts.maxSessions }); const socks = new Map(); const ipCount = new Map(); const stats = { conn: 0, msgs: 0, rejected: 0 };
  const srv = http.createServer((req, res) => { if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); // alleen totalen: geen sessiecodes (= toegangsgeheim) en geen spelersnamen
      let running = 0, players = 0; for (const S of hub.sessions.values()) { if (S.status === 'running') running++; for (const p of S.players.values()) if (p.online) players++; }
      return res.end(JSON.stringify({ ok: true, service: 'railworld-multiplayer-alpha', version: VERSION, uptimeS: Math.round(process.uptime()), sessions: hub.sessions.size, running, players, connections: socks.size, messages: stats.msgs, rejected: stats.rejected, rssMB: Math.round(process.memoryUsage().rss / 1048576) })); } res.writeHead(404); res.end(); });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  const originOk = (o) => !o ? !!opts.allowNoOrigin : origins.length ? origins.includes(o) : /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  // 9.7: achter de eigen nginx (MP_TRUST_PROXY=1) geldt het client-IP uit X-Real-IP, anders telt elke speler als het nginx-IP
  const clientIp = (req) => { const r = req.socket.remoteAddress || '?'; if (!opts.trustProxy) return r; const h = String(req.headers['x-real-ip'] || '').trim(); return /^[0-9a-fA-F:.]{2,45}$/.test(h) ? h : r; };
  srv.on('upgrade', (req, sock, head) => { const ip = clientIp(req);
    if (!req.url.startsWith('/mp') || !originOk(req.headers.origin) || (ipCount.get(ip) || 0) >= perIp) { stats.rejected++; sock.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return sock.destroy(); }
    wss.handleUpgrade(req, sock, head, (ws) => { ipCount.set(ip, (ipCount.get(ip) || 0) + 1); ws.on('close', () => ipCount.set(ip, Math.max(0, (ipCount.get(ip) || 1) - 1))); wss.emit('connection', ws, req); }); });
  const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  const K = (S, id) => S.code + ':' + id; // spelers-id's zijn per sessie; sleutel = sessie + id
  const deliver = (S, P, acts) => { for (const a of acts || []) { if (a.msg) { if (a.to === 'me') { const ws = socks.get(K(S, P.id)); ws && send(ws.ws, a.msg); } else for (const c of socks.values()) { if (c.code !== S.code) continue; if (a.to === 'all' || (a.to === 'others' && c.id !== P.id) || a.to === c.id) send(c.ws, a.msg); } }
    if (a.close) { const c = socks.get(K(S, a.close)); if (c) { c.ws.close(4001, a.reason || 'gesloten'); } } } };
  wss.on('connection', (ws) => { stats.conn++; let S = null, P = null; ws.alive = true; ws.on('error', () => {}); /* bv. te groot bericht: ws sluit zelf met 1009 */ ws.on('pong', () => { ws.alive = true; });
    const tm = setTimeout(() => { if (!P) ws.close(4000, 'geen aanmelding'); }, 10000);
    ws.on('message', (raw, bin) => { stats.msgs++; if (bin) return ws.close(4002, 'binair niet toegestaan'); let m; try { m = JSON.parse(raw.toString()); } catch (e) { return send(ws, { t: 'err', code: 'json', msg: 'Ongeldige JSON' }); }
      if (!P) { let r; if (m?.t === 'create') r = hub.create(m.name, m.cfg || {}); else if (m?.t === 'join') r = hub.join(m.code, m.name); else if (m?.t === 'resume') r = hub.resume(m.code, m.token); else return send(ws, { t: 'err', code: 'auth', msg: 'Eerst aanmaken, deelnemen of hervatten' });
        if (!r.ok) return send(ws, { t: 'err', code: r.code, msg: r.msg }); S = r.session; P = r.player; clearTimeout(tm); const old = socks.get(K(S, P.id)); if (old) old.ws.close(4003, 'elders verbonden');
        socks.set(K(S, P.id), { ws, code: S.code, id: P.id }); send(ws, hub.welcome(S, P)); deliver(S, P, [{ to: 'others', msg: hub.lobbyMsg(S) }]); return; }
      if (!S.players.has(P.id)) return ws.close(4001, 'verwijderd'); deliver(S, P, hub.handle(S, P, m)); });
    ws.on('close', () => { clearTimeout(tm); if (P && socks.get(K(S, P.id))?.ws === ws) { socks.delete(K(S, P.id)); if (S.players.has(P.id)) { hub.disconnect(S, P); deliver(S, P, [{ to: 'others', msg: hub.lobbyMsg(S) }]); } } }); });
  const iv = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
    for (const x of hub.sweep()) if (!x.closed) deliver(x.S, { id: '-' }, [{ to: 'all', msg: hub.lobbyMsg(x.S) }]);
    for (const S of hub.sessions.values()) if (S.status === 'running') deliver(S, { id: '-' }, [{ to: 'all', msg: { t: 'clock', g: hub.gameTime(S) } }]); }, opts.tick ?? 5000);
  return new Promise((resolve) => srv.listen(port, host, () => resolve({ port: srv.address().port, hub, stats, close: () => new Promise(r => { clearInterval(iv); for (const ws of wss.clients) ws.terminate(); wss.close(); srv.close(() => r()); }) })));
}

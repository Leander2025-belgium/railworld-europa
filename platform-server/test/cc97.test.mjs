// 9.7 Control Center 4.0: storingsmeldingen (zuivere evaluatie + echte database), multiplayerstatus en softwareversies.
// Bestandstransport voor e-mail (geen echte mails); een lokale testserver speelt de multiplayer-/health-URL.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { startTestServer, client } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { evaluate, cleanUrl } from '../src/monitor.mjs';

const th = { diskPct: 90, diskFreeGB: 5, backupMaxH: 30, mailFailed24h: 1 };
test('evaluate: schijf, back-up mislukt/verouderd, health, mail – en niets bij een gezonde server', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  assert.deepEqual(evaluate({ disks: [{ path: '/data', freeGB: 80, usedPct: 40 }], backup: { ok: true, at: '2026-12-20T03:00:00Z' }, health: [{ url: 'http://x/health', ok: true }], now, th }), []);
  const a = evaluate({ disks: [{ path: '/data', freeGB: 3, usedPct: 93 }, { path: '/bk', freeGB: 1, usedPct: 99 }], backup: { ok: false, message: 'pg_dump: verbinding', at: '2026-12-18T03:00:00Z' },
    health: [{ url: 'http://user:geheim@mp:8096/health?x=1', ok: false, error: 'TimeoutError' }], mailFailed24h: 2, now, th });
  const k = Object.fromEntries(a.map(x => [x.key, x]));
  assert.equal(k['disk:/data'].level, 'warn'); assert.equal(k['disk:/bk'].level, 'error'); assert.equal(k['backup:failed'].level, 'error'); assert.ok(k['backup:stale']); assert.ok(k['mail:failed']);
  const hk = a.find(x => x.key.startsWith('health:')); assert.ok(hk && !hk.message.includes('geheim') && !hk.key.includes('geheim'), 'geen inloggegevens uit de URL in meldingen');
  assert.equal(cleanUrl('https://a:b@h/p?t=1'), 'https://h/p');
  assert.equal(evaluate({ disks: [{ path: '/a', totalGB: 100, freeGB: 3, usedPct: 97 }, { path: '/a/dl', totalGB: 100, freeGB: 3, usedPct: 97 }], now, th }).length, 1, 'zelfde bestandssysteem één melding');
});

let srv, c, mp, mpUrl, logDir;
before(async () => {
  mp = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ ok: true, service: 'railworld-multiplayer-alpha', version: '9.7.0-alpha', sessions: 3, running: 2, players: 7, connections: 7, secretField: 'mag-niet-door' })); });
  await new Promise(r => mp.listen(0, '127.0.0.1', r)); mpUrl = `http://127.0.0.1:${mp.address().port}/health`;
  process.env.MP_STATUS_URL = mpUrl; process.env.HEALTH_URLS = 'http://127.0.0.1:1/health';
  srv = await startTestServer(); logDir = srv.env.LOG_DIR;
  c = client(srv.url); await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const s = unbase32((await c.post('/api/me/mfa/setup')).data.secret); await c.post('/api/me/mfa/enable', { code: totp(s) });
  await srv.db.q(`UPDATE users SET email_verified_at = now() WHERE username = 'owner'`);
});
after(async () => { delete process.env.MP_STATUS_URL; delete process.env.HEALTH_URLS; await srv?.stop(); mp?.close(); });

test('meldingen: mislukte back-up en dode health-URL → open, één e-mail per open periode, afgesloten na herstel, opnieuw open → opnieuw gemeld', async () => {
  fs.mkdirSync(path.join(logDir, 'status'), { recursive: true }); const bj = path.join(logDir, 'status', 'backup.json');
  fs.writeFileSync(bj, JSON.stringify({ ok: false, message: 'pg_dump mislukt', file: 'x.dump', at: new Date().toISOString() }));
  const mails = () => fs.readdirSync(srv.env.MAIL_DIR).filter(f => f.includes('admin_alert')).length;
  let r = await c.post('/api/admin/alerts/check', {}); assert.equal(r.status, 200); assert.ok(r.data.opened >= 2, JSON.stringify(r.data)); assert.equal(r.data.mailed, 1); assert.equal(mails(), 1);
  const last = JSON.parse(fs.readFileSync(path.join(srv.env.MAIL_DIR, fs.readdirSync(srv.env.MAIL_DIR).filter(f => f.includes('admin_alert')).sort().pop()), 'utf8'));
  assert.ok(last.text.includes('pg_dump mislukt') && last.to === 'owner@example.test');
  r = await c.post('/api/admin/alerts/check', {}); assert.equal(r.data.opened, 0); assert.equal(mails(), 1, 'tweede controle mailt niet opnieuw');
  let l = (await c.get('/api/admin/alerts')).data; assert.ok(l.open.some(a => a.key === 'backup:failed')); assert.ok(l.urls.includes(mpUrl));
  assert.equal((await c.post('/api/admin/alerts/ack', { key: 'backup:failed' })).status, 200);
  l = (await c.get('/api/admin/alerts')).data; assert.equal(l.open.find(a => a.key === 'backup:failed').acked_by, 'owner');
  // herstel: back-up OK → melding automatisch afgesloten
  fs.writeFileSync(bj, JSON.stringify({ ok: true, file: 'y.dump', at: new Date().toISOString() })); r = await c.post('/api/admin/alerts/check', {}); assert.ok(r.data.resolved >= 1);
  l = (await c.get('/api/admin/alerts')).data; assert.ok(!l.open.some(a => a.key === 'backup:failed')); assert.ok(l.recent.some(a => a.key === 'backup:failed'));
  // opnieuw mislukt → nieuwe open periode → opnieuw gemaild, bevestiging gewist
  fs.writeFileSync(bj, JSON.stringify({ ok: false, message: 'schijf vol', at: new Date().toISOString() })); r = await c.post('/api/admin/alerts/check', {}); assert.equal(r.data.mailed, 1); assert.equal(mails(), 2);
  l = (await c.get('/api/admin/alerts')).data; assert.equal(l.open.find(a => a.key === 'backup:failed').acked_by, null);
  const au = await srv.db.all(`SELECT action FROM audit_log WHERE action LIKE 'admin.alerts.%'`); assert.ok(au.some(a => a.action === 'admin.alerts.check') && au.some(a => a.action === 'admin.alerts.ack'));
});

test('multiplayerstatus en softwareversies; zonder login/2FA geen toegang', async () => {
  const m = (await c.get('/api/admin/multiplayer')).data; assert.equal(m.configured, true); assert.equal(m.ok, true); assert.equal(m.stats.players, 7); assert.equal(m.stats.running, 2); assert.ok(!('secretField' in m.stats), 'alleen bekende velden');
  const s = (await c.get('/api/admin/software')).data; assert.equal(s.node, process.version); assert.ok(s.postgres && s.game && s.platform); assert.ok(s.migrations.some(x => x.name === '007_admin_alerts.sql'));
  const anon = client(srv.url); for (const u of ['/api/admin/alerts', '/api/admin/multiplayer', '/api/admin/software']) assert.ok([401, 403].includes((await anon.get(u)).status));
  assert.ok([401, 403].includes((await anon.post('/api/admin/alerts/check', {})).status));
});

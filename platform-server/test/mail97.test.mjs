// 9.7 Mail 2.0: wachtrij met herpogingen, diagnose, testbericht, gegevensminimalisatie. Echte PostgreSQL (tijdelijke database),
// bestandstransport (geen echte e-mails). Een gesimuleerde SMTP-storing (MAIL_TEST_FAIL, nooit in productie) test de wachtrij.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import { startTestServer, client } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { diagnose, maskAddr, render, BACKOFF_S, MAX_ATTEMPTS, MAIL_TTL_MIN } from '../src/mail.mjs';

test('diagnose: begrijpelijke oorzaak per SMTP-fout, geen geheimen in de tekst', () => {
  assert.equal(diagnose({ code: 'EAUTH', responseCode: 535 }).code, 'auth');
  assert.equal(diagnose({ code: 'ETIMEDOUT' }).code, 'timeout');
  assert.equal(diagnose({ code: 'ECONNECTION', message: 'connect ECONNREFUSED' }).code, 'connection');
  assert.equal(diagnose({ code: 'EDNS', message: 'getaddrinfo ENOTFOUND smtp.x' }).code, 'dns');
  assert.equal(diagnose({ message: 'wrong version number (SSL routines)' }).code, 'tls');
  assert.equal(diagnose({ code: 'EENVELOPE', responseCode: 550 }).code, 'rejected');
  assert.equal(diagnose({ responseCode: 451 }).code, 'temporary');
  assert.ok(!/geheim123/.test(diagnose({ message: 'login failed password=geheim123' }).hint));
  assert.equal(maskAddr('jan.peeters@example.test'), 'j***@example.test'); assert.equal(maskAddr('x'), '***');
  for (const l of ['nl', 'en', 'fr', 'de']) { const m = render('test', l, { name: 'A', at: 'T' }); assert.ok(m.subject && m.text.includes('T') && m.html.startsWith('<!doctype html>')); }
  assert.ok(MAIL_TTL_MIN.reset === 60 && BACKOFF_S.length + 1 === MAX_ATTEMPTS);
});

let srv, o;
before(async () => { srv = await startTestServer({ MAIL_TEST_FAIL: '1' });
  srv.cfg.mail.failForTests = false; // beheerder aanmaken met werkende (bestands)verzending
  const c = client(srv.url); await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const s = unbase32((await c.post('/api/me/mfa/setup')).data.secret); await c.post('/api/me/mfa/enable', { code: totp(s) });
  o = { c };
});
after(async () => { await srv?.stop(); });
const rowFor = (kind) => srv.db.one(`SELECT * FROM mail_outbox WHERE kind = $1 ORDER BY id DESC LIMIT 1`, [kind]);

test('SMTP-storing: registratie lukt toch, mail komt in de wachtrij en wordt later verzonden; inhoud daarna gewist', async () => {
  srv.cfg.mail.failForTests = true;
  const c = client(srv.url); const r = await c.post('/api/auth/register', { email: 'reiziger@example.test', username: 'reiziger', password: 'Spoorweg-Test-2026!', acceptTerms: true });
  assert.equal(r.status, 201, 'registratie faalt niet door een mailstoring');
  let row = await rowFor('verify'); assert.equal(row.status, 'retry'); assert.equal(row.attempts, 1); assert.equal(row.last_error, 'connection'); assert.ok(row.body?.text?.includes('#verify='));
  assert.ok(new Date(row.next_at) - new Date(row.created_at) >= BACKOFF_S[0] * 1000 - 2000, 'eerste herpoging na ±1 min');
  // nog te vroeg: niets gebeurt
  let q = await srv.mailer.processQueue(); assert.equal(q.sent, 0);
  // poging 2 mislukt nog → volgende tussenpoos (5 min)
  await srv.db.q(`UPDATE mail_outbox SET next_at = now() - interval '1 second' WHERE id = $1`, [row.id]); q = await srv.mailer.processQueue(); assert.equal(q.retried, 1);
  row = await rowFor('verify'); assert.equal(row.attempts, 2); assert.equal(row.status, 'retry');
  // storing voorbij → verzonden; inhoud (met token-link) gewist, adres gemaskeerd; de link werkt
  srv.cfg.mail.failForTests = false; await srv.db.q(`UPDATE mail_outbox SET next_at = now() - interval '1 second' WHERE id = $1`, [row.id]); q = await srv.mailer.processQueue(); assert.equal(q.sent, 1);
  row = await rowFor('verify'); assert.equal(row.status, 'sent'); assert.equal(row.body, null); assert.equal(row.to_addr, 'r***@example.test'); assert.equal(row.attempts, 3);
  const m = srv.lastMail('reiziger@example.test'); const tok = decodeURIComponent(/#verify=([^\s]+)/.exec(m.text)[1]); assert.equal((await c.post('/api/auth/verify', { token: tok })).status, 200);
});

test('herstellink vervalt na 1 uur: niet meer verzonden, inhoud gewist; na het maximum aantal pogingen definitief mislukt', async () => {
  srv.cfg.mail.failForTests = true;
  const c = client(srv.url); await c.post('/api/auth/forgot', { email: 'reiziger@example.test' }).catch(() => {});
  let row = await rowFor('reset'); if (!row) { await srv.mailer.send('reset', 'reiziger@example.test', 'nl', { name: 'r', link: 'http://x/#reset=abc' }); row = await rowFor('reset'); }
  await srv.db.q(`UPDATE mail_outbox SET expires_at = now() - interval '1 second', next_at = now() WHERE id = $1`, [row.id]);
  srv.cfg.mail.failForTests = false; const q = await srv.mailer.processQueue(); assert.ok(q.expired >= 1); assert.equal(q.sent, 0);
  row = await srv.db.one('SELECT * FROM mail_outbox WHERE id = $1', [row.id]); assert.equal(row.status, 'expired'); assert.equal(row.body, null); assert.ok(row.to_addr.includes('***'));
  // maximum pogingen
  srv.cfg.mail.failForTests = true; await srv.mailer.send('security', 'reiziger@example.test', 'nl', { name: 'r', what: 'x' }); const id = (await rowFor('security')).id;
  for (let i = 0; i < MAX_ATTEMPTS + 1; i++) { await srv.db.q(`UPDATE mail_outbox SET next_at = now() - interval '1 second' WHERE id = $1 AND status = 'retry'`, [id]); await srv.mailer.processQueue(); }
  row = await srv.db.one('SELECT * FROM mail_outbox WHERE id = $1', [id]); assert.equal(row.status, 'failed'); assert.equal(row.attempts, MAX_ATTEMPTS);
  // beheerder kan opnieuw proberen zodra de storing weg is
  srv.cfg.mail.failForTests = false; const r = await o.c.post(`/api/admin/mail/${id}/retry`); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.sent, 1);
  assert.equal((await srv.db.one('SELECT status, body FROM mail_outbox WHERE id = $1', [id])).status, 'sent');
});

test('adminpaneel: status/diagnose zonder geheimen, testbericht alleen naar het eigen adres, spelers hebben geen toegang', async () => {
  const s = await o.c.get('/api/admin/mail'); assert.equal(s.status, 200); assert.equal(s.data.transport, 'file'); assert.ok(s.data.counts.sent >= 1);
  assert.ok(s.data.recent.every(x => /\*\*\*@/.test(x.to_addr)), 'adressen gemaskeerd'); assert.ok(!JSON.stringify(s.data).includes('#verify='), 'geen links/tokens');
  const t = await o.c.post('/api/admin/mail/test', { to: 'speler@example.test' }); assert.equal(t.status, 200); assert.equal(t.data.to, 'o***@example.test', 'altijd naar de beheerder zelf');
  assert.match(srv.lastMail('owner@example.test').subject, /Testbericht|Test message/);
  srv.cfg.mail.failForTests = true; const t2 = await o.c.post('/api/admin/mail/test'); srv.cfg.mail.failForTests = false; assert.equal(t2.data.ok, false); assert.equal(t2.data.queued, true); assert.equal(t2.data.error, 'connection');
  const s2 = await o.c.get('/api/admin/mail'); assert.equal(s2.data.lastError.code, 'connection'); assert.ok(s2.data.hints[0].includes('SMTP_PORT'));
  const audit = await srv.db.all(`SELECT * FROM audit_log WHERE action = 'admin.mail.test'`); assert.equal(audit.length, 2);
  const p = client(srv.url); await p.post('/api/auth/login', { login: 'reiziger', password: 'Spoorweg-Test-2026!' }); assert.equal((await p.get('/api/admin/mail')).status, 403);
});

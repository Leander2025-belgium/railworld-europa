// 9.5 Store 3.0: HTML-mails, betalingsherinneringen, automatisch annuleren. Echte PostgreSQL (tijdelijke database).
// De IBAN is een publiek voorbeeldnummer en staat alleen in de tijdelijke testdatabase.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import { startTestServer, client, registerVerified } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';

let srv, o;
before(async () => { srv = await startTestServer();
  const c = client(srv.url); await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const s = unbase32((await c.post('/api/me/mfa/setup')).data.secret); await c.post('/api/me/mfa/enable', { code: totp(s) });
  o = { c, code: () => totp(s) };
  assert.equal((await c.put('/api/admin/store/bank', { beneficiary: 'RailWorld Test BV', iban: 'BE68 5390 0754 7034', bic: 'BBRUBEBB', code: o.code() })).status, 200);
  await new Promise(r => setTimeout(r, 31000)); // TOTP-code mag niet hergebruikt worden: volgende tijdstap
  assert.equal((await c.post('/api/admin/store/open', { mode: 'test', code: o.code() })).status, 200);
});
after(async () => { await srv?.stop(); });
const DAY = 86400000;
const order = async () => { const r = await o.c.post('/api/shop/orders', { productId: 'standard', consent: { terms: true, immediate: true } }); assert.equal(r.status, 200, JSON.stringify(r.data)); return { id: r.data.order.id, email: 'owner@example.test' }; }; // testmodus: alleen medewerkers kunnen bestellen
const st = async (id) => (await srv.db.one('SELECT status, reminders_sent, license_id FROM orders WHERE id = $1', [id]));

test('bestelmail heeft een HTML-versie met dezelfde betaalgegevens (ge-escaped)', async () => {
  const { email } = await order(); const m = srv.lastMail(email);
  assert.ok(m.html.startsWith('<!doctype html>')); assert.match(m.html, /BE68 5390 0754 7034/); assert.match(m.html, /\+\+\+\d{3}\/\d{4}\/\d{5}\+\+\+/);
  assert.ok(m.text.includes('BE68 5390 0754 7034'), 'tekstversie blijft'); assert.ok(!/<script/i.test(m.html));
});

test('herinnering één keer na 7 dagen, annulering na termijn + extra dagen; nooit betaald gezet', async () => {
  const { id, email } = await order(); const created = new Date((await srv.db.one('SELECT created_at FROM orders WHERE id = $1', [id])).created_at).getTime();
  let r = await srv.app.store.sweep(new Date(created + 3 * DAY)); assert.equal((await st(id)).reminders_sent, 0, 'nog te vroeg');
  r = await srv.app.store.sweep(new Date(created + 8 * DAY)); assert.ok(r.reminded >= 1); let s = await st(id); assert.equal(s.reminders_sent, 1); assert.equal(s.status, 'awaiting_payment');
  const m = srv.lastMail(email); assert.match(m.subject, /Herinnering|Reminder/); assert.ok(m.html);
  // gelijktijdige sweeps: geen dubbele herinnering
  await Promise.all([srv.app.store.sweep(new Date(created + 9 * DAY)), srv.app.store.sweep(new Date(created + 9 * DAY))]); assert.equal((await st(id)).reminders_sent, 1);
  // na 14 dagen termijn: nog 7 extra dagen
  await srv.app.store.sweep(new Date(created + 15 * DAY)); assert.equal((await st(id)).status, 'awaiting_payment');
  await Promise.all([srv.app.store.sweep(new Date(created + 22 * DAY)), srv.app.store.sweep(new Date(created + 22 * DAY))]);
  s = await st(id); assert.equal(s.status, 'cancelled'); assert.equal(s.license_id, null, 'geen licentie');
  const audits = await srv.db.all(`SELECT * FROM audit_log WHERE action = 'system.store.auto_cancel' AND target_id = $1`, [id]); assert.equal(audits.length, 1, 'precies één annulering');
  assert.match(srv.lastMail(email).subject, /geannuleerd|cancelled/);
  // beheerder kan heropenen; betaling bevestigen blijft alleen voor beheerders
  assert.equal((await o.c.post(`/api/admin/store/orders/${id}/reopen`, {})).status, 200);
});

test('betaalde of bevestigde bestellingen worden nooit aangeraakt; automatisch annuleren kan uit', async () => {
  const a = await order(); await srv.db.q(`UPDATE orders SET status = 'payment_received' WHERE id = $1`, [a.id]);
  const b = await order(); const pl = await registerVerified(srv, 'speler95'); const created = new Date((await srv.db.one('SELECT created_at FROM orders WHERE id = $1', [b.id])).created_at).getTime();
  assert.equal((await o.c.put('/api/admin/store/terms', { reminderDays: [3, 10], autoCancel: false, graceDays: 0 })).status, 200);
  assert.equal((await o.c.put('/api/admin/store/terms', { reminderDays: [0], autoCancel: true, graceDays: 1 })).status, 400);
  await srv.app.store.sweep(new Date(created + 60 * DAY));
  assert.equal((await st(a.id)).status, 'payment_received'); assert.equal((await st(b.id)).status, 'awaiting_payment', 'autoCancel uit');
  // speler mag termijnen niet wijzigen en geen sweep starten
  assert.equal((await pl.c.put('/api/admin/store/terms', { reminderDays: [1], autoCancel: true, graceDays: 0 })).status, 403);
  assert.equal((await pl.c.post('/api/admin/store/sweep', {})).status, 403);
});

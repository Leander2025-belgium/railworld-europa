// 9.7 Store 4.0: PDF-bestelbevestiging (alleen eigen bestellingen) en boekhoudkundige journaalexport (betalingen +, terugbetalingen −, geen btw-berekening).
// Echte PostgreSQL (tijdelijke database), winkel in TESTMODUS. De IBAN is een publiek voorbeeldnummer en staat alleen in de testdatabase.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import { startTestServer, client, registerVerified } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { buildPdf, winAnsi, wrap } from '../src/pdf.mjs';

test('PDF-schrijver: geldige structuur, xref-offsets kloppen, WinAnsi (€ → 0x80, é latin1), haakjes ge-escaped', () => {
  const b = buildPdf([{ ops: [{ t: 'text', x: 50, y: 700, s: 'Prijs 12,50 € (café)', size: 12 }] }], { title: 'T' }); const s = b.toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'));
  const xref = +/startxref\n(\d+)/.exec(s)[1]; assert.ok(s.slice(xref).startsWith('xref'));
  for (const m of s.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)) assert.match(s.slice(+m[1], +m[1] + 12), /^\d+ 0 obj/);
  assert.ok(b.includes(Buffer.from([0x80])) && s.includes('caf\xe9') && s.includes('\\(caf'));
  assert.equal(winAnsi('a\u4e2db'), 'a?b'); assert.ok(wrap('een twee drie vier vijf zes zeven acht negen tien', 10, 80).length > 1);
});

let srv, o;
before(async () => { srv = await startTestServer();
  const c = client(srv.url); await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const s = unbase32((await c.post('/api/me/mfa/setup')).data.secret); await c.post('/api/me/mfa/enable', { code: totp(s) });
  o = { c, code: () => totp(s) };
  assert.equal((await c.put('/api/admin/store/bank', { beneficiary: 'RailWorld Test BV', iban: 'BE68 5390 0754 7034', bic: 'BBRUBEBB', code: o.code() })).status, 200);
  await new Promise(r => setTimeout(r, 31000)); // TOTP-code niet hergebruiken
  assert.equal((await c.post('/api/admin/store/open', { mode: 'test', code: o.code() })).status, 200);
});
after(async () => { await srv?.stop(); });

test('PDF-bevestiging: eigenaar krijgt PDF met bestelnummer, IBAN en mededeling; een andere speler niet; beheerder wel', async () => {
  const r = await o.c.post('/api/shop/orders', { productId: 'standard', consent: { terms: true, immediate: true } }); assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = r.data.order.id; const row = await srv.db.one('SELECT order_no, payment_ref FROM orders WHERE id = $1', [id]);
  const p = await o.c.get(`/api/shop/orders/${id}/confirmation.pdf`); assert.equal(p.status, 200); assert.equal(p.headers.get('content-type'), 'application/pdf');
  const s = p.data.toString('latin1'); assert.ok(s.startsWith('%PDF-1.4')); assert.ok(s.includes(row.order_no)); assert.ok(s.includes('BE68 5390 0754 7034')); assert.ok(s.includes(`+++${row.payment_ref.slice(0, 3)}/`));
  assert.ok(s.includes('geen factuur') && s.includes('TESTBESTELLING'), 'eerlijk: bevestiging, geen factuur; testmodus zichtbaar');
  const other = await registerVerified(srv, 'reiziger'); assert.equal((await other.c.get(`/api/shop/orders/${id}/confirmation.pdf`)).status, 404, 'geen toegang tot andermans bestelling');
  assert.equal((await client(srv.url).get(`/api/shop/orders/${id}/confirmation.pdf`)).status, 401);
  assert.ok([401, 403].includes((await other.c.get(`/api/admin/store/orders/${id}/confirmation.pdf`)).status));
  assert.equal((await o.c.get(`/api/admin/store/orders/${id}/confirmation.pdf`)).status, 200);
  o.id = id; o.ref = row.payment_ref; o.no = row.order_no;
});

test('journaalexport: betaling (+) en terugbetaling (−) met boekdatum, datumfilter, testmodus apart, auditlog; geen btw-berekening', async () => {
  const amt = (await srv.db.one('SELECT amount_cents FROM orders WHERE id = $1', [o.id])).amount_cents;
  let r = await o.c.post(`/api/admin/store/orders/${o.id}/confirm`, { amountCents: amt, reference: o.ref, bankDate: '2026-12-01', payerName: 'Test Betaler' }); assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await o.c.post(`/api/admin/store/orders/${o.id}/refund`, { confirm: 'REFUND', amountCents: 500, bankDate: '2026-12-05' }); assert.equal(r.status, 200, JSON.stringify(r.data));
  const csv = async (q) => (await o.c.get('/api/admin/store/journal.csv' + q)).data.toString('utf8');
  let t = await csv('?test=1'); const lines = t.trim().split('\n'); assert.match(lines[0], /booking_date;kind;amount;currency;order_no/);
  const mine = lines.filter(l => l.includes(o.no)); assert.equal(mine.length, 2);
  assert.ok(mine.some(l => l.startsWith('"2026-12-01";"payment";"' + (amt / 100).toFixed(2) + '"')), mine.join('\n'));
  assert.ok(mine.some(l => l.startsWith('"2026-12-05";"refund";"\'-5.00"')), 'terugbetaling negatief (met CSV-injectiebescherming)');
  assert.ok(!/vat_amount|btw_bedrag/.test(lines[0]), 'geen verzonnen btw-berekening');
  t = await csv('?test=1&from=2026-12-02&to=2026-12-31'); assert.equal(t.trim().split('\n').filter(l => l.includes(o.no)).length, 1, 'datumfilter');
  t = await csv(''); assert.equal(t.trim().split('\n').filter(l => l.includes(o.no)).length, 0, 'testbestellingen niet in de echte export');
  assert.equal((await o.c.get('/api/admin/store/journal.csv?from=2026-13-01')).status, 400);
  const a = await srv.db.all(`SELECT * FROM audit_log WHERE action = 'admin.store.journal'`); assert.ok(a.length >= 3);
});

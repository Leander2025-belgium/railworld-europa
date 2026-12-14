// 9.4.1 winkel met bankoverschrijving: rechten, dubbele bevestiging, terugbetaling, export. Echte PostgreSQL (tijdelijke database).
// Alle IBAN's hieronder zijn publieke voorbeeldnummers uit bankdocumentatie en staan alleen in de tijdelijke testdatabase.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import { startTestServer, client, registerVerified, PW } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { normalizeIban, normalizeBic, newPaymentRef, paymentRefValid, formatRef, refDigits } from '../src/routes/store.mjs';

let srv, owner;
before(async () => { srv = await startTestServer(); });
after(async () => { await srv?.stop(); });

async function enableMfa(c) { let r = await c.post('/api/me/mfa/setup'); const secret = unbase32(r.data.secret); r = await c.post('/api/me/mfa/enable', { code: totp(secret) }); assert.equal(r.status, 200); return secret; }
async function makeOwner() {
  if (owner) return owner; const c = client(srv.url);
  let r = await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 201);
  r = await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 200);
  const secret = await enableMfa(c); owner = { c, secret, code: () => totp(secret), id: (await c.get('/api/me')).data.user?.id }; return owner;
}
async function makeStaff(name, role) {
  const o = await makeOwner(); const u = await registerVerified(srv, name);
  let r = await o.c.patch(`/api/admin/users/${u.id}`, { role }); assert.equal(r.status, 200);
  const c = client(srv.url); r = await c.post('/api/auth/login', { login: name, password: PW }); assert.equal(r.status, 200);
  const secret = await enableMfa(c); assert.equal((await c.get('/api/admin/dashboard')).status, 200); return { c, id: u.id, email: u.email, secret };
}
const BANK = { beneficiary: 'RailWorld Test BV', iban: 'BE68 5390 0754 7034', bic: 'BBRUBEBB' };
const CONSENT = { terms: true, immediate: true };

test('IBAN, BIC en gestructureerde mededeling (OGM)', () => {
  assert.equal(normalizeIban('be68 5390 0754 7034'), 'BE68539007547034');
  assert.equal(normalizeIban('BE68539007547035'), null, 'fout controlegetal');
  assert.equal(normalizeIban('BE6853900754703'), null, 'verkeerde lengte');
  assert.equal(normalizeIban('NL91ABNA0417164300'), 'NL91ABNA0417164300');
  assert.equal(normalizeBic('bbrubebb'), 'BBRUBEBB'); assert.equal(normalizeBic(''), ''); assert.equal(normalizeBic('XX'), null);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) { const r = newPaymentRef(); assert.ok(paymentRefValid(r), r); seen.add(r); }
  assert.ok(seen.size > 1990, 'referenties zijn willekeurig');
  assert.equal(paymentRefValid('000000000197'), false);
  const r = newPaymentRef(); assert.match(formatRef(r), /^\+\+\+\d{3}\/\d{4}\/\d{5}\+\+\+$/); assert.equal(refDigits(formatRef(r)), r);
});

test('standaard dicht; bankgegevens en openen alleen door eigenaar met verse 2FA-code', async () => {
  const o = await makeOwner(); const adm = await makeStaff('anna', 'admin'); const sup = await makeStaff('sven', 'support'); const pl = await registerVerified(srv, 'pim');
  let r = await o.c.get('/api/admin/store'); assert.equal(r.data.mode, 'closed'); assert.ok(r.data.missing.includes('payments_allow_live')); assert.ok(r.data.missing.includes('bank'));
  assert.equal((await sup.c.get('/api/admin/store')).status, 200, 'support mag kijken');
  assert.equal((await pl.c.get('/api/admin/store')).status, 403, 'speler niet');
  // bankgegevens
  assert.equal((await pl.c.put('/api/admin/store/bank', { ...BANK, code: totp(o.secret) })).status, 403);
  assert.equal((await sup.c.put('/api/admin/store/bank', { ...BANK, code: totp(sup.secret) })).status, 403);
  assert.equal((await adm.c.put('/api/admin/store/bank', { ...BANK, code: totp(adm.secret) })).status, 403, 'beheerder (geen eigenaar) mag bankgegevens niet wijzigen');
  r = await o.c.put('/api/admin/store/bank', BANK); assert.equal(r.status, 401, 'zonder 2FA-code');
  r = await o.c.put('/api/admin/store/bank', { ...BANK, code: '000000' }); assert.equal(r.status, 401);
  r = await o.c.put('/api/admin/store/bank', { ...BANK, iban: 'BE68539007547035', code: o.code() }); assert.equal(r.status, 400); assert.equal(r.data.error, 'invalid_iban');
  r = await o.c.put('/api/admin/store/bank', { ...BANK, code: o.code() }); assert.equal(r.status, 200); assert.equal(r.data.bank.iban, 'BE68539007547034');
  assert.match(srv.lastMail('owner@example.test').text, /bankgegevens/i, 'eigenaar krijgt melding van gewijzigde rekening');
  r = await o.c.get('/api/admin/audit?action=admin.store.bank'); assert.ok(r.data.audit.length >= 1);
  // openen
  assert.equal((await adm.c.post('/api/admin/store/open', { mode: 'test', code: totp(adm.secret) })).status, 403);
  assert.equal((await o.c.post('/api/admin/store/open', { mode: 'test' })).status, 401);
  r = await o.c.post('/api/admin/store/open', { mode: 'live', code: o.code() }); assert.equal(r.status, 409, 'echte verkoop geweigerd zolang de controles ontbreken');
  assert.ok(r.data.missing.includes('payments_allow_live')); assert.ok(r.data.missing.includes('checklist')); assert.ok(r.data.missing.includes('seller'));
  r = await o.c.post('/api/admin/store/open', { mode: 'test', code: o.code() }); assert.equal(r.status, 200); assert.equal(r.data.mode, 'test');
  // testmodus: spelers zien de winkel dicht en kunnen niet bestellen, staf wel
  r = await pl.c.get('/api/shop/products'); assert.equal(r.data.open, false); assert.equal(r.data.canOrder, false);
  r = await pl.c.post('/api/shop/orders', { productId: 'standard', consent: CONSENT }); assert.equal(r.status, 403); assert.equal(r.data.error, 'shop_closed');
  r = await adm.c.get('/api/shop/products'); assert.equal(r.data.canOrder, true); assert.equal(r.data.testMode, true);
  // de algemene instellingen-route kan de winkel niet (meer) open of live zetten
  assert.notEqual((await o.c.put('/api/admin/settings/shop', { enabled: true, mode: 'live' })).status, 200);
  assert.equal((await o.c.get('/api/admin/store')).data.mode, 'test');
});

test('bestelling: uniek nummer, geldige referentie, exact bedrag, bankgegevens en instructies', async () => {
  const adm = await makeStaff('bert', 'admin');
  let r = await adm.c.post('/api/shop/orders', { productId: 'premium' }); assert.equal(r.status, 400); assert.equal(r.data.error, 'consent_required');
  r = await adm.c.post('/api/shop/orders', { productId: 'premium', consent: { terms: true } }); assert.equal(r.status, 400, 'onmiddellijke levering bevestigen is verplicht');
  r = await adm.c.post('/api/shop/orders', { productId: 'bestaat-niet', consent: CONSENT }); assert.equal(r.status, 404);
  const prem = (await adm.c.get('/api/shop/products')).data.products.find(p => p.id === 'premium');
  r = await adm.c.post('/api/shop/orders', { productId: 'premium', consent: CONSENT }); assert.equal(r.status, 200, JSON.stringify(r.data));
  const o1 = r.data.order; r = await adm.c.post('/api/shop/orders', { productId: 'premium', consent: CONSENT }); const o2 = r.data.order;
  assert.match(o1.orderNo, /^RW-\d{4}-\d{6}$/); assert.notEqual(o1.orderNo, o2.orderNo); assert.notEqual(o1.reference, o2.reference);
  assert.equal(o1.status, 'awaiting_payment'); assert.equal(o1.amountCents, prem.price_cents); assert.equal(o1.method, 'bank_transfer'); assert.equal(o1.test, true);
  const i = o1.instructions; assert.equal(i.iban, 'BE68539007547034'); assert.equal(i.beneficiary, BANK.beneficiary); assert.equal(i.bic, 'BBRUBEBB'); assert.equal(i.amountCents, prem.price_cents);
  assert.ok(paymentRefValid(i.referenceDigits)); assert.equal(i.reference, o1.reference); assert.ok(o1.createdAt);
  const m = srv.lastMail(adm.email); assert.equal(m.kind, 'order_placed'); assert.ok(m.text.includes(o2.orderNo), m.subject + "|" + m.text); assert.ok(m.text.includes(o2.reference)); assert.match(m.text, /TEST/);
  r = await adm.c.get('/api/shop/orders'); assert.ok(r.data.orders.some(x => x.id === o1.id));
  // een ander account ziet of annuleert deze bestelling niet
  const other = await registerVerified(srv, 'otto');
  assert.equal((await other.c.get('/api/shop/orders/' + o1.id)).status, 404);
  assert.equal((await other.c.post(`/api/shop/orders/${o1.id}/cancel`)).status, 409);
  assert.equal((await other.c.get('/api/shop/orders')).data.orders.length, 0);
});

test('bevestigen: nooit door speler of support, niet eigen bestelling, bedrag en referentie moeten kloppen', async () => {
  const o = await makeOwner(); const adm = await makeStaff('carl', 'admin'); const adm2 = await makeStaff('cleo', 'admin'); const sup = await makeStaff('cas', 'support');
  const ord = (await adm.c.post('/api/shop/orders', { productId: 'standard', consent: CONSENT })).data.order; const ref = ord.instructions.referenceDigits;
  const body = { amountCents: ord.amountCents, reference: ord.reference, bankDate: new Date().toISOString().slice(0, 10), payerName: 'C. Test' };
  // speler: alle beheerroutes geweigerd; ook de oude testcheckout kan een overschrijving niet afronden
  const pl = await registerVerified(srv, 'paula');
  for (const p of ['confirm', 'activate', 'refund', 'cancel']) assert.equal((await pl.c.post(`/api/admin/store/orders/${ord.id}/${p}`, body)).status, 403, p);
  assert.equal((await pl.c.post(`/api/payments/test/${ord.id}/complete`, { outcome: 'paid' })).status, 403);
  assert.equal((await o.c.post(`/api/payments/test/${ord.id}/complete`, { outcome: 'paid' })).status, 404, 'testcheckout weigert overschrijvingen');
  assert.equal((await sup.c.post(`/api/admin/store/orders/${ord.id}/confirm`, body)).status, 403, 'support bevestigt niet');
  let r = await adm.c.post(`/api/admin/store/orders/${ord.id}/confirm`, body); assert.equal(r.status, 403); assert.equal(r.data.error, 'own_order');
  r = await adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { ...body, amountCents: ord.amountCents - 1 }); assert.equal(r.status, 400); assert.equal(r.data.error, 'amount_mismatch');
  r = await adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { ...body, amountCents: String(ord.amountCents) + 'x' }); assert.equal(r.status, 400);
  r = await adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { ...body, reference: '+++000/0000/00097+++' }); assert.equal(r.status, 400); assert.equal(r.data.error, 'reference_mismatch');
  r = await adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { ...body, reference: '', refOverride: true, note: 'x' }); assert.equal(r.status, 400, 'handmatig koppelen vraagt toelichting');
  r = await adm2.c.get('/api/admin/store/orders?status=awaiting_payment&q=' + encodeURIComponent(ord.orderNo)); assert.equal(r.data.orders.length, 1);
  assert.equal((await srv.db.one('SELECT status FROM orders WHERE id = $1', [ord.id])).status, 'awaiting_payment', 'mislukte pogingen veranderen niets');
  // geldige bevestiging (referentie mag ook zonder +++ en slashes)
  r = await adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { ...body, reference: ref }); assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.status, 'license_active'); assert.match(r.data.confirmationNo, /^RWB-\d{4}-\d{6}$/); assert.equal(r.data.mailed, true);
  const m = srv.lastMail(adm.email); assert.equal(m.kind, 'order_paid'); assert.ok(m.text.includes(r.data.confirmationNo));
  r = await adm.c.get('/api/shop/orders/' + ord.id); assert.equal(r.data.order.status, 'license_active'); assert.ok(r.data.order.licenseId); assert.equal(r.data.order.instructions != null, true);
  r = await adm.c.get('/api/licenses'); assert.ok(r.status === 200 && JSON.stringify(r.data).includes('standard'), 'licentie zichtbaar in het account');
  r = await adm2.c.get('/api/admin/audit?action=admin.store'); const acts = r.data.audit.filter(x => x.target_id === ord.id).map(x => x.action);
  for (const a of ['admin.store.payment_confirmed', 'admin.store.license_activated', 'admin.store.confirmation_sent']) assert.ok(acts.includes(a), a);
  // tweede bevestiging: geweigerd, geen tweede licentie
  r = await adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, body); assert.equal(r.status, 409); assert.equal(r.data.error, 'already_processed');
  r = await o.c.post(`/api/admin/store/orders/${ord.id}/activate`); assert.equal(r.status, 409, 'heractiveren van een actieve bestelling geweigerd');
  assert.equal((await srv.db.one('SELECT count(*)::int n FROM licenses WHERE order_id = $1', [ord.id])).n, 1);
  assert.equal((await srv.db.one('SELECT count(*)::int n FROM order_payments WHERE order_id = $1', [ord.id])).n, 1);
});

test('dubbele verwerking: 8 gelijktijdige bevestigingen geven precies één betaling en één licentie', async () => {
  const o = await makeOwner(); const adm = await makeStaff('dora', 'admin'); const adm2 = await makeStaff('dirk', 'admin');
  const ord = (await adm.c.post('/api/shop/orders', { productId: 'premium', consent: CONSENT })).data.order;
  const body = { amountCents: ord.amountCents, reference: ord.reference };
  const res = await Promise.all([...Array(4)].flatMap(() => [o.c.post(`/api/admin/store/orders/${ord.id}/confirm`, body), adm2.c.post(`/api/admin/store/orders/${ord.id}/confirm`, body)]));
  const codes = res.map(x => x.status).sort(); assert.deepEqual(codes, [200, 409, 409, 409, 409, 409, 409, 409], JSON.stringify(res.map(x => x.data)));
  assert.equal((await srv.db.one('SELECT count(*)::int n FROM licenses WHERE order_id = $1', [ord.id])).n, 1);
  assert.equal((await srv.db.one('SELECT count(*)::int n FROM order_payments WHERE order_id = $1', [ord.id])).n, 1);
  assert.equal((await srv.db.one(`SELECT count(*)::int n FROM audit_log WHERE action = 'admin.store.payment_confirmed' AND target_id = $1`, [ord.id])).n, 1);
  // ook rechtstreeks in de database kan er geen tweede betaling bij
  await assert.rejects(srv.db.q(`INSERT INTO order_payments (order_id, kind, amount_cents, currency) VALUES ($1, 'payment', 1, 'EUR')`, [ord.id]), /duplicate key/);
});

test('annuleren, heropenen, terugbetaling trekt licentie in; omzet en CSV-export', async () => {
  const o = await makeOwner(); const adm = await makeStaff('eva', 'admin'); const sup = await makeStaff('emil', 'support');
  const a1 = (await adm.c.post('/api/shop/orders', { productId: 'standard', consent: CONSENT })).data.order;
  let r = await adm.c.post(`/api/shop/orders/${a1.id}/cancel`); assert.equal(r.status, 200);
  assert.equal((await adm.c.get('/api/shop/orders/' + a1.id)).data.order.status, 'cancelled');
  assert.equal((await o.c.post(`/api/admin/store/orders/${a1.id}/confirm`, { amountCents: a1.amountCents, reference: a1.reference })).status, 409, 'geannuleerd = niet bevestigbaar');
  assert.equal((await sup.c.post(`/api/admin/store/orders/${a1.id}/reopen`)).status, 403);
  r = await o.c.post(`/api/admin/store/orders/${a1.id}/reopen`); assert.equal(r.status, 200);
  r = await o.c.post(`/api/admin/store/orders/${a1.id}/confirm`, { amountCents: a1.amountCents, reference: a1.reference }); assert.equal(r.status, 200);
  assert.equal((await o.c.post(`/api/admin/store/orders/${a1.id}/cancel`, { reason: 'test' })).status, 409, 'betaalde bestelling niet annuleren');
  assert.equal((await o.c.post(`/api/admin/store/orders/${a1.id}/reopen`)).status, 409);
  const lic = (await srv.db.one('SELECT license_id FROM orders WHERE id = $1', [a1.id])).license_id; assert.ok(lic);
  // terugbetaling
  r = await o.c.post(`/api/admin/store/orders/${a1.id}/refund`, { amountCents: a1.amountCents }); assert.equal(r.status, 400, 'bevestiging REFUND vereist');
  r = await o.c.post(`/api/admin/store/orders/${a1.id}/refund`, { amountCents: a1.amountCents + 1, confirm: 'REFUND' }); assert.equal(r.status, 400, 'niet meer dan betaald');
  assert.equal((await sup.c.post(`/api/admin/store/orders/${a1.id}/refund`, { amountCents: a1.amountCents, confirm: 'REFUND' })).status, 403);
  r = await o.c.post(`/api/admin/store/orders/${a1.id}/refund`, { amountCents: a1.amountCents, confirm: 'REFUND', note: 'klant herroept' }); assert.equal(r.status, 200);
  assert.ok((await srv.db.one('SELECT revoked_at FROM licenses WHERE id = $1', [lic])).revoked_at, 'licentie ingetrokken');
  assert.equal((await adm.c.get('/api/shop/orders/' + a1.id)).data.order.status, 'refunded');
  assert.equal((await o.c.post(`/api/admin/store/orders/${a1.id}/refund`, { amountCents: 1, confirm: 'REFUND' })).status, 409, 'geen tweede terugbetaling');
  // omzet (testbestellingen apart)
  r = await sup.c.get('/api/admin/store/revenue?test=1'); assert.equal(r.status, 200); assert.ok(r.data.total.received >= a1.amountCents); assert.ok(r.data.total.refunded >= a1.amountCents);
  r = await sup.c.get('/api/admin/store/revenue'); assert.equal(r.data.total.received, 0, 'testbestellingen tellen niet mee als echte omzet');
  // export
  assert.equal((await sup.c.get('/api/admin/store/orders.csv')).status, 403);
  r = await o.c.get('/api/admin/store/orders.csv'); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/csv/);
  const csv = r.data.toString('utf8'); assert.ok(csv.includes(a1.orderNo)); assert.ok(csv.includes('refunded')); assert.ok(csv.split('\n')[0].includes('order_no;'));
});

test('producten: prijs, naam en toegangsrechten in beheer; bestaande bestelling houdt haar bedrag', async () => {
  const o = await makeOwner(); const adm = await makeStaff('fien', 'admin'); const sup = await makeStaff('frits', 'support');
  const ord = (await adm.c.post('/api/shop/orders', { productId: 'standard', consent: CONSENT })).data.order;
  const p = (await o.c.get('/api/admin/products')).data.products.find(x => x.id === 'standard');
  const upd = { name: 'Standard Edition', priceCents: p.price_cents + 500, licenseTypeId: p.license_type_id, description: 'Nieuwe tekst', features: 'Alle routes\nCloud save', sort: 2 };
  assert.equal((await sup.c.put('/api/admin/products/standard', upd)).status, 403);
  assert.equal((await adm.c.put('/api/admin/products/standard', { ...upd, licenseTypeId: 'bestaat-niet' })).status, 400);
  assert.equal((await adm.c.put('/api/admin/products/standard', { ...upd, priceCents: -1 })).status, 400);
  let r = await adm.c.put('/api/admin/products/standard', upd); assert.equal(r.status, 200);
  r = await adm.c.get('/api/shop/products'); const s = r.data.products.find(x => x.id === 'standard'); assert.equal(s.price_cents, p.price_cents + 500); assert.deepEqual(s.features, ['Alle routes', 'Cloud save']);
  assert.equal((await adm.c.get('/api/shop/orders/' + ord.id)).data.order.amountCents, p.price_cents, 'bedrag van een lopende bestelling verandert niet');
  r = await o.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { amountCents: p.price_cents, reference: ord.reference }); assert.equal(r.status, 200);
  await adm.c.put('/api/admin/products/standard', { ...upd, priceCents: p.price_cents });
});

test('winkel sluiten mag elke beheerder; daarna geen nieuwe bestellingen, open bestellingen blijven bevestigbaar', async () => {
  const o = await makeOwner(); const adm = await makeStaff('gijs', 'admin'); const sup = await makeStaff('greet', 'support');
  const ord = (await adm.c.post('/api/shop/orders', { productId: 'standard', consent: CONSENT })).data.order;
  assert.equal((await sup.c.post('/api/admin/store/close')).status, 403);
  assert.equal((await adm.c.post('/api/admin/store/close')).status, 200);
  let r = await adm.c.post('/api/shop/orders', { productId: 'standard', consent: CONSENT }); assert.equal(r.status, 403); assert.equal(r.data.error, 'shop_closed');
  r = await o.c.post(`/api/admin/store/orders/${ord.id}/confirm`, { amountCents: ord.amountCents, reference: ord.reference }); assert.equal(r.status, 200);
  assert.equal((await o.c.get('/api/admin/store')).data.mode, 'closed');
});

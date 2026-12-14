// 9.4.1 echte verkoop: alleen met PAYMENTS_ALLOW_LIVE + bankgegevens + verkopergegevens + volledig afgevinkte checklist.
// Databronnen zonder commerciële toestemming worden dan geweigerd. (Tijdelijke testdatabase; voorbeeld-IBAN uit bankdocumentatie.)
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import { startTestServer, client, registerVerified } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { CHECKLIST } from '../src/routes/store.mjs';

let srv, o;
before(async () => {
  srv = await startTestServer({ PAYMENTS_ALLOW_LIVE: 'yes-i-have-checked-all-commercial-licenses', RW_OPENMETEO_KEY: '' });
  const c = client(srv.url);
  let r = await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 201);
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' });
  r = await c.post('/api/me/mfa/setup'); const secret = unbase32(r.data.secret); await c.post('/api/me/mfa/enable', { code: totp(secret) });
  o = { c, code: () => totp(secret) };
});
after(async () => { await srv?.stop(); });

const SELLER = { name: 'Testverkoper', address: 'Teststraat 1, 8400 Oostende', country: 'BE', email: 'shop@example.test', companyNo: '0000.000.000', vatNote: 'Prijzen incl. btw', payWithinDays: 10 };

test('live openen pas als alles in orde is; daarna kan een speler bestellen en de demo één keer krijgen', async () => {
  let r = await o.c.put('/api/admin/store/bank', { beneficiary: 'Testverkoper', iban: 'BE68539007547034', code: o.code() }); assert.equal(r.status, 200);
  r = await o.c.post('/api/admin/store/open', { mode: 'live', code: o.code() }); assert.equal(r.status, 409); assert.deepEqual(r.data.missing.sort(), ['checklist', 'seller']);
  r = await o.c.put('/api/admin/store/seller', SELLER); assert.equal(r.status, 200); assert.equal(r.data.complete, true);
  const items = Object.fromEntries(CHECKLIST.map(i => [i.id, { done: true, note: 'nagekeken (test)' }])); items.privacy.done = false;
  r = await o.c.put('/api/admin/store/checklist', { items }); assert.deepEqual(r.data.open, ['privacy']);
  r = await o.c.post('/api/admin/store/open', { mode: 'live', code: o.code() }); assert.equal(r.status, 409, 'één open punt blokkeert'); assert.deepEqual(r.data.openItems, ['privacy']);
  items.privacy.done = true; await o.c.put('/api/admin/store/checklist', { items });
  r = await o.c.post('/api/admin/store/open', { mode: 'live', code: o.code() }); assert.equal(r.status, 200); assert.equal(r.data.mode, 'live');

  const p = await registerVerified(srv, 'speler');
  r = await p.c.get('/api/shop/products'); assert.equal(r.data.open, true); assert.equal(r.data.testMode, false); assert.equal(r.data.seller.name, SELLER.name);
  r = await p.c.post('/api/shop/orders', { productId: 'standard', consent: { terms: true, immediate: true } }); assert.equal(r.status, 200);
  assert.equal(r.data.order.test, false); assert.equal(r.data.order.instructions.payWithinDays, 10); assert.equal(r.data.order.instructions.test, false);
  assert.doesNotMatch(srv.lastMail(p.email).text, /TEST/);
  // onbevestigd e-mailadres kan niet bestellen
  const u = await registerVerified(srv, 'nietbevestigd', { verify: false });
  assert.equal((await u.c.post('/api/shop/orders', { productId: 'standard', consent: { terms: true, immediate: true } })).status, 403);
  // gratis demo: meteen actief, één keer
  r = await p.c.post('/api/shop/orders', { productId: 'demo', consent: { terms: true } }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.order.status, 'license_active');
  r = await p.c.post('/api/shop/orders', { productId: 'demo', consent: { terms: true } }); assert.equal(r.status, 409); assert.equal(r.data.error, 'already_claimed');
  r = await p.c.get('/api/licenses/check'); assert.equal(r.data.valid, true);
  // speler kan zijn eigen betaling nooit bevestigen
  const oid = (await p.c.get('/api/shop/orders')).data.orders.find(x => x.status === 'awaiting_payment').id;
  assert.equal((await p.c.post(`/api/admin/store/orders/${oid}/confirm`, { amountCents: 1, reference: '' })).status, 403);
  // echte omzet apart van testomzet
  r = await o.c.get('/api/admin/store/revenue'); assert.equal(r.data.open.n, 1);
});

test('live verkoop: databronnen zonder commerciële toestemming worden geweigerd', async () => {
  let b = await srv.app.store.blockedSources();
  for (const id of ['irail', 'ovflow', 'wheaterflow', 'open-meteo']) assert.ok(b.has(id), id + ' geblokkeerd');
  for (const id of ['ovapi-gtfs', 'gtfs-de']) assert.ok(!b.has(id), id + ' toegestaan');
  let r = await o.c.put('/api/admin/store/sources', { sources: { irail: { granted: true, note: '' } } }); assert.equal(r.status, 400, 'toestemming zonder toelichting geweigerd');
  r = await o.c.put('/api/admin/store/sources', { sources: { irail: { granted: true, note: 'schriftelijke toestemming, 2026-12-01, map contracten' } } }); assert.equal(r.status, 200);
  b = await srv.app.store.blockedSources(); assert.ok(!b.has('irail'));
  r = await o.c.get('/api/admin/store'); assert.ok(r.data.blocked.includes('ovflow')); assert.ok(r.data.sources.find(s => s.id === 'irail').granted);
  await o.c.post('/api/admin/store/close'); b = await srv.app.store.blockedSources(); assert.equal(b.size, 0, 'buiten live verkoop niets geblokkeerd');
});

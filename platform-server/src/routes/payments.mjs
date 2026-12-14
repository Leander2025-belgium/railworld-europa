// Betalingen – VOORBEREID, in 9.4 uitsluitend in testmodus.
//  - Provider 'test' (standaard): geen geld, geen externe dienst. Alleen beheerders kunnen een testbetaling afronden,
//    zodat niemand via de testkassa een gratis licentie kan aanmaken.
//  - Mollie (API v2) of Stripe (Checkout) met TESTsleutels. Livesleutels weigert config.mjs zolang PAYMENTS_ALLOW_LIVE niet
//    door de eigenaar gezet is (na controle van de commerciële licenties van alle assets, API's en databronnen).
// Licenties worden pas toegekend na een geverifieerde betaling: Stripe-webhooks met HMAC-handtekening, Mollie-webhooks door
// de betaling opnieuw bij Mollie op te vragen (Mollie ondertekent webhooks niet). Idempotent via webhook_events en een
// statusovergang die maar één keer kan slagen.
import crypto from 'node:crypto';
import { HttpError, bad, forbidden, notFound, readBody, safeEqual } from '../http.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COUNTRY = /^[A-Z]{2}$/;

// Stripe-Signature: t=<unix>,v1=<hex hmac-sha256 van "t.payload">  (tolerantie 5 min)
export function verifyStripeSignature(payload, header, secret, now = Date.now(), tolerance = 300) {
  if (!header || !secret) return false; const parts = {}; const v1 = [];
  for (const kv of String(header).split(',')) { const [k, v] = kv.split('='); if (k === 't') parts.t = v; if (k === 'v1') v1.push(v); }
  if (!parts.t || !v1.length || Math.abs(now / 1000 - +parts.t) > tolerance) return false;
  const want = crypto.createHmac('sha256', secret).update(`${parts.t}.${payload}`).digest('hex'); return v1.some(s => safeEqual(s, want));
}
const fmtEUR = (c) => (c / 100).toFixed(2);

export function createProviders(cfg, fetchImpl = globalThis.fetch) {
  const P = cfg.payments;
  const req = async (url, opts) => { const r = await fetchImpl(url, { ...opts, signal: AbortSignal.timeout(10000) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new HttpError(502, 'payment_provider_error', j?.detail || j?.error?.message || `HTTP ${r.status}`); return j; };
  return {
    test: { test: true,
      async create(order, urls) { return { ref: 'test_' + order.id.slice(0, 8), checkoutUrl: `${urls.base}/shop/#test-checkout=${order.id}` }; },
      async refund() { return { ok: true }; } },
    mollie: { test: !/^live_/.test(P.mollieKey || ''),
      async create(order, urls, product) { const j = await req('https://api.mollie.com/v2/payments', { method: 'POST', headers: { Authorization: `Bearer ${P.mollieKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: { currency: order.currency, value: fmtEUR(order.amount_cents) }, description: `${product.name} (${order.id.slice(0, 8)})`, redirectUrl: `${urls.base}/shop/#order=${order.id}`, webhookUrl: `${urls.api}/payments/webhook/mollie`, metadata: { orderId: order.id } }) });
        return { ref: j.id, checkoutUrl: j._links?.checkout?.href }; },
      async fetch(id) { return req(`https://api.mollie.com/v2/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${P.mollieKey}` } }); },
      async refund(order) { return req(`https://api.mollie.com/v2/payments/${encodeURIComponent(order.provider_ref)}/refunds`, { method: 'POST', headers: { Authorization: `Bearer ${P.mollieKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: { currency: order.currency, value: fmtEUR(order.amount_cents) } }) }); } },
    stripe: { test: !/^sk_live_/.test(P.stripeKey || ''),
      async create(order, urls, product) { const f = new URLSearchParams({ mode: 'payment', client_reference_id: order.id, success_url: `${urls.base}/shop/#order=${order.id}`, cancel_url: `${urls.base}/shop/#order=${order.id}`,
          'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': order.currency.toLowerCase(), 'line_items[0][price_data][unit_amount]': String(order.amount_cents), 'line_items[0][price_data][product_data][name]': product.name, 'metadata[orderId]': order.id });
        const j = await req('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: `Bearer ${P.stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': 'order-' + order.id }, body: f });
        return { ref: j.id, checkoutUrl: j.url }; },
      async refund(order) { const s = await req(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(order.provider_ref)}`, { headers: { Authorization: `Bearer ${P.stripeKey}` } });
        return req('https://api.stripe.com/v1/refunds', { method: 'POST', headers: { Authorization: `Bearer ${P.stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': 'refund-' + order.id }, body: new URLSearchParams({ payment_intent: s.payment_intent }) }); } },
  };
}

export function registerPaymentRoutes(app, { fetchImpl } = {}) {
  const { router: r, deps: { cfg, db } } = app; const L = app.licenses;
  const providers = createProviders(cfg, fetchImpl); const prov = () => providers[cfg.payments.provider] || providers.test;
  const urls = { base: cfg.publicUrl, api: cfg.apiPublicUrl };
  const shopOpen = async () => (await app.settings()).shop?.enabled === true;

  // verwerking van een geverifieerde betaling – kan maar één keer slagen (statusovergang in één UPDATE)
  async function markPaid(orderId, source) {
    let uid = null;
    const out = await db.tx(async t => {
      const o = await t.one(`UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1 AND status IN ('created','pending') RETURNING id, user_id, product_id, discount_code`, [orderId]);
      if (!o) return { already: true };
      const p = await t.one('SELECT license_type_id, days FROM products WHERE id = $1', [o.product_id]);
      if (o.discount_code) await t.q('UPDATE discount_codes SET uses = uses + 1 WHERE code = $1', [o.discount_code]);
      let lic = null; if (o.user_id) { lic = await L.grant({ userId: o.user_id, typeId: p.license_type_id, days: p.days, source: 'purchase', actorId: null, orderId: o.id, t }); await t.q('UPDATE orders SET license_id = $2 WHERE id = $1', [o.id, lic.id]); }
      await t.q(`INSERT INTO audit_log (action, target_type, target_id, data) VALUES ('payment.paid', 'order', $1, $2)`, [o.id, JSON.stringify({ source })]);
      uid = o.user_id; return { paid: true, license: lic };
    });
    if (uid) app.invalidateUser?.(uid); return out;
  }
  const setStatus = (id, st) => db.q(`UPDATE orders SET status = $2 WHERE id = $1 AND status IN ('created','pending')`, [id, st]);
  app.payments = { markPaid };

  r.get('/api/shop/products', async () => ({ enabled: await shopOpen(), provider: cfg.payments.provider, testMode: prov().test !== false || !cfg.payments.allowLive,
    products: await db.all(`SELECT p.id, p.name, p.description, p.price_cents, p.currency, p.days, p.license_type_id, t.name AS license_name FROM products p JOIN license_types t ON t.id = p.license_type_id WHERE p.active ORDER BY p.price_cents`) }), { public: true });

  r.post('/api/shop/orders', async (ctx) => {
    if (!(await shopOpen())) throw new HttpError(403, 'shop_closed', 'de winkel is (nog) niet geopend');
    const b = ctx.body; const p = await db.one('SELECT * FROM products WHERE id = $1 AND active', [String(b.productId || '')]); if (!p) throw notFound('unknown_product');
    let amount = p.price_cents, dc = null;
    if (b.discountCode) { const d = await db.one(`SELECT * FROM discount_codes WHERE code = $1 AND active AND (expires_at IS NULL OR expires_at > now()) AND (max_uses IS NULL OR uses < max_uses)`, [String(b.discountCode).slice(0, 40)]);
      if (!d) throw bad('invalid_discount', 'kortingscode ongeldig of verlopen'); dc = d.code; amount = d.percent ? Math.round(amount * (100 - d.percent) / 100) : Math.max(0, amount - d.amount_cents); }
    const bl = b.billing || {}; const billing = { name: String(bl.name || '').slice(0, 120), country: COUNTRY.test(bl.country) ? bl.country : null, address: String(bl.address || '').slice(0, 300), vat: String(bl.vat || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 20) || null, company: String(bl.company || '').slice(0, 120) || null };
    const o = await db.one(`INSERT INTO orders (user_id, product_id, amount_cents, currency, discount_code, provider, test_mode, billing) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [ctx.user.user_id, p.id, amount, p.currency, dc, cfg.payments.provider, prov().test !== false, billing]);
    if (amount === 0) { const res = await markPaid(o.id, 'free_discount'); return { orderId: o.id, status: 'paid', license: res.license }; }
    const c = await prov().create(o, urls, p); await db.q(`UPDATE orders SET provider_ref = $2, status = 'pending' WHERE id = $1`, [o.id, c.ref]);
    await app.audit(ctx, 'shop.order', 'order', o.id, { product: p.id, amount }); return { orderId: o.id, status: 'pending', checkoutUrl: c.checkoutUrl, testMode: o.test_mode };
  }, { auth: true, verified: true, rate: { name: 'order', rps: 0.05, burst: 5 } });
  r.get('/api/shop/orders', async (ctx) => ({ orders: await db.all('SELECT o.id, o.product_id, p.name, o.amount_cents, o.currency, o.status, o.test_mode, o.created_at, o.paid_at, o.refunded_at FROM orders o JOIN products p ON p.id = o.product_id WHERE o.user_id = $1 ORDER BY o.created_at DESC', [ctx.user.user_id]) }), { auth: true });
  r.get('/api/shop/orders/:id', async (ctx) => { if (!UUID.test(ctx.params.id)) throw notFound(); const o = await db.one('SELECT id, product_id, amount_cents, currency, status, test_mode, billing, created_at, paid_at, refunded_at FROM orders WHERE id = $1 AND user_id = $2', [ctx.params.id, ctx.user.user_id]); if (!o) throw notFound(); return { order: o }; }, { auth: true });

  // testkassa: alleen beheerders kunnen een testbetaling laten slagen/mislukken (end-to-end test van de flow)
  r.post('/api/payments/test/:id/complete', async (ctx) => {
    if (cfg.payments.provider !== 'test') throw notFound(); if (!UUID.test(ctx.params.id)) throw notFound();
    const o = await db.one('SELECT id, provider FROM orders WHERE id = $1', [ctx.params.id]); if (!o || o.provider !== 'test') throw notFound();
    const out = ctx.body.outcome === 'failed' ? 'failed' : ctx.body.outcome === 'canceled' ? 'canceled' : 'paid';
    if (out !== 'paid') { await setStatus(o.id, out); await app.audit(ctx, 'payment.test.' + out, 'order', o.id); return { ok: true, status: out }; }
    const res = await markPaid(o.id, 'test_by_' + ctx.user.user_id); await app.audit(ctx, 'payment.test.paid', 'order', o.id); return { ok: true, status: 'paid', ...res };
  }, { auth: 'admin' });

  // webhooks: idempotent (zelfde event-id = geen tweede verwerking)
  const once = async (provider, eventId) => (await db.q('INSERT INTO webhook_events (provider, event_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [provider, eventId])).rowCount === 1;
  r.post('/api/payments/webhook/stripe', async (ctx) => {
    const raw = (await readBody(ctx.req, 512 * 1024)).toString('utf8');
    if (!verifyStripeSignature(raw, ctx.req.headers['stripe-signature'], cfg.payments.stripeWebhookSecret)) throw forbidden('bad_signature');
    const ev = JSON.parse(raw); if (!(await once('stripe', ev.id))) return { ok: true, duplicate: true };
    const s = ev.data?.object || {}; const orderId = s.client_reference_id || s.metadata?.orderId; if (!UUID.test(String(orderId))) return { ok: true, ignored: true };
    if (ev.type === 'checkout.session.completed' && s.payment_status === 'paid') await markPaid(orderId, 'stripe:' + ev.id);
    else if (ev.type === 'checkout.session.expired') await setStatus(orderId, 'expired');
    await db.q('UPDATE webhook_events SET result = $3 WHERE provider = $1 AND event_id = $2', ['stripe', ev.id, ev.type]); return { ok: true };
  }, { public: true, rawBody: true, duringMaintenance: true });
  r.post('/api/payments/webhook/mollie', async (ctx) => {
    const id = new URLSearchParams((await readBody(ctx.req, 8 * 1024)).toString()).get('id'); if (!/^tr_[A-Za-z0-9]{4,40}$/.test(String(id))) throw bad('invalid_id');
    const o = await db.one(`SELECT id FROM orders WHERE provider = 'mollie' AND provider_ref = $1`, [id]); if (!o) return { ok: true, ignored: true }; // onbekend: 200 zodat Mollie niet blijft proberen
    const pay = await providers.mollie.fetch(id); // verificatie: status rechtstreeks bij Mollie opvragen met onze sleutel
    if (pay.metadata?.orderId !== o.id) return { ok: true, ignored: true };
    if (pay.status === 'paid') await markPaid(o.id, 'mollie:' + id); else if (['failed', 'canceled', 'expired'].includes(pay.status)) await setStatus(o.id, pay.status);
    return { ok: true };
  }, { public: true, rawBody: true, duringMaintenance: true });

  // ---------------------------------------------------------------- beheer: bestellingen, terugbetalingen, producten, kortingscodes
  r.get('/api/admin/orders', async (ctx) => ({ orders: await db.all(`SELECT o.id, o.product_id, o.amount_cents, o.currency, o.status, o.provider, o.test_mode, o.discount_code, o.billing, o.created_at, o.paid_at, o.refunded_at, u.email
    FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE ($1 = '' OR o.status = $1) ORDER BY o.created_at DESC LIMIT 300`, [ctx.url.searchParams.get('status') || '']) }), { auth: 'support' });
  r.post('/api/admin/orders/:id/refund', async (ctx) => {
    if (!UUID.test(ctx.params.id)) throw notFound(); const o = await db.one(`SELECT * FROM orders WHERE id = $1 AND status = 'paid'`, [ctx.params.id]); if (!o) throw bad('not_refundable', 'alleen betaalde bestellingen');
    await (providers[o.provider] || providers.test).refund(o);
    await db.tx(async t => { await t.q(`UPDATE orders SET status = 'refunded', refunded_at = now() WHERE id = $1`, [o.id]);
      if (o.license_id) { await t.q(`UPDATE licenses SET revoked_at = now(), revoke_reason = 'refunded' WHERE id = $1 AND revoked_at IS NULL`, [o.license_id]); await L.history(t, o.license_id, o.user_id, 'revoke', { reason: 'refunded', order: o.id }, ctx.user.user_id); } });
    app.invalidateContent?.(); await app.audit(ctx, 'admin.order.refund', 'order', o.id); return { ok: true };
  }, { auth: 'admin' });
  r.put('/api/admin/products/:id', async (ctx) => { const b = ctx.body; const id = ctx.params.id; if (!/^[a-z0-9_-]{2,40}$/.test(id)) throw bad('invalid_id');
    const price = Number(b.priceCents); if (!Number.isInteger(price) || price < 0 || price > 1e7) throw bad('invalid_price');
    await db.q(`INSERT INTO products (id, name, license_type_id, days, price_cents, currency, active, description) VALUES ($1,$2,$3,$4,$5,'EUR',$6,$7)
      ON CONFLICT (id) DO UPDATE SET name = $2, license_type_id = $3, days = $4, price_cents = $5, active = $6, description = $7`, [id, String(b.name || id).slice(0, 100), String(b.licenseTypeId), b.days ? Math.min(36500, Math.max(1, +b.days | 0)) : null, price, b.active !== false, String(b.description || '').slice(0, 500)]);
    await app.audit(ctx, 'admin.product', 'product', id, { price }); return { ok: true }; }, { auth: 'admin' });
  r.get('/api/admin/products', async () => ({ products: await db.all('SELECT * FROM products ORDER BY id') }), { auth: 'support' });
  r.get('/api/admin/discounts', async () => ({ discounts: await db.all('SELECT * FROM discount_codes ORDER BY code') }), { auth: 'support' });
  r.put('/api/admin/discounts/:code', async (ctx) => { const b = ctx.body; const code = ctx.params.code; if (!/^[A-Za-z0-9_-]{3,40}$/.test(code)) throw bad('invalid_code');
    const pct = b.percent ? Math.min(100, Math.max(1, +b.percent | 0)) : null; const amt = pct ? null : Math.max(1, +b.amountCents | 0);
    await db.q(`INSERT INTO discount_codes (code, percent, amount_cents, max_uses, expires_at, active) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (code) DO UPDATE SET percent = $2, amount_cents = $3, max_uses = $4, expires_at = $5, active = $6`,
      [code, pct, amt, b.maxUses ? +b.maxUses | 0 : null, b.expiresAt ? new Date(b.expiresAt) : null, b.active !== false]); await app.audit(ctx, 'admin.discount', 'discount', code); return { ok: true }; }, { auth: 'admin' });
}

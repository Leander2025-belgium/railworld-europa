// 9.4.1 RailWorld Store – bestellen en betalen via handmatige bankoverschrijving.
//
// Stroom: speler (ingelogd, e-mail bevestigd) bestelt → krijgt bestelnummer, gestructureerde mededeling, exact bedrag en de
// bankgegevens van de eigenaar → betaalt zelf via de bank → de eigenaar controleert zijn rekening en bevestigt in het
// Control Center → betaling geregistreerd + licentie automatisch aan het account gekoppeld (geen code nodig) + bevestiging
// (+ e-mail als SMTP werkt) + auditlog.
//
// Veiligheid:
//  - Alleen beheerders (rol admin/owner, verplichte 2FA) kunnen een betaling als ontvangen registreren. Een speler kan dat
//    nooit, ook niet via een betalingsbewijs: zo'n bewijs is geen bevestigde betaling.
//  - Dubbele verwerking is onmogelijk: één statusovergang awaiting_payment → payment_received (UPDATE … WHERE status = …)
//    plus een unieke index op (order_id, kind) in order_payments.
//  - Bankgegevens, verkopergegevens, de commerciële checklist en het openen van de winkel: alleen de eigenaar, met een
//    verse 2FA-code voor bankgegevens en openen. Elke bestelling bewaart een momentopname van de instructies.
//  - Echte verkoop (modus 'live') vereist dezelfde poort als online betalingen: PAYMENTS_ALLOW_LIVE in de serverconfiguratie
//    (de eigenaar zet die zelf op de server), plus bankgegevens, verkopergegevens en een volledig afgevinkte checklist.
//    Zonder dat kan de winkel hoogstens in testmodus open, en dan kunnen alleen beheerders bestellen.
import crypto from 'node:crypto';
import { HttpError, bad, forbidden, notFound } from '../http.mjs';
import { ROLE_RANK } from '../app.mjs';
import { verifyTotp, openSecret } from '../auth.mjs';
import { orderConfirmationPdf } from '../pdf.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v) => { if (!UUID.test(String(v))) throw notFound(); return v; };
const str = (v, max) => String(v ?? '').trim().slice(0, max);

// ---------------------------------------------------------------- IBAN / BIC / gestructureerde mededeling
const IBAN_LEN = { AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27,
  LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27 };
export function normalizeIban(s) {
  const v = String(s || '').replace(/[\s-]+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return null;
  const want = IBAN_LEN[v.slice(0, 2)]; if (!want || want !== v.length) return null; // alleen SEPA-landen met gekende lengte
  const digits = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  let m = 0; for (const ch of digits) m = (m * 10 + (ch.charCodeAt(0) - 48)) % 97;
  return m === 1 ? v : null;
}
export const formatIban = (v) => v.replace(/(.{4})/g, '$1 ').trim();
export function normalizeBic(s) { const v = String(s || '').replace(/\s+/g, '').toUpperCase(); if (!v) return ''; return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v) ? v : null; }
// Belgische gestructureerde mededeling (OGM/VCS): 10 cijfers + controlegetal (rest bij deling door 97; 0 → 97)
export function newPaymentRef() { const base = String(crypto.randomInt(1, 1e10)).padStart(10, '0'); const c = Number(BigInt(base) % 97n) || 97; return base + String(c).padStart(2, '0'); }
export function paymentRefValid(d) { if (!/^\d{12}$/.test(d)) return false; const c = Number(BigInt(d.slice(0, 10)) % 97n) || 97; return c === +d.slice(10); }
export const formatRef = (d) => `+++${d.slice(0, 3)}/${d.slice(3, 7)}/${d.slice(7)}+++`;
export const refDigits = (s) => String(s || '').replace(/\D/g, '');

// ---------------------------------------------------------------- commerciële checklist (vóór echte verkoop)
export const CHECKLIST = [
  { id: 'assets', group: 'Assets en broncode', label: 'Licenties van alle 3D-modellen, texturen en geluiden gecontroleerd (assets/LICENSES.md): alleen CC0, CC BY (met naamsvermelding), MIT of Apache.' },
  { id: 'geodata', group: 'Assets en broncode', label: 'ODbL (OpenStreetMap/Overture): naamsvermelding in spel en website staat er; afgeleide data worden onder ODbL gedeeld wanneer ze apart verspreid worden.' },
  { id: 'source_code', group: 'Assets en broncode', label: 'Licentie voor de eigen broncode gekozen; licenties van three.js en de serverpakketten (MIT/ISC) nageleefd.' },
  { id: 'apis', group: 'Externe API’s', label: 'Voor elke live databron is commercieel gebruik toegestaan, of de bron staat uit (zie Databronnen hieronder; bronnen zonder toestemming schakelt de server automatisch uit).' },
  { id: 'trademarks', group: 'Externe API’s', label: 'Geen logo’s van vervoerders; geen suggestie van goedkeuring door NMBS, NS, DB, SNCF …' },
  { id: 'consumer_terms', group: 'Consumentenrechten', label: 'Algemene voorwaarden voor de verkoop gepubliceerd (prijs incl. btw, levering, wettelijke garantie, klachten, geschillen).' },
  { id: 'withdrawal', group: 'Consumentenrechten', label: 'Herroepingsrecht digitale inhoud: de koper stemt in met onmiddellijke levering en erkent het verlies van het herroepingsrecht (wordt bij elke bestelling gevraagd en bewaard).' },
  { id: 'privacy', group: 'Privacy', label: 'Privacyverklaring vermeldt bestellingen, betaalgegevens, bewaartermijn voor de boekhouding en de verwerkingsgrond.' },
  { id: 'tax', group: 'Belasting', label: 'Btw-regime bepaald (btw-plicht of vrijstellingsregeling kleine ondernemingen), btw-vermelding bij de prijzen correct, en facturen/boekhouding geregeld (OSS bij verkoop aan consumenten in andere EU-landen).' },
  { id: 'company', group: 'Ondernemingsgegevens', label: 'Ondernemingsnummer, adres en contact-e-mail ingevuld bij Verkopergegevens en correct.' },
  { id: 'bank', group: 'Ondernemingsgegevens', label: 'Bankgegevens nagekeken: de rekening staat op naam van de verkoper en ontvangt overschrijvingen met gestructureerde mededeling.' },
];
// bronnen die zonder extra toestemming commercieel bruikbaar zijn (zie server/hub/sources.mjs en docs/LICENSING-94.md)
export function commercialSourceOk(id, env = process.env) {
  if (id === 'ovapi-gtfs' || id === 'gtfs-de') return true;
  if (id === 'open-meteo') return !!env.RW_OPENMETEO_KEY; // betaald abonnement
  return false; // iRail, OVapi realtime, WeatherFlow, OVFlow, Wheaterflow: alleen met bevestigde toestemming van de eigenaar
}

const money = (c, cur = 'EUR', loc = 'nl-BE') => (c / 100).toLocaleString(loc, { style: 'currency', currency: cur });

export function registerStoreRoutes(app, { sources = {} } = {}) {
  const { router: r, deps: { cfg, db, mailer } } = app; const L = app.licenses;
  const isStaff = (u) => u && ROLE_RANK[u.role] >= ROLE_RANK.support;
  const auditT = (t, ctx, action, type, id, data = {}) => t.q('INSERT INTO audit_log (actor_id, action, target_type, target_id, data, ip_prefix) VALUES ($1,$2,$3,$4,$5,$6)',
    [ctx.user?.user_id || null, action, type, id == null ? null : String(id), JSON.stringify(data), ctx.ipPrefix]);
  const saveSetting = async (key, v, ctx) => { await db.q('INSERT INTO settings (key, value, updated_by) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now(), updated_by = $3', [key, v, ctx.user.user_id]); app.invalidateSettings(); };
  // verse 2FA-code van de beheerder zelf (stap-op voor gevoelige wijzigingen)
  const stepUp = async (ctx) => { const u = await db.one('SELECT totp_secret_enc FROM users WHERE id = $1', [ctx.user.user_id]);
    if (!u?.totp_secret_enc || !verifyTotp(openSecret(cfg, u.totp_secret_enc), ctx.body?.code)) throw new HttpError(401, 'invalid_code', 'geef een geldige 2FA-code uit je authenticator-app'); };

  const sellerComplete = (s) => !!(s.name && s.address && s.email && s.companyNo && s.vatNote);
  // toestand van de winkel: closed | test | live, met wat er ontbreekt voor echte verkoop
  async function state() {
    const s = await app.settings(); const bank = s.store_bank || {}, seller = s.store_seller || {}, cl = s.commercial_checklist || {}, shop = s.shop || {};
    const missing = [];
    if (!cfg.payments.allowLive) missing.push('payments_allow_live');
    if (!bank.iban || !bank.beneficiary) missing.push('bank');
    if (!sellerComplete(seller)) missing.push('seller');
    const openItems = CHECKLIST.filter(i => !cl[i.id]?.done).map(i => i.id); if (openItems.length) missing.push('checklist');
    const bankOk = !!(bank.iban && bank.beneficiary);
    const mode = !shop.enabled || !bankOk ? 'closed' : shop.mode === 'live' && !missing.length ? 'live' : 'test';
    return { mode, open: mode !== 'closed', missing, openItems, bank, seller, checklist: cl, shop, commercialSources: s.commercial_sources || {} };
  }
  // welke live databronnen de server moet weigeren (alleen bij echte verkoop)
  async function blockedSources() {
    const st = await state(); if (st.mode !== 'live') return new Set();
    return new Set(Object.keys(sources).filter(id => !commercialSourceOk(id) && !st.commercialSources[id]?.granted));
  }
  app.store = { state, blockedSources };

  const instructionsFor = (st, amount, currency, ref, test) => ({
    beneficiary: st.bank.beneficiary, iban: st.bank.iban, ibanFormatted: formatIban(st.bank.iban), bic: st.bank.bic || null, bankName: st.bank.bankName || null,
    amountCents: amount, currency, reference: formatRef(ref), referenceDigits: ref, payWithinDays: st.seller.payWithinDays || 14,
    seller: { name: st.seller.name || null, address: st.seller.address || null, companyNo: st.seller.companyNo || null, vatNo: st.seller.vatNo || null, email: st.seller.email || null },
    vatNote: st.seller.vatNote || null, extra: st.seller.extraInstructions || null, test: !!test });

  async function mailUser(userId, kind, vars) {
    try {
      const u = await db.one(`SELECT email, username, locale FROM users WHERE id = $1 AND status = 'active'`, [userId]); if (!u) return false;
      await mailer.send(kind, u.email, u.locale || 'nl', { name: u.username, ...vars }); return true;
    } catch (e) { app.metrics?.error?.(e, 'mail:' + kind); return false; }
  }
  const mailVars = (o) => { const i = o.instructions || {}; return { orderNo: o.order_no, product: o.product_snapshot?.name || o.product_id, amount: money(o.amount_cents, o.currency), beneficiary: i.beneficiary || '', iban: i.ibanFormatted || '',
    bic: i.bic || '–', reference: i.reference || '', days: String(i.payWithinDays || 14), confirmationNo: o.confirmation_no || '', link: `${cfg.publicUrl}/account/#orders`,
    test: i.test ? '\n\n*** TESTBESTELLING – NIET BETALEN / TEST ORDER – DO NOT PAY ***' : '', seller: [i.seller?.name, i.seller?.address, i.seller?.companyNo].filter(Boolean).join(' · ') }; };

  // ================================================================ 9.5 Store 3.0: herinneringen en automatisch annuleren
  // Alleen openstaande overschrijvingen (awaiting_payment). Dit zet NOOIT iets op betaald: betalingen bevestigt uitsluitend een beheerder.
  // Elke stap is een voorwaardelijke UPDATE (… AND status/reminders_sent = verwacht), dus twee gelijktijdige sweeps sturen niets dubbel.
  const TERMS0 = { reminderDays: [7], autoCancel: true, graceDays: 7 };
  const terms = async () => { const s = (await app.settings()).store_terms || {}; return { ...TERMS0, ...s, reminderDays: (Array.isArray(s.reminderDays) ? s.reminderDays : TERMS0.reminderDays).map(Number).filter(d => d > 0 && d <= 60).sort((a, b) => a - b).slice(0, 3) }; };
  const DAY = 86400000; const dueOf = (o) => new Date(new Date(o.created_at).getTime() + (+(o.instructions?.payWithinDays) || 14) * DAY);
  async function sweep(now = new Date()) {
    const T = await terms(); const out = { reminded: 0, cancelled: 0 };
    const open = await db.all(`SELECT * FROM orders WHERE status = 'awaiting_payment' AND provider = 'bank_transfer' ORDER BY created_at LIMIT 500`);
    for (const o of open) {
      const due = dueOf(o), age = (now - new Date(o.created_at)) / DAY;
      if (T.autoCancel && now.getTime() > due.getTime() + (+T.graceDays || 0) * DAY) {
        const c = await db.one(`UPDATE orders SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'automatisch: betaaltermijn verstreken', updated_at = now()
          WHERE id = $1 AND status = 'awaiting_payment' RETURNING *`, [o.id]); if (!c) continue;
        await db.q('INSERT INTO audit_log (actor_id, action, target_type, target_id, data) VALUES (NULL, $1, $2, $3, $4)', ['system.store.auto_cancel', 'order', o.id, JSON.stringify({ orderNo: o.order_no, due: due.toISOString() })]);
        if (o.user_id) await mailUser(o.user_id, 'order_cancelled', mailVars(c)); out.cancelled++; continue; }
      const k = o.reminders_sent || 0; if (k >= T.reminderDays.length || age < T.reminderDays[k] || now > due) continue;
      const u = await db.one(`UPDATE orders SET reminders_sent = $2, last_reminder_at = now(), updated_at = now() WHERE id = $1 AND status = 'awaiting_payment' AND reminders_sent = $3 RETURNING *`, [o.id, k + 1, k]); if (!u) continue;
      if (o.user_id) await mailUser(o.user_id, 'order_reminder', { ...mailVars(u), dueDate: due.toISOString().slice(0, 10), cancelNote: T.autoCancel ? ` (${T.graceDays} d)` : '' }); out.reminded++;
    }
    return out;
  }
  app.store.sweep = sweep; app.store.terms = terms;
  if (process.env.NODE_ENV !== 'test') { const tm = setInterval(() => sweep().catch(e => app.metrics?.error?.(e, 'store:sweep')), 3600000); tm.unref?.(); }

  // ================================================================ publiek / speler
  const productRows = () => db.all(`SELECT p.id, p.name, p.description, p.price_cents, p.currency, p.days, p.features, p.sort, p.highlight, p.license_type_id,
      t.name AS license_name, t.entitlements, t.device_limit, t.save_slots, t.default_days
    FROM products p JOIN license_types t ON t.id = p.license_type_id WHERE p.active AND t.active ORDER BY p.sort, p.price_cents`);
  r.get('/api/shop/products', async (ctx) => {
    const st = await state();
    const staff = isStaff(ctx.user); const canOrder = st.mode === 'live' || (st.mode === 'test' && staff);
    return { open: st.mode === 'live' || (st.mode === 'test' && staff), mode: st.mode === 'test' && !staff ? 'closed' : st.mode, testMode: st.mode !== 'live', canOrder,
      // oude veldnamen (9.4-clients)
      enabled: canOrder, provider: 'bank_transfer',
      vatNote: st.seller.vatNote || null, seller: st.mode === 'closed' ? null : { name: st.seller.name || null, companyNo: st.seller.companyNo || null, address: st.seller.address || null, email: st.seller.email || null, termsUrl: st.seller.termsUrl || null },
      products: await productRows() };
  }, { public: true });

  r.post('/api/shop/orders', async (ctx) => {
    const st = await state(); const staff = isStaff(ctx.user);
    if (st.mode === 'closed' || (st.mode === 'test' && !staff)) throw new HttpError(403, 'shop_closed', 'de winkel is (nog) niet geopend');
    const b = ctx.body || {}; const p = await db.one(`SELECT p.*, t.active AS type_active FROM products p JOIN license_types t ON t.id = p.license_type_id WHERE p.id = $1 AND p.active`, [str(b.productId, 40)]);
    if (!p || !p.type_active) throw notFound('unknown_product', 'onbekend product');
    let amount = p.price_cents, dc = null;
    if (b.discountCode) { const d = await db.one(`SELECT * FROM discount_codes WHERE code = $1 AND active AND (expires_at IS NULL OR expires_at > now()) AND (max_uses IS NULL OR uses < max_uses)`, [str(b.discountCode, 40)]);
      if (!d) throw bad('invalid_discount', 'kortingscode ongeldig of verlopen'); dc = d.code; amount = d.percent ? Math.round(amount * (100 - d.percent) / 100) : Math.max(0, amount - d.amount_cents); }
    const consent = { terms: b.consent?.terms === true, immediate: b.consent?.immediate === true, at: new Date().toISOString(), ipPrefix: ctx.ipPrefix };
    if (!consent.terms) throw bad('consent_required', 'ga akkoord met de verkoopvoorwaarden');
    if (amount > 0 && !consent.immediate) throw bad('consent_required', 'bevestig de onmiddellijke levering van digitale inhoud');
    const snap = { name: p.name, priceCents: p.price_cents, licenseTypeId: p.license_type_id, days: p.days, description: p.description };
    const test = st.mode !== 'live';

    // gratis editie (Demo) of 100 % korting: meteen geactiveerd, maar maar één keer per account en product
    if (amount === 0) {
      if (await db.one(`SELECT 1 FROM orders WHERE user_id = $1 AND product_id = $2 AND amount_cents = 0 AND status IN ('license_active','paid')`, [ctx.user.user_id, p.id])) throw new HttpError(409, 'already_claimed', 'je hebt deze gratis editie al');
      const out = await db.tx(async t => {
        const o = await t.one(`INSERT INTO orders (user_id, product_id, amount_cents, currency, discount_code, provider, test_mode, status, order_no, product_snapshot, consent, received_at, activated_at)
          VALUES ($1,$2,0,$3,$4,'free',$5,'license_active', 'RW-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('order_no_seq')::text, 6, '0'), $6, $7, now(), now()) RETURNING *`,
          [ctx.user.user_id, p.id, p.currency, dc, test, snap, consent]);
        if (dc) await t.q('UPDATE discount_codes SET uses = uses + 1 WHERE code = $1', [dc]);
        const lic = await L.grant({ userId: ctx.user.user_id, typeId: p.license_type_id, days: p.days ?? undefined, source: p.price_cents === 0 ? 'free' : 'purchase', actorId: ctx.user.user_id, orderId: o.id, t });
        await t.q('UPDATE orders SET license_id = $2, product_snapshot = product_snapshot || $3::jsonb WHERE id = $1', [o.id, lic.id, { licenseExtended: !!lic.extended }]);
        await auditT(t, ctx, 'shop.order.free', 'order', o.id, { product: p.id, orderNo: o.order_no });
        return { ...o, license_id: lic.id };
      });
      app.invalidateUser?.(ctx.user.user_id);
      return { ok: true, order: publicOrder(out), license: { id: out.license_id } };
    }

    const open = (await db.one(`SELECT count(*)::int n FROM orders WHERE user_id = $1 AND status = 'awaiting_payment'`, [ctx.user.user_id])).n;
    if (open >= 5) throw new HttpError(429, 'too_many_open_orders', 'je hebt al 5 openstaande bestellingen; betaal of annuleer er eerst een');
    let o = null;
    for (let i = 0; i < 6 && !o; i++) {
      const ref = newPaymentRef();
      try {
        o = await db.one(`INSERT INTO orders (user_id, product_id, amount_cents, currency, discount_code, provider, test_mode, status, order_no, payment_ref, instructions, product_snapshot, consent)
          VALUES ($1,$2,$3,$4,$5,'bank_transfer',$6,'awaiting_payment', 'RW-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('order_no_seq')::text, 6, '0'), $7, $8, $9, $10) RETURNING *`,
          [ctx.user.user_id, p.id, amount, p.currency, dc, test, ref, instructionsFor(st, amount, p.currency, ref, test), snap, consent]);
      } catch (e) { if (e.code !== '23505') throw e; } // botsende referentie (zeer zeldzaam): nieuwe trekken
    }
    if (!o) throw new HttpError(500, 'server_error', 'kon geen unieke referentie maken');
    await app.audit(ctx, 'shop.order', 'order', o.id, { product: p.id, amount, orderNo: o.order_no, test });
    if (await mailUser(ctx.user.user_id, 'order_placed', mailVars(o))) await db.q('UPDATE orders SET mail_sent_at = now() WHERE id = $1', [o.id]);
    return { ok: true, order: publicOrder(o) };
  }, { auth: true, verified: true, rate: { name: 'order', rps: 0.05, burst: 5 } });

  const publicOrder = (o) => ({ id: o.id, orderNo: o.order_no, productId: o.product_id, product: o.product_snapshot?.name || o.name || o.product_id, amountCents: o.amount_cents, currency: o.currency,
    status: o.status, method: o.provider, test: o.test_mode, reference: o.payment_ref ? formatRef(o.payment_ref) : null, instructions: o.status === 'awaiting_payment' ? o.instructions : null,
    seller: o.instructions?.seller || null, vatNote: o.instructions?.vatNote || null,
    createdAt: o.created_at, receivedAt: o.received_at || o.paid_at || null, activatedAt: o.activated_at || null, cancelledAt: o.cancelled_at || null, refundedAt: o.refunded_at || null,
    confirmationNo: o.confirmation_no || null, licenseId: o.license_id || null, cancelReason: o.cancel_reason || null });
  r.get('/api/shop/orders', async (ctx) => ({ orders: (await db.all(`SELECT o.*, p.name FROM orders o JOIN products p ON p.id = o.product_id WHERE o.user_id = $1 ORDER BY o.created_at DESC LIMIT 200`, [ctx.user.user_id])).map(publicOrder) }), { auth: true });
  r.get('/api/shop/orders/:id', async (ctx) => { const o = await db.one('SELECT o.*, p.name FROM orders o JOIN products p ON p.id = o.product_id WHERE o.id = $1 AND o.user_id = $2', [uuid(ctx.params.id), ctx.user.user_id]); if (!o) throw notFound();
    return { order: { ...publicOrder(o), instructions: o.instructions, consent: o.consent } }; }, { auth: true });
  // 9.7 Store 4.0: optionele PDF-bestelbevestiging (geen factuur) – alleen eigen bestellingen
  const sendPdf = (ctx, o) => { const buf = orderConfirmationPdf(o, { formatRef }); ctx.res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': buf.length, 'Content-Disposition': `attachment; filename="railworld-${String(o.order_no || 'bestelling').replace(/[^A-Za-z0-9-]/g, '')}.pdf"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); ctx.res.end(buf); };
  r.get('/api/shop/orders/:id/confirmation.pdf', async (ctx) => { const o = await db.one('SELECT * FROM orders WHERE id = $1 AND user_id = $2', [uuid(ctx.params.id), ctx.user.user_id]); if (!o || !o.order_no) throw notFound(); sendPdf(ctx, o); }, { auth: true });
  // de speler kan alleen een eigen, nog niet betaalde bestelling annuleren – nooit een betaling bevestigen
  r.post('/api/shop/orders/:id/cancel', async (ctx) => {
    const o = await db.one(`UPDATE orders SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'door klant', updated_at = now() WHERE id = $1 AND user_id = $2 AND status = 'awaiting_payment' RETURNING id, order_no`, [uuid(ctx.params.id), ctx.user.user_id]);
    if (!o) throw new HttpError(409, 'not_cancellable', 'alleen een openstaande bestelling kan geannuleerd worden');
    await app.audit(ctx, 'shop.order.cancel_by_customer', 'order', o.id, { orderNo: o.order_no }); return { ok: true };
  }, { auth: true });

  // ================================================================ beheer
  const S = { auth: 'support' }, A = { auth: 'admin' }, O = { auth: 'owner' };
  r.get('/api/admin/store', async () => { const st = await state();
    const src = Object.entries(sources).map(([id, s]) => ({ id, name: s.name, license: s.license, commercial: s.commercial, note: s.commercialNote, autoOk: commercialSourceOk(id), granted: st.commercialSources[id] || null }));
    return { mode: st.mode, missing: st.missing, openItems: st.openItems, shop: st.shop, allowLive: cfg.payments.allowLive, bank: st.bank, seller: st.seller, checklist: CHECKLIST.map(i => ({ ...i, state: st.checklist[i.id] || null })), sources: src,
      mail: cfg.mail.transport, blocked: [...(await blockedSources())] }; }, S);

  r.put('/api/admin/store/bank', async (ctx) => {
    await stepUp(ctx); const b = ctx.body;
    const beneficiary = str(b.beneficiary, 70); if (beneficiary.length < 2) throw bad('invalid_beneficiary', 'naam van de begunstigde ontbreekt');
    const iban = normalizeIban(b.iban); if (!iban) throw bad('invalid_iban', 'ongeldig IBAN (controlegetal of lengte klopt niet)');
    const bic = normalizeBic(b.bic); if (bic === null) throw bad('invalid_bic', 'ongeldige BIC');
    const prev = (await app.settings()).store_bank || {};
    const v = { beneficiary, iban, bic, bankName: str(b.bankName, 70) || null, updatedAt: new Date().toISOString() };
    await saveSetting('store_bank', v, ctx);
    await app.audit(ctx, 'admin.store.bank', 'setting', 'store_bank', { from: prev.iban ? { beneficiary: prev.beneficiary, iban: prev.iban, bic: prev.bic } : null, to: { beneficiary, iban, bic } });
    // melding aan alle eigenaars: een gewijzigd rekeningnummer moet altijd opvallen
    for (const u of await db.all(`SELECT email, username, locale FROM users WHERE role = 'owner' AND status = 'active'`)) {
      try { await mailer.send('security', u.email, u.locale || 'nl', { name: u.username, what: `De bankgegevens van de RailWorld-winkel zijn gewijzigd: ${beneficiary}, ${formatIban(iban)}${bic ? ', ' + bic : ''}.` }); } catch { }
    }
    return { ok: true, bank: { ...v, ibanFormatted: formatIban(iban) } };
  }, O);

  r.put('/api/admin/store/seller', async (ctx) => {
    const b = ctx.body; const email = str(b.email, 120); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('invalid_email');
    const days = b.payWithinDays == null || b.payWithinDays === '' ? 14 : Number(b.payWithinDays); if (!Number.isInteger(days) || days < 1 || days > 60) throw bad('invalid_days', 'betaaltermijn 1–60 dagen');
    const termsUrl = str(b.termsUrl, 300); if (termsUrl && !/^https:\/\/|^\//.test(termsUrl)) throw bad('invalid_url', 'link naar de voorwaarden moet met https:// of / beginnen');
    const v = { name: str(b.name, 120), address: str(b.address, 300), country: str(b.country, 2).toUpperCase(), email, companyNo: str(b.companyNo, 40), vatNo: str(b.vatNo, 40), vatNote: str(b.vatNote, 200),
      payWithinDays: days, extraInstructions: str(b.extraInstructions, 500), termsUrl };
    await saveSetting('store_seller', v, ctx); await app.audit(ctx, 'admin.store.seller', 'setting', 'store_seller', v); return { ok: true, seller: v, complete: sellerComplete(v) };
  }, O);

  r.put('/api/admin/store/checklist', async (ctx) => {
    const items = ctx.body?.items || {}; const cur = { ...((await app.settings()).commercial_checklist || {}) };
    for (const i of CHECKLIST) if (i.id in items) { const x = items[i.id] || {}; cur[i.id] = { done: x.done === true, note: str(x.note, 300), by: ctx.user.user_id, at: new Date().toISOString() }; }
    await saveSetting('commercial_checklist', cur, ctx); await app.audit(ctx, 'admin.store.checklist', 'setting', 'commercial_checklist', Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, v.done])));
    return { ok: true, open: CHECKLIST.filter(i => !cur[i.id]?.done).map(i => i.id) };
  }, O);

  r.put('/api/admin/store/sources', async (ctx) => {
    const cur = { ...((await app.settings()).commercial_sources || {}) };
    for (const [id, x] of Object.entries(ctx.body?.sources || {})) { if (!sources[id]) throw bad('unknown_source');
      if (x?.granted) { const note = str(x.note, 300); if (note.length < 5) throw bad('note_required', `beschrijf de toestemming voor ${id} (wie, wanneer, waar vastgelegd)`); cur[id] = { granted: true, note, by: ctx.user.user_id, at: new Date().toISOString() }; }
      else delete cur[id]; }
    await saveSetting('commercial_sources', cur, ctx); await app.audit(ctx, 'admin.store.sources', 'setting', 'commercial_sources', cur); return { ok: true };
  }, O);

  // 9.5: betaaltermijn-instellingen (herinneringen, automatisch annuleren); de termijn zelf staat bij de verkopergegevens (payWithinDays)
  r.get('/api/admin/store/terms', async () => ({ terms: await terms() }), A);
  r.put('/api/admin/store/terms', async (ctx) => { const b = ctx.body || {};
    const rd = Array.isArray(b.reminderDays) ? b.reminderDays.map(Number) : null; if (!rd || rd.length > 3 || rd.some(d => !Number.isInteger(d) || d < 1 || d > 60)) throw new HttpError(400, 'invalid_terms', 'herinneringen: maximaal 3, elk 1–60 dagen');
    const g = Number(b.graceDays); if (!Number.isInteger(g) || g < 0 || g > 60) throw new HttpError(400, 'invalid_terms', 'extra dagen: 0–60');
    const v = { reminderDays: [...new Set(rd)].sort((a, c) => a - c), autoCancel: !!b.autoCancel, graceDays: g }; await saveSetting('store_terms', v, ctx); await app.audit(ctx, 'admin.store.terms', 'setting', 'store_terms', v); return { ok: true, terms: v }; }, A);
  r.post('/api/admin/store/sweep', async (ctx) => { const r2 = await sweep(); await app.audit(ctx, 'admin.store.sweep', 'setting', 'store_terms', r2); return r2; }, A);
  r.post('/api/admin/store/open', async (ctx) => {
    await stepUp(ctx); const mode = ctx.body?.mode === 'live' ? 'live' : 'test'; const st = await state();
    if (!st.bank.iban || !st.bank.beneficiary) throw new HttpError(409, 'store_not_ready', 'stel eerst de bankgegevens in', { missing: ['bank'] });
    if (mode === 'live' && st.missing.length) throw new HttpError(409, 'store_not_ready', 'echte verkoop is nog niet toegestaan: ' + st.missing.join(', '), { missing: st.missing, openItems: st.openItems });
    const v = { enabled: true, mode, openedBy: ctx.user.user_id, openedAt: new Date().toISOString() };
    await saveSetting('shop', v, ctx); await app.audit(ctx, 'admin.store.open', 'setting', 'shop', { mode }); return { ok: true, mode: (await state()).mode };
  }, O);
  // sluiten mag elke beheerder (veilige richting); lopende bestellingen blijven gewoon bevestigbaar
  r.post('/api/admin/store/close', async (ctx) => { await saveSetting('shop', { enabled: false, closedBy: ctx.user.user_id, closedAt: new Date().toISOString() }, ctx); await app.audit(ctx, 'admin.store.close', 'setting', 'shop'); return { ok: true }; }, A);

  // ---------------------------------------------------------------- producten (edities): naam, prijs, beschrijving, licentietype (= toegangsrechten)
  r.get('/api/admin/products', async () => ({ products: await db.all('SELECT * FROM products ORDER BY sort, id') }), S);
  r.put('/api/admin/products/:id', async (ctx) => {
    const b = ctx.body; const id = ctx.params.id; if (!/^[a-z0-9_-]{2,40}$/.test(id)) throw bad('invalid_id');
    const price = Number(b.priceCents); if (!Number.isInteger(price) || price < 0 || price > 1e7) throw bad('invalid_price', 'prijs in cent, 0–10 000 000');
    const type = str(b.licenseTypeId, 40); if (!(await db.one('SELECT 1 FROM license_types WHERE id = $1', [type]))) throw bad('invalid_license_type');
    const days = b.days === '' || b.days == null ? null : Number(b.days); if (days !== null && (!Number.isInteger(days) || days < 1 || days > 36500)) throw bad('invalid_days');
    const features = (Array.isArray(b.features) ? b.features : String(b.features || '').split('\n')).map(x => str(x, 120)).filter(Boolean).slice(0, 12);
    const prev = await db.one('SELECT price_cents, name, active FROM products WHERE id = $1', [id]);
    await db.q(`INSERT INTO products (id, name, license_type_id, days, price_cents, currency, active, description, features, sort, highlight, updated_at) VALUES ($1,$2,$3,$4,$5,'EUR',$6,$7,$8,$9,$10, now())
      ON CONFLICT (id) DO UPDATE SET name = $2, license_type_id = $3, days = $4, price_cents = $5, active = $6, description = $7, features = $8, sort = $9, highlight = $10, updated_at = now()`,
      [id, str(b.name || id, 100), type, days, price, b.active !== false, str(b.description, 600), JSON.stringify(features), Number.isInteger(+b.sort) ? +b.sort : 100, b.highlight === true]);
    await app.audit(ctx, 'admin.product', 'product', id, { from: prev, price, type, active: b.active !== false }); return { ok: true };
  }, A);

  // ---------------------------------------------------------------- bestellingen
  const adminCols = `o.id, o.order_no, o.payment_ref, o.product_id, o.product_snapshot, o.amount_cents, o.currency, o.status, o.provider, o.test_mode, o.discount_code, o.created_at, o.received_at, o.paid_at,
    o.activated_at, o.cancelled_at, o.cancel_reason, o.refunded_at, o.confirmation_no, o.license_id, o.mail_sent_at, o.user_id, u.email, u.username`;
  r.get('/api/admin/store/orders', async (ctx) => {
    const sp = ctx.url.searchParams; const status = sp.get('status') || ''; const q = str(sp.get('q'), 80);
    const rows = await db.all(`SELECT ${adminCols}, (SELECT row_to_json(x) FROM (SELECT amount_cents, bank_date, payer_name, reference_seen, ref_override, note, recorded_at FROM order_payments WHERE order_id = o.id AND kind = 'payment') x) AS payment,
        (SELECT row_to_json(x) FROM (SELECT amount_cents, bank_date, note, recorded_at FROM order_payments WHERE order_id = o.id AND kind = 'refund') x) AS refund
      FROM orders o LEFT JOIN users u ON u.id = o.user_id
      WHERE ($1 = '' OR o.status = $1) AND ($2 = '' OR o.order_no ILIKE '%' || $2 || '%' OR o.payment_ref = regexp_replace($2, '\\D', '', 'g') OR u.email ILIKE '%' || $2 || '%')
      ORDER BY (o.status = 'awaiting_payment') DESC, o.created_at DESC LIMIT 500`, [status, q]);
    return { orders: rows.map(o => ({ ...o, reference: o.payment_ref ? formatRef(o.payment_ref) : null })) };
  }, S);

  async function activate(t, ctx, o) {
    const u = await t.one(`SELECT id FROM users WHERE id = $1 AND status = 'active'`, [o.user_id]);
    if (!u) return null; // account verwijderd/geblokkeerd: betaling blijft 'payment_received' (terugbetalen of later activeren)
    const snap = o.product_snapshot || {}; const type = snap.licenseTypeId || (await t.one('SELECT license_type_id FROM products WHERE id = $1', [o.product_id])).license_type_id;
    const lic = await L.grant({ userId: o.user_id, typeId: type, days: snap.days ?? undefined, source: 'purchase', actorId: ctx.user.user_id, orderId: o.id, t });
    await t.q(`UPDATE orders SET status = 'license_active', activated_at = now(), license_id = $2, product_snapshot = COALESCE(product_snapshot, '{}'::jsonb) || $3::jsonb, updated_at = now() WHERE id = $1`, [o.id, lic.id, { licenseExtended: !!lic.extended }]);
    await auditT(t, ctx, 'admin.store.license_activated', 'order', o.id, { license: lic.id, type, extended: !!lic.extended });
    return lic;
  }

  r.post('/api/admin/store/orders/:id/confirm', async (ctx) => {
    const id = uuid(ctx.params.id); const b = ctx.body || {};
    const o0 = await db.one(`SELECT * FROM orders WHERE id = $1`, [id]); if (!o0 || o0.provider !== 'bank_transfer') throw notFound();
    if (o0.status !== 'awaiting_payment') throw new HttpError(409, 'already_processed', `bestelling is al verwerkt (status ${o0.status})`, { status: o0.status });
    if (o0.user_id === ctx.user.user_id && ctx.user.role !== 'owner') throw forbidden('own_order', 'je kunt je eigen bestelling niet bevestigen');
    const amount = Number(b.amountCents); if (!Number.isInteger(amount) || amount !== o0.amount_cents) throw bad('amount_mismatch', `ontvangen bedrag moet exact ${money(o0.amount_cents, o0.currency)} zijn`);
    const seen = refDigits(b.reference); const note = str(b.note, 500); const override = b.refOverride === true;
    if (seen !== o0.payment_ref && !(override && note.length >= 5)) throw bad('reference_mismatch', 'mededeling komt niet overeen; vink "handmatig gekoppeld" aan en geef een toelichting');
    const bankDate = b.bankDate ? new Date(b.bankDate) : null; if (bankDate && (isNaN(bankDate) || bankDate > new Date(Date.now() + 86400e3))) throw bad('invalid_date');
    let lic = null, o = null;
    await db.tx(async t => {
      o = await t.one(`UPDATE orders SET status = 'payment_received', received_at = now(), paid_at = now(), confirmation_no = replace(order_no, 'RW-', 'RWB-'), updated_at = now()
        WHERE id = $1 AND status = 'awaiting_payment' RETURNING *`, [id]);
      if (!o) throw new HttpError(409, 'already_processed', 'bestelling is intussen al verwerkt');
      await t.q(`INSERT INTO order_payments (order_id, kind, amount_cents, currency, bank_date, payer_name, reference_seen, ref_override, note, recorded_by) VALUES ($1,'payment',$2,$3,$4,$5,$6,$7,$8,$9)`,
        [id, amount, o.currency, bankDate, str(b.payerName, 120) || null, seen || null, seen !== o.payment_ref, note || null, ctx.user.user_id]);
      if (o.discount_code) await t.q('UPDATE discount_codes SET uses = uses + 1 WHERE code = $1', [o.discount_code]);
      await auditT(t, ctx, 'admin.store.payment_confirmed', 'order', id, { orderNo: o.order_no, amount, refOverride: seen !== o.payment_ref, test: o.test_mode });
      lic = await activate(t, ctx, o);
    });
    if (o.user_id) app.invalidateUser?.(o.user_id); app.invalidateContent?.();
    const fin = await db.one('SELECT * FROM orders WHERE id = $1', [id]);
    let mailed = false; if (fin.user_id) { mailed = await mailUser(fin.user_id, 'order_paid', { ...mailVars(fin), licenseState: lic ? 'OK' : '–' }); if (mailed) await db.q('UPDATE orders SET mail_sent_at = now() WHERE id = $1', [id]); }
    await app.audit(ctx, 'admin.store.confirmation_sent', 'order', id, { mailed, confirmationNo: fin.confirmation_no });
    return { ok: true, status: fin.status, confirmationNo: fin.confirmation_no, license: lic, mailed };
  }, A);

  r.post('/api/admin/store/orders/:id/activate', async (ctx) => {
    const id = uuid(ctx.params.id); let lic = null, uid = null;
    await db.tx(async t => { const o = await t.one(`SELECT * FROM orders WHERE id = $1 AND status = 'payment_received' FOR UPDATE`, [id]); if (!o) throw new HttpError(409, 'not_activatable', 'alleen bij status "betaling ontvangen"');
      lic = await activate(t, ctx, o); if (!lic) throw new HttpError(409, 'account_inactive', 'account bestaat niet meer of is geblokkeerd'); uid = o.user_id; });
    app.invalidateUser?.(uid); app.invalidateContent?.(); return { ok: true, license: lic };
  }, A);

  r.post('/api/admin/store/orders/:id/cancel', async (ctx) => {
    const id = uuid(ctx.params.id); const reason = str(ctx.body?.reason, 200) || 'door beheerder';
    const o = await db.one(`UPDATE orders SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2, updated_at = now() WHERE id = $1 AND status IN ('awaiting_payment','created','pending') RETURNING order_no`, [id, reason]);
    if (!o) throw new HttpError(409, 'not_cancellable', 'alleen niet-betaalde bestellingen; gebruik "terugbetaling registreren" voor betaalde');
    await app.audit(ctx, 'admin.store.cancel', 'order', id, { reason, orderNo: o.order_no }); return { ok: true };
  }, A);
  r.post('/api/admin/store/orders/:id/reopen', async (ctx) => {
    const id = uuid(ctx.params.id);
    const o = await db.one(`UPDATE orders SET status = 'awaiting_payment', cancelled_at = NULL, cancel_reason = NULL, updated_at = now() WHERE id = $1 AND status = 'cancelled' AND provider = 'bank_transfer'
      AND NOT EXISTS (SELECT 1 FROM order_payments WHERE order_id = $1) RETURNING order_no`, [id]);
    if (!o) throw new HttpError(409, 'not_reopenable', 'alleen geannuleerde overschrijvingen zonder betaling'); await app.audit(ctx, 'admin.store.reopen', 'order', id, { orderNo: o.order_no }); return { ok: true };
  }, A);

  // terugbetaling registreren (de eigenaar betaalt zelf terug via de bank); licentie wordt ingetrokken of de verlenging teruggedraaid
  r.post('/api/admin/store/orders/:id/refund', async (ctx) => {
    const id = uuid(ctx.params.id); const b = ctx.body || {}; if (b.confirm !== 'REFUND') throw bad('confirm_required', 'typ REFUND ter bevestiging');
    const amount = Number(b.amountCents); const bankDate = b.bankDate ? new Date(b.bankDate) : null; if (bankDate && isNaN(bankDate)) throw bad('invalid_date');
    let uid = null;
    await db.tx(async t => {
      const o = await t.one(`SELECT * FROM orders WHERE id = $1 AND provider = 'bank_transfer' AND status IN ('payment_received','license_active') FOR UPDATE`, [id]);
      if (!o) throw new HttpError(409, 'not_refundable', 'alleen betaalde overschrijvingen (nog niet terugbetaald)');
      if (!Number.isInteger(amount) || amount < 1 || amount > o.amount_cents) throw bad('invalid_amount', `bedrag tussen 0,01 en ${money(o.amount_cents)}`);
      await t.q(`INSERT INTO order_payments (order_id, kind, amount_cents, currency, bank_date, note, recorded_by) VALUES ($1,'refund',$2,$3,$4,$5,$6)`, [id, amount, o.currency, bankDate, str(b.note, 500) || null, ctx.user.user_id]);
      await t.q(`UPDATE orders SET status = 'refunded', refunded_at = now(), updated_at = now() WHERE id = $1`, [id]);
      if (o.license_id) {
        const snap = o.product_snapshot || {};
        if (snap.licenseExtended && snap.days) await t.q(`UPDATE licenses SET expires_at = expires_at - ($2 || ' days')::interval WHERE id = $1 AND expires_at IS NOT NULL`, [o.license_id, String(snap.days)]);
        else await t.q(`UPDATE licenses SET revoked_at = now(), revoke_reason = 'refunded' WHERE id = $1 AND revoked_at IS NULL`, [o.license_id]);
        await L.history(t, o.license_id, o.user_id, snap.licenseExtended ? 'refund_shorten' : 'revoke', { reason: 'refunded', order: o.id }, ctx.user.user_id);
      }
      await auditT(t, ctx, 'admin.store.refund', 'order', id, { orderNo: o.order_no, amount, partial: amount < o.amount_cents }); uid = o.user_id;
    });
    if (uid) app.invalidateUser?.(uid); app.invalidateContent?.(); return { ok: true };
  }, A);

  // ---------------------------------------------------------------- omzet en export
  r.get('/api/admin/store/revenue', async (ctx) => {
    const test = ctx.url.searchParams.get('test') === '1';
    const months = await db.all(`SELECT to_char(date_trunc('month', p.recorded_at), 'YYYY-MM') AS month, sum(CASE WHEN p.kind = 'payment' THEN p.amount_cents ELSE 0 END)::int AS received,
        sum(CASE WHEN p.kind = 'refund' THEN p.amount_cents ELSE 0 END)::int AS refunded, count(*) FILTER (WHERE p.kind = 'payment')::int AS orders
      FROM order_payments p JOIN orders o ON o.id = p.order_id WHERE o.test_mode = $1 GROUP BY 1 ORDER BY 1 DESC LIMIT 36`, [test]);
    const products = await db.all(`SELECT o.product_id, count(*)::int AS orders, sum(p.amount_cents)::int AS received FROM order_payments p JOIN orders o ON o.id = p.order_id
      WHERE p.kind = 'payment' AND o.test_mode = $1 GROUP BY 1 ORDER BY 3 DESC`, [test]);
    const open = await db.one(`SELECT count(*)::int AS n, COALESCE(sum(amount_cents), 0)::int AS cents FROM orders WHERE status = 'awaiting_payment' AND test_mode = $1`, [test]);
    const tot = months.reduce((a, m) => ({ received: a.received + m.received, refunded: a.refunded + m.refunded }), { received: 0, refunded: 0 });
    return { test, months, products, open, total: { ...tot, net: tot.received - tot.refunded }, note: 'Bedragen zoals ontvangen (incl. eventuele btw). Geen boekhouding of btw-aangifte.' };
  }, S);

  const csvCell = (v) => { let s = v == null ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  r.get('/api/admin/store/orders.csv', async (ctx) => {
    const rows = await db.all(`SELECT o.order_no, o.created_at, o.status, o.test_mode, o.product_id, o.product_snapshot->>'name' AS product, o.amount_cents, o.currency, o.payment_ref, o.discount_code, u.email, u.username,
        o.received_at, o.activated_at, o.cancelled_at, o.cancel_reason, o.refunded_at, o.confirmation_no, p.bank_date, p.payer_name, r.amount_cents AS refunded_cents
      FROM orders o LEFT JOIN users u ON u.id = o.user_id LEFT JOIN order_payments p ON p.order_id = o.id AND p.kind = 'payment' LEFT JOIN order_payments r ON r.order_id = o.id AND r.kind = 'refund'
      WHERE o.provider IN ('bank_transfer','free') ORDER BY o.created_at`);
    const cols = ['order_no', 'created_at', 'status', 'test_mode', 'product_id', 'product', 'amount_cents', 'currency', 'payment_ref', 'discount_code', 'email', 'username', 'received_at', 'activated_at', 'cancelled_at', 'cancel_reason', 'refunded_at', 'confirmation_no', 'bank_date', 'payer_name', 'refunded_cents'];
    const csv = '﻿' + cols.join(';') + '\n' + rows.map(x => cols.map(c => csvCell(c === 'payment_ref' && x[c] ? formatRef(x[c]) : x[c])).join(';')).join('\n') + '\n';
    await app.audit(ctx, 'admin.store.export', 'orders', null, { rows: rows.length });
    ctx.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="railworld-bestellingen-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    ctx.res.end(csv);
  }, A);
  // 9.7 Store 4.0: voorbereiding boekhoudkundige export – één regel per geregistreerde betaling (+) of terugbetaling (−), bedragen zoals ontvangen.
  // Er wordt GEEN btw berekend: de btw-behandeling bepaalt de eigenaar/boekhouder (de kolom vat_note geeft de ingestelde btw-vermelding mee).
  r.get('/api/admin/store/journal.csv', async (ctx) => {
    const q = ctx.url.searchParams; const d = (k) => { const v = q.get(k); if (!v) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) throw bad('invalid_date'); return v; };
    const from = d('from'), to = d('to'), test = q.get('test') === '1';
    const rows = await db.all(`SELECT COALESCE(p.bank_date, p.recorded_at::date) AS booking_date, p.kind, CASE WHEN p.kind = 'refund' THEN -p.amount_cents ELSE p.amount_cents END AS amount_cents, p.currency,
        o.order_no, o.confirmation_no, o.payment_ref, o.product_id, o.product_snapshot->>'name' AS product, p.payer_name, o.instructions->>'vatNote' AS vat_note, p.recorded_at
      FROM order_payments p JOIN orders o ON o.id = p.order_id
      WHERE o.test_mode = $1 AND ($2::date IS NULL OR COALESCE(p.bank_date, p.recorded_at::date) >= $2::date) AND ($3::date IS NULL OR COALESCE(p.bank_date, p.recorded_at::date) <= $3::date)
      ORDER BY 1, p.recorded_at`, [test, from, to]);
    const cols = ['booking_date', 'kind', 'amount', 'currency', 'order_no', 'confirmation_no', 'structured_reference', 'product_id', 'product', 'payer_name', 'vat_note', 'recorded_at'];
    const val = (x, c) => c === 'amount' ? (x.amount_cents / 100).toFixed(2) : c === 'structured_reference' ? (x.payment_ref ? formatRef(x.payment_ref) : '') : c === 'booking_date' ? String(x.booking_date instanceof Date ? x.booking_date.toISOString().slice(0, 10) : x.booking_date).slice(0, 10) : x[c];
    const csv = '\ufeff' + cols.join(';') + '\n' + rows.map(x => cols.map(c => csvCell(val(x, c))).join(';')).join('\n') + '\n';
    await app.audit(ctx, 'admin.store.journal', 'orders', null, { rows: rows.length, from, to, test });
    ctx.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="railworld-journaal-${from || 'begin'}-${to || 'nu'}${test ? '-test' : ''}.csv"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); ctx.res.end(csv);
  }, A);
  r.get('/api/admin/store/orders/:id/confirmation.pdf', async (ctx) => { const o = await db.one('SELECT * FROM orders WHERE id = $1', [uuid(ctx.params.id)]); if (!o || !o.order_no) throw notFound(); sendPdf(ctx, o); }, S);
}

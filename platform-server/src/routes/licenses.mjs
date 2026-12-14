// RailWorld Licensing System 1.0 – volledig server-side.
// Een licentie (type + periode) geeft rechten (entitlements). De rechten van alle geldige licenties van een account worden samengevoegd.
// Codes, activatie (automatisch bij eerste gebruik of handmatig), verlengen, upgraden, intrekken, geschiedenis, apparaatlimieten
// en Ed25519-ondertekende offline licenties voor de desktopclients (de private sleutel blijft op de server).
import crypto from 'node:crypto';
import { HttpError, bad, notFound, sha256 } from '../http.mjs';
import { signingPublicKeyPem, subKey } from '../config.mjs';

const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // zonder 0/O/1/I
export function newLicenseCode() { const b = crypto.randomBytes(20); let s = ''; for (let i = 0; i < 20; i++) s += CODE_ALPHA[b[i] % CODE_ALPHA.length]; return 'RW-' + s.match(/.{5}/g).join('-'); }
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^RW/, '');
export const codeHash = (cfg, c) => crypto.createHmac('sha256', subKey(cfg, 'license-code')).update(normCode(c)).digest('hex');

export function createLicenseService(app) {
  const { cfg, db } = app.deps;
  const ACTIVE = `l.revoked_at IS NULL AND l.starts_at <= now() AND (l.expires_at IS NULL OR l.expires_at > now())`;
  const svc = {
    async history(t, licenseId, userId, action, data, actorId) { await (t || db).q('INSERT INTO license_history (license_id, user_id, action, data, actor_id) VALUES ($1,$2,$3,$4,$5)', [licenseId, userId, action, JSON.stringify(data || {}), actorId || null]); },
    async grant({ userId, typeId, days, source, actorId, codeId = null, orderId = null, t = null }) {
      const run = async (t) => {
        const ty = await t.one('SELECT id, default_days, active FROM license_types WHERE id = $1', [typeId]); if (!ty || !ty.active) throw bad('invalid_license_type', 'onbekend of inactief licentietype');
        const d = days === undefined ? ty.default_days : days;
        // zelfde type, tijdelijk, nog geldig → verlengen in plaats van een tweede licentie
        const same = d ? await t.one(`SELECT id, expires_at FROM licenses l WHERE user_id = $1 AND type_id = $2 AND ${ACTIVE} AND expires_at IS NOT NULL ORDER BY expires_at DESC LIMIT 1`, [userId, typeId]) : null;
        if (same) { const r = await t.one(`UPDATE licenses SET expires_at = expires_at + ($2 || ' days')::interval WHERE id = $1 RETURNING id, expires_at`, [same.id, String(d)]); await svc.history(t, same.id, userId, 'extend', { days: d, source, codeId, orderId }, actorId); return { id: r.id, extended: true, expiresAt: r.expires_at }; }
        const l = await t.one(`INSERT INTO licenses (user_id, type_id, source, expires_at, code_id, order_id, created_by) VALUES ($1,$2,$3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + ($4::int || ' days')::interval END, $5,$6,$7) RETURNING id, expires_at`,
          [userId, typeId, source, d ?? null, codeId, orderId, actorId]);
        await svc.history(t, l.id, userId, 'grant', { type: typeId, days: d ?? null, source, codeId, orderId }, actorId); return { id: l.id, expiresAt: l.expires_at };
      };
      const out = t ? await run(t) : await db.tx(run); app.invalidateUser?.(userId); return out;
    },
    async active(userId) { return db.all(`SELECT l.id, l.type_id, l.source, l.starts_at, l.expires_at, t.name, t.entitlements, t.device_limit, t.save_slots, t.rank FROM licenses l JOIN license_types t ON t.id = l.type_id WHERE l.user_id = $1 AND ${ACTIVE} AND t.active ORDER BY t.rank DESC`, [userId]); },
    // samengevoegde rechten + limieten. Ontwikkelmodus (alleen lokaal, nooit in productie) geeft alles.
    async entitlements(userId, ctx) {
      if (cfg.devMode && ctx && /^(127\.0\.0\.1|::1)$/.test(ctx.ip)) return { valid: true, dev: true, ent: new Set(['play', 'pack:*', 'train:*', 'dev', 'downloads:desktop']), deviceLimit: 99, saveSlots: 99, top: { type_id: 'dev-local', name: 'Lokale ontwikkelmodus' } };
      if (!userId) return { valid: false, ent: new Set(), deviceLimit: 0, saveSlots: 0, top: null };
      const ls = await svc.active(userId); const ent = new Set(); for (const l of ls) for (const e of l.entitlements) ent.add(e);
      return { valid: ls.length > 0 && ent.has('play'), ent, deviceLimit: Math.max(0, ...ls.map(l => l.device_limit)), saveSlots: Math.max(1, ...ls.map(l => l.save_slots), 1), top: ls[0] || null, licenses: ls };
    },
    async summary(userId) { const e = await svc.entitlements(userId); return { valid: e.valid, type: e.top?.type_id || null, name: e.top?.name || null, expiresAt: e.top?.expires_at || null, entitlements: [...e.ent].sort(), deviceLimit: e.deviceLimit, saveSlots: e.saveSlots }; },
    // apparaatactivatie: automatisch bij eerste gebruik zolang de limiet niet bereikt is
    async activateDevice(userId, deviceId, e) {
      if (!deviceId) throw new HttpError(400, 'no_device', 'geen apparaat in deze sessie'); if (e.dev) return { ok: true, dev: true };
      const top = e.licenses?.[0]; if (!top) throw new HttpError(403, 'no_license', 'geen geldige licentie');
      const ids = e.licenses.map(l => l.id);
      const have = await db.one(`SELECT 1 FROM license_activations WHERE device_id = $1 AND license_id = ANY($2::uuid[]) AND revoked_at IS NULL`, [deviceId, ids]);
      if (have) { db.q('UPDATE license_activations SET last_check = now() WHERE device_id = $1 AND license_id = ANY($2::uuid[])', [deviceId, ids]).catch(() => { }); return { ok: true }; }
      const used = (await db.one(`SELECT count(DISTINCT a.device_id)::int n FROM license_activations a JOIN devices d ON d.id = a.device_id WHERE a.license_id = ANY($1::uuid[]) AND a.revoked_at IS NULL AND d.revoked_at IS NULL`, [ids])).n;
      if (used >= e.deviceLimit) throw new HttpError(403, 'device_limit', `apparaatlimiet bereikt (${e.deviceLimit}); verwijder een apparaat in je account`, { limit: e.deviceLimit, used });
      await db.q(`INSERT INTO license_activations (license_id, device_id) VALUES ($1,$2) ON CONFLICT (license_id, device_id) DO UPDATE SET revoked_at = NULL, activated_at = now(), last_check = now()`, [top.id, deviceId]);
      await svc.history(null, top.id, userId, 'device_activate', { deviceId }, userId); return { ok: true, activated: true, used: used + 1, limit: e.deviceLimit };
    },
  };
  return svc;
}

// ---------------------------------------------------------------- toegang tot inhoud (gedeeld door authz en de game)
export function createContentIndex(manifest, routesIndex) {
  const routeCountry = new Map(), packOf = new Map(), trains = new Set();
  for (const p of manifest?.packs || []) { for (const r of p.routes || []) routeCountry.set(r, p.country || p.id); for (const f of p.files) packOf.set(f.p, p.id); if (p.id === 'trains') for (const f of p.files) { const m = /^assets\/trains\/([^/]+)\//.exec(f.p); if (m) trains.add(m[1]); } }
  for (const r of routesIndex?.routes || []) if (!routeCountry.has(r.id)) routeCountry.set(r.id, r.country || (r.countries || [])[0] || 'XX');
  const countries = new Set([...routeCountry.values()]);
  // pad (relatief aan de gamemap) → benodigde bron
  function resource(p) {
    let m;
    if ((m = /^data\/(?:routes|timetables)\/([a-z0-9-]+)(?:\.[a-z0-9.]+)$/.exec(p)) && m[1] !== 'index' && routeCountry.has(m[1])) return { kind: 'route', id: m[1], country: routeCountry.get(m[1]) };
    if ((m = /^data\/world\/lc\/([a-z0-9-]+)\./.exec(p)) && routeCountry.has(m[1])) return { kind: 'route', id: m[1], country: routeCountry.get(m[1]) };
    if ((m = /^assets\/trains\/([^/]+)\//.exec(p))) return { kind: 'train', id: m[1] };
    const pk = packOf.get(p); if (pk && countries.has(pk)) return { kind: 'pack', id: pk };
    return { kind: 'core' };
  }
  return { resource, routeCountry, trains, countries };
}
export function allowed(ent, res, flags, index) {
  if (!ent.has('play')) return false;
  const flag = flags?.get(`${res.kind}:${res.id}`); if (flag && !flag.enabled) return false; if (flag?.entitlement && !ent.has(flag.entitlement)) return false;
  if (ent.has('pack:*')) return true;
  switch (res.kind) {
    case 'core': return true;
    case 'route': return ent.has('route:' + res.id) || ent.has('pack:' + res.country);
    case 'train': return ent.has('train:*') || ent.has('train:' + res.id) || ent.has('pack:trains');
    case 'pack': if (ent.has('pack:' + res.id)) return true; for (const e of ent) if (e.startsWith('route:') && index?.routeCountry.get(e.slice(6)) === res.id) return true; return false; // stads/landdata: nodig voor een toegestane route in dat land
  }
  return false;
}

export function registerLicenseRoutes(app) {
  const { router: r, deps: { cfg, db } } = app; const L = app.licenses;
  r.get('/api/licenses', async (ctx) => ({
    licenses: await db.all(`SELECT l.id, l.type_id, t.name, l.source, l.starts_at, l.expires_at, l.revoked_at, l.revoke_reason, l.created_at,
      (l.revoked_at IS NULL AND l.starts_at <= now() AND (l.expires_at IS NULL OR l.expires_at > now())) AS active FROM licenses l JOIN license_types t ON t.id = l.type_id WHERE l.user_id = $1 ORDER BY l.created_at DESC`, [ctx.user.user_id]),
    history: await db.all('SELECT license_id, action, data, at FROM license_history WHERE user_id = $1 ORDER BY at DESC LIMIT 100', [ctx.user.user_id]),
    summary: await L.summary(ctx.user.user_id) }), { auth: true });

  r.post('/api/licenses/redeem', async (ctx) => {
    const code = normCode(ctx.body.code); if (code.length !== 20) throw bad('invalid_code', 'ongeldige licentiecode');
    const res = await db.tx(async t => {
      const c = await t.one(`UPDATE license_codes SET uses = uses + 1 WHERE code_hash = $1 AND revoked_at IS NULL AND uses < max_uses AND (expires_at IS NULL OR expires_at > now()) RETURNING id, type_id, days, uses, max_uses`, [codeHash(cfg, code)]);
      if (!c) throw new HttpError(400, 'invalid_code', 'code ongeldig, verlopen of al gebruikt');
      if (await t.one('SELECT 1 FROM licenses WHERE user_id = $1 AND code_id = $2', [ctx.user.user_id, c.id])) throw new HttpError(409, 'code_already_redeemed', 'je hebt deze code al ingewisseld');
      return L.grant({ userId: ctx.user.user_id, typeId: c.type_id, days: c.days, source: 'code', actorId: ctx.user.user_id, codeId: c.id, t });
    });
    app.invalidateUser?.(ctx.user.user_id); await app.audit(ctx, 'license.redeem', 'license', res.id); return { ok: true, license: res, summary: await L.summary(ctx.user.user_id) };
  }, { auth: true, verified: true, rate: { name: 'redeem', rps: 0.1, burst: 6 } });

  // controle door de game/desktopclient bij het starten: geldig? welke rechten? apparaat automatisch activeren
  r.get('/api/licenses/check', async (ctx) => {
    const e = await L.entitlements(ctx.user.user_id, ctx); if (!e.valid) return { valid: false, reason: 'no_license' };
    let device = null; try { device = await L.activateDevice(ctx.user.user_id, ctx.user.device_id, e); } catch (err) { if (err.code === 'device_limit') return { valid: false, reason: 'device_limit', ...err.extra }; throw err; }
    return { valid: true, type: e.top?.type_id, name: e.top?.name, expiresAt: e.top?.expires_at || null, entitlements: [...e.ent].sort(), deviceLimit: e.deviceLimit, saveSlots: e.saveSlots, device, dev: !!e.dev };
  }, { auth: true });

  // offline licentie (desktop: Windows/Linux). Ondertekend met Ed25519; de client controleert met de publieke sleutel.
  r.post('/api/licenses/offline', async (ctx) => {
    if (ctx.user.kind !== 'desktop') throw new HttpError(403, 'desktop_only', 'offline licenties alleen voor de desktopclient');
    const e = await L.entitlements(ctx.user.user_id, ctx); if (!e.valid || e.dev) throw new HttpError(403, 'no_license', 'geen geldige licentie');
    await L.activateDevice(ctx.user.user_id, ctx.user.device_id, e);
    const days = Math.min(cfg.offlineLicenseDays, 90); const now = Math.floor(Date.now() / 1000); let exp = now + days * 86400;
    if (e.top.expires_at) exp = Math.min(exp, Math.floor(new Date(e.top.expires_at).getTime() / 1000));
    const payload = { v: 1, iss: cfg.publicUrl, sub: ctx.user.user_id, dev: ctx.user.device_id, typ: e.top.type_id, ent: [...e.ent].sort(), iat: now, exp };
    return { token: signOffline(cfg, payload), payload, publicKey: signingPublicKeyPem(cfg) };
  }, { auth: true, rate: { name: 'offline', rps: 0.05, burst: 5 } });
  r.get('/api/licenses/public-key', async () => ({ body: signingPublicKeyPem(cfg), headers: { 'Content-Type': 'application/x-pem-file', 'Cache-Control': 'public, max-age=3600' } }), { public: true });
}

export function signOffline(cfg, payload) { const p = Buffer.from(JSON.stringify(payload)).toString('base64url'); const sig = crypto.sign(null, Buffer.from('rwl1.' + p), cfg.signingKey).toString('base64url'); return `rwl1.${p}.${sig}`; }
// controle zoals de desktopclient die doet (alleen publieke sleutel)
export function verifyOffline(publicKeyPem, token, { deviceId, now = Date.now() } = {}) {
  const m = /^rwl1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(token)); if (!m) return { ok: false, reason: 'format' };
  if (!crypto.verify(null, Buffer.from('rwl1.' + m[1]), publicKeyPem, Buffer.from(m[2], 'base64url'))) return { ok: false, reason: 'signature' };
  const p = JSON.parse(Buffer.from(m[1], 'base64url').toString()); if (p.exp * 1000 < now) return { ok: false, reason: 'expired', payload: p };
  if (deviceId && p.dev !== deviceId) return { ok: false, reason: 'device', payload: p }; return { ok: true, payload: p };
}

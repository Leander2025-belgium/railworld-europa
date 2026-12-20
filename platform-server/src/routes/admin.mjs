// Control Center 2.0 – beheer-API. Alle routes vereisen de rol support/admin/owner MET actieve 2FA in de sessie (app.mjs),
// en elke wijziging wordt in audit_log vastgelegd. Er is GEEN toegang tot de Docker-socket of een shell: serverstatus komt
// uit /proc, cgroups, statfs, HTTP-healthchecks en statusbestanden die de hostscripts (backup/monitor) wegschrijven.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { HttpError, bad, forbidden, notFound } from '../http.mjs';
import { newLicenseCode, codeHash } from './licenses.mjs';
import { ROLE_RANK } from '../app.mjs';
import { deleteAccount } from './accounts.mjs';
import { maskAddr } from '../mail.mjs';
import { createMonitor, probe } from '../monitor.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v) => { if (!UUID.test(String(v))) throw bad('invalid_id'); return v; };
const intIn = (v, lo, hi, d) => { if (v === undefined || v === null || v === '') return d; const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw bad('invalid_number', `waarde tussen ${lo} en ${hi}`); return n; };
const readTxt = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

let cpuPrev = null;
export function systemStats(cfg) {
  const t = os.cpus().map(c => c.times); let cpuPct = null;
  if (cpuPrev) { let idle = 0, tot = 0; t.forEach((x, i) => { const p = cpuPrev[i] || x; const d = k => x[k] - p[k]; const all = d('user') + d('nice') + d('sys') + d('idle') + d('irq'); tot += all; idle += d('idle'); }); cpuPct = tot ? Math.round((1 - idle / tot) * 100) : 0; }
  cpuPrev = t;
  // cgroup v2 (container): geheugengebruik en -limiet van deze container
  const cg = (f) => { const v = readTxt('/sys/fs/cgroup/' + f); return v == null ? null : v.trim(); };
  const memCur = +cg('memory.current') || null; const memMaxRaw = cg('memory.max'); const memMax = memMaxRaw && memMaxRaw !== 'max' ? +memMaxRaw : null;
  const disk = (p) => { try { const s = fs.statfsSync(p); return { path: p, totalGB: +(s.blocks * s.bsize / 1e9).toFixed(1), freeGB: +(s.bavail * s.bsize / 1e9).toFixed(1), usedPct: Math.round((1 - s.bavail / s.blocks) * 100) }; } catch { return null; } };
  const net = readTxt('/proc/net/dev'); let rx = 0, tx = 0; if (net) for (const l of net.split('\n').slice(2)) { const m = l.trim().split(/[:\s]+/); if (m[0] && m[0] !== 'lo') { rx += +m[1] || 0; tx += +m[9] || 0; } }
  const m = process.memoryUsage();
  return { host: { cores: os.cpus().length, loadavg: os.loadavg().map(x => +x.toFixed(2)), cpuPct, memTotalMB: Math.round(os.totalmem() / 1048576), memFreeMB: Math.round(os.freemem() / 1048576), uptimeS: Math.round(os.uptime()) },
    container: { memMB: memCur ? Math.round(memCur / 1048576) : null, memLimitMB: memMax ? Math.round(memMax / 1048576) : null, rssMB: Math.round(m.rss / 1048576), heapMB: Math.round(m.heapUsed / 1048576) },
    network: { rxMB: Math.round(rx / 1048576), txMB: Math.round(tx / 1048576) },
    disks: [disk(path.resolve(cfg.paths.game)), disk(path.resolve(cfg.paths.backups)), disk(path.resolve(cfg.paths.downloads))].filter(Boolean) };
}

export function registerAdminRoutes(app) {
  const { router: r, deps: { cfg, db, mailer } } = app; const L = app.licenses; const S = { auth: 'support' }, A = { auth: 'admin' }, O = { auth: 'owner' };
  const statusDir = path.join(path.resolve(cfg.paths.logs), 'status');

  // ---------------------------------------------------------------- dashboard
  r.get('/api/admin/dashboard', async () => {
    const c = await db.one(`SELECT
      (SELECT count(*) FROM users WHERE status <> 'deleted')::int users,
      (SELECT count(*) FROM users WHERE created_at > now() - interval '1 day')::int new24h,
      (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days')::int new7d,
      (SELECT count(DISTINCT user_id) FROM sessions WHERE last_seen > now() - interval '15 minutes' AND revoked_at IS NULL)::int active15m,
      (SELECT count(DISTINCT user_id) FROM sessions WHERE last_seen > now() - interval '24 hours' AND revoked_at IS NULL)::int active24h,
      (SELECT count(*) FROM licenses WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()))::int licenses,
      (SELECT count(*) FROM downloads WHERE at > now() - interval '1 day')::int downloads24h,
      (SELECT count(*) FROM downloads WHERE at > now() - interval '7 days')::int downloads7d,
      (SELECT count(*) FROM tickets WHERE status IN ('open','pending'))::int "openTickets",
      (SELECT count(*) FROM saves)::int saves,
      pg_database_size(current_database())::bigint "dbBytes",
      (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database())::int "dbConnections"`);
    const byType = await db.all(`SELECT type_id, count(*)::int n FROM licenses WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()) GROUP BY type_id ORDER BY n DESC`);
    const signups = await db.all(`SELECT date_trunc('day', created_at)::date d, count(*)::int n FROM users WHERE created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`);
    return { counts: c, licensesByType: byType, signups30d: signups, api: app.metrics.summary(), db: { pingMs: await db.ping(), pool: db.stats() }, system: systemStats(cfg), version: cfg.version };
  }, S);

  // ---------------------------------------------------------------- accounts
  r.get('/api/admin/users', async (ctx) => {
    const q = (ctx.url.searchParams.get('q') || '').slice(0, 100); const page = intIn(ctx.url.searchParams.get('page'), 0, 10000, 0);
    const rows = await db.all(`SELECT id, email, username, role, status, email_verified_at IS NOT NULL AS verified, totp_enabled_at IS NOT NULL AS mfa, created_at, last_login_at
      FROM users WHERE ($1 = '' OR email ILIKE '%' || $1 || '%' OR username ILIKE '%' || $1 || '%' OR id::text = $1) ORDER BY created_at DESC LIMIT 50 OFFSET $2`, [q, page * 50]);
    return { users: rows, page };
  }, S);
  r.get('/api/admin/users/:id', async (ctx) => {
    const id = uuid(ctx.params.id); const u = await db.one(`SELECT id, email, username, role, status, locale, email_verified_at, totp_enabled_at, failed_logins, locked_until, created_at, last_login_at FROM users WHERE id = $1`, [id]); if (!u) throw notFound();
    return { user: u, license: await L.summary(id),
      licenses: await db.all('SELECT l.*, t.name FROM licenses l JOIN license_types t ON t.id = l.type_id WHERE l.user_id = $1 ORDER BY l.created_at DESC', [id]),
      devices: await db.all('SELECT id, name, platform, first_seen, last_seen, revoked_at FROM devices WHERE user_id = $1 ORDER BY last_seen DESC', [id]),
      sessions: await db.all('SELECT left(id,16) id, kind, ip_prefix, user_agent, created_at, last_seen FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen DESC', [id]),
      logins: await db.all('SELECT success, reason, ip_prefix, at FROM login_events WHERE user_id = $1 ORDER BY at DESC LIMIT 30', [id]),
      saves: await db.all('SELECT slot, name, version, size, summary, updated_at FROM saves WHERE user_id = $1', [id]),
      stats: await db.one('SELECT seconds, km, sessions, last_play FROM play_stats WHERE user_id = $1', [id]) };
  }, S);
  r.patch('/api/admin/users/:id', async (ctx) => {
    const id = uuid(ctx.params.id); const t = await db.one('SELECT id, role FROM users WHERE id = $1', [id]); if (!t) throw notFound();
    const me = ctx.user; const { status, role } = ctx.body;
    if (ROLE_RANK[t.role] >= ROLE_RANK[me.role] && t.id !== me.user_id) throw forbidden('forbidden', 'je kunt geen gelijk- of hogergeplaatste beheerder wijzigen');
    if (status !== undefined) { if (!['active', 'blocked'].includes(status)) throw bad('invalid_status'); await db.q('UPDATE users SET status = $2, updated_at = now() WHERE id = $1', [id, status]);
      if (status === 'blocked') await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]); }
    if (role !== undefined) { if (me.role !== 'owner') throw forbidden('owner_only', 'alleen de eigenaar wijzigt rollen'); if (!['player', 'support', 'admin'].includes(role)) throw bad('invalid_role'); if (t.id === me.user_id) throw bad('cannot_change_self');
      await db.q('UPDATE users SET role = $2, updated_at = now() WHERE id = $1', [id, role]); await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]); }
    await app.audit(ctx, 'admin.user.update', 'user', id, { status, role }); app.invalidateContent?.(); return { ok: true };
  }, A);
  r.post('/api/admin/users/:id/revoke-sessions', async (ctx) => { const id = uuid(ctx.params.id); const n = (await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id])).rowCount; await app.audit(ctx, 'admin.user.revoke_sessions', 'user', id); app.invalidateContent?.(); return { ok: true, revoked: n }; }, A);
  r.post('/api/admin/users/:id/verify-email', async (ctx) => { const id = uuid(ctx.params.id); await db.q('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [id]); await app.audit(ctx, 'admin.user.verify_email', 'user', id); return { ok: true }; }, A);
  r.post('/api/admin/users/:id/unlock', async (ctx) => { const id = uuid(ctx.params.id); await db.q('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1', [id]); await app.audit(ctx, 'admin.user.unlock', 'user', id); return { ok: true }; }, S);
  r.post('/api/admin/users/:id/reset-mfa', async (ctx) => {
    const id = uuid(ctx.params.id); const t = await db.one('SELECT role FROM users WHERE id = $1', [id]); if (!t) throw notFound(); if (t.role !== 'player' && ctx.user.role !== 'owner') throw forbidden('owner_only');
    await db.q('UPDATE users SET totp_enabled_at = NULL, totp_secret_enc = NULL WHERE id = $1', [id]); await db.q('DELETE FROM recovery_codes WHERE user_id = $1', [id]); await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
    await app.audit(ctx, 'admin.user.reset_mfa', 'user', id); return { ok: true };
  }, A);
  r.post('/api/admin/users/:id/delete', async (ctx) => {
    const id = uuid(ctx.params.id); const t = await db.one('SELECT role FROM users WHERE id = $1', [id]); if (!t) throw notFound(); if (t.role !== 'player') throw forbidden('staff_account', 'verlaag eerst de rol');
    if (ctx.body.confirm !== 'DELETE') throw bad('confirm_required'); await deleteAccount(db, id); await app.audit(ctx, 'admin.user.delete', 'user', id); return { ok: true };
  }, A);

  // ---------------------------------------------------------------- licenties
  r.get('/api/admin/license-types', async () => ({ types: await db.all('SELECT * FROM license_types ORDER BY rank') }), S);
  r.put('/api/admin/license-types/:id', async (ctx) => {
    const id = ctx.params.id; if (!/^[a-z0-9_-]{2,40}$/.test(id)) throw bad('invalid_id'); const b = ctx.body;
    const ent = Array.isArray(b.entitlements) ? b.entitlements.filter(e => typeof e === 'string' && /^[a-z]+(:[A-Za-z0-9_*-]+)?$/.test(e)).slice(0, 200) : null; if (!ent) throw bad('invalid_entitlements');
    await db.q(`INSERT INTO license_types (id, name, entitlements, device_limit, default_days, save_slots, rank, description, active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (id) DO UPDATE SET name = $2, entitlements = $3, device_limit = $4, default_days = $5, save_slots = $6, rank = $7, description = $8, active = $9`,
      [id, String(b.name || id).slice(0, 60), JSON.stringify(ent), intIn(b.deviceLimit, 0, 100, 3), b.defaultDays == null ? null : intIn(b.defaultDays, 1, 36500), intIn(b.saveSlots, 1, 500, 5), intIn(b.rank, 0, 1000, 50), String(b.description || '').slice(0, 500), b.active !== false]);
    await app.audit(ctx, 'admin.license_type.upsert', 'license_type', id, { ent }); app.invalidateContent?.(); return { ok: true };
  }, A);
  r.get('/api/admin/licenses', async (ctx) => {
    const u = ctx.url.searchParams.get('user'); const ty = ctx.url.searchParams.get('type') || '';
    return { licenses: await db.all(`SELECT l.id, l.user_id, u.email, u.username, l.type_id, l.source, l.starts_at, l.expires_at, l.revoked_at, l.revoke_reason, l.created_at,
      (SELECT count(*) FROM license_activations a WHERE a.license_id = l.id AND a.revoked_at IS NULL)::int devices FROM licenses l JOIN users u ON u.id = l.user_id
      WHERE ($1::uuid IS NULL OR l.user_id = $1) AND ($2 = '' OR l.type_id = $2) ORDER BY l.created_at DESC LIMIT 200`, [u && UUID.test(u) ? u : null, ty]) };
  }, S);
  // gratis licentie toekennen (per e-mailadres of gebruikers-id)
  r.post('/api/admin/licenses', async (ctx) => {
    const b = ctx.body; const u = await db.one(`SELECT id FROM users WHERE (id::text = $1 OR email = $1) AND status = 'active'`, [String(b.user || '')]); if (!u) throw notFound('user_not_found', 'account niet gevonden');
    const days = b.days === null || b.days === undefined || b.days === '' ? null : intIn(b.days, 1, 36500);
    const g = await L.grant({ userId: u.id, typeId: String(b.typeId), days: b.permanent ? null : (days ?? undefined), source: 'admin', actorId: ctx.user.user_id });
    await app.audit(ctx, 'admin.license.grant', 'license', g.id, { user: u.id, type: b.typeId, days }); app.invalidateContent?.(); return { ok: true, license: g };
  }, A);
  r.post('/api/admin/licenses/:id/:action', async (ctx) => {
    const id = uuid(ctx.params.id); const l = await db.one('SELECT id, user_id, type_id, expires_at FROM licenses WHERE id = $1', [id]); if (!l) throw notFound(); const b = ctx.body; let data = {};
    switch (ctx.params.action) {
      case 'revoke': data = { reason: String(b.reason || '').slice(0, 200) }; await db.q('UPDATE licenses SET revoked_at = now(), revoke_reason = $2 WHERE id = $1 AND revoked_at IS NULL', [id, data.reason || 'revoked']); break;
      case 'restore': await db.q('UPDATE licenses SET revoked_at = NULL, revoke_reason = NULL WHERE id = $1', [id]); break;
      case 'extend': data = { days: intIn(b.days, 1, 36500) }; await db.q(`UPDATE licenses SET expires_at = GREATEST(COALESCE(expires_at, now()), now()) + ($2 || ' days')::interval WHERE id = $1 AND expires_at IS NOT NULL`, [id, String(data.days)]); break;
      case 'permanent': await db.q('UPDATE licenses SET expires_at = NULL WHERE id = $1', [id]); break;
      case 'upgrade': data = { from: l.type_id, to: String(b.typeId) }; if (!(await db.one('SELECT 1 FROM license_types WHERE id = $1 AND active', [data.to]))) throw bad('invalid_license_type'); await db.q('UPDATE licenses SET type_id = $2 WHERE id = $1', [id, data.to]); break;
      default: throw notFound();
    }
    await L.history(null, id, l.user_id, ctx.params.action, data, ctx.user.user_id); await app.audit(ctx, 'admin.license.' + ctx.params.action, 'license', id, data); app.invalidateContent?.(); return { ok: true };
  }, A);
  r.get('/api/admin/licenses/:id/activations', async (ctx) => ({ activations: await db.all(`SELECT a.device_id, d.name, d.platform, a.activated_at, a.last_check, a.revoked_at FROM license_activations a JOIN devices d ON d.id = a.device_id WHERE a.license_id = $1 ORDER BY a.activated_at DESC`, [uuid(ctx.params.id)]) }), S);
  r.del('/api/admin/licenses/:id/activations/:device', async (ctx) => { await db.q('UPDATE license_activations SET revoked_at = now() WHERE license_id = $1 AND device_id = $2', [uuid(ctx.params.id), uuid(ctx.params.device)]); await app.audit(ctx, 'admin.license.deactivate_device', 'license', ctx.params.id, { device: ctx.params.device }); return { ok: true }; }, A);
  // licentiecodes: enkel of in bulk. De codes zelf worden alleen nu getoond (in de database staat alleen een HMAC).
  r.post('/api/admin/codes', async (ctx) => {
    const b = ctx.body; const count = intIn(b.count, 1, 5000, 1); const type = String(b.typeId || ''); if (!(await db.one('SELECT 1 FROM license_types WHERE id = $1', [type]))) throw bad('invalid_license_type');
    const days = b.days === undefined || b.days === null || b.days === '' ? null : intIn(b.days, 1, 36500); const maxUses = intIn(b.maxUses, 1, 100000, 1);
    const expires = b.expiresAt ? new Date(b.expiresAt) : null; if (expires && isNaN(expires)) throw bad('invalid_date'); const batch = String(b.batch || `batch-${new Date().toISOString().slice(0, 16)}`).slice(0, 60);
    const codes = []; await db.tx(async t => { for (let i = 0; i < count; i++) { const c = newLicenseCode(); codes.push(c);
      await t.q('INSERT INTO license_codes (code_hash, hint, type_id, days, max_uses, expires_at, batch, created_by, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [codeHash(cfg, c), c.slice(-5), type, days, maxUses, expires, batch, ctx.user.user_id, String(b.note || '').slice(0, 200)]); } });
    await app.audit(ctx, 'admin.codes.create', 'license_codes', batch, { count, type, days, maxUses }); return { ok: true, batch, codes };
  }, A);
  r.get('/api/admin/codes', async (ctx) => ({ codes: await db.all(`SELECT id, hint, type_id, days, max_uses, uses, expires_at, revoked_at, batch, note, created_at FROM license_codes WHERE ($1 = '' OR batch = $1) ORDER BY created_at DESC LIMIT 500`, [ctx.url.searchParams.get('batch') || '']),
    batches: await db.all(`SELECT batch, type_id, count(*)::int n, sum(uses)::int used, min(created_at) created FROM license_codes GROUP BY batch, type_id ORDER BY created DESC LIMIT 100`) }), S);
  r.post('/api/admin/codes/:id/revoke', async (ctx) => { const id = uuid(ctx.params.id); await db.q('UPDATE license_codes SET revoked_at = now() WHERE id = $1', [id]); await app.audit(ctx, 'admin.code.revoke', 'license_code', id); return { ok: true }; }, A);
  r.post('/api/admin/codes/revoke-batch', async (ctx) => { const n = (await db.q('UPDATE license_codes SET revoked_at = now() WHERE batch = $1 AND revoked_at IS NULL', [String(ctx.body.batch || '')])).rowCount; await app.audit(ctx, 'admin.codes.revoke_batch', 'license_codes', ctx.body.batch, { n }); return { ok: true, revoked: n }; }, A);

  // ---------------------------------------------------------------- game: instellingen, versies, inhoud, nieuws, aankondigingen
  const SETTING_KEYS = { maintenance: v => ({ enabled: !!v.enabled, message: String(v.message || '').slice(0, 300) }), registration: v => ({ open: v.open !== false }),
    beta_features: v => Object.fromEntries(Object.entries(v || {}).filter(([k]) => /^[a-z0-9_]{1,40}$/.test(k)).slice(0, 50).map(([k, x]) => [k, !!x])),
    // 'shop' (winkel openen/sluiten) gaat via /api/admin/store/open|close met extra controles (routes/store.mjs)
    free_license_on_signup: v => ({ type: v.type ? String(v.type) : null, days: v.days ? intIn(v.days, 1, 36500) : null }) };
  r.get('/api/admin/settings', async () => ({ settings: await app.settings() }), S);
  r.put('/api/admin/settings/:key', async (ctx) => {
    const f = SETTING_KEYS[ctx.params.key]; if (!f) throw notFound(); const v = f(ctx.body || {});
    if (ctx.params.key === 'free_license_on_signup' && v.type && !(await db.one('SELECT 1 FROM license_types WHERE id = $1', [v.type]))) throw bad('invalid_license_type');
    await db.q('INSERT INTO settings (key, value, updated_by) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now(), updated_by = $3', [ctx.params.key, v, ctx.user.user_id]);
    app.invalidateSettings(); await app.audit(ctx, 'admin.setting', 'setting', ctx.params.key, v); return { ok: true, value: v };
  }, A);
  r.get('/api/admin/versions', async () => ({ versions: await db.all('SELECT * FROM game_versions ORDER BY id DESC') }), S);
  r.post('/api/admin/versions', async (ctx) => { const b = ctx.body; if (!/^\d+\.\d+(\.\d+)?$/.test(String(b.version))) throw bad('invalid_version');
    const v = await db.one(`INSERT INTO game_versions (version, channel, notes, published_at) VALUES ($1,$2,$3, CASE WHEN $4 THEN now() END) ON CONFLICT (version) DO UPDATE SET channel = $2, notes = $3, published_at = CASE WHEN $4 THEN COALESCE(game_versions.published_at, now()) END RETURNING *`,
      [b.version, b.channel === 'beta' ? 'beta' : 'stable', String(b.notes || '').slice(0, 5000), !!b.published]); await app.audit(ctx, 'admin.version', 'game_version', b.version); return { ok: true, version: v }; }, A);
  r.get('/api/admin/content', async () => { const { ci, routes } = app.contentIndex();
    const fl = await db.all('SELECT * FROM content_flags');
    return { routes: (routes?.routes || []).map(x => ({ id: x.id, name: x.name, country: ci.routeCountry.get(x.id) })), trains: [...ci.trains].sort(), packs: [...ci.countries].sort(), flags: fl }; }, S);
  r.put('/api/admin/content/:kind/:id', async (ctx) => {
    const { kind, id } = ctx.params; if (!['route', 'train', 'pack'].includes(kind) || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw bad('invalid');
    const ent = ctx.body.entitlement ? String(ctx.body.entitlement) : null; if (ent && !/^[a-z]+(:[A-Za-z0-9_*-]+)?$/.test(ent)) throw bad('invalid_entitlement');
    await db.q(`INSERT INTO content_flags (kind, id, enabled, entitlement, note) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (kind, id) DO UPDATE SET enabled = $3, entitlement = $4, note = $5, updated_at = now()`, [kind, id, ctx.body.enabled !== false, ent, String(ctx.body.note || '').slice(0, 200)]);
    app.invalidateContent?.(); await app.audit(ctx, 'admin.content_flag', kind, id, ctx.body); return { ok: true };
  }, A);
  r.get('/api/admin/news', async () => ({ news: await db.all('SELECT id, slug, lang, title, body, published_at, created_at FROM news ORDER BY created_at DESC LIMIT 200') }), S);
  r.post('/api/admin/news', async (ctx) => { const b = ctx.body; if (!/^[a-z0-9-]{2,80}$/.test(String(b.slug)) || !['nl', 'en', 'fr', 'de'].includes(b.lang)) throw bad('invalid');
    const n = await db.one(`INSERT INTO news (slug, lang, title, body, published_at, author_id) VALUES ($1,$2,$3,$4, CASE WHEN $5 THEN now() END, $6) ON CONFLICT (slug, lang) DO UPDATE SET title = $3, body = $4, published_at = CASE WHEN $5 THEN COALESCE(news.published_at, now()) END RETURNING id`,
      [b.slug, b.lang, String(b.title || '').slice(0, 200), String(b.body || '').slice(0, 20000), !!b.published, ctx.user.user_id]); await app.audit(ctx, 'admin.news', 'news', n.id); return { ok: true, id: n.id }; }, A);
  r.del('/api/admin/news/:id', async (ctx) => { await db.q('DELETE FROM news WHERE id = $1', [intIn(ctx.params.id, 1, 2 ** 31)]); await app.audit(ctx, 'admin.news.delete', 'news', ctx.params.id); return { ok: true }; }, A);
  r.get('/api/admin/announcements', async () => ({ announcements: await db.all('SELECT * FROM announcements ORDER BY id DESC LIMIT 100') }), S);
  r.post('/api/admin/announcements', async (ctx) => { const b = ctx.body; const ends = b.endsAt ? new Date(b.endsAt) : null; if (ends && isNaN(ends)) throw bad('invalid_date');
    const a = await db.one('INSERT INTO announcements (message, level, ends_at, created_by) VALUES ($1,$2,$3,$4) RETURNING id', [String(b.message || '').slice(0, 500), ['info', 'warning', 'maintenance'].includes(b.level) ? b.level : 'info', ends, ctx.user.user_id]);
    await app.audit(ctx, 'admin.announcement', 'announcement', a.id); return { ok: true, id: a.id }; }, A);
  r.del('/api/admin/announcements/:id', async (ctx) => { await db.q('UPDATE announcements SET ends_at = now() WHERE id = $1', [intIn(ctx.params.id, 1, 2 ** 31)]); await app.audit(ctx, 'admin.announcement.end', 'announcement', ctx.params.id); return { ok: true }; }, A);

  // ---------------------------------------------------------------- support
  r.get('/api/admin/tickets', async (ctx) => ({ tickets: await db.all(`SELECT t.id, t.kind, t.subject, t.status, t.created_at, t.updated_at, u.username, u.email FROM tickets t LEFT JOIN users u ON u.id = t.user_id
    WHERE ($1 = '' OR t.status = $1) ORDER BY t.updated_at DESC LIMIT 200`, [ctx.url.searchParams.get('status') || '']) }), S);
  r.get('/api/admin/tickets/:id', async (ctx) => { const id = intIn(ctx.params.id, 1, 2 ** 31); const t = await db.one('SELECT t.*, u.username, u.email FROM tickets t LEFT JOIN users u ON u.id = t.user_id WHERE t.id = $1', [id]); if (!t) throw notFound();
    return { ticket: t, messages: await db.all('SELECT m.id, m.staff, m.body, m.created_at, u.username FROM ticket_messages m LEFT JOIN users u ON u.id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.id', [id]) }; }, S);
  r.post('/api/admin/tickets/:id/reply', async (ctx) => { const id = intIn(ctx.params.id, 1, 2 ** 31); const body = String(ctx.body.body || '').trim(); if (!body || body.length > 10000) throw bad('invalid_body');
    await db.q('INSERT INTO ticket_messages (ticket_id, author_id, staff, body) VALUES ($1,$2,true,$3)', [id, ctx.user.user_id, body]); await db.q(`UPDATE tickets SET status = 'answered', updated_at = now() WHERE id = $1`, [id]);
    await app.audit(ctx, 'admin.ticket.reply', 'ticket', id); return { ok: true }; }, S);
  r.patch('/api/admin/tickets/:id', async (ctx) => { const id = intIn(ctx.params.id, 1, 2 ** 31); if (!['open', 'pending', 'answered', 'closed'].includes(ctx.body.status)) throw bad('invalid_status');
    await db.q('UPDATE tickets SET status = $2, updated_at = now() WHERE id = $1', [id, ctx.body.status]); await app.audit(ctx, 'admin.ticket.status', 'ticket', id, { status: ctx.body.status }); return { ok: true }; }, S);

  // ---------------------------------------------------------------- server (alleen lezen; geen Docker-socket, geen shell)
  r.get('/api/admin/server', async () => {
    const st = {}; try { for (const f of fs.readdirSync(statusDir)) if (/^[a-z0-9_-]+\.json$/.test(f)) st[f.slice(0, -5)] = readJ(path.join(statusDir, f)); } catch { }
    const backups = []; try { for (const f of fs.readdirSync(path.resolve(cfg.paths.backups))) { if (!/\.(sql\.gz|dump|gpg|age|tar\.gz)$/.test(f)) continue; const s = fs.statSync(path.join(path.resolve(cfg.paths.backups), f)); backups.push({ file: f, sizeMB: +(s.size / 1048576).toFixed(2), at: s.mtime }); } } catch { }
    backups.sort((a, b) => b.at - a.at);
    const checks = await Promise.all((process.env.HEALTH_URLS || '').split(',').filter(Boolean).map(async (u) => { const t0 = Date.now(); try { const r = await fetch(u, { signal: AbortSignal.timeout(3000) }); return { url: u.replace(/\/\/[^@/]*@/, '//'), ok: r.ok, status: r.status, ms: Date.now() - t0 }; } catch (e) { return { url: u, ok: false, error: e.name, ms: Date.now() - t0 }; } }));
    let mail = null; try { mail = await Promise.race([mailer.verify(), new Promise(ok => setTimeout(() => ok({ ok: false, error: 'timeout' }), 4000))]); } catch { }
    return { status: st, backups: backups.slice(0, 30), health: [{ service: 'api', ok: true }, { service: 'database', ok: true, pingMs: await db.ping() }, ...checks], mail, system: systemStats(cfg), config: configCheck(cfg), logs: logFiles(cfg) };
  }, A);
  // 9.7 Control Center 4.0: storingsmeldingen, multiplayerstatus, softwareversies (alleen lezen, geen Docker-socket)
  const monitor = createMonitor({ cfg, db, mailer, log: (m) => app.metrics?.error?.(new Error(m), 'monitor') }); app.monitor = monitor;
  if (process.env.NODE_ENV !== 'test') { const every = Math.max(1, Number(process.env.ALERT_INTERVAL_MIN) || 5) * 60000; const tm = setInterval(() => monitor.check().catch(e => app.metrics?.error?.(e, 'monitor')), every); tm.unref?.(); }
  r.get('/api/admin/alerts', async () => monitor.list(), S);
  r.post('/api/admin/alerts/check', async (ctx) => { const res = await monitor.check(); await app.audit(ctx, 'admin.alerts.check', 'setting', 'alerts', res); return res; }, A);
  r.post('/api/admin/alerts/ack', async (ctx) => { const key = String(ctx.body.key || ''); if (!key || key.length > 200) throw bad('invalid_key');
    const n = (await db.q('UPDATE admin_alerts SET acked_at = now(), acked_by = $2 WHERE key = $1 AND resolved_at IS NULL', [key, ctx.user.user_id])).rowCount; if (!n) throw notFound(); await app.audit(ctx, 'admin.alerts.ack', 'alert', key, {}); return { ok: true }; }, A);
  r.get('/api/admin/multiplayer', async () => { const u = process.env.MP_STATUS_URL || ''; if (!/^https?:\/\//.test(u)) return { configured: false };
    const p = await probe(u, 3000); const b = p.body && typeof p.body === 'object' ? p.body : {};
    // alleen bekende totalen doorgeven (de multiplayerserver toont geen sessiecodes of namen)
    const pick = ['service', 'version', 'uptimeS', 'sessions', 'running', 'players', 'connections', 'messages', 'rejected', 'rssMB']; return { configured: true, url: p.url, ok: p.ok, status: p.status ?? null, error: p.error ?? null, ms: p.ms, stats: Object.fromEntries(pick.filter(k => k in b).map(k => [k, b[k]])) }; }, S);
  r.get('/api/admin/software', async () => { let pgv = null; try { pgv = (await db.one('SHOW server_version')).server_version; } catch { }
    let mig = []; try { mig = await db.all('SELECT id AS name, applied_at FROM schema_migrations ORDER BY id'); } catch { }
    const pkg = readJ(path.join(import.meta.dirname, '..', '..', 'package.json')) || {};
    return { game: cfg.version, platform: pkg.version || null, node: process.version, postgres: pgv, os: `${os.type()} ${os.release()} (${os.arch()})`, migrations: mig }; }, S);
  // 9.7 Mail 2.0: diagnose, wachtrij, testbericht (alleen naar het eigen adres van de ingelogde beheerder), opnieuw proberen
  r.get('/api/admin/mail', async () => { let verify = null; try { verify = await Promise.race([mailer.verify(), new Promise(ok => setTimeout(() => ok({ ok: false, error: 'timeout' }), 6000))]); } catch { } return { verify, ...(await mailer.status()) }; }, A);
  r.post('/api/admin/mail/test', async (ctx) => { const u = await db.one('SELECT email, username, locale FROM users WHERE id = $1', [ctx.user.user_id]); if (!u?.email) throw bad('no_email');
    const res = await mailer.send('test', u.email, u.locale || 'nl', { name: u.username, at: new Date().toISOString() }); await app.audit(ctx, 'admin.mail.test', 'user', ctx.user.user_id, { ok: res.ok !== false, error: res.error || null });
    return { ok: res.ok !== false, queued: !!res.queued, error: res.error || null, to: maskAddr(u.email) }; }, A);
  r.post('/api/admin/mail/:id/retry', async (ctx) => { const id = Number(ctx.params.id); if (!Number.isSafeInteger(id) || id <= 0) throw bad('invalid_id'); const ok = await mailer.retryNow(id); if (!ok) throw notFound(); await app.audit(ctx, 'admin.mail.retry', 'mail', String(id), {}); const r = await mailer.processQueue(5); return { ok: true, ...r }; }, A);
  r.get('/api/admin/logs/:name', async (ctx) => {
    const n = ctx.params.name; if (!/^[a-z0-9_.-]{1,60}\.log$/.test(n)) throw bad('invalid_name'); const f = path.join(path.resolve(cfg.paths.logs), n); let st; try { st = fs.statSync(f); } catch { throw notFound(); }
    const lines = intIn(ctx.url.searchParams.get('lines'), 1, 2000, 200); const want = Math.min(st.size, 512 * 1024); const fd = fs.openSync(f, 'r'); const buf = Buffer.alloc(want); fs.readSync(fd, buf, 0, want, st.size - want); fs.closeSync(fd);
    return { name: n, lines: buf.toString('utf8').split('\n').slice(-lines).map(l => l.replace(/(password|token|secret|authorization)=\S+/gi, '$1=***')) };
  }, A);
  r.get('/api/admin/audit', async (ctx) => ({ audit: await db.all(`SELECT a.id, a.action, a.target_type, a.target_id, a.data, a.ip_prefix, a.at, u.username FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
    WHERE ($1 = '' OR a.action LIKE $1 || '%') ORDER BY a.id DESC LIMIT 300`, [ctx.url.searchParams.get('action') || '']) }), A);
}

// configuratiecontrole zonder geheimen te tonen (alleen 'ingesteld ja/nee' en veilige waarden)
export function configCheck(cfg) {
  const set = (v) => !!(v && String(v).length);
  const items = [
    ['NODE_ENV=production', cfg.production, cfg.production ? 'ok' : 'warn'], ['PUBLIC_URL', cfg.publicUrl, /^https:\/\//.test(cfg.publicUrl) ? 'ok' : 'warn'],
    ['APP_SECRET', set(cfg.appSecret) && !cfg._ephemeral, cfg._ephemeral ? 'error' : 'ok'], ['LICENSE_SIGNING_KEY', !cfg._ephemeralSigning, cfg._ephemeralSigning ? 'error' : 'ok'],
    ['COOKIE_SECURE', cfg.cookieSecure, cfg.cookieSecure ? 'ok' : 'warn'], ['TRUST_PROXY', cfg.trustProxy, 'info'],
    ['MAIL_TRANSPORT', cfg.mail.transport, cfg.mail.transport === 'smtp' && set(cfg.mail.host) ? 'ok' : 'warn'], ['RW_DEV_MODE', cfg.devMode, cfg.devMode ? (cfg.production ? 'error' : 'warn') : 'ok'],
    ['PAYMENT_PROVIDER', cfg.payments.provider, 'info'], ['PAYMENTS_ALLOW_LIVE', cfg.payments.allowLive, cfg.payments.allowLive ? 'warn' : 'ok'],
    ['ASSET_STORAGE', cfg.storage.driver, 'info'], ['WHEATERFLOW_URL', set(cfg.hub.wheaterflowUrl), 'info'], ['OVFLOW_URL', set(cfg.hub.ovflowUrl), 'info'], ['FIRST_ADMIN_TOKEN', set(cfg.firstAdminToken), set(cfg.firstAdminToken) ? 'warn' : 'ok'],
  ];
  return items.map(([k, v, level]) => ({ key: k, value: typeof v === 'boolean' ? v : String(v), level }));
}
function logFiles(cfg) { try { const d = path.resolve(cfg.paths.logs); return fs.readdirSync(d).filter(f => /\.log$/.test(f)).map(f => { const s = fs.statSync(path.join(d, f)); return { name: f, sizeKB: Math.round(s.size / 1024), at: s.mtime }; }); } catch { return []; } }

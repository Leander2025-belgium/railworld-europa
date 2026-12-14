// Accounts 1.0: registreren, e-mailverificatie, inloggen (web-cookie of desktoptoken), tweestapsverificatie, herstelcodes,
// wachtwoord vergeten/wijzigen, profiel en profielfoto, sessies, apparaten, inloggeschiedenis, gegevensexport en verwijderen.
import QRCode from 'qrcode';
import crypto from 'node:crypto';
import { HttpError, bad, notFound, cookie, readBody, randomToken, sha256 } from '../http.mjs';
import { hashPassword, verifyPassword, dummyVerify, passwordProblems, createSession, base32, unbase32, verifyTotp, sealSecret, openSecret,
  newRecoveryCodes, recoveryHash, newEmailToken, useEmailToken } from '../auth.mjs';
import { SECURITY_TEXT } from '../mail.mjs';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/; const USER = /^[A-Za-z0-9_.-]{3,24}$/; const LOCALES = ['nl', 'en', 'fr', 'de'];
const LOCK_AFTER = 8, LOCK_MIN = 15;
const AUTH_RATE = { name: 'auth', rps: 0.2, burst: 10 };   // per IP: 10 pogingen, daarna 1 per 5 s
const MAIL_RATE = { name: 'mail', rps: 0.02, burst: 3 };

export function deviceInfo(body, ctx) {
  const d = body?.device || {}; const ua = String(ctx.req.headers['user-agent'] || '');
  const platform = ['windows', 'macos', 'linux', 'ios', 'android', 'web'].includes(d.platform) ? d.platform : /iPhone|iPad/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac OS/.test(ua) ? 'macos' : /Linux/.test(ua) ? 'linux' : 'web';
  const clientId = typeof d.clientId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(d.clientId) ? d.clientId : (ctx.cookies.rw_device && /^[A-Za-z0-9_-]{16,64}$/.test(ctx.cookies.rw_device) ? ctx.cookies.rw_device : null);
  const name = (typeof d.name === 'string' && d.name.trim() ? d.name.trim() : `${platform} · ${/Firefox/.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'browser'}`).slice(0, 60);
  return { platform, clientId, name };
}
export async function upsertDevice(db, userId, dev) {
  return db.one(`INSERT INTO devices (user_id, client_id, name, platform) VALUES ($1,$2,$3,$4)
    ON CONFLICT (user_id, client_id) DO UPDATE SET last_seen = now(), name = EXCLUDED.name, platform = EXCLUDED.platform RETURNING id, revoked_at`, [userId, dev.clientId, dev.name, dev.platform]);
}

export function registerAccountRoutes(app) {
  const { router: r, deps: { cfg, db, mailer } } = app;
  const sessCookie = (ctx, token, days) => cookie('rw_session', token, { httpOnly: true, secure: cfg.cookieSecure, sameSite: 'Lax', maxAge: days * 86400 });
  const link = (p, token) => `${cfg.publicUrl}/account/#${p}=${encodeURIComponent(token)}`;
  const loginEvent = (userId, ok, reason, ctx) => db.q('INSERT INTO login_events (user_id, success, reason, ip_prefix, user_agent) VALUES ($1,$2,$3,$4,$5)', [userId, ok, reason, ctx.ipPrefix, String(ctx.req.headers['user-agent'] || '').slice(0, 200)]).catch(() => { });
  const notify = (u, what) => mailer.send('security', u.email, u.locale, { name: u.username, what: SECURITY_TEXT[what][u.locale] || SECURITY_TEXT[what].nl }).catch(e => app.metrics.error(e, 'mail'));

  // ------------------------------------------------------------ registreren en verifiëren
  r.post('/api/auth/register', async (ctx) => {
    const st = await app.settings(); if (st.registration?.open === false) throw new HttpError(403, 'registration_closed', 'registratie is gesloten');
    const { email, username, password, locale = 'nl', acceptTerms } = ctx.body;
    if (typeof email !== 'string' || !EMAIL.test(email) || email.length > 254) throw bad('invalid_email', 'ongeldig e-mailadres');
    if (typeof username !== 'string' || !USER.test(username)) throw bad('invalid_username', 'gebruikersnaam: 3–24 tekens, letters, cijfers, _ . -');
    if (acceptTerms !== true) throw bad('terms_required', 'aanvaard de gebruiksvoorwaarden en het privacybeleid');
    const probs = passwordProblems(password, { email, username }); if (probs.length) throw bad('weak_password', 'wachtwoord voldoet niet', { problems: probs });
    const hash = await hashPassword(password);
    let u; try { u = await db.one(`INSERT INTO users (email, username, password_hash, locale) VALUES ($1,$2,$3,$4) RETURNING id, email, username, locale`, [email.trim(), username, hash, LOCALES.includes(locale) ? locale : 'nl']); }
    catch (e) { if (e.code === '23505') { // geen onderscheid e-mail/gebruikersnaam voor e-mail (enumeratie beperken), wel voor de gebruikersnaam
        if (/username/.test(e.constraint || '')) throw new HttpError(409, 'username_taken', 'gebruikersnaam is al in gebruik'); throw new HttpError(409, 'email_taken', 'er bestaat al een account met dit e-mailadres'); } throw e; }
    const token = await newEmailToken(db, u.id, 'verify', 24 * 60); await mailer.send('verify', u.email, u.locale, { name: u.username, link: link('verify', token) });
    // gratis licentie bij registratie (instelbaar door de beheerder; standaard uit)
    const fl = st.free_license_on_signup; if (fl?.type) await app.licenses.grant({ userId: u.id, typeId: fl.type, days: fl.days, source: 'free', actorId: null });
    return { status: 201, body: { ok: true, userId: u.id, verification: 'sent' } };
  }, { rate: AUTH_RATE });

  r.post('/api/auth/verify', async (ctx) => {
    const row = await useEmailToken(db, ctx.body.token, 'verify'); if (!row) throw bad('invalid_token', 'link ongeldig of verlopen');
    await db.q('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = $1', [row.user_id]); return { ok: true };
  }, { rate: AUTH_RATE });
  r.post('/api/auth/resend-verification', async (ctx) => {
    if (ctx.user.email_verified_at) return { ok: true, already: true };
    const token = await newEmailToken(db, ctx.user.user_id, 'verify', 24 * 60); await mailer.send('verify', ctx.user.email, ctx.user.locale, { name: ctx.user.username, link: link('verify', token) }); return { ok: true };
  }, { auth: true, rate: MAIL_RATE });

  // ------------------------------------------------------------ inloggen, tweede stap, uitloggen
  r.post('/api/auth/login', async (ctx) => {
    const { login, password } = ctx.body; const kind = ctx.body.kind === 'desktop' ? 'desktop' : 'web';
    if (typeof login !== 'string' || typeof password !== 'string' || login.length > 254 || password.length > 256) throw bad('invalid_input');
    const u = await db.one(`SELECT id, email, username, password_hash, role, status, totp_enabled_at, locked_until, failed_logins, locale FROM users WHERE email = $1 OR username = $1`, [login.trim()]);
    if (!u) { await dummyVerify(password); await loginEvent(null, false, 'unknown_user', ctx); throw new HttpError(401, 'invalid_credentials', 'e-mailadres/gebruikersnaam of wachtwoord onjuist'); }
    if (u.locked_until && new Date(u.locked_until) > new Date()) { await loginEvent(u.id, false, 'locked', ctx); throw new HttpError(429, 'account_locked', 'te veel mislukte pogingen; probeer later opnieuw', { until: u.locked_until }); }
    const ok = await verifyPassword(u.password_hash, password);
    if (!ok) { const n = u.failed_logins + 1; const lock = n >= LOCK_AFTER ? `now() + interval '${LOCK_MIN * Math.min(8, 2 ** (n - LOCK_AFTER))} minutes'` : 'NULL';
      await db.q(`UPDATE users SET failed_logins = $2, locked_until = ${lock} WHERE id = $1`, [u.id, n]); await loginEvent(u.id, false, 'bad_password', ctx); throw new HttpError(401, 'invalid_credentials', 'e-mailadres/gebruikersnaam of wachtwoord onjuist'); }
    if (u.status !== 'active') { await loginEvent(u.id, false, 'status_' + u.status, ctx); throw new HttpError(403, 'account_' + u.status, u.status === 'blocked' ? 'account geblokkeerd' : 'account bestaat niet meer'); }
    const dev = deviceInfo(ctx.body, ctx); let setDev = null; if (!dev.clientId) { dev.clientId = randomToken(18); setDev = dev.clientId; }
    const d = await upsertDevice(db, u.id, dev); if (d.revoked_at) { await loginEvent(u.id, false, 'device_revoked', ctx); throw new HttpError(403, 'device_revoked', 'dit apparaat is uit je account verwijderd; voeg het opnieuw toe via de website'); }
    const mfa = !!u.totp_enabled_at; const days = kind === 'desktop' ? cfg.desktopSessionDays : cfg.sessionDays;
    const s = await createSession(db, { userId: u.id, kind, deviceId: d.id, mfaOk: !mfa, pendingMfa: mfa, ua: ctx.req.headers['user-agent'], ip: ctx.ipPrefix, days: mfa ? 1 : days });
    await db.q('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = CASE WHEN $2 THEN last_login_at ELSE now() END WHERE id = $1', [u.id, mfa]);
    await loginEvent(u.id, true, mfa ? 'password_ok_mfa_pending' : 'ok', ctx);
    const setC = []; if (kind === 'web') setC.push(sessCookie(ctx, s.token, mfa ? 1 : days)); if (setDev && kind === 'web') setC.push(cookie('rw_device', setDev, { secure: cfg.cookieSecure, maxAge: 5 * 365 * 86400 }));
    if (setC.length) ctx.headers['Set-Cookie'] = setC;
    return { ok: true, mfaRequired: mfa, csrf: s.csrf, ...(kind === 'desktop' ? { token: s.token, clientId: dev.clientId, expiresInDays: days } : {}) };
  }, { rate: AUTH_RATE, duringMaintenance: true });

  r.post('/api/auth/mfa', async (ctx) => {
    if (!ctx.user.pending_mfa) return { ok: true, already: true };
    const u = await db.one('SELECT id, totp_secret_enc, failed_logins FROM users WHERE id = $1', [ctx.user.user_id]);
    let ok = false, used = 'totp';
    if (ctx.body.code && u.totp_secret_enc) ok = verifyTotp(openSecret(cfg, u.totp_secret_enc), ctx.body.code);
    else if (ctx.body.recoveryCode) { const row = await db.one('UPDATE recovery_codes SET used_at = now() WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING id', [u.id, recoveryHash(cfg, ctx.body.recoveryCode)]); ok = !!row; used = 'recovery'; }
    if (!ok) { await loginEvent(u.id, false, 'bad_mfa', ctx); const n = u.failed_logins + 1; await db.q(`UPDATE users SET failed_logins = $2, locked_until = CASE WHEN $2 >= ${LOCK_AFTER} THEN now() + interval '${LOCK_MIN} minutes' ELSE locked_until END WHERE id = $1`, [u.id, n]);
      if (n >= LOCK_AFTER) await db.q('UPDATE sessions SET revoked_at = now() WHERE id = $1', [ctx.user.id]); throw new HttpError(401, 'invalid_code', 'code onjuist'); }
    const days = ctx.user.kind === 'desktop' ? cfg.desktopSessionDays : cfg.sessionDays;
    await db.q(`UPDATE sessions SET pending_mfa = false, mfa_ok = true, expires_at = now() + ($2 || ' days')::interval WHERE id = $1`, [ctx.user.id, String(days)]);
    await db.q('UPDATE users SET failed_logins = 0, last_login_at = now() WHERE id = $1', [u.id]); await loginEvent(u.id, true, used === 'recovery' ? 'ok_recovery_code' : 'ok_mfa', ctx);
    if (ctx.user.viaCookie) ctx.headers['Set-Cookie'] = sessCookie(ctx, ctx.cookies.rw_session, days);
    const left = used === 'recovery' ? (await db.one('SELECT count(*)::int n FROM recovery_codes WHERE user_id = $1 AND used_at IS NULL', [u.id])).n : undefined;
    return { ok: true, recoveryCodesLeft: left };
  }, { auth: true, allowPendingMfa: true, rate: AUTH_RATE, duringMaintenance: true });

  r.post('/api/auth/logout', async (ctx) => {
    if (ctx.user) await db.q('UPDATE sessions SET revoked_at = now() WHERE id = $1', [ctx.user.id]);
    ctx.headers['Set-Cookie'] = cookie('rw_session', '', { secure: cfg.cookieSecure, maxAge: 0 }); return { ok: true };
  }, { duringMaintenance: true, public: true });

  // ------------------------------------------------------------ wachtwoord vergeten / herstellen / wijzigen
  r.post('/api/auth/forgot', async (ctx) => {
    const email = String(ctx.body.email || '').trim(); // altijd hetzelfde antwoord (geen account-enumeratie)
    if (EMAIL.test(email)) { const u = await db.one(`SELECT id, email, username, locale FROM users WHERE email = $1 AND status = 'active'`, [email]);
      if (u) { const token = await newEmailToken(db, u.id, 'reset', 60); await mailer.send('reset', u.email, u.locale, { name: u.username, link: link('reset', token) }); } }
    return { ok: true };
  }, { rate: MAIL_RATE });
  r.post('/api/auth/reset', async (ctx) => {
    const { token, password } = ctx.body; const row = await useEmailToken(db, token, 'reset'); if (!row) throw bad('invalid_token', 'link ongeldig of verlopen');
    const u = await db.one('SELECT id, email, username, locale FROM users WHERE id = $1', [row.user_id]);
    const probs = passwordProblems(password, u); if (probs.length) throw bad('weak_password', 'wachtwoord voldoet niet', { problems: probs });
    await db.q('UPDATE users SET password_hash = $2, failed_logins = 0, locked_until = NULL, updated_at = now(), email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [u.id, await hashPassword(password)]);
    await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [u.id]); // alle sessies beëindigen
    await app.audit({ user: { user_id: u.id }, ipPrefix: ctx.ipPrefix }, 'password.reset', 'user', u.id); notify(u, 'password_changed'); return { ok: true };
  }, { rate: AUTH_RATE });
  r.post('/api/me/password', async (ctx) => {
    const u = await db.one('SELECT id, email, username, locale, password_hash FROM users WHERE id = $1', [ctx.user.user_id]);
    if (!(await verifyPassword(u.password_hash, String(ctx.body.current || '')))) throw new HttpError(401, 'invalid_credentials', 'huidig wachtwoord onjuist');
    const probs = passwordProblems(ctx.body.password, u); if (probs.length) throw bad('weak_password', 'wachtwoord voldoet niet', { problems: probs });
    await db.q('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [u.id, await hashPassword(ctx.body.password)]);
    await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL', [u.id, ctx.user.id]);
    await app.audit(ctx, 'password.change', 'user', u.id); notify(u, 'password_changed'); return { ok: true };
  }, { auth: true, rate: AUTH_RATE });

  // ------------------------------------------------------------ profiel
  const meHandler = async (ctx) => {
    const u = await db.one(`SELECT id, email, username, role, locale, email_verified_at, totp_enabled_at, created_at, last_login_at, (avatar IS NOT NULL) AS has_avatar FROM users WHERE id = $1`, [ctx.user.user_id]);
    const lic = await app.licenses.summary(u.id);
    return { user: { id: u.id, email: u.email, username: u.username, role: u.role, locale: u.locale, emailVerified: !!u.email_verified_at, mfaEnabled: !!u.totp_enabled_at, createdAt: u.created_at, lastLoginAt: u.last_login_at, avatar: u.has_avatar ? '/api/me/avatar' : null },
      session: { kind: ctx.user.kind, csrf: ctx.user.csrf, mfaPending: ctx.user.pending_mfa }, license: lic };
  };
  r.get('/api/me', meHandler, { auth: true, allowPendingMfa: true, duringMaintenance: true });
  // zelfde als /api/me, maar 200 met user:null als niemand ingelogd is (geen 401-ruis in de browserconsole)
  r.get('/api/auth/session', async (ctx) => ctx.user ? meHandler(ctx) : { user: null }, { public: true, duringMaintenance: true });
  r.patch('/api/me', async (ctx) => {
    const { username, locale } = ctx.body; const sets = [], vals = [ctx.user.user_id];
    if (username !== undefined) { if (typeof username !== 'string' || !USER.test(username)) throw bad('invalid_username'); vals.push(username); sets.push(`username = $${vals.length}`); }
    if (locale !== undefined) { if (!LOCALES.includes(locale)) throw bad('invalid_locale'); vals.push(locale); sets.push(`locale = $${vals.length}`); }
    if (!sets.length) return { ok: true };
    try { await db.q(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals); } catch (e) { if (e.code === '23505') throw new HttpError(409, 'username_taken', 'gebruikersnaam is al in gebruik'); throw e; }
    return { ok: true };
  }, { auth: true });
  r.put('/api/me/avatar', async (ctx) => {
    const b = await readBody(ctx.req, cfg.limits.avatarKB * 1024);
    const type = b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null;
    if (!type) throw bad('invalid_image', 'alleen PNG, JPEG of WebP'); // inhoud gecontroleerd op magische bytes, niet op de opgegeven Content-Type
    await db.q('UPDATE users SET avatar = $2, avatar_type = $3, updated_at = now() WHERE id = $1', [ctx.user.user_id, b, type]); return { ok: true };
  }, { auth: true, rawBody: true });
  r.del('/api/me/avatar', async (ctx) => { await db.q('UPDATE users SET avatar = NULL, avatar_type = NULL WHERE id = $1', [ctx.user.user_id]); return { ok: true }; }, { auth: true });
  r.get('/api/me/avatar', async (ctx) => {
    const a = await db.one('SELECT avatar, avatar_type FROM users WHERE id = $1', [ctx.user.user_id]); if (!a?.avatar) throw notFound();
    return { body: a.avatar, headers: { 'Content-Type': a.avatar_type, 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'" } };
  }, { auth: true });

  // ------------------------------------------------------------ sessies, apparaten, inloggeschiedenis
  r.get('/api/me/sessions', async (ctx) => ({ sessions: (await db.all(`SELECT s.id, s.kind, s.user_agent, s.ip_prefix, s.created_at, s.last_seen, s.expires_at, d.name AS device FROM sessions s LEFT JOIN devices d ON d.id = s.device_id
    WHERE s.user_id = $1 AND s.revoked_at IS NULL AND s.expires_at > now() ORDER BY s.last_seen DESC LIMIT 100`, [ctx.user.user_id])).map(s => ({ ...s, id: s.id.slice(0, 16), current: s.id === ctx.user.id })) }), { auth: true });
  r.del('/api/me/sessions/:id', async (ctx) => {
    if (!/^[a-f0-9]{16}$/.test(ctx.params.id)) throw bad('invalid_id');
    const n = (await db.q(`UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND left(id, 16) = $2 AND revoked_at IS NULL`, [ctx.user.user_id, ctx.params.id])).rowCount; return { ok: true, revoked: n };
  }, { auth: true });
  r.post('/api/me/sessions/revoke-others', async (ctx) => ({ ok: true, revoked: (await db.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL', [ctx.user.user_id, ctx.user.id])).rowCount }), { auth: true });
  r.get('/api/me/devices', async (ctx) => ({ devices: await db.all(`SELECT d.id, d.name, d.platform, d.first_seen, d.last_seen, d.revoked_at, (d.id = $2) AS current,
      EXISTS (SELECT 1 FROM license_activations a WHERE a.device_id = d.id AND a.revoked_at IS NULL) AS licensed FROM devices d WHERE d.user_id = $1 ORDER BY d.last_seen DESC`, [ctx.user.user_id, ctx.user.device_id]) }), { auth: true });
  r.del('/api/me/devices/:id', async (ctx) => {
    const d = await db.one('UPDATE devices SET revoked_at = now() WHERE id = $1 AND user_id = $2 RETURNING id', [ctx.params.id, ctx.user.user_id]).catch(() => null); if (!d) throw notFound();
    await db.q('UPDATE sessions SET revoked_at = now() WHERE device_id = $1 AND revoked_at IS NULL', [d.id]); await db.q('UPDATE license_activations SET revoked_at = now() WHERE device_id = $1 AND revoked_at IS NULL', [d.id]);
    await app.audit(ctx, 'device.remove', 'device', d.id); return { ok: true };
  }, { auth: true });
  r.post('/api/me/devices/:id/restore', async (ctx) => { const d = await db.one('UPDATE devices SET revoked_at = NULL WHERE id = $1 AND user_id = $2 RETURNING id', [ctx.params.id, ctx.user.user_id]).catch(() => null); if (!d) throw notFound(); return { ok: true }; }, { auth: true });
  r.get('/api/me/logins', async (ctx) => ({ logins: await db.all('SELECT success, reason, ip_prefix, user_agent, at FROM login_events WHERE user_id = $1 ORDER BY at DESC LIMIT 50', [ctx.user.user_id]) }), { auth: true });

  // ------------------------------------------------------------ tweestapsverificatie
  r.post('/api/me/mfa/setup', async (ctx) => {
    const u = await db.one('SELECT email, totp_enabled_at FROM users WHERE id = $1', [ctx.user.user_id]); if (u.totp_enabled_at) throw new HttpError(409, 'mfa_already_enabled');
    const secret = crypto.randomBytes(20); await db.q('UPDATE users SET totp_secret_enc = $2 WHERE id = $1', [ctx.user.user_id, sealSecret(cfg, secret)]);
    const otpauth = `otpauth://totp/${encodeURIComponent('RailWorld Europe:' + u.email)}?secret=${base32(secret)}&issuer=${encodeURIComponent('RailWorld Europe')}&algorithm=SHA1&digits=6&period=30`;
    return { secret: base32(secret), otpauth, qrSvg: await QRCode.toString(otpauth, { type: 'svg', margin: 1, width: 220 }) };
  }, { auth: true });
  r.post('/api/me/mfa/enable', async (ctx) => {
    const u = await db.one('SELECT id, email, username, locale, totp_secret_enc, totp_enabled_at FROM users WHERE id = $1', [ctx.user.user_id]);
    if (u.totp_enabled_at) throw new HttpError(409, 'mfa_already_enabled'); if (!u.totp_secret_enc) throw bad('mfa_setup_first');
    if (!verifyTotp(openSecret(cfg, u.totp_secret_enc), ctx.body.code)) throw new HttpError(401, 'invalid_code', 'code onjuist');
    const codes = newRecoveryCodes();
    await db.tx(async t => { await t.q('UPDATE users SET totp_enabled_at = now() WHERE id = $1', [u.id]); await t.q('DELETE FROM recovery_codes WHERE user_id = $1', [u.id]);
      for (const c of codes) await t.q('INSERT INTO recovery_codes (user_id, code_hash) VALUES ($1,$2)', [u.id, recoveryHash(cfg, c)]);
      await t.q('UPDATE sessions SET mfa_ok = true WHERE id = $1', [ctx.user.id]); });
    await app.audit(ctx, 'mfa.enable', 'user', u.id); notify(u, 'mfa_enabled'); return { ok: true, recoveryCodes: codes };
  }, { auth: true });
  r.post('/api/me/mfa/disable', async (ctx) => {
    const u = await db.one('SELECT id, email, username, locale, role, password_hash, totp_secret_enc, totp_enabled_at FROM users WHERE id = $1', [ctx.user.user_id]);
    if (!u.totp_enabled_at) return { ok: true }; if (u.role !== 'player') throw new HttpError(403, 'mfa_required_for_staff', 'beheerders moeten tweestapsverificatie houden');
    if (!(await verifyPassword(u.password_hash, String(ctx.body.password || ''))) || !verifyTotp(openSecret(cfg, u.totp_secret_enc), ctx.body.code)) throw new HttpError(401, 'invalid_credentials', 'wachtwoord of code onjuist');
    await db.q('UPDATE users SET totp_enabled_at = NULL, totp_secret_enc = NULL WHERE id = $1', [u.id]); await db.q('DELETE FROM recovery_codes WHERE user_id = $1', [u.id]);
    await app.audit(ctx, 'mfa.disable', 'user', u.id); notify(u, 'mfa_disabled'); return { ok: true };
  }, { auth: true, rate: AUTH_RATE });
  r.post('/api/me/recovery-codes', async (ctx) => {
    const u = await db.one('SELECT id, password_hash, totp_enabled_at FROM users WHERE id = $1', [ctx.user.user_id]); if (!u.totp_enabled_at) throw bad('mfa_not_enabled');
    if (!(await verifyPassword(u.password_hash, String(ctx.body.password || '')))) throw new HttpError(401, 'invalid_credentials');
    const codes = newRecoveryCodes(); await db.tx(async t => { await t.q('DELETE FROM recovery_codes WHERE user_id = $1', [u.id]); for (const c of codes) await t.q('INSERT INTO recovery_codes (user_id, code_hash) VALUES ($1,$2)', [u.id, recoveryHash(cfg, c)]); });
    await app.audit(ctx, 'mfa.recovery_codes', 'user', u.id); return { ok: true, recoveryCodes: codes };
  }, { auth: true, rate: AUTH_RATE });

  // ------------------------------------------------------------ gegevensexport en verwijderen (AVG)
  r.get('/api/me/export', async (ctx) => {
    const id = ctx.user.user_id; const q = (s) => db.all(s, [id]);
    const out = { exportedAt: new Date().toISOString(), format: 'railworld-export-1',
      account: (await q('SELECT id, email, username, role, status, locale, email_verified_at, totp_enabled_at, created_at, updated_at, last_login_at FROM users WHERE id = $1'))[0],
      devices: await q('SELECT id, name, platform, first_seen, last_seen, revoked_at FROM devices WHERE user_id = $1'),
      sessions: await q('SELECT kind, user_agent, ip_prefix, created_at, last_seen, expires_at, revoked_at FROM sessions WHERE user_id = $1'),
      logins: await q('SELECT success, reason, ip_prefix, user_agent, at FROM login_events WHERE user_id = $1 ORDER BY at DESC'),
      licenses: await q('SELECT l.id, l.type_id, l.source, l.starts_at, l.expires_at, l.revoked_at, l.revoke_reason, l.created_at FROM licenses l WHERE l.user_id = $1'),
      licenseHistory: await q('SELECT license_id, action, data, at FROM license_history WHERE user_id = $1 ORDER BY at'),
      saves: (await q(`SELECT slot, name, version, size, sha256, summary, updated_at, convert_from(data, 'UTF8') AS data FROM saves WHERE user_id = $1`)).map(s => ({ ...s, data: safeJson(s.data) })),
      orders: await q('SELECT id, order_no, product_id, product_snapshot, amount_cents, currency, status, test_mode, payment_ref, consent, billing, created_at, received_at, paid_at, activated_at, cancelled_at, refunded_at, confirmation_no FROM orders WHERE user_id = $1'),
      tickets: await q('SELECT t.id, t.kind, t.subject, t.status, t.created_at, (SELECT json_agg(json_build_object(\'staff\', m.staff, \'body\', m.body, \'at\', m.created_at) ORDER BY m.id) FROM ticket_messages m WHERE m.ticket_id = t.id) AS messages FROM tickets t WHERE t.user_id = $1'),
      playStats: (await q('SELECT seconds, km, sessions, last_play FROM play_stats WHERE user_id = $1'))[0] || null };
    await app.audit(ctx, 'account.export', 'user', id);
    return { body: out, headers: { 'Content-Disposition': `attachment; filename="railworld-export-${new Date().toISOString().slice(0, 10)}.json"` } };
  }, { auth: true, rate: { name: 'export', rps: 0.01, burst: 3 } });
  r.post('/api/me/delete', async (ctx) => {
    const u = await db.one('SELECT id, email, username, locale, role, password_hash, totp_secret_enc, totp_enabled_at FROM users WHERE id = $1', [ctx.user.user_id]);
    if (u.role === 'owner') throw new HttpError(403, 'owner_cannot_delete', 'de eigenaar kan het account niet verwijderen; draag eerst het eigenaarschap over');
    if (!(await verifyPassword(u.password_hash, String(ctx.body.password || '')))) throw new HttpError(401, 'invalid_credentials', 'wachtwoord onjuist');
    if (u.totp_enabled_at && !verifyTotp(openSecret(cfg, u.totp_secret_enc), ctx.body.code)) throw new HttpError(401, 'invalid_code', 'code onjuist');
    if (ctx.body.confirm !== 'DELETE') throw bad('confirm_required', 'bevestig met "DELETE"');
    await deleteAccount(db, u.id); await app.audit(ctx, 'account.delete', 'user', u.id);
    mailer.send('security', u.email, u.locale, { name: u.username, what: SECURITY_TEXT.account_deleted[u.locale] }).catch(() => { });
    ctx.headers['Set-Cookie'] = cookie('rw_session', '', { secure: cfg.cookieSecure, maxAge: 0 }); return { ok: true };
  }, { auth: true, rate: AUTH_RATE });

  // ------------------------------------------------------------ eerste beheerder (eenmalig, met code uit install.sh)
  r.post('/api/setup/first-admin', async (ctx) => {
    const token = cfg.firstAdminToken; if (!token) throw new HttpError(404, 'not_found');
    if ((await db.one(`SELECT count(*)::int n FROM users WHERE role = 'owner'`)).n > 0) throw new HttpError(409, 'already_set_up', 'er is al een eigenaar');
    if (typeof ctx.body.setupToken !== 'string' || sha256(ctx.body.setupToken) !== sha256(token)) throw new HttpError(403, 'invalid_setup_token', 'ongeldige installatiecode');
    const { email, username, password } = ctx.body; if (!EMAIL.test(String(email))) throw bad('invalid_email'); if (!USER.test(String(username))) throw bad('invalid_username');
    const probs = passwordProblems(password, { email, username }); if (probs.length || password.length < 14) throw bad('weak_password', 'beheerderswachtwoord: minstens 14 tekens', { problems: probs });
    const u = await db.one(`INSERT INTO users (email, username, password_hash, role, email_verified_at) VALUES ($1,$2,$3,'owner', now()) RETURNING id`, [email, username, await hashPassword(password)]);
    await app.licenses.grant({ userId: u.id, typeId: 'developer', days: null, source: 'admin', actorId: u.id });
    await app.audit({ user: { user_id: u.id }, ipPrefix: ctx.ipPrefix }, 'setup.first_admin', 'user', u.id);
    return { status: 201, body: { ok: true, next: 'Log in en schakel tweestapsverificatie in; zonder 2FA is het beheerpaneel niet toegankelijk.' } };
  }, { rate: AUTH_RATE, public: true });
}

const safeJson = (s) => { try { return JSON.parse(s); } catch { return s; } };

// Verwijderen: persoonsgegevens meteen wissen (anonimiseren), sessies en saves weg; de rij zelf wordt na de bewaartermijn
// definitief verwijderd door de onderhoudstaak (bestellingen blijven voor de boekhouding, zonder koppeling aan de persoon).
export async function deleteAccount(db, id) {
  await db.tx(async t => {
    await t.q(`UPDATE users SET status = 'deleted', deletion_requested_at = now(), email = 'deleted-' || id || '@deleted.invalid', username = 'deleted_' || substr(replace(id::text, '-', ''), 1, 12),
      password_hash = 'deleted', avatar = NULL, avatar_type = NULL, totp_secret_enc = NULL, totp_enabled_at = NULL, updated_at = now() WHERE id = $1`, [id]);
    await t.q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
    await t.q('DELETE FROM saves WHERE user_id = $1', [id]); await t.q('DELETE FROM recovery_codes WHERE user_id = $1', [id]); await t.q('DELETE FROM email_tokens WHERE user_id = $1', [id]);
    await t.q('UPDATE login_events SET ip_prefix = NULL, user_agent = NULL WHERE user_id = $1', [id]);
    await t.q(`UPDATE licenses SET revoked_at = COALESCE(revoked_at, now()), revoke_reason = COALESCE(revoke_reason, 'account_deleted') WHERE user_id = $1`, [id]);
  });
}

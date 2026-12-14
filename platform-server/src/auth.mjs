// Authenticatie: Argon2id-wachtwoorden, sessietokens (alleen de SHA-256 staat in de database), CSRF per sessie,
// TOTP-tweestapsverificatie (RFC 6238) met versleuteld geheim, eenmalige herstelcodes, e-mailtokens.
import crypto from 'node:crypto';
import { hash as a2hash, verify as a2verify } from '@node-rs/argon2';
import { sha256, randomToken, safeEqual, HttpError } from './http.mjs';
import { subKey } from './config.mjs';

// OWASP-aanbeveling (2024): Argon2id, m = 19 MiB, t = 2, p = 1. Instelbaar via omgevingsvariabelen.
const A2 = { algorithm: 2, memoryCost: +(process.env.ARGON2_MEMORY_KIB || 19456), timeCost: +(process.env.ARGON2_TIME || 2), parallelism: 1 };
export const hashPassword = (pw) => a2hash(pw, A2);
export async function verifyPassword(stored, pw) { try { return await a2verify(stored, pw); } catch { return false; } }
// vaste dummy-hash zodat een onbekend e-mailadres even lang duurt als een fout wachtwoord (geen account-enumeratie via timing)
let dummy = null; export async function dummyVerify(pw) { dummy ||= await hashPassword(randomToken(16)); await verifyPassword(dummy, pw); return false; }

export function passwordProblems(pw, { email, username } = {}) {
  const p = [];
  if (typeof pw !== 'string' || pw.length < 10) p.push('min_length_10');
  if (typeof pw === 'string' && pw.length > 256) p.push('max_length_256');
  if (typeof pw === 'string') { const l = pw.toLowerCase(); if (email && l.includes(String(email).split('@')[0].toLowerCase())) p.push('contains_email'); if (username && l.includes(String(username).toLowerCase())) p.push('contains_username');
    if (/^(.)\1+$/.test(pw) || COMMON.has(l)) p.push('too_common'); }
  return p;
}
const COMMON = new Set(['password123', 'wachtwoord1', 'qwertyuiop', '1234567890', 'railworld1', 'password1!', 'iloveyou12', 'azertyuiop', 'abcdefghij', 'welkom1234']);

// ---------------------------------------------------------------- sessies
export function newSessionToken() { const token = randomToken(32); return { token, id: sha256(token), csrf: randomToken(24) }; }
export async function createSession(db, { userId, kind, deviceId = null, mfaOk, pendingMfa = false, ua, ip, days }) {
  const s = newSessionToken();
  await db.q(`INSERT INTO sessions (id, user_id, kind, device_id, csrf, mfa_ok, pending_mfa, user_agent, ip_prefix, expires_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now() + ($10 || ' days')::interval)`, [s.id, userId, kind, deviceId, s.csrf, !!mfaOk, !!pendingMfa, ua ? String(ua).slice(0, 300) : null, ip, String(days)]);
  return s;
}
// sessie uit cookie (web) of Authorization: Bearer (desktop/mobiele clients)
export async function loadSession(db, req, cookies) {
  let token = null, viaCookie = false; const a = req.headers.authorization;
  if (a && /^Bearer\s+/i.test(a)) token = a.replace(/^Bearer\s+/i, '').trim(); else if (cookies.rw_session) { token = cookies.rw_session; viaCookie = true; }
  if (!token || token.length > 200) return null;
  const s = await db.one(`SELECT s.id, s.user_id, s.kind, s.device_id, s.csrf, s.mfa_ok, s.pending_mfa, s.created_at, s.last_seen, s.expires_at,
      u.email, u.username, u.role, u.status, u.email_verified_at, u.totp_enabled_at, u.locale
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`, [sha256(token)]);
  if (!s || s.status !== 'active') return null;
  s.viaCookie = viaCookie;
  if (Date.now() - new Date(s.last_seen).getTime() > 60000) db.q('UPDATE sessions SET last_seen = now() WHERE id = $1', [s.id]).catch(() => { }); // hoogstens 1 schrijfactie per minuut
  return s;
}
// CSRF: cookie-sessies moeten bij elke wijzigende aanvraag de sessiegebonden token meesturen (X-CSRF-Token).
// Bearer-clients (desktop) zijn niet kwetsbaar voor CSRF: de browser voegt die header nooit automatisch toe.
export function checkCsrf(req, s) {
  if (!s || !s.viaCookie) return; if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const t = req.headers['x-csrf-token']; if (!t || !safeEqual(t, s.csrf)) throw new HttpError(403, 'csrf', 'CSRF-controle mislukt');
}

// ---------------------------------------------------------------- TOTP (RFC 6238, SHA-1, 30 s, 6 cijfers)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) { let bits = 0, v = 0, out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(v << (5 - bits)) & 31]; return out; }
export function unbase32(s) { const c = String(s).toUpperCase().replace(/[^A-Z2-7]/g, ''); let bits = 0, v = 0; const out = []; for (const ch of c) { v = (v << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
export function totp(secretBuf, t = Date.now(), step = 30) {
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / step))); const h = crypto.createHmac('sha1', secretBuf).update(ctr).digest();
  const o = h[h.length - 1] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
export function verifyTotp(secretBuf, code, t = Date.now()) { const c = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) return false; for (const d of [-1, 0, 1]) if (safeEqual(totp(secretBuf, t + d * 30000), c)) return true; return false; }
// TOTP-geheim versleuteld opslaan (AES-256-GCM, sleutel afgeleid van APP_SECRET)
export function sealSecret(cfg, buf) { const k = subKey(cfg, 'totp'); const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', k, iv); const e = Buffer.concat([c.update(buf), c.final()]); return 'v1.' + Buffer.concat([iv, c.getAuthTag(), e]).toString('base64url'); }
export function openSecret(cfg, s) { const b = Buffer.from(String(s).slice(3), 'base64url'); const d = crypto.createDecipheriv('aes-256-gcm', subKey(cfg, 'totp'), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); }
// herstelcodes: 10 stuks, xxxx-xxxx, alleen de hash wordt bewaard
export function newRecoveryCodes(n = 10) { const out = []; for (let i = 0; i < n; i++) { const r = crypto.randomBytes(5).toString('hex'); out.push(r.slice(0, 5) + '-' + r.slice(5)); } return out; }
export const recoveryHash = (cfg, code) => crypto.createHmac('sha256', subKey(cfg, 'recovery')).update(String(code).toLowerCase().replace(/[^a-f0-9]/g, '')).digest('hex');

// e-mailtokens (verificatie, wachtwoordherstel): willekeurig, gehasht opgeslagen, eenmalig, met vervaltijd
export async function newEmailToken(db, userId, purpose, minutes) {
  const token = randomToken(32); await db.q(`UPDATE email_tokens SET used_at = now() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`, [userId, purpose]);
  await db.q(`INSERT INTO email_tokens (token_hash, user_id, purpose, expires_at) VALUES ($1,$2,$3, now() + ($4 || ' minutes')::interval)`, [sha256(token), userId, purpose, String(minutes)]); return token;
}
export async function useEmailToken(db, token, purpose) {
  if (typeof token !== 'string' || token.length > 100) return null;
  return db.one(`UPDATE email_tokens SET used_at = now() WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha256(token), purpose]);
}

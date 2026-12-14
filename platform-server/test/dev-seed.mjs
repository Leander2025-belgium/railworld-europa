// Ontwikkelhulp: eerste beheerder (met 2FA) + licentiecodes op een LEGE ontwikkeldatabase. Nooit tegen productie gebruiken.
//   BASE=http://127.0.0.1:18094 SETUP_TOKEN=... node test/dev-seed.mjs demo 3   → JSON { codes, adminTotpSecret }
import { totp, unbase32 } from '../src/auth.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:18094'; const [type = 'demo', n = '3'] = process.argv.slice(2);
const jar = new Map(); let csrf = null;
async function req(method, p, body) {
  const h = { 'content-type': 'application/json' }; if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; '); if (csrf && method !== 'GET') h['x-csrf-token'] = csrf;
  const r = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
  const d = await r.json().catch(() => ({})); if (d.csrf) csrf = d.csrf; if (!r.ok) throw new Error(p + ' ' + r.status + ' ' + JSON.stringify(d)); return d;
}
await req('POST', '/api/setup/first-admin', { setupToken: process.env.SETUP_TOKEN, email: 'owner@example.test', username: 'eigenaar', password: 'Beheer-Spoor-Sterk-2026!' });
await req('POST', '/api/auth/login', { login: 'eigenaar', password: 'Beheer-Spoor-Sterk-2026!' });
const s = await req('POST', '/api/me/mfa/setup'); await req('POST', '/api/me/mfa/enable', { code: totp(unbase32(s.secret)) });
const c = await req('POST', '/api/admin/codes', { typeId: type, count: Number(n) });
console.log(JSON.stringify({ codes: c.codes, adminTotpSecret: s.secret }));

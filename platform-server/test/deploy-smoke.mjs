// Rooktest tegen een draaiende Docker-installatie (via nginx, zoals Cloudflare het ziet).
// ALLEEN voor een test-/stagingomgeving: maakt een eerste beheerder en testaccounts aan.
//   BASE=http://127.0.0.1:8094 SETUP_TOKEN=... OUTBOX=/srv/railworld/mail-outbox node test/deploy-smoke.mjs
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
import { totp, unbase32 } from '../src/auth.mjs';
import { verifyOffline } from '../src/routes/licenses.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8094', OUT = process.env.OUTBOX;
const results = []; const step = async (name, fn) => { const t = Date.now(); try { await fn(); results.push([name, 'OK', Date.now() - t]); } catch (e) { results.push([name, 'FOUT: ' + e.message, Date.now() - t]); throw e; } };
function client() {
  const jar = new Map(); let csrf = null; let bearer = null;
  const req = async (method, p, body, opt = {}) => {
    const h = { accept: 'application/json', ...(opt.headers || {}) }; if (body !== undefined) h['content-type'] = 'application/json';
    if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; '); if (csrf && method !== 'GET') h['x-csrf-token'] = csrf; if (bearer) h.authorization = 'Bearer ' + bearer;
    const r = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) jar.set(kv.slice(0, i), v); else jar.delete(kv.slice(0, i)); }
    const ct = r.headers.get('content-type') || ''; const data = opt.raw ? Buffer.from(await r.arrayBuffer()) : ct.includes('json') ? await r.json() : await r.text();
    if (data && data.csrf) csrf = data.csrf; return { status: r.status, data, headers: r.headers };
  };
  return { set bearer(v) { bearer = v; }, get: (p, o) => req('GET', p, undefined, o), post: (p, b = {}, o) => req('POST', p, b, o), put: (p, b, o) => req('PUT', p, b, o) };
}
const mailFor = (email) => { const f = fs.readdirSync(OUT).filter((n) => n.includes(email.replace(/[^a-z0-9@._-]/gi, '_'))).sort().pop(); assert.ok(f, 'mail voor ' + email); return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); };
const PW = 'Spoorweg-Rooktest-2026!', stamp = Date.now().toString(36);

const admin = client(); let codes;
await step('eerste beheerder + verplichte 2FA', async () => {
  let r = await admin.post('/api/setup/first-admin', { setupToken: process.env.SETUP_TOKEN, email: `owner-${stamp}@example.test`, username: 'owner' + stamp, password: 'Beheer-Rooktest-2026!' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  r = await admin.post('/api/auth/login', { login: 'owner' + stamp, password: 'Beheer-Rooktest-2026!' }); assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await admin.get('/api/admin/dashboard'); assert.equal(r.status, 403);
  r = await admin.post('/api/me/mfa/setup'); const sec = unbase32(r.data.secret);
  r = await admin.post('/api/me/mfa/enable', { code: totp(sec) }); assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await admin.get('/api/admin/dashboard'); assert.equal(r.status, 200, JSON.stringify(r.data));
});
await step('licentiecodes aanmaken (Standard)', async () => { const r = await admin.post('/api/admin/codes', { typeId: 'standard', count: 2 }); assert.equal(r.status, 200, JSON.stringify(r.data)); codes = r.data.codes; });
const p = client(); const email = `speler-${stamp}@example.test`;
await step('registreren + e-mailverificatie (outbox) + inloggen', async () => {
  let r = await p.post('/api/auth/register', { email, username: 'speler' + stamp, password: PW, lang: 'nl', acceptTerms: true }); assert.equal(r.status, 201, JSON.stringify(r.data));
  const m = mailFor(email); const tok = decodeURIComponent(/#verify=([^\s]+)/.exec(m.text)[1]);
  r = await p.post('/api/auth/verify', { token: tok }); assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await p.post('/api/auth/login', { login: email, password: PW }); assert.equal(r.status, 200, JSON.stringify(r.data));
});
await step('zonder licentie: gamebestand geweigerd via nginx', async () => { const r = await p.get('/play/src/main.js'); assert.equal(r.status, 403); });
await step('code inwisselen → licentie actief', async () => { const r = await p.post('/api/licenses/redeem', { code: codes[0] }); assert.equal(r.status, 200, JSON.stringify(r.data)); });
await step('met licentie: gamebestanden 200 + private cache', async () => {
  let r = await p.get('/play/src/main.js'); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.match(r.headers.get('cache-control'), /private/);
  r = await p.get('/play/data/routes/oostende-brussel.json'); assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await p.get('/api/assets/manifest'); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.packs.some((x) => x.allowed));
});
await step('desktop: inloggen met token + ondertekende offline licentie', async () => {
  const d = client(); let r = await d.post('/api/auth/login', { login: email, password: PW, kind: 'desktop', device: { clientId: 'smoke-pc-' + stamp, platform: 'windows' } }); assert.ok(r.data.token, JSON.stringify(r.data));
  d.bearer = r.data.token; r = await d.post('/api/licenses/offline'); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.doesNotMatch(JSON.stringify(r.data), /PRIVATE/);
  const pub = (await d.get('/api/licenses/public-key')).data.toString(); const v = verifyOffline(pub, r.data.token, { deviceId: r.data.payload.dev }); assert.equal(v.ok, true); assert.equal(v.payload.typ, 'standard');
});
await step('downloads: tijdelijke link → X-Accel (Range, sha256)', async () => {
  const r = await p.get('/api/downloads'); assert.equal(r.status, 200); const d = (r.data.downloads || r.data).find((x) => x.present && x.allowed);
  if (!d) { results.push(['  (geen download in de catalogus – overgeslagen)', 'OK', 0]); return; }
  const l = await p.post('/api/downloads/link', { file: d.file }); assert.equal(l.status, 200, JSON.stringify(l.data));
  const u = new URL(l.data.url, BASE).pathname; const full = await p.get(u, { raw: true }); assert.equal(full.status, 200); assert.match(full.headers.get('cache-control') || '', /private/);
  const { createHash } = await import('node:crypto'); assert.equal(createHash('sha256').update(full.data).digest('hex'), d.sha256);
  const part = await p.get(u, { raw: true, headers: { range: 'bytes=100-199' } }); assert.equal(part.status, 206); assert.equal(part.data.length, 100);
  const bad = await client().get(u.slice(0, -3) + 'AAA'); assert.equal(bad.status, 403);
  assert.equal((await client().get('/_protected_downloads/' + d.file)).status, 404, 'interne locatie niet rechtstreeks');
});
await step('cloud save + conflict', async () => {
  let r = await p.put('/api/saves/1', { data: { pos: 1 }, name: 'rooktest' }); assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await p.put('/api/saves/1', { data: { pos: 2 }, baseVersion: 0 }); assert.equal(r.status, 409);
});
await step('beheer ziet speler + auditlog', async () => { const r = await admin.get('/api/admin/audit'); assert.equal(r.status, 200, JSON.stringify(r.data)); });
await step('anoniem: beschermde bestanden + interne API dicht', async () => {
  const a = client(); assert.equal((await a.get('/play/src/main.js')).status, 401); assert.equal((await a.get('/api/internal/authz')).status, 404); assert.equal((await a.get('/_protected_downloads/downloads.json')).status, 404);
});
for (const [n, s, ms] of results) console.log(`${s === 'OK' ? 'OK  ' : 'FOUT'} ${n} (${ms} ms)${s === 'OK' ? '' : ' – ' + s}`);

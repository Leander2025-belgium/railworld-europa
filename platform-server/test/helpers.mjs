// Testhulpmiddelen: tijdelijke database per testbestand, server op een vrije poort, HTTP-client met cookie-jar en CSRF.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import pg from 'pg';

export const ADMIN_DB = process.env.TEST_DATABASE_URL || 'postgres://railworld:devpass@127.0.0.1:55432/railworld';
export async function withTempDb() {
  const name = 'rwtest_' + crypto.randomBytes(4).toString('hex'); const c = new pg.Client({ connectionString: ADMIN_DB }); await c.connect(); await c.query(`CREATE DATABASE ${name}`); await c.end();
  const u = new URL(ADMIN_DB); u.pathname = '/' + name;
  return { url: u.toString(), async drop() { const c = new pg.Client({ connectionString: ADMIN_DB }); await c.connect(); await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`); await c.end(); } };
}

export async function startTestServer(env = {}) {
  const tdb = await withTempDb(); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rwapi-'));
  const base = { NODE_ENV: 'test', DATABASE_URL: tdb.url, API_PORT: '0', MAIL_TRANSPORT: 'file', MAIL_DIR: path.join(tmp, 'mail'), DOWNLOADS_DIR: path.join(tmp, 'dl'), LOG_DIR: path.join(tmp, 'logs'), BACKUP_DIR: path.join(tmp, 'bk'),
    GAME_DIR: path.resolve(import.meta.dirname, '..', '..'), WEBSITE_DIR: path.resolve(import.meta.dirname, '..', '..', 'website'), LIVE_HUB: '0', SERVE_STATIC: '1', RATE_LIMIT_RPS: '1000', RATE_LIMIT_BURST: '5000', RATE_LIMIT_ROUTE_SCALE: '1000',
    ARGON2_MEMORY_KIB: '8192', FIRST_ADMIN_TOKEN: 'setup-' + crypto.randomBytes(8).toString('hex'), PUBLIC_URL: 'http://localhost:8094', ...env };
  const saved = {}; for (const [k, v] of Object.entries(base)) { saved[k] = process.env[k]; process.env[k] = v; }
  fs.mkdirSync(base.DOWNLOADS_DIR, { recursive: true });
  const { loadConfig } = await import('../src/config.mjs'); const { startServer } = await import('../src/main.mjs');
  const cfg = loadConfig(); const s = await startServer({ cfg, log: () => { } });
  const port = s.server.address().port;
  return { ...s, port, tmp, env: base, url: `http://127.0.0.1:${port}`,
    async stop() { await s.close(); await tdb.drop(); for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } fs.rmSync(tmp, { recursive: true, force: true }); },
    lastMail(to) { const d = base.MAIL_DIR; const f = fs.readdirSync(d).filter(f => f.includes(to.replace(/[^a-z0-9@._-]/gi, '_'))).sort().pop(); return f ? JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) : null; } };
}

// client met cookies (web) of bearer-token (desktop)
export function client(base, { headers = {} } = {}) {
  const jar = new Map(); let csrf = null; let bearer = null;
  const c = {
    jar, get csrf() { return csrf; }, set csrf(v) { csrf = v; }, set bearer(v) { bearer = v; }, get bearer() { return bearer; },
    async req(method, p, body, opt = {}) {
      const h = { ...headers, ...(opt.headers || {}) }; if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
      if (bearer) h.authorization = 'Bearer ' + bearer; if (csrf && method !== 'GET' && opt.csrf !== false) h['x-csrf-token'] = csrf;
      let b = body; if (body !== undefined && !Buffer.isBuffer(body) && typeof body !== 'string') { b = JSON.stringify(body); h['content-type'] = 'application/json'; }
      const r = await fetch(base + p, { method, headers: h, body: b, redirect: 'manual' });
      for (const sc of r.headers.getSetCookie?.() || []) { const [kv] = sc.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/.test(sc)) jar.delete(k); else jar.set(k, v); }
      const ct = r.headers.get('content-type') || ''; const data = ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
      if (data && data.csrf) csrf = data.csrf; return { status: r.status, data, headers: r.headers };
    },
    get: (p, o) => c.req('GET', p, undefined, o), post: (p, b = {}, o) => c.req('POST', p, b, o), put: (p, b, o) => c.req('PUT', p, b, o), patch: (p, b, o) => c.req('PATCH', p, b, o), del: (p, o) => c.req('DELETE', p, undefined, o),
  };
  return c;
}

export const PW = 'Spoorweg-Test-2026!';
export async function registerVerified(srv, name, { verify = true, password = PW } = {}) {
  const email = `${name}@example.test`; const c = client(srv.url);
  const r = await c.post('/api/auth/register', { email, username: name, password, acceptTerms: true }); if (r.status !== 201) throw new Error('register ' + JSON.stringify(r.data));
  if (verify) { const m = srv.lastMail(email); const tok = decodeURIComponent(/#verify=([^\s]+)/.exec(m.text)[1]); const v = await c.post('/api/auth/verify', { token: tok }); if (v.status !== 200) throw new Error('verify'); }
  const l = await c.post('/api/auth/login', { login: email, password }); if (l.status !== 200) throw new Error('login ' + JSON.stringify(l.data));
  return { c, email, id: r.data.userId };
}

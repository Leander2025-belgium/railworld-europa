// RailWorld 9.4 – lokale belastingstest van het platform (website + API + /play-autorisatie via nginx).
// ALLEEN tegen een test-/sandboxinstallatie gebruiken, nooit tegen de live server zonder toestemming van de eigenaar.
// De server rendert niets: dit meet alleen wat de server per speler doet (sessie, licentiecheck, beveiligde gamebestanden,
// cloud save). Elke virtuele gebruiker (VU) heeft een eigen account en een eigen (gesimuleerd) client-IP via CF-Connecting-IP,
// zoals verkeer dat via de Cloudflare Tunnel binnenkomt; zo meet de test capaciteit en niet de limiet per IP.
//
//   1) voorbereiden:  BASE=http://127.0.0.1:8094 SETUP_TOKEN=... OUTBOX=/srv/railworld/mail-outbox node test/loadtest.mjs prepare 100
//   2) meten:         BASE=http://127.0.0.1:8094 node test/loadtest.mjs run 1,5,10,25,50,100 20   (niveaus, seconden per niveau)
// De gebruikerspool staat in LOADTEST_POOL (standaard ./loadtest-pool.json, bevat alleen testaccounts; niet committen).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { totp, unbase32 } from '../src/auth.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8094', OUT = process.env.OUTBOX, POOL = process.env.LOADTEST_POOL || './loadtest-pool.json';
const PW = 'Belasting-Test-Spoor-2026!';
function client(ip) {
  const jar = new Map(); let csrf = null;
  const req = async (method, p, body) => {
    const h = { accept: 'application/json', 'cf-connecting-ip': ip }; if (body !== undefined) h['content-type'] = 'application/json';
    if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; '); if (csrf && method !== 'GET') h['x-csrf-token'] = csrf;
    const r = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) jar.set(kv.slice(0, i), v); else jar.delete(kv.slice(0, i)); }
    const ct = r.headers.get('content-type') || ''; const data = ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    if (data && data.csrf) csrf = data.csrf; return { status: r.status, data };
  };
  return { jar, get csrf() { return csrf; }, set csrf(v) { csrf = v; }, req };
}
const ipOf = (i) => `10.${94}.${(i >> 8) & 255}.${i & 255}`;
const mailFor = (email) => { const f = fs.readdirSync(OUT).filter((n) => n.includes(email.replace(/[^a-z0-9@._-]/gi, '_'))).sort().pop(); if (!f) throw new Error('geen mail voor ' + email); return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); };

async function prepare(n) {
  if (!OUT) throw new Error('OUTBOX ontbreekt (mailmodus "file" vereist voor de test)');
  const stamp = Date.now().toString(36), admin = client('10.94.255.254');
  let r = await admin.req('POST', '/api/setup/first-admin', { setupToken: process.env.SETUP_TOKEN, email: `lt-owner-${stamp}@example.test`, username: 'ltowner' + stamp, password: 'Beheer-Belasting-2026!' });
  if (r.status !== 201) throw new Error('setup ' + r.status + ' ' + JSON.stringify(r.data));
  await admin.req('POST', '/api/auth/login', { login: 'ltowner' + stamp, password: 'Beheer-Belasting-2026!' });
  r = await admin.req('POST', '/api/me/mfa/setup'); await admin.req('POST', '/api/me/mfa/enable', { code: totp(unbase32(r.data.secret)) });
  r = await admin.req('POST', '/api/admin/codes', { typeId: 'standard', count: n }); const codes = r.data.codes; if (!codes) throw new Error('codes ' + JSON.stringify(r.data));
  const users = [];
  for (let i = 0; i < n; i++) {
    const c = client(ipOf(i)), email = `lt${i}-${stamp}@example.test`;
    r = await c.req('POST', '/api/auth/register', { email, username: `lt${i}x${stamp}`, password: PW, lang: 'nl', acceptTerms: true }); if (r.status !== 201) throw new Error('register ' + i + ' ' + r.status + JSON.stringify(r.data));
    const tok = decodeURIComponent(/#verify=([^\s]+)/.exec(mailFor(email).text)[1]); r = await c.req('POST', '/api/auth/verify', { token: tok }); if (r.status !== 200) throw new Error('verify ' + r.status);
    r = await c.req('POST', '/api/auth/login', { login: email, password: PW }); if (r.status !== 200) throw new Error('login ' + r.status + JSON.stringify(r.data));
    r = await c.req('POST', '/api/licenses/redeem', { code: codes[i] }); if (r.status !== 200) throw new Error('redeem ' + r.status + JSON.stringify(r.data));
    users.push({ i, email, ip: ipOf(i), cookies: [...c.jar], csrf: c.csrf });
    if ((i + 1) % 10 === 0) process.stderr.write(`  ${i + 1}/${n} accounts klaar\n`);
  }
  fs.writeFileSync(POOL, JSON.stringify({ base: BASE, created: new Date().toISOString(), users }, null, 1), { mode: 0o600 });
  console.log(`pool met ${users.length} testaccounts (Standard-licentie) → ${POOL}`);
}

// Eén iteratie = wat een speler doet bij het openen en spelen: sessie + licentie controleren, een paar beveiligde
// gamebestanden (elk via auth_request), en om de 5 iteraties een cloud save (±16 KB).
const FILES = ['/play/index.html', '/play/src/main.js', '/play/data/routes/index.json', '/play/src/ui/style.css'];
const saveBody = (k) => ({ name: 'belasting', data: { blob: 'x'.repeat(16000), k } });
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p / 100 * a.length))] : null;
function dockerStats() { try { return execFileSync('docker', ['stats', '--no-stream', '--format', '{{.Name}} {{.CPUPerc}} {{.MemUsage}}'], { encoding: 'utf8', timeout: 15000 }).trim().split('\n').filter(l => /railworld-(api|web|db)/.test(l)); } catch { return []; } }
async function run(levels, secs) {
  const pool = JSON.parse(fs.readFileSync(POOL, 'utf8')).users; const out = [];
  for (const L of levels) {
    if (L > pool.length) { console.log(`niveau ${L}: overgeslagen (pool heeft ${pool.length} accounts)`); continue; }
    const lat = { api: [], play: [], save: [] }, codes = {}; let n = 0, errs = 0; const t0 = Date.now(), end = t0 + secs * 1000; let statsMid = null;
    const vu = async (u) => {
      const c = client(u.ip); for (const [k, v] of u.cookies) c.jar.set(k, v); c.csrf = u.csrf; let it = 0;
      while (Date.now() < end) {
        const steps = [['api', 'GET', '/api/auth/session'], ['api', 'GET', '/api/licenses/check'], ...FILES.map(f => ['play', 'GET', f])];
        if (it % 5 === 0) steps.push(['save', 'PUT', '/api/saves/1']);
        for (const [kind, m, p] of steps) { if (Date.now() >= end) break; const s = performance.now(); let st = 0;
          try { const r = await c.req(m, p, m === 'PUT' ? { ...saveBody(it), force: true } : undefined); st = r.status; } catch { st = 'ERR'; }
          const d = performance.now() - s; lat[kind].push(d); n++; codes[st] = (codes[st] || 0) + 1; if (st !== 200) errs++; }
        it++;
      }
    };
    const mid = setTimeout(() => { statsMid = dockerStats(); }, secs * 500);
    await Promise.all(pool.slice(0, L).map(vu)); clearTimeout(mid);
    const dur = (Date.now() - t0) / 1000; for (const k in lat) lat[k].sort((a, b) => a - b);
    const all = [...lat.api, ...lat.play, ...lat.save].sort((a, b) => a - b); const f = (x) => x == null ? '—' : x.toFixed(1);
    const row = { vus: L, seconds: +dur.toFixed(1), requests: n, rps: +(n / dur).toFixed(1), errorRate: +(errs / Math.max(1, n) * 100).toFixed(2), status: codes,
      p50: +f(pct(all, 50)), p95: +f(pct(all, 95)), p99: +f(pct(all, 99)), api_p95: +f(pct(lat.api, 95)), play_p95: +f(pct(lat.play, 95)), save_p95: +f(pct(lat.save, 95)), containers: statsMid };
    out.push(row); console.log(JSON.stringify(row));
  }
  return out;
}
const [cmd, a1, a2] = process.argv.slice(2);
if (cmd === 'prepare') await prepare(Number(a1 || 100));
else if (cmd === 'run') { const res = await run(String(a1 || '1,5,10,25,50').split(',').map(Number), Number(a2 || 20)); if (process.env.LOADTEST_OUT) fs.writeFileSync(process.env.LOADTEST_OUT, JSON.stringify({ base: BASE, at: new Date().toISOString(), results: res }, null, 1)); }
else console.log('gebruik: loadtest.mjs prepare <n> | run <niveaus> <seconden>');

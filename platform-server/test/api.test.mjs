// Integratietests tegen een echte PostgreSQL (tijdelijke database per run). Vereist TEST_DATABASE_URL of de lokale dev-database.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { startTestServer, client, registerVerified, PW } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { verifyOffline } from '../src/routes/licenses.mjs';

let srv, admin, adminCodes;
before(async () => { srv = await startTestServer(); });
after(async () => { await srv?.stop(); });

async function makeAdmin() {
  if (admin) return admin; const c = client(srv.url);
  let r = await c.post('/api/setup/first-admin', { setupToken: 'wrong', email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 403);
  r = await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 201);
  r = await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'o2@example.test', username: 'owner2', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 409, 'tweede eigenaar geweigerd');
  r = await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); assert.equal(r.status, 200);
  r = await c.get('/api/admin/dashboard'); assert.equal(r.status, 403); assert.equal(r.data.error, 'mfa_setup_required', 'beheer zonder 2FA geweigerd');
  r = await c.post('/api/me/mfa/setup'); assert.equal(r.status, 200); const secret = unbase32(r.data.secret); assert.match(r.data.qrSvg, /<svg/);
  r = await c.post('/api/me/mfa/enable', { code: '000000' }); assert.equal(r.status, 401);
  r = await c.post('/api/me/mfa/enable', { code: totp(secret) }); assert.equal(r.status, 200); assert.equal(r.data.recoveryCodes.length, 10);
  r = await c.get('/api/admin/dashboard'); assert.equal(r.status, 200, 'na 2FA wel toegang'); assert.ok(r.data.counts.users >= 1);
  admin = { c, secret, recovery: r.data.recoveryCodes }; return admin;
}
async function codes(typeId, extra = {}) { const a = await makeAdmin(); const r = await a.c.post('/api/admin/codes', { typeId, count: 3, ...extra }); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.codes; }

test('registreren, e-mailverificatie, inloggen, uitloggen', async () => {
  const c = client(srv.url);
  let r = await c.post('/api/auth/register', { email: 'anna@example.test', username: 'anna', password: 'kort', acceptTerms: true }); assert.equal(r.status, 400); assert.equal(r.data.error, 'weak_password');
  r = await c.post('/api/auth/register', { email: 'anna@example.test', username: 'anna', password: PW }); assert.equal(r.data.error, 'terms_required');
  r = await c.post('/api/auth/register', { email: 'anna@example.test', username: 'anna', password: PW, acceptTerms: true }); assert.equal(r.status, 201);
  r = await c.post('/api/auth/register', { email: 'ANNA@example.test', username: 'anna2', password: PW, acceptTerms: true }); assert.equal(r.status, 409, 'e-mail hoofdletterongevoelig uniek');
  const mail = srv.lastMail('anna@example.test'); assert.match(mail.text, /#verify=/);
  r = await c.post('/api/auth/login', { login: 'anna@example.test', password: PW }); assert.equal(r.status, 200); assert.ok(c.jar.get('rw_session'));
  r = await c.get('/api/me'); assert.equal(r.data.user.emailVerified, false);
  r = await c.post('/api/auth/verify', { token: 'ongeldig' }); assert.equal(r.status, 400);
  r = await c.post('/api/auth/verify', { token: decodeURIComponent(/#verify=(\S+)/.exec(mail.text)[1]) }); assert.equal(r.status, 200);
  r = await c.get('/api/me'); assert.equal(r.data.user.emailVerified, true); assert.equal(r.data.license.valid, false);
  r = await c.post('/api/auth/logout'); assert.equal(r.status, 200); r = await c.get('/api/me'); assert.equal(r.status, 401);
});

test('verkeerd wachtwoord, geen enumeratie, vergrendeling na herhaalde fouten', async () => {
  const c = client(srv.url); await registerVerified(srv, 'bram');
  let r = await c.post('/api/auth/login', { login: 'bram', password: 'fout-wachtwoord-1' }); assert.equal(r.status, 401); assert.equal(r.data.error, 'invalid_credentials');
  r = await c.post('/api/auth/login', { login: 'bestaatniet', password: 'fout-wachtwoord-1' }); assert.equal(r.status, 401); assert.equal(r.data.error, 'invalid_credentials', 'zelfde fout voor onbekend account');
  for (let i = 0; i < 7; i++) await c.post('/api/auth/login', { login: 'bram', password: 'fout' + i });
  r = await c.post('/api/auth/login', { login: 'bram', password: PW }); assert.equal(r.status, 429); assert.equal(r.data.error, 'account_locked', 'ook het juiste wachtwoord wordt tijdens de vergrendeling geweigerd');
});

test('wachtwoord vergeten en herstellen beëindigt alle sessies', async () => {
  const { c, email } = await registerVerified(srv, 'carla'); const other = client(srv.url);
  let r = await other.post('/api/auth/forgot', { email: 'niemand@example.test' }); assert.equal(r.status, 200, 'altijd ok');
  r = await other.post('/api/auth/forgot', { email }); assert.equal(r.status, 200);
  const tok = decodeURIComponent(/#reset=(\S+)/.exec(srv.lastMail(email).text)[1]);
  r = await other.post('/api/auth/reset', { token: tok, password: 'Nieuw-Spoor-Wachtwoord-9' }); assert.equal(r.status, 200);
  r = await other.post('/api/auth/reset', { token: tok, password: 'Nog-Een-Wachtwoord-9' }); assert.equal(r.status, 400, 'link is eenmalig');
  r = await c.get('/api/me'); assert.equal(r.status, 401, 'oude sessie beëindigd');
  r = await other.post('/api/auth/login', { login: email, password: PW }); assert.equal(r.status, 401);
  r = await other.post('/api/auth/login', { login: email, password: 'Nieuw-Spoor-Wachtwoord-9' }); assert.equal(r.status, 200);
});

test('CSRF: cookie-sessie zonder token geweigerd', async () => {
  const { c } = await registerVerified(srv, 'dirk');
  let r = await c.patch('/api/me', { locale: 'en' }, { csrf: false }); assert.equal(r.status, 403); assert.equal(r.data.error, 'csrf');
  r = await c.patch('/api/me', { locale: 'en' }); assert.equal(r.status, 200);
});

test('zonder licentie: geen game-inhoud, geen bundel, check ongeldig', async () => {
  const { c } = await registerVerified(srv, 'eva'); const anon = client(srv.url);
  assert.equal((await anon.get('/play/index.html')).status, 200, 'startpagina met inlogscherm is publiek');
  assert.equal((await anon.get('/play/src/main.js')).status, 401);
  assert.equal((await c.get('/play/src/main.js')).status, 403);
  assert.equal((await c.get('/play/data/routes/oostende-brussel.json')).status, 403);
  assert.equal((await c.get('/play/server.mjs')).status, 404, 'servercode nooit geserveerd');
  assert.equal((await c.get('/play/../platform-server/src/config.mjs')).status, 404);
  const r = await c.get('/api/licenses/check'); assert.equal(r.data.valid, false);
  assert.equal((await c.get('/api/assets/bundle/oostende-brussel')).status, 403);
  const a = await c.req('GET', '/api/internal/authz', undefined, { headers: { 'x-original-uri': '/play/src/main.js' } }); assert.equal(a.status, 403);
});

test('licentiecode activeren (demo), rechten per route en trein, apparaatlimiet', async () => {
  const [code] = await codes('demo', { days: 14 });
  const un = await registerVerified(srv, 'finn', { verify: false });
  let r = await un.c.post('/api/licenses/redeem', { code }); assert.equal(r.status, 403, 'eerst e-mail bevestigen');
  const { c } = await registerVerified(srv, 'gerda');
  r = await c.post('/api/licenses/redeem', { code: 'RW-AAAAA-BBBBB-CCCCC-DDDDD' }); assert.equal(r.status, 400);
  assert.equal((await c.get('/play/src/main.js')).status, 403, 'zonder licentie (zet de rechtencache voor deze sessie)');
  r = await c.post('/api/licenses/redeem', { code: code.toLowerCase().replace(/-/g, ' ') }); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.summary.type, 'demo');
  r = await c.post('/api/licenses/redeem', { code }); assert.equal(r.status, 400, 'code met max_uses 1 is op');
  r = await c.get('/api/licenses/check'); assert.equal(r.data.valid, true); assert.equal(r.data.device.activated, true);
  assert.equal((await c.get('/play/src/main.js')).status, 200);
  const rt = await c.get('/play/data/routes/oostende-brussel.json'); assert.equal(rt.status, 200); assert.ok(rt.data.id || rt.data.name);
  assert.equal((await c.get('/play/data/routes/koeln-frankfurt.json')).status, 403, 'route buiten demo');
  r = await c.get('/api/assets/bundle/oostende-brussel?train=nmbs_am96'); assert.equal(r.status, 200); assert.ok(r.data.files.length >= 2); assert.ok(r.data.files.every(f => /^[a-f0-9]{64}$/.test(f.h)));
  assert.equal((await c.get('/api/assets/bundle/oostende-brussel?train=db_ice3')).status, 403, 'trein buiten demo');
  r = await c.get('/api/assets/manifest'); const be = r.data.packs.find(p => p.id === 'BE'); assert.equal(be.allowed, true); assert.equal(r.data.packs.find(p => p.id === 'DE').allowed, false); assert.equal(r.data.packs.find(p => p.id === 'DE').files, undefined);
  // apparaatlimiet demo = 2: derde apparaat geweigerd
  for (const [i, expect] of [[2, true], [3, false]]) { const d = client(srv.url); await d.post('/api/auth/login', { login: 'gerda', password: PW, device: { clientId: 'device-nummer-' + i, platform: 'ios' } });
    r = await d.get('/api/licenses/check'); assert.equal(r.data.valid, expect, 'apparaat ' + i); if (!expect) assert.equal(r.data.reason, 'device_limit'); }
  // verlopen en ingetrokken
  await srv.db.q(`UPDATE licenses SET expires_at = now() - interval '1 minute' WHERE user_id = (SELECT id FROM users WHERE username = 'gerda')`); srv.app.invalidateContent();
  r = await c.get('/api/licenses/check'); assert.equal(r.data.valid, false, 'verlopen'); assert.equal((await c.get('/play/src/main.js')).status, 403);
  await srv.db.q(`UPDATE licenses SET expires_at = NULL, revoked_at = now() WHERE user_id = (SELECT id FROM users WHERE username = 'gerda')`); srv.app.invalidateContent();
  r = await c.get('/api/licenses/check'); assert.equal(r.data.valid, false, 'ingetrokken');
});

test('offline licentie (desktop): ondertekend, apparaatgebonden, niet te vervalsen', async () => {
  const a = await makeAdmin(); await registerVerified(srv, 'hugo');
  let r = await a.c.post('/api/admin/licenses', { user: 'hugo@example.test', typeId: 'standard' }); assert.equal(r.status, 200);
  const d = client(srv.url); r = await d.post('/api/auth/login', { login: 'hugo', password: PW, kind: 'desktop', device: { clientId: 'win-pc-hugo-001', platform: 'windows' } }); assert.ok(r.data.token); assert.equal(d.jar.size, 0, 'desktop krijgt geen cookie');
  d.bearer = r.data.token; r = await d.post('/api/licenses/offline'); assert.equal(r.status, 200, JSON.stringify(r.data));
  const pub = (await d.get('/api/licenses/public-key')).data.toString(); assert.match(pub, /BEGIN PUBLIC KEY/); assert.doesNotMatch(JSON.stringify(r.data), /PRIVATE/);
  const ok = verifyOffline(pub, r.data.token, { deviceId: r.data.payload.dev }); assert.equal(ok.ok, true); assert.equal(ok.payload.typ, 'standard');
  const [h, p, s] = r.data.token.split('.'); const forged = Buffer.from(JSON.stringify({ ...ok.payload, typ: 'premium', ent: ['play', 'pack:*'] })).toString('base64url');
  assert.equal(verifyOffline(pub, `${h}.${forged}.${s}`).reason, 'signature'); assert.equal(verifyOffline(pub, r.data.token, { deviceId: 'ander' }).reason, 'device');
  assert.equal(verifyOffline(pub, r.data.token, { now: Date.now() + 400 * 86400e3 }).reason, 'expired');
  const web = await registerVerified(srv, 'hugo2'); r = await web.c.post('/api/licenses/offline'); assert.equal(r.status, 403);
});

test('cloud save: opslaan, conflict, versies, herstellen, geen toegang voor ander account', async () => {
  const { c } = await registerVerified(srv, 'iris'); const other = await registerVerified(srv, 'jan');
  const state = { pos: [1, 2, 3], route: 'oostende-brussel', money: 120 };
  let r = await c.put('/api/saves/main', { data: state, summary: { route: 'oostende-brussel', money: 120, evil: '<script>' }, name: 'Kust' }); assert.equal(r.status, 200); assert.equal(r.data.version, 1);
  r = await c.put('/api/saves/second', { data: state }); assert.equal(r.status, 403, 'zonder licentie 1 slot');
  r = await c.put('/api/saves/main', { data: { ...state, money: 130 }, baseVersion: 1 }); assert.equal(r.data.version, 2);
  r = await c.put('/api/saves/main', { data: { ...state, money: 999 }, baseVersion: 1 }); assert.equal(r.status, 409, 'ander apparaat was intussen verder'); assert.equal(r.data.server.version, 2);
  r = await c.put('/api/saves/main', { data: { ...state, money: 999 }, baseVersion: 1, force: true }); assert.equal(r.data.version, 3);
  r = await c.get('/api/saves/main/versions'); assert.ok(r.data.versions.some(v => v.kind === 'conflict'), 'conflictversie bewaard');
  const v1 = r.data.versions.find(v => v.version === 1); r = await c.post('/api/saves/main/restore', { versionId: v1.id }); assert.equal(r.status, 200);
  r = await c.get('/api/saves/main'); assert.equal(r.data.data.money, 120); assert.equal(r.data.summary.evil, undefined);
  // tweede client (bv. iPhone) leest dezelfde save
  const phone = client(srv.url); await phone.post('/api/auth/login', { login: 'iris', password: PW, device: { clientId: 'iphone-iris-0001', platform: 'ios' } });
  r = await phone.get('/api/saves/main'); assert.deepEqual(r.data.data.pos, [1, 2, 3]);
  r = await other.c.get('/api/saves/main'); assert.equal(r.status, 404, 'ander account ziet deze save niet');
  r = await other.c.get(`/api/saves/main/versions`); assert.equal(r.data.versions.length, 0);
  r = await other.c.post('/api/saves/main/restore', { versionId: v1.id }); assert.equal(r.status, 404, 'versie-id van ander account onbruikbaar');
  r = await c.put('/api/saves/main', { data: { big: 'x'.repeat(3 * 1024 * 1024) } }); assert.equal(r.status, 413);
});

test('downloads: alleen met recht, tijdelijke link, Range/hervatten, vervalste link geweigerd', async () => {
  const dl = srv.env.DOWNLOADS_DIR; const bin = crypto.randomBytes(100000); fs.writeFileSync(path.join(dl, 'RailWorld-Setup-9.4.exe'), bin);
  fs.writeFileSync(path.join(dl, 'downloads.json'), JSON.stringify([{ file: 'RailWorld-Setup-9.4.exe', name: 'Windows-installer', platform: 'windows', version: '9.4' }, { file: '../etc/passwd' }]));
  const { c } = await registerVerified(srv, 'karel');
  let r = await c.get('/api/downloads'); assert.equal(r.data.downloads.length, 1); assert.equal(r.data.downloads[0].allowed, false); assert.equal(r.data.downloads[0].sha256, undefined);
  r = await c.post('/api/downloads/link', { file: 'RailWorld-Setup-9.4.exe' }); assert.equal(r.status, 403);
  const a = await makeAdmin(); await a.c.post('/api/admin/licenses', { user: 'karel@example.test', typeId: 'premium' }); srv.app.invalidateContent();
  r = await c.get('/api/downloads'); assert.equal(r.data.downloads[0].sha256, crypto.createHash('sha256').update(bin).digest('hex'));
  r = await c.post('/api/downloads/link', { file: 'RailWorld-Setup-9.4.exe' }); assert.equal(r.status, 200); const p = new URL(r.data.url).pathname;
  const anon = client(srv.url); r = await anon.get(p); assert.equal(r.status, 200); assert.ok(Buffer.compare(r.data, bin) === 0);
  r = await anon.req('GET', p, undefined, { headers: { range: 'bytes=50000-' } }); assert.equal(r.status, 206); assert.equal(r.data.length, 50000); assert.ok(Buffer.compare(r.data, bin.subarray(50000)) === 0);
  const bad = p.slice(0, -3) + (p.endsWith('AAA') ? 'BBB' : 'AAA'); assert.equal((await anon.get(bad)).status, 403);
  const n = (await srv.db.one(`SELECT count(*)::int n FROM downloads`)).n; assert.ok(n >= 1, 'download gelogd');
});

test('beheer: alleen staf, rollen, audit; andere accounts afgeschermd', async () => {
  const a = await makeAdmin(); const { c, id } = await registerVerified(srv, 'lies');
  assert.equal((await c.get('/api/admin/dashboard')).status, 403); assert.equal((await c.get('/api/admin/users')).status, 403);
  let r = await a.c.get('/api/admin/users?q=lies'); assert.equal(r.data.users.length, 1);
  r = await a.c.patch(`/api/admin/users/${id}`, { status: 'blocked' }); assert.equal(r.status, 200);
  assert.equal((await c.get('/api/me')).status, 401, 'geblokkeerd account uitgelogd');
  r = await a.c.get('/api/admin/audit?action=admin.user'); assert.ok(r.data.audit.some(x => x.action === 'admin.user.update' && x.target_id === id));
  // apparaat van een ander account kan niet verwijderd worden
  const m = await registerVerified(srv, 'mila'); const ownDev = (await m.c.get('/api/me/devices')).data.devices[0].id;
  const n = await registerVerified(srv, 'noor'); assert.equal((await n.c.del('/api/me/devices/' + ownDev)).status, 404);
  r = await a.c.get('/api/admin/server'); assert.equal(r.status, 200); assert.ok(r.data.config.some(x => x.key === 'APP_SECRET')); assert.doesNotMatch(JSON.stringify(r.data.config), new RegExp(srv.cfg.appSecret));
});

test('2FA voor spelers: inloggen vraagt tweede stap, herstelcode eenmalig', async () => {
  const { c } = await registerVerified(srv, 'olga');
  let r = await c.post('/api/me/mfa/setup'); const sec = unbase32(r.data.secret); r = await c.post('/api/me/mfa/enable', { code: totp(sec) }); const rec = r.data.recoveryCodes;
  const d = client(srv.url); r = await d.post('/api/auth/login', { login: 'olga', password: PW }); assert.equal(r.data.mfaRequired, true);
  assert.equal((await d.get('/api/saves')).status, 401, 'zonder tweede stap geen toegang');
  r = await d.post('/api/auth/mfa', { recoveryCode: rec[0] }); assert.equal(r.status, 200); assert.equal(r.data.recoveryCodesLeft, 9);
  assert.equal((await d.get('/api/saves')).status, 200);
  const e = client(srv.url); await e.post('/api/auth/login', { login: 'olga', password: PW }); r = await e.post('/api/auth/mfa', { recoveryCode: rec[0] }); assert.equal(r.status, 401, 'herstelcode al gebruikt');
});

test('testbetaling: winkel dicht, bestelling, alleen beheerder rondt af, idempotent, terugbetaling trekt in', async () => {
  const a = await makeAdmin(); const { c } = await registerVerified(srv, 'piet');
  let r = await c.post('/api/shop/orders', { productId: 'premium' }); assert.equal(r.status, 403); assert.equal(r.data.error, 'shop_closed');
  r = await a.c.put('/api/admin/settings/shop', { enabled: true }); assert.equal(r.status, 200);
  r = await c.post('/api/shop/orders', { productId: 'premium', billing: { name: 'Piet', country: 'BE' } }); assert.equal(r.status, 200); assert.equal(r.data.testMode, true); const oid = r.data.orderId;
  r = await c.post(`/api/payments/test/${oid}/complete`, { outcome: 'paid' }); assert.equal(r.status, 403, 'speler kan testbetaling niet zelf afronden');
  r = await a.c.post(`/api/payments/test/${oid}/complete`, { outcome: 'paid' }); assert.equal(r.data.paid, true);
  r = await a.c.post(`/api/payments/test/${oid}/complete`, { outcome: 'paid' }); assert.equal(r.data.already, true, 'tweede keer geen tweede licentie');
  assert.equal((await srv.db.one(`SELECT count(*)::int n FROM licenses WHERE order_id = $1`, [oid])).n, 1);
  r = await c.get('/api/licenses/check'); assert.equal(r.data.type, 'premium');
  r = await a.c.post(`/api/admin/orders/${oid}/refund`); assert.equal(r.status, 200); srv.app.invalidateContent();
  r = await c.get('/api/licenses/check'); assert.equal(r.data.valid, false, 'terugbetaling trekt licentie in');
  r = await c.req('POST', '/api/payments/webhook/stripe', '{"id":"evt_1"}', { headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=00' } }); assert.equal(r.status, 403);
  await a.c.put('/api/admin/settings/shop', { enabled: false });
});

test('gegevensexport en account verwijderen', async () => {
  const { c, id } = await registerVerified(srv, 'quinn'); await c.put('/api/saves/main', { data: { a: 1 } });
  let r = await c.get('/api/me/export'); assert.equal(r.status, 200); assert.equal(r.data.account.username, 'quinn'); assert.equal(r.data.saves.length, 1); assert.doesNotMatch(JSON.stringify(r.data), /password_hash|totp_secret/);
  r = await c.post('/api/me/delete', { password: PW, confirm: 'nee' }); assert.equal(r.status, 400);
  r = await c.post('/api/me/delete', { password: PW, confirm: 'DELETE' }); assert.equal(r.status, 200);
  const u = await srv.db.one('SELECT email, status FROM users WHERE id = $1', [id]); assert.equal(u.status, 'deleted'); assert.match(u.email, /deleted\.invalid$/);
  assert.equal((await srv.db.one('SELECT count(*)::int n FROM saves WHERE user_id = $1', [id])).n, 0);
  r = await client(srv.url).post('/api/auth/login', { login: 'quinn@example.test', password: PW }); assert.equal(r.status, 401);
});

test('onderhoudsmodus: spelers geweigerd, beheerder en status bereikbaar', async () => {
  const a = await makeAdmin(); const { c } = await registerVerified(srv, 'rik');
  await a.c.put('/api/admin/settings/maintenance', { enabled: true, message: 'update' });
  assert.equal((await c.get('/api/saves')).status, 503); assert.equal((await c.get('/api/status')).status, 200); assert.equal((await a.c.get('/api/admin/dashboard')).status, 200);
  await a.c.put('/api/admin/settings/maintenance', { enabled: false });
  assert.equal((await c.get('/api/saves')).status, 200);
});

// Eenheidstests zonder database: handtekeningen, configuratieregels, rechtenlogica, TOTP.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto';
import { presignS3, safeJoin, BLOCK } from '../src/routes/content.mjs';
import { verifyStripeSignature } from '../src/routes/payments.mjs';
import { createContentIndex, allowed, newLicenseCode, normCode } from '../src/routes/licenses.mjs';
import { totp, verifyTotp, base32, unbase32 } from '../src/auth.mjs';

test('S3/R2 SigV4-presign komt overeen met het officiële AWS-voorbeeld', () => {
  const url = presignS3({ endpoint: 'https://examplebucket.s3.amazonaws.com', bucket: '', key: 'test.txt', accessKey: 'AKIAIOSFODNN7EXAMPLE', secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1', expires: 86400, now: new Date('2013-05-24T00:00:00Z') });
  assert.match(url, /X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
});
test('Stripe-webhookhandtekening: geldig, vervalst, verouderd', () => {
  const sec = 'whsec_test'; const body = '{"id":"evt_1"}'; const t = Math.floor(Date.now() / 1000); const sig = crypto.createHmac('sha256', sec).update(`${t}.${body}`).digest('hex');
  assert.equal(verifyStripeSignature(body, `t=${t},v1=${sig}`, sec), true);
  assert.equal(verifyStripeSignature(body + ' ', `t=${t},v1=${sig}`, sec), false);
  assert.equal(verifyStripeSignature(body, `t=${t - 1000},v1=${crypto.createHmac('sha256', sec).update(`${t - 1000}.${body}`).digest('hex')}`, sec), false);
});
test('productie weigert ontwikkelmodus, zwakke geheimen en livebetalingen zonder toestemming', async () => {
  const { loadConfig } = await import('../src/config.mjs'); const keep = { ...process.env };
  try {
    Object.assign(process.env, { NODE_ENV: 'production', DATABASE_URL: 'postgres://x', APP_SECRET: 'kort', RW_DEV_MODE: '1', MAIL_TRANSPORT: 'file' }); delete process.env.LICENSE_SIGNING_KEY;
    assert.throws(() => loadConfig(), /APP_SECRET[\s\S]*LICENSE_SIGNING_KEY[\s\S]*RW_DEV_MODE/);
    const { privateKey } = crypto.generateKeyPairSync('ed25519'); Object.assign(process.env, { APP_SECRET: crypto.randomBytes(32).toString('hex'), LICENSE_SIGNING_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) }); delete process.env.RW_DEV_MODE;
    const c = loadConfig(); assert.equal(c.devMode, false); assert.equal(c.cookieSecure, true); assert.equal(c.limits.routeScale, 1);
    Object.assign(process.env, { PAYMENT_PROVIDER: 'stripe', STRIPE_SECRET_KEY: 'sk_live_abc' }); assert.throws(() => loadConfig(), /Livebetaalsleutel/);
    Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_abc' }); assert.doesNotThrow(() => loadConfig());
  } finally { for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k]; Object.assign(process.env, keep); }
});
test('rechten: route, land, trein, inhoudsvlaggen', () => {
  const man = { packs: [{ id: 'core', files: [{ p: 'src/main.js' }] }, { id: 'BE', country: 'BE', routes: ['oostende-brussel'], files: [{ p: 'data/world/city/oostende.json' }] }, { id: 'DE', country: 'DE', routes: ['koeln-frankfurt'], files: [{ p: 'data/world/city/koeln.json' }] }, { id: 'trains', files: [{ p: 'assets/trains/nmbs_m7/a.glb' }] }] };
  const ci = createContentIndex(man, { routes: [] }); const E = (...a) => new Set(['play', ...a]);
  assert.deepEqual(ci.resource('data/routes/oostende-brussel.json'), { kind: 'route', id: 'oostende-brussel', country: 'BE' });
  assert.equal(allowed(E('route:oostende-brussel'), ci.resource('data/world/city/oostende.json'), null, ci), true);
  assert.equal(allowed(E('route:oostende-brussel'), ci.resource('data/world/city/koeln.json'), null, ci), false);
  assert.equal(allowed(E('pack:DE'), ci.resource('data/routes/koeln-frankfurt.json'), null, ci), true);
  assert.equal(allowed(E('train:nmbs_m7'), ci.resource('assets/trains/nmbs_m7/a.glb'), null, ci), true);
  assert.equal(allowed(E('train:nmbs_m7'), ci.resource('assets/trains/db_ice3/a.glb'), null, ci), false);
  assert.equal(allowed(new Set(['pack:*']), ci.resource('src/main.js'), null, ci), false, 'zonder play niets');
  const flags = new Map([['route:koeln-frankfurt', { enabled: true, entitlement: 'premium' }]]);
  assert.equal(allowed(E('pack:*'), ci.resource('data/routes/koeln-frankfurt.json'), flags, ci), false); assert.equal(allowed(E('pack:*', 'premium'), ci.resource('data/routes/koeln-frankfurt.json'), flags, ci), true);
});
test('licentiecodes en paden', () => {
  const c = newLicenseCode(); assert.match(c, /^RW(-[A-HJ-NP-Z2-9]{5}){4}$/); assert.equal(normCode(c.toLowerCase().replace(/-/g, ' ')).length, 20);
  assert.equal(safeJoin('/srv/game', '../etc/passwd')?.rel, 'etc/passwd'); assert.ok(safeJoin('/srv/game', '../etc/passwd').full.startsWith('/srv/game/'));
});
test('TOTP (RFC 6238-testvector, SHA-1)', () => {
  const key = Buffer.from('12345678901234567890'); assert.equal(totp(key, 59000), '287082'); assert.equal(totp(key, 1111111109000), '081804');
  assert.equal(verifyTotp(key, '287082', 59000 + 25000), true); assert.equal(verifyTotp(key, '287082', 59000 + 95000), false);
  assert.deepEqual(unbase32(base32(key)), key);
});
test('blokkeerfilter: alle gamecode (src/, vendor/) is bereikbaar, servercode en geheimen niet', async () => {
  const fs = await import('node:fs'); const path = await import('node:path'); const root = new URL('../../', import.meta.url).pathname;
  const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
  const game = [...walk('src'), ...walk('vendor')]; assert.ok(game.length > 100);
  const blocked = game.filter((f) => BLOCK.test(f)); assert.deepEqual(blocked, [], 'gamebestanden mogen niet geblokkeerd zijn');
  for (const f of ['platform-server/src/config.mjs', 'server/hub/hub.mjs', 'platform/desktop/main.js', 'tools/x.py', 'deploy/.env.example', '.env', 'src/.secret', 'a/node_modules/x.js', 'config/key.pem', 'docs/x.md', 'server.mjs', 'package.json', 'tests/a.test.mjs'])
    assert.ok(BLOCK.test(f), 'moet geblokkeerd zijn: ' + f);
});

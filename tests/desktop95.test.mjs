// 9.5 desktopapp: toegangsregels identiek aan de server, offline licentie (Ed25519, sleutel vastgepind), tokenopslag, basisgame zonder betaalde inhoud
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
import * as server from '../platform-server/src/routes/licenses.mjs';
const require = createRequire(import.meta.url);
const desk = require('../platform/desktop/lib/contentRules.cjs'); const { verifyOffline, acceptOffline } = require('../platform/desktop/lib/offline.cjs'); const { Store } = require('../platform/desktop/lib/store.cjs');
const rd = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const man = rd('data/packs/manifest.json'), idx = rd('data/routes/index.json');

test('desktop en server beslissen identiek voor elk gamebestand en elke editie', () => {
  const A = server.createContentIndex(man, idx), B = desk.createContentIndex(man, idx);
  const files = [...new Set(man.packs.flatMap(p => p.files.map(f => f.p)))].concat(['index.html', 'src/main.js', 'data/routes/index.json', 'assets/pbr/x.ktx2']);
  const sets = [[], ['play'], ['play', 'pack:BE', 'pack:NL', 'train:*'], ['play', 'pack:*', 'train:*'], ['play', 'route:oostende-brussel'], ['play', 'pack:DE', 'train:ice3'], ['dev', 'play', 'pack:*']].map(s => new Set(s));
  let n = 0; for (const f of files) { const ra = A.resource(f), rb = B.resource(f); assert.deepEqual(rb, ra, f);
    for (const e of sets) { assert.equal(desk.allowed(e, rb, null, B), server.allowed(e, ra, null, A), `${f} ${[...e]}`); n++; } }
  assert.ok(n > 5000, String(n));
});

test('offline licentie: geldig, verlopen, ander apparaat, vervalst, sleutel gewisseld', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519'); const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const sign = (p, key = privateKey) => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return `rwl1.${b}.${crypto.sign(null, Buffer.from('rwl1.' + b), key).toString('base64url')}`; };
  const now = Math.floor(Date.now() / 1000); const p = { v: 1, sub: 'u', dev: 'd1', typ: 'premium', ent: ['play', 'pack:*'], iat: now, exp: now + 3600 };
  assert.equal(verifyOffline(pem, sign(p), { deviceId: 'd1' }).ok, true);
  assert.equal(verifyOffline(pem, sign({ ...p, exp: now - 1 }), { deviceId: 'd1' }).reason, 'expired');
  assert.equal(verifyOffline(pem, sign(p), { deviceId: 'ander' }).reason, 'device');
  const t = sign(p); const forged = t.replace(/\.([^.]+)\./, (_, b) => '.' + Buffer.from(JSON.stringify({ ...p, ent: ['play', 'pack:*', 'dev'] })).toString('base64url') + '.');
  assert.equal(verifyOffline(pem, forged, { deviceId: 'd1' }).reason, 'signature');
  const first = acceptOffline({}, { token: t, publicKey: pem }, 'd1'); assert.equal(first.ok, true); assert.equal(first.state.pinnedKey, pem);
  const other = crypto.generateKeyPairSync('ed25519'); const pem2 = other.publicKey.export({ type: 'spki', format: 'pem' });
  assert.equal(acceptOffline(first.state, { token: sign(p, other.privateKey), publicKey: pem2 }, 'd1').reason, 'key_changed', 'andere serversleutel wordt niet stil aanvaard');
});

test('tokenopslag: versleuteld via safeStorage, rechten 0600, nooit leesbaar in het bestand', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rwd-')); const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...Buffer.from(s)].map(b => b ^ 0x5a)), decryptString: (b) => Buffer.from([...b].map(x => x ^ 0x5a)).toString() };
  const s = new Store(dir, safe); s.setToken('geheim-token-123'); const raw = fs.readFileSync(path.join(dir, 'rw-desktop.json'), 'utf8');
  assert.ok(!raw.includes('geheim-token-123')); assert.equal(new Store(dir, safe).getToken(), 'geheim-token-123');
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'rw-desktop.json')).mode & 0o777, 0o600);
  assert.match(s.get('clientId'), /^[A-Za-z0-9_-]{20,}$/); s.setToken(null); assert.equal(new Store(dir, safe).getToken(), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('installatieprogramma bevat geen betaalde pakketten (landen, treinen)', () => {
  const paid = man.packs.filter(p => p.id !== 'core').flatMap(p => p.files.map(f => f.p)); assert.ok(paid.length > 500);
  for (const f of paid.slice(0, 200)) assert.equal(desk.isStreamed(man, f), true, f);
  assert.equal(desk.isStreamed(man, 'src/main.js'), false); assert.equal(desk.isStreamed(man, 'data/routes/index.json'), false);
  const pkg = rd('platform/desktop/package.json'); assert.deepEqual(pkg.build.extraResources, [{ from: 'game-core', to: 'game' }], 'alleen de gestagede basisgame');
  assert.ok(!JSON.stringify(pkg.build.files).includes('..'), 'geen bestanden van buiten de app-map');
});

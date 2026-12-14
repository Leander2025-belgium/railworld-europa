// 9.5 Download Center: hervatbare uploads, releases publiceren/intrekken, rechten, tijdelijke links, Range, gelijktijdigheid, bandbreedte, updatecontrole.
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict';
import crypto from 'node:crypto'; import http from 'node:http';
import { startTestServer, client, registerVerified } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
import { cmpVersion } from '../src/routes/downloads.mjs';

let srv, A;
before(async () => { srv = await startTestServer(); });
after(async () => { await srv?.stop(); });
async function admin() {
  if (A) return A; const c = client(srv.url);
  await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' });
  const r = await c.post('/api/me/mfa/setup'); await c.post('/api/me/mfa/enable', { code: totp(unbase32(r.data.secret)) }); A = c; return c;
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const exe = (n) => { const b = crypto.randomBytes(n); b.write('MZ', 0); return b; };
async function upload(c, file, buf, meta, { chunk = 40000, interrupt = false } = {}) {
  let r = await c.post('/api/admin/uploads', { file, size: buf.length }); assert.equal(r.status, 200, JSON.stringify(r.data)); const id = r.data.id;
  let off = 0;
  while (off < buf.length) {
    const part = buf.subarray(off, off + chunk);
    r = await c.req('PUT', `/api/admin/uploads/${id}`, part, { headers: { 'upload-offset': String(off), 'content-type': 'application/octet-stream' } }); assert.equal(r.status, 200, JSON.stringify(r.data)); off = r.data.offset;
    if (interrupt && off >= chunk) { interrupt = false; // "verbinding weg": client weet de positie niet meer, vraagt die op en probeert eerst een verkeerde positie
      r = await c.req('PUT', `/api/admin/uploads/${id}`, buf.subarray(0, 10), { headers: { 'upload-offset': '0', 'content-type': 'application/octet-stream' } }); assert.equal(r.status, 409); assert.equal(r.data.offset, off);
      r = await c.get(`/api/admin/uploads/${id}`); assert.equal(r.data.offset, off); }
  }
  return c.post(`/api/admin/uploads/${id}/complete`, meta);
}

test('versievergelijking', () => { assert.equal(cmpVersion('9.5', '9.4.1'), 1); assert.equal(cmpVersion('9.10', '9.9'), 1); assert.equal(cmpVersion('9.5-beta.1', '9.5'), -1); assert.equal(cmpVersion('9.5.0', '9.5'), 0); });

test('Download Center: upload (hervat), controle, publiceren, rechten, link, Range, intrekken', async () => {
  const c = await admin(); const anon = client(srv.url);
  let r = await anon.get('/api/downloads/catalog'); assert.equal(r.status, 200); assert.deepEqual(r.data.latest, [], 'geen fictieve downloads');
  r = await c.post('/api/admin/uploads', { file: '../evil.exe', size: 10 }); assert.equal(r.status, 400);
  const bin = exe(150000);
  // verkeerde checksum en verkeerd bestandstype worden geweigerd
  r = await upload(c, 'RailWorld-Europe-9.5-Setup-x64.exe', bin, { version: '9.5', platform: 'windows-x64', sha256: '0'.repeat(64) }); assert.equal(r.status, 422);
  r = await upload(c, 'RailWorld-Europe-9.5.AppImage', exe(5000), { version: '9.5', platform: 'linux-appimage' }); assert.equal(r.status, 400); assert.equal(r.data.error, 'wrong_file_type');
  r = await upload(c, 'RW-9.5-x64.exe', bin, { version: '9.5', platform: 'windows-x64', sha256: sha(bin), notes: { nl: 'Snelheden', en: 'Speeds' } }, { interrupt: true }); assert.equal(r.status, 200, JSON.stringify(r.data));
  const rel = r.data.release; assert.equal(rel.size, bin.length); assert.equal(rel.sha256, sha(bin)); assert.equal(rel.codeSigned, false); assert.equal(r.data.status, 'draft');
  r = await anon.get('/api/downloads/catalog'); assert.equal(r.data.latest.length, 0, 'concept is niet publiek');
  r = await c.post(`/api/admin/releases/${rel.id}/publish`); assert.equal(r.status, 200);
  r = await anon.get('/api/downloads/catalog?lang=nl'); assert.equal(r.data.latest.length, 1); assert.equal(r.data.latest[0].size, bin.length); assert.equal(r.data.latest[0].sha256, sha(bin)); assert.equal(r.data.latest[0].notes, 'Snelheden');
  assert.equal(JSON.stringify(r.data).includes('/dl/'), false, 'publieke catalogus bevat geen links');

  // speler zonder licentie: zichtbaar maar geen link
  const { c: p } = await registerVerified(srv, 'dlspeler');
  r = await p.get('/api/downloads'); const d = r.data.downloads.find(x => x.release === rel.id); assert.equal(d.allowed, false);
  r = await p.post('/api/downloads/link', { release: rel.id }); assert.equal(r.status, 403);
  assert.equal((await p.get('/api/admin/downloads')).status, 403, 'speler geen beheer');
  await c.post('/api/admin/licenses', { user: 'dlspeler@example.test', typeId: 'standard' }); srv.app.invalidateContent();
  r = await p.post('/api/downloads/link', { release: rel.id }); assert.equal(r.status, 200); const path = new URL(r.data.url).pathname;
  r = await anon.get(path); assert.equal(r.status, 200); assert.equal(sha(r.data), sha(bin)); assert.match(r.headers.get('content-disposition'), /RW-9\.5-x64\.exe/);
  r = await anon.req('GET', path, undefined, { headers: { range: 'bytes=100000-' } }); assert.equal(r.status, 206); assert.equal(r.data.length, 50000);
  // updatecontrole vanuit de desktopapp
  r = await p.get('/api/update/check?platform=windows-x64&current=9.4.1'); assert.equal(r.data.update, true); assert.equal(r.data.latest.version, '9.5'); assert.ok(r.data.url);
  r = await p.get('/api/update/check?platform=windows-x64&current=9.5'); assert.equal(r.data.update, false);
  // bètarelease: niet zichtbaar voor een standaardlicentie
  const b2 = exe(3000); r = await upload(c, 'RW-9.6-beta.exe', b2, { version: '9.6-beta.1', platform: 'windows-x64', channel: 'beta' }); await c.post(`/api/admin/releases/${r.data.release.id}/publish`);
  r = await p.get('/api/downloads'); assert.ok(!r.data.downloads.some(x => x.version === '9.6-beta.1'));
  r = await p.get('/api/update/check?platform=windows-x64&current=9.5'); assert.equal(r.data.update, false, 'standaardlicentie krijgt geen bèta-update');
  // statistiek
  r = await c.get('/api/admin/downloads'); const s = r.data.releases.find(x => x.id === rel.id); assert.ok(s.downloadsTotal >= 1); assert.ok(r.data.disk.freeGB > 0); assert.equal(r.data.writable, true);
  // intrekken: bestaande link werkt meteen niet meer
  r = await c.post(`/api/admin/releases/${rel.id}/revoke`, {}); assert.equal(r.status, 400, 'reden verplicht');
  r = await c.post(`/api/admin/releases/${rel.id}/revoke`, { reason: 'fout gevonden' }); assert.equal(r.status, 200);
  assert.equal((await anon.get(path)).status, 410);
  r = await anon.get('/api/downloads/catalog'); assert.ok(!r.data.latest.some(x => x.id === rel.id));
  // verwijderen: alleen ingetrokken/concept, met bevestiging
  r = await c.req('DELETE', `/api/admin/releases/${rel.id}`, { confirm: 'fout' }); assert.equal(r.status, 400);
  r = await c.req('DELETE', `/api/admin/releases/${rel.id}`, { confirm: 'RW-9.5-x64.exe' }); assert.equal(r.status, 200);
});

test('overbelasting: gelijktijdige downloads per account begrensd; bandbreedtelimiet werkt', async () => {
  const c = await admin(); const buf = exe(200000);
  let r = await upload(c, 'RW-9.5.1-x64.exe', buf, { version: '9.5.1', platform: 'windows-x64' }); assert.equal(r.status, 200, JSON.stringify(r.data)); const id = r.data.release.id;
  await c.post(`/api/admin/releases/${id}/publish`);
  r = await c.put('/api/admin/downloads/settings', { perDownloadKBs: 200, perUserConcurrent: 1 }); assert.equal(r.status, 200);
  r = await c.put('/api/admin/downloads/settings', { maxConcurrent: 0 }); assert.equal(r.status, 400);
  const { c: p } = await registerVerified(srv, 'dlspeler2'); await c.post('/api/admin/licenses', { user: 'dlspeler2@example.test', typeId: 'premium' }); srv.app.invalidateContent();
  r = await p.post('/api/downloads/link', { release: id }); const url = new URL(r.data.url); const target = `${srv.url}${url.pathname}`;
  const t0 = Date.now(); const first = new Promise((ok) => http.get(target, (res) => { let n = 0; res.on('data', d => n += d.length); res.on('end', () => ok({ n, ms: Date.now() - t0, status: res.statusCode })); }));
  await new Promise(r => setTimeout(r, 150));
  const second = await fetch(target); assert.equal(second.status, 429, 'tweede gelijktijdige download van hetzelfde account geweigerd'); assert.ok(second.headers.get('retry-after'));
  const f = await first; assert.equal(f.status, 200); assert.equal(f.n, buf.length);
  assert.ok(f.ms >= 700, `200 kB aan 200 KiB/s duurt ~1 s (gemeten ${f.ms} ms)`);
  await new Promise(r => setTimeout(r, 50)); assert.equal(srv.app.downloadsActive.total, 0, 'teller terug op 0');
  await c.put('/api/admin/downloads/settings', { perDownloadKBs: 0, perUserConcurrent: 2 });
});

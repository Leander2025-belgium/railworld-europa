// 9.4 Cloud Save-client tegen een nagebootste server met dezelfde regels als platform-server/src/routes/saves.mjs
// (de echte server wordt apart getest in platform-server/test/api.test.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { CloudSave } from '../src/save/cloud.js';
const store = () => { const m = new Map(); return { getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
function fakeServer() {
  const srv = { save: null, versions: [], online: true };
  srv.api = async (method, path, body) => {
    if (!srv.online) throw Object.assign(new TypeError('Failed to fetch'), {});
    if (method === 'GET' && path === '/saves') return { saves: srv.save ? [{ slot: 'profile', version: srv.save.version, summary: srv.save.summary, updated_at: 'x' }] : [], slots: 1 };
    if (method === 'GET' && path === '/saves/profile') { if (!srv.save) throw Object.assign(new Error('geen'), { status: 404 }); return { version: srv.save.version, data: JSON.parse(srv.save.json) }; }
    if (method === 'PUT' && path === '/saves/profile') {
      const json = JSON.stringify(body.data);
      if (!srv.save) { srv.save = { version: 1, json, summary: body.summary }; return { version: 1 }; }
      if (srv.save.json === json) return { version: srv.save.version, unchanged: true };
      if (body.baseVersion !== null && body.baseVersion !== srv.save.version && !body.force) throw Object.assign(new Error('conflict'), { status: 409, code: 'save_conflict', data: { server: { version: srv.save.version } } });
      srv.versions.push({ ...srv.save, kind: body.baseVersion !== srv.save.version ? 'conflict' : 'auto' }); srv.save = { version: srv.save.version + 1, json, summary: body.summary }; return { version: srv.save.version };
    }
    throw new Error('onbekend ' + method + ' ' + path);
  };
  return srv;
}
test('upload, ongewijzigd, tweede apparaat haalt binnen', async () => {
  const srv = fakeServer(); const a = store(); a.setItem('tsd2.career', JSON.stringify({ stats: { km: 12.4 } })); a.setItem('rw.wallet', JSON.stringify({ balance: 50 }));
  const A = new CloudSave({ api: srv.api, storage: a }); assert.equal(A.dirty, true);
  let r = await A.push(); assert.equal(r.version, 1); assert.equal(A.dirty, false); assert.equal(srv.save.summary.km, 12); assert.equal(srv.save.summary.money, 50);
  r = await A.push(); assert.equal(r.unchanged, true);
  const b = store(); const B = new CloudSave({ api: srv.api, storage: b }); r = await B.pull(); assert.equal(r.downloaded, true); assert.equal(b.getItem('rw.wallet'), a.getItem('rw.wallet'));
});
test('conflict: twee apparaten wijzigen dezelfde versie → speler kiest; niets gaat verloren', async () => {
  const srv = fakeServer(); const a = store(), b = store(); a.setItem('rw.wallet', '{"balance":1}');
  const A = new CloudSave({ api: srv.api, storage: a }), B = new CloudSave({ api: srv.api, storage: b }); await A.push(); await B.pull();
  a.setItem('rw.wallet', '{"balance":2}'); b.setItem('rw.wallet', '{"balance":3}');
  assert.equal((await A.push()).version, 2);
  let r = await B.push(); assert.ok(r.conflict, 'B krijgt conflict'); assert.equal(B.state, 'conflict');
  r = await B.pull(); assert.ok(r.conflict, 'pull ziet ook conflict want lokaal gewijzigd');
  r = await B.resolve('server'); assert.equal(r.downloaded, true); assert.equal(b.getItem('rw.wallet'), '{"balance":2}'); assert.equal(JSON.parse(b.getItem('rw.cloud.localBackup')).keys['rw.wallet'], '{"balance":3}', 'lokale stand als reservekopie');
  b.setItem('rw.wallet', '{"balance":4}'); a.setItem('rw.wallet', '{"balance":5}'); await B.push(); r = await A.push(); assert.ok(r.conflict);
  r = await A.resolve('local'); assert.equal(r.version, 4); assert.equal(srv.versions.at(-1).kind, 'conflict', 'serverstand bewaard als conflictversie');
});
test('offline: wijziging blijft vuil en gaat later mee', async () => {
  const srv = fakeServer(); const a = store(); a.setItem('tsd2.saves', '{}'); const A = new CloudSave({ api: srv.api, storage: a }); await A.push();
  srv.online = false; a.setItem('tsd2.saves', '{"auto":{"meta":{"time":1}}}'); let r = await A.push(); assert.equal(r.offline, true); assert.equal(A.state, 'offline'); assert.equal(A.dirty, true);
  srv.online = true; r = await A.push(); assert.equal(r.version, 2); assert.equal(A.dirty, false);
});
test('eerste keer op nieuw apparaat met eigen lokale voortgang → conflict i.p.v. stil overschrijven', async () => {
  const srv = fakeServer(); const a = store(); a.setItem('rw.wallet', '{"balance":9}'); await new CloudSave({ api: srv.api, storage: a }).push();
  const b = store(); b.setItem('tsd2.career', '{"rank":3}'); const r = await new CloudSave({ api: srv.api, storage: b }).pull(); assert.ok(r.conflict);
});

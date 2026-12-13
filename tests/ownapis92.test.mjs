// 9.2: configureerbare adapters voor de eigen projecten OVFlow en Wheaterflow (nep-API; de echte endpoints levert de eigenaar)
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'fs'; import os from 'os'; import path from 'path';
import { loadConfig, ownProject, pick } from '../server/hub/providers/ownProjects.mjs';
import { createHub } from '../server/hub/hub.mjs';

const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, arrayBuffer: async () => Buffer.from(JSON.stringify(body)) });

test('zonder configuratie: uit, met duidelijke status', () => {
  const c = loadConfig('ovflow', {}); assert.equal(c.enabled, false); assert.match(c.error, /API-documentatie/);
  const hub = createHub({ fetchImpl: async () => { throw new Error('geen netwerk'); } });
  assert.equal(hub.providers.ovflow.enabled, false); assert.equal(hub.providers.wxflow.enabled, false);
});

test('sleutel in het configuratiebestand wordt geweigerd', () => {
  const f = path.join(os.tmpdir(), 'ovf-' + process.pid + '.json'); fs.writeFileSync(f, JSON.stringify({ baseUrl: 'https://x.test', token: 'geheim' }));
  assert.match(loadConfig('ovflow', { RW_OVFLOW_CONFIG: f }).error, /omgevingsvariabele/); fs.unlinkSync(f);
});

test('pick leest puntpaden', () => { assert.equal(pick({ a: { b: [{ c: 5 }] } }, 'a.b.0.c'), 5); assert.equal(pick({}, 'x.y'), null); });

test('OVFlow: vertrekken en voertuigen via veldkoppeling, sleutel als Bearer-header', async () => {
  const seen = [];
  const fetchImpl = async (url, o) => { seen.push({ url, auth: o.headers.Authorization });
    if (url.includes('/board')) return res(200, { departures: [{ time: '2026-12-13T10:05:00Z', delay: 120, destination: 'Brugge', platform: '3', train: 'IC 1234', cancelled: false }] });
    if (url.includes('/vehicles')) return res(200, { vehicles: [{ id: 'v1', lat: 51.2, lon: 3.2, positionType: 'gps', delay: 60 }, { id: 'v2', lat: 51.1, lon: 3.0, positionType: 'raar' }, { id: 'kapot' }] });
    return res(404, {}); };
  const env = { RW_OVFLOW_URL: 'https://ovflow.test/api', RW_OVFLOW_TOKEN: 'abc' };
  const hub = { cache: (await import('../server/hub/cache.mjs')).Cache ? new (await import('../server/hub/cache.mjs')).Cache({}) : null, fetchImpl, track: (id, fn) => fn() };
  const P = ownProject(hub, 'ovflow', env); assert.ok(P.enabled); assert.ok(P.covers('BE')); assert.equal(P.covers('FR'), false);
  const b = await P.board({ cc: 'BE', uic: '8891009', lat: 51.2, lon: 3.2 });
  assert.equal(b.value.items[0].dest, 'Brugge'); assert.equal(b.value.items[0].delay, 120); assert.equal(b.value.items[0].time, Date.parse('2026-12-13T10:05:00Z'));
  assert.match(seen[0].url, /^https:\/\/ovflow\.test\/api\/board\?uic=8891009&lat=51\.2&lon=3\.2&cc=BE$/); assert.equal(seen[0].auth, 'Bearer abc');
  const v = await P.vehicles([3, 51, 4, 52]); assert.equal(v.items.length, 2, 'voertuig zonder positie weggelaten');
  assert.equal(v.items[0].kind, 'gps'); assert.equal(v.items[1].kind, 'unknown', 'onbekend positietype wordt niet als GPS voorgesteld');
});

test('Wheaterflow als primaire weerbron in de hub (met terugval)', async () => {
  const f = path.join(os.tmpdir(), 'wxf-' + process.pid + '.json');
  fs.writeFileSync(f, JSON.stringify({ baseUrl: 'https://wx.test', priority: 'primary', auth: { type: 'header', header: 'X-Api-Key' }, endpoints: { weather: { path: '/now?la={lat}&lo={lon}', items: 'data', map: { temp: 'main.t', wind: 'w.speed', type: 'sky' } } } }));
  process.env.RW_WHEATERFLOW_CONFIG = f; process.env.RW_WHEATERFLOW_TOKEN = 'k1'; let hdr = null;
  try {
    const hub = createHub({ fetchImpl: async (url, o) => { if (url.startsWith('https://wx.test/now')) { hdr = o.headers['X-Api-Key']; return res(200, { data: { main: { t: 3.5 }, w: { speed: 22 }, sky: 'rain' } }); } return res(500, {}); } });
    const r = await hub.route('/api/v1/weather', new URL('http://x/api/v1/weather?lat=51.2&lon=3.2'));
    assert.equal(r.code, 200); assert.equal(r.body.temp, 3.5); assert.equal(r.body.type, 'rain'); assert.equal(r.body.meta.source, 'wheaterflow'); assert.equal(hdr, 'k1');
    const s = await hub.route('/api/v1/sources', new URL('http://x/api/v1/sources')); const w = s.body.sources.find(x => x.id === 'wheaterflow');
    assert.equal(w.adapter.config.token, true); assert.equal(JSON.stringify(s.body).includes('k1'), false, 'sleutel lekt niet');
  } finally { delete process.env.RW_WHEATERFLOW_CONFIG; delete process.env.RW_WHEATERFLOW_TOKEN; fs.unlinkSync(f); }
});

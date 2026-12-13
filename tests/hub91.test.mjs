// 9.1 RailWorld API Hub – eenheidstests zonder netwerk (een nep-fetch levert de antwoorden).
// De echte bronnen worden apart getest in tests/e2e/live91.cjs en tools/live/hubcheck.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
import { decodeFeed } from '../server/hub/gtfsrt.mjs'; import { listZip, readEntry, bufferSource } from '../server/hub/zip.mjs';
import { parseCsv, serviceDayStart, interpolate, hms, tzOffsetMin } from '../server/hub/gtfs.mjs';
import { Cache } from '../server/hub/cache.mjs'; import { httpGet } from '../server/hub/fetcher.mjs'; import { createHub } from '../server/hub/hub.mjs';
import { SOURCES } from '../server/hub/sources.mjs'; import { epochToGameTime } from '../src/live/liveClient.js';

// --- minimale protobuf-encoder voor testfeeds ---
const varint = (n) => { n = BigInt.asUintN(64, BigInt(n)); const o = []; do { let b = Number(n & 0x7fn); n >>= 7n; if (n) b |= 0x80; o.push(b); } while (n); return Buffer.from(o); };
const key = (f, w) => varint((f << 3) | w);
const V = (f, n) => Buffer.concat([key(f, 0), varint(n)]);
const L = (f, b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b); return Buffer.concat([key(f, 2), varint(b.length), b]); };
const F32 = (f, x) => { const b = Buffer.alloc(4); b.writeFloatLE(x); return Buffer.concat([key(f, 5), b]); };
const M = (...p) => Buffer.concat(p);

function trainFeed(now) {
  const stu = (stop, t, delay, station, track, actual) => L(2, M(L(4, stop), L(3, M(V(1, delay), V(2, t))), L(2, M(V(1, delay), V(2, t))), L(1003, M(L(2, track), ...(actual ? [L(3, actual)] : []), L(4, station)))));
  const trip = L(1, M(L(1, 'T1'), L(5, 'R1'), L(1003, M(L(1, 'IFF:IC:1234'), L(2, '1234')))));
  const tu = L(3, M(trip, stu('A', now - 600, -30, 'asd', '5', null), stu('B', now + 600, 240, 'ut', '7', '8'), stu('C', now + 1800, 300, 'ehv', '2', null)));
  const veh = L(4, M(L(1, M(L(1, 'T9'), L(5, 'R2'))), L(2, M(F32(1, 52.1), F32(2, 5.1))), V(5, now - 5), L(1003, V(1, -60))));
  return M(L(1, M(L(1, '2.0'), V(3, now))), L(2, M(L(1, 'e1'), tu)), L(2, M(L(1, 'e2'), veh)));
}
test('GTFS-RT: treinupdate met OVapi-uitbreidingen, negatieve vertraging, voertuigpositie', () => {
  const now = 1797160000; const f = decodeFeed(trainFeed(now));
  assert.equal(f.header.timestamp, now); assert.equal(f.entities.length, 2);
  const tu = f.entities[0].tripUpdate; assert.equal(tu.trip.realtimeTripId, 'IFF:IC:1234'); assert.equal(tu.trip.shortName, '1234');
  assert.equal(tu.stops[0].dep.delay, -30); assert.equal(tu.stops[1].actualTrack, '8'); assert.equal(tu.stops[1].plannedTrack, '7'); assert.equal(tu.stops[2].stationId, 'ehv');
  const v = f.entities[1].vehicle; assert.ok(Math.abs(v.pos.lat - 52.1) < 1e-5); assert.equal(v.delay, -60);
});
test('protobuf: beschadigde invoer geeft een fout, geen oneindige lus', () => {
  assert.throws(() => decodeFeed(Buffer.from([0x0a, 0x50, 0x01])), /voorbij einde/);
});

function makeZip(files) { // { naam: tekst } → ZIP met deflate; met CRC
  const parts = [], central = []; let off = 0;
  for (const [name, text] of Object.entries(files)) { const data = Buffer.from(text), comp = zlib.deflateRawSync(data), crc = zlib.crc32(data) >>> 0, n = Buffer.from(name);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    parts.push(h, n, comp); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, n); off += 30 + n.length + comp.length; }
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(central.length / 2, 8); e.writeUInt16LE(central.length / 2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
test('ZIP: centrale map, deflate en CRC-controle; alleen gevraagde bestanden via bytebereik', async () => {
  const z = makeZip({ 'stops.txt': 'stop_id,stop_name\n1,"Gent, Sint-Pieters"\n', 'big.txt': crypto.randomBytes(300000).toString('base64') }); let read = 0; // big.txt onsamendrukbaar → groter dan het eindstuk dat listZip leest
  const src = bufferSource(z), counted = async (a, b) => { read += b - a; return src(a, b); };
  const Lz = await listZip(counted, z.length); assert.deepEqual(Lz.map(x => x.name), ['stops.txt', 'big.txt']);
  const t = (await readEntry(counted, Lz[0])).toString(); assert.match(t, /Sint-Pieters/); assert.ok(read < z.length, 'niet het hele archief gelezen');
  const bad = Buffer.from(z); bad[40] ^= 0xff; await assert.rejects(readEntry(bufferSource(bad), Lz[0]));
});
test('CSV: aanhalingstekens, komma\'s en BOM', () => {
  const r = parseCsv('﻿a,b,c\n1,"x, ""y""",3\r\n4,,6\n'); assert.deepEqual(r, [{ a: '1', b: 'x, "y"', c: '3' }, { a: '4', b: '', c: '6' }]);
});
test('GTFS-tijd: dienstdag over zomertijdwissel en uren > 24', () => {
  // 29-03-2026: zomertijd in Berlijn; 12:00 lokale tijd = 10:00 UTC
  const b = serviceDayStart('20260329', 'Europe/Berlin'); assert.equal(new Date((b + hms('12:00:00')) * 1000).toISOString(), '2026-03-29T10:00:00.000Z');
  assert.equal(new Date((serviceDayStart('20261213', 'Europe/Berlin') + hms('25:10:00')) * 1000).toISOString(), '2026-12-14T00:10:00.000Z');
  assert.equal(tzOffsetMin(Date.UTC(2026, 6, 1), 'Europe/Brussels'), 120);
});
test('positie tussen haltes: in station, onderweg, buiten de rit', () => {
  const pts = [{ lat: 50, lon: 4, arr: 100, dep: 160, name: 'A' }, { lat: 51, lon: 5, arr: 460, dep: 500, name: 'B' }];
  assert.equal(interpolate(pts, 120).atStop, 'A'); const m = interpolate(pts, 310); assert.ok(Math.abs(m.lat - 50.5) < 1e-9 && m.next === 'B'); assert.equal(interpolate(pts, 50), null); assert.equal(interpolate(pts, 600), null);
});
test('cache: vers, verlopen → herladen, fout → oude waarde als "stale", gelijktijdige verzoeken gedeeld', async () => {
  const c = new Cache(); let n = 0; const ok = () => { n++; return new Promise(r => setTimeout(() => r(n), 5)); };
  const [a, b] = await Promise.all([c.cached('k', 20, ok), c.cached('k', 20, ok)]); assert.equal(n, 1); assert.equal(a.value, 1); assert.equal(b.value, 1);
  assert.equal((await c.cached('k', 20, ok)).cache, 'hit'); await new Promise(r => setTimeout(r, 30));
  const s = await c.cached('k', 20, () => { throw new Error('bron weg'); }); assert.equal(s.stale, true); assert.equal(s.value, 1); assert.match(s.error, /bron weg/);
  await assert.rejects(c.cached('nieuw', 20, () => { throw new Error('x'); }));
});
const res = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, arrayBuffer: async () => Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)) });
test('ophalen: herhaalt bij 503/429 (Retry-After), niet bij 404; generieke User-Agent', async () => {
  let calls = 0, ua = null; const f = async (u, o) => { calls++; ua = o.headers['User-Agent']; return calls < 3 ? res(calls === 1 ? 503 : 429, '', { 'retry-after': '0' }) : res(200, 'ok'); };
  const r = await httpGet('https://a.test/x', { fetchImpl: f, retries: 3 }); assert.equal(r.body.toString(), 'ok'); assert.equal(calls, 3); assert.match(ua, /^RailWorldEurope-Hub\/9\.1/); assert.doesNotMatch(ua, /@/);
  calls = 0; await assert.rejects(httpGet('https://a.test/y', { fetchImpl: async () => { calls++; return res(404, ''); }, retries: 3 }), /HTTP 404/); assert.equal(calls, 1);
});
test('hub: weer (WMO → speltype), Belgisch bord genormaliseerd, foutmeldingen en offline-stand', async () => {
  const f = async (u) => { if (u.includes('open-meteo')) return res(200, { current: { time: '2026-12-13T12:00', weather_code: 63, temperature_2m: 7, wind_speed_10m: 20, is_day: 1 } });
    if (u.includes('/liveboard/')) return res(200, { station: 'Brussel-Zuid', stationinfo: { id: 'BE.NMBS.008814001' }, departures: { departure: [{ time: '1797160000', delay: '420', canceled: '0', station: 'Oostende', platform: '12', platforminfo: { normal: '0' }, vehicle: 'BE.NMBS.IC1234', vehicleinfo: { shortname: 'IC 1234', type: 'IC' }, occupancy: { name: 'high' } }] } });
    return res(404, {}); };
  const hub = createHub({ fetchImpl: f }); const u = (q) => new URL('http://x' + q);
  const w = await hub.handle('/api/v1/weather', u('/api/v1/weather?lat=50.85&lon=4.35')); assert.equal(w.code, 200); assert.equal(w.body.type, 'heavyRain'); assert.equal(w.body.meta.source, 'open-meteo');
  const b = await hub.handle('/api/v1/board', u('/api/v1/board?cc=BE&uic=8814001')); assert.equal(b.code, 200); const d = b.body.items[0];
  assert.equal(d.delay, 420); assert.equal(d.platformChanged, true); assert.equal(d.occupancy, 'high'); assert.equal(d.train, 'IC 1234'); assert.equal(b.body.kind, 'realtime');
  assert.equal((await hub.handle('/api/v1/board', u('/api/v1/board?cc=BE&uic=123'))).code, 400);
  assert.equal((await hub.handle('/api/v1/board', u('/api/v1/board?cc=IT'))).code, 404);
  assert.equal((await hub.handle('/api/v1/weather', u('/api/v1/weather?lat=999&lon=0'))).code, 400);
  assert.equal((await hub.handle('/api/v1/vehicles', u('/api/v1/vehicles?bbox=-20,30,40,70'))).code, 400);
  const off = createHub({ fetchImpl: f, live: false }); const o = await off.handle('/api/v1/weather', u('/api/v1/weather?lat=50&lon=4')); assert.equal(o.code, 503); assert.equal(o.body.offline, true);
  assert.equal(hub.status.irail.ok, 1); assert.equal(hub.status['open-meteo'].ok, 1);
});
test('bronnen: elke bron heeft licentie, commerciële status en naamsvermelding', () => {
  for (const [id, s] of Object.entries(SOURCES)) { assert.ok(s.license && s.commercial && s.attribution && s.verified, id); }
  assert.equal(SOURCES['open-meteo'].commercial, 'betaald'); assert.equal(SOURCES['ovapi-gtfs'].commercial, 'ja');
});
test('speltijd: echte vertrektijd (epoch) → seconden sinds lokale middernacht op de speldag', () => {
  const now = new Date(2026, 11, 13, 12, 0, 0).getTime(), ep = new Date(2026, 11, 13, 12, 34, 0).getTime() / 1000;
  assert.equal(epochToGameTime(ep, 12 * 3600, now), 12 * 3600 + 34 * 60);
  const tomorrow = new Date(2026, 11, 14, 0, 10, 0).getTime() / 1000; assert.equal(epochToGameTime(tomorrow, 23 * 3600, now), 86400 + 600);
});

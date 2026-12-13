// OVapi (Nederland): GTFS-Realtime (treinupdates, voertuigposities, meldingen) + haltes/lijnen uit de statische GTFS.
// Uit het statische archief (± 240 MB) worden met HTTP-Range alleen stops.txt en routes.txt gelezen (CC0).
import { httpGet } from '../fetcher.mjs'; import { decodeFeed } from '../gtfsrt.mjs'; import { listZip, readEntry } from '../zip.mjs';
import { parseCsv, distM, interpolate, inBox } from '../gtfs.mjs';
const BASE = 'https://gtfs.ovapi.nl/nl/';
const MODE = { 0: 'tram', 1: 'metro', 2: 'rail', 3: 'bus', 4: 'ferry', 5: 'tram', 6: 'cable', 7: 'funicular', 11: 'bus', 12: 'rail' };
export function ovapi(hub) {
  const track = (fn) => hub.track('ovapi-gtfs-rt', fn);
  async function feed(name) {
    return hub.cache.cached(`ovapi:rt:${name}`, 55e3, async (prev) => {
      const r = await track(() => httpGet(BASE + name + '.pb', { fetchImpl: hub.fetchImpl, timeout: 30000, etag: prev?.etag }));
      if (r.notModified && prev) return prev;
      const f = decodeFeed(r.body); return { etag: r.etag, header: f.header, entities: f.entities, bytes: r.body.length };
    }, { staleTtl: 15 * 60e3 });
  }
  async function statics() {
    return hub.cache.cached('ovapi:static:v2', 24 * 3600e3, async (prev) => {
      return hub.track('ovapi-gtfs', async () => {
        const url = BASE + 'gtfs-nl.zip'; const head = await httpGet(url, { fetchImpl: hub.fetchImpl, range: [0, 1], timeout: 20000 });
        if (prev && prev.etag && prev.etag === head.etag) return prev;
        const total = +((head.contentRange || '').split('/')[1]); if (!total) throw new Error('OVapi GTFS: totale grootte onbekend (Content-Range)');
        const read = async (a, b) => (await httpGet(url, { fetchImpl: hub.fetchImpl, range: [a, b], timeout: 120000, retries: 3 })).body;
        const L = await listZip(read, total); const get = async (n) => { const e = L.find(x => x.name === n); if (!e) throw new Error('OVapi GTFS: ' + n + ' ontbreekt'); return (await readEntry(read, e)).toString('utf8'); };
        const lic = parseCsv(await get('licenses.txt')); const stops = {}, stations = {};
        for (const s of parseCsv(await get('stops.txt'), ['stop_id', 'stop_name', 'stop_lat', 'stop_lon', 'location_type', 'parent_station', 'zone_id', 'platform_code'])) {
          const lat = +s.stop_lat, lon = +s.stop_lon; if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const code = s.zone_id?.startsWith('IFF:') ? s.zone_id.slice(4) : null; stops[s.stop_id] = [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6, s.stop_name, code];
          if (code) { const st = stations[code] || (stations[code] = { code, name: s.stop_name, rank: 9, lat: 0, lon: 0, n: 0 });
            // naam: stationsgebouw (location_type 1) > treinperron (platform_code) > overige halte (bv. bushalte bij het station)
            const rank = s.location_type === '1' ? 0 : s.platform_code ? 1 : /bushalte|tramhalte|metro/i.test(s.stop_name) ? 5 : 3; if (rank < st.rank) { st.rank = rank; st.name = s.stop_name.replace(/^\[[^\]]*\]\s*/, ''); }
            if (rank <= 1) { st.lat += lat; st.lon += lon; st.n++; } else if (!st.n) { st.fl = st.fl || [lat, lon]; } } }
        for (const st of Object.values(stations)) { if (st.n) { st.lat /= st.n; st.lon /= st.n; } else [st.lat, st.lon] = st.fl; delete st.n; delete st.fl; delete st.rank; }
        const routes = {}; for (const r of parseCsv(await get('routes.txt'), ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type'])) routes[r.route_id] = [+r.route_type, r.route_short_name || r.route_long_name, r.agency_id];
        return { etag: head.etag, licenses: lic, stops, stations: Object.values(stations), routes, loadedAt: Date.now() };
      });
    }, { persist: true, staleTtl: 14 * 24 * 3600e3 });
  }
  function nearestStation(S, lat, lon, maxM = 900) { let best = null; for (const st of S.stations) { const d = distM(lat, lon, st.lat, st.lon); if (d < maxM && (!best || d < best.d)) best = { ...st, d }; } return best; }
  const trainName = (t) => { const r = (t?.realtimeTripId || '').split(':'); return { type: r[1] || null, number: t?.shortName || r[2] || null }; };
  const self = {
    id: 'ovapi',
    feed, statics,
    async board(lat, lon, { window = 7200 } = {}) {
      const S = (await statics()).value; const st = nearestStation(S, lat, lon); if (!st) throw Object.assign(new Error('geen Nederlands treinstation in de buurt'), { status: 404 });
      const F = await feed('trainUpdates'); const now = Date.now() / 1000, items = [];
      for (const e of F.value.entities) { const tu = e.tripUpdate; if (!tu) continue; const stops = tu.stops;
        const i = stops.findIndex(s => s.stationId === st.code); if (i < 0 || i === stops.length - 1) continue; const s = stops[i]; const t = s.dep?.time ?? s.arr?.time; if (!t || t < now - 120 || t > now + window) continue;
        const last = stops.at(-1), nm = trainName(tu.trip);
        items.push({ time: t - (s.dep?.delay ?? 0), delay: s.dep?.delay ?? s.arr?.delay ?? 0, canceled: tu.trip?.rel === 'CANCELED' || s.rel === 'SKIPPED', train: [nm.type, nm.number].filter(Boolean).join(' '), type: nm.type, dest: s.headsign || tu.headsign || S.stops[last.stopId]?.[2] || null,
          platform: s.actualTrack || s.plannedTrack || null, platformChanged: !!(s.actualTrack && s.plannedTrack && s.actualTrack !== s.plannedTrack), occupancy: null }); }
      items.sort((a, b) => a.time - b.time);
      return { value: { station: st.name, stationId: 'NL:' + st.code, distanceM: Math.round(st.d), kind: 'realtime', items }, fetchedAt: F.fetchedAt, stale: F.stale };
    },
    async vehicles(bbox) {
      const S = (await statics()).value, now = Date.now() / 1000, out = [];
      const [VP, TU] = await Promise.all([feed('vehiclePositions'), feed('trainUpdates')]);
      for (const e of VP.value.entities) { const v = e.vehicle; if (!v?.pos || !inBox(bbox, v.pos.lat, v.pos.lon)) continue; if (v.timestamp && now - v.timestamp > 600) continue;
        const r = S.routes[v.trip?.routeId]; out.push({ id: 'ovapi:' + e.id, kind: 'gps', mode: MODE[r?.[0]] || 'bus', cc: 'NL', lat: v.pos.lat, lon: v.pos.lon, bearing: v.pos.bearing ?? null, line: r?.[1] || null, operator: r?.[2] || null, delay: v.delay ?? null, ts: v.timestamp, source: 'ovapi-gtfs-rt' }); }
      // treinen: geen GPS in de open feed → positie geschat uit de realtime-tijden tussen haltecoördinaten
      for (const e of TU.value.entities) { const tu = e.tripUpdate; if (!tu || tu.trip?.rel === 'CANCELED') continue;
        const pts = []; for (const s of tu.stops) { if (s.rel === 'SKIPPED') continue; const c = S.stops[s.stopId]; const a = s.arr?.time, d = s.dep?.time; if (!c || (a == null && d == null)) continue; pts.push({ lat: c[0], lon: c[1], name: c[2], arr: a ?? d, dep: d ?? a, delay: s.dep?.delay ?? s.arr?.delay ?? 0 }); }
        const p = interpolate(pts, now); if (!p || !inBox(bbox, p.lat, p.lon)) continue; const nm = trainName(tu.trip);
        out.push({ id: 'ovapi:trip:' + e.id, kind: 'estimated', mode: 'rail', cc: 'NL', lat: p.lat, lon: p.lon, bearing: p.bearing, line: [nm.type, nm.number].filter(Boolean).join(' '), dest: tu.headsign || pts.at(-1)?.name, delay: pts[p.idx]?.delay ?? 0, next: p.next, source: 'ovapi-gtfs-rt' }); }
      return { items: out, fetchedAt: Math.min(VP.fetchedAt, TU.fetchedAt), stale: VP.stale || TU.stale };
    },
    async alerts(lat, lon, radiusM = 30000) {
      const A = await feed('alerts'), S = (await statics()).value, now = Date.now() / 1000, out = [];
      for (const e of A.value.entities) { const a = e.alert; if (!a) continue; if (a.active.length && !a.active.some(p => (!p.start || p.start <= now) && (!p.end || p.end >= now))) continue;
        let near = lat == null; if (!near) for (const i of a.informed) { const c = S.stops[i.stopId]; if (c && distM(lat, lon, c[0], c[1]) < radiusM) { near = true; break; } }
        if (near) out.push({ id: e.id, text: (a.header.find(x => x.lang === 'nl') || a.header[0])?.text || '', cause: a.cause, effect: a.effect }); if (out.length >= 50) break; }
      return { items: out, fetchedAt: A.fetchedAt, stale: A.stale };
    },
    async stats() {
      const F = await feed('trainUpdates'), now = Date.now() / 1000; let n = 0, sum = 0, late = 0, canceled = 0;
      for (const e of F.value.entities) { const tu = e.tripUpdate; if (!tu) continue; if (tu.trip?.rel === 'CANCELED') { const tc = tu.stops[0]?.dep?.time; if (tc && Math.abs(tc - now) < 7200) canceled++; continue; }
        const t0 = tu.stops[0]?.dep?.time ?? tu.stops[0]?.arr?.time, t1 = tu.stops.at(-1)?.arr?.time ?? tu.stops.at(-1)?.dep?.time; if (!t0 || !t1 || t0 > now || t1 < now) continue; // alleen ritten die nu rijden
        const s = tu.stops.find(x => (x.dep?.time ?? x.arr?.time ?? 0) >= now); if (!s) continue; const d = s.dep?.delay ?? s.arr?.delay; if (d == null) continue; n++; sum += Math.max(0, d); if (d >= 300) late++; }
      return { cc: 'NL', trains: n, avgDelay: n ? sum / n : 0, lateShare: n ? late / n : 0, canceled, fetchedAt: F.fetchedAt, stale: F.stale };
    },
  };
  return self;
}

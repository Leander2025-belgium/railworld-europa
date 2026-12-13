// gtfs.de Fernverkehr (Duitsland): officiële geplande dienstregeling (DELFI), zonder realtime.
// Posities en vertrektijden zijn daarom "gepland" (kind 'scheduled'), nooit als echt of realtime voorgesteld.
import { httpGet } from '../fetcher.mjs'; import { listZip, readEntry, bufferSource } from '../zip.mjs';
import { parseCsv, hms, serviceDayStart, ymdIn, weekday, addDays, distM, interpolate, inBox } from '../gtfs.mjs';
const URL_FV = 'https://download.gtfs.de/germany/fv_free/latest.zip', TZ = 'Europe/Berlin';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export function gtfsDe(hub) {
  async function data() {
    const c = await hub.cache.cached('gtfsde:fv:v1', 24 * 3600e3, async (prev) => hub.track('gtfs-de', async () => {
      const r = await httpGet(URL_FV, { fetchImpl: hub.fetchImpl, timeout: 60000, etag: prev?.etag });
      if (r.notModified && prev) return prev;
      const read = bufferSource(r.body), L = await listZip(read, r.body.length);
      const get = async (n) => { const e = L.find(x => x.name === n); return e ? (await readEntry(read, e)).toString('utf8') : ''; };
      const stops = parseCsv(await get('stops.txt'), ['stop_id', 'stop_name', 'stop_lat', 'stop_lon', 'parent_station']).map(s => [s.stop_id, s.stop_name, +s.stop_lat, +s.stop_lon]);
      const sIdx = new Map(stops.map((s, i) => [s[0], i]));
      const routes = Object.fromEntries(parseCsv(await get('routes.txt'), ['route_id', 'route_short_name', 'route_long_name', 'agency_id']).map(r => [r.route_id, r.route_short_name || r.route_long_name]));
      const trips = {}; for (const t of parseCsv(await get('trips.txt'), ['trip_id', 'route_id', 'service_id', 'trip_headsign', 'trip_short_name'])) trips[t.trip_id] = { r: t.route_id, sv: t.service_id, h: t.trip_headsign, n: t.trip_short_name, st: [] };
      for (const s of parseCsv(await get('stop_times.txt'), ['trip_id', 'stop_id', 'arrival_time', 'departure_time', 'stop_sequence'])) { const t = trips[s.trip_id]; const i = sIdx.get(s.stop_id); if (t && i != null) t.st.push([+s.stop_sequence, i, hms(s.arrival_time), hms(s.departure_time)]); }
      for (const t of Object.values(trips)) t.st.sort((a, b) => a[0] - b[0]);
      const cal = {}; for (const c of parseCsv(await get('calendar.txt'))) cal[c.service_id] = c;
      const ex = {}; for (const d of parseCsv(await get('calendar_dates.txt'))) (ex[d.service_id] ||= {})[d.date] = d.exception_type;
      return { etag: r.etag, stops, routes, trips, cal, ex, loadedAt: Date.now() };
    }), { staleTtl: 14 * 24 * 3600e3 });
    return c;
  }
  const active = (D, sv, ymd) => { const e = D.ex[sv]?.[ymd]; if (e === '1') return true; if (e === '2') return false; const c = D.cal[sv]; return !!c && c.start_date <= ymd && c.end_date >= ymd && c[DAYS[weekday(ymd)]] === '1'; };
  // ritten die nu (of binnen het venster) rijden: dienstdag vandaag en gisteren (ritten over middernacht)
  function* running(D, now, ahead = 0) {
    const today = ymdIn(now * 1000, TZ);
    for (const ymd of [addDays(today, -1), today]) { const base = serviceDayStart(ymd, TZ);
      for (const [id, t] of Object.entries(D.trips)) { if (t.st.length < 2) continue; const a = base + (t.st[0][3] ?? t.st[0][2]), b = base + (t.st.at(-1)[2] ?? t.st.at(-1)[3]); if (b < now - 60 || a > now + ahead) continue; if (!active(D, t.sv, ymd)) continue; yield [id, t, base]; } }
  }
  const self = {
    id: 'gtfs-de', data,
    async board(lat, lon, { window = 7200 } = {}) {
      const c = await data(), D = c.value; let best = null; D.stops.forEach((s, i) => { const d = distM(lat, lon, s[2], s[3]); if (d < 900 && (!best || d < best.d)) best = { i, d }; });
      if (!best) throw Object.assign(new Error('geen station uit de Duitse langeafstandsdienstregeling in de buurt'), { status: 404 });
      const name = D.stops[best.i][1], same = new Set(D.stops.map((s, i) => [s, i]).filter(([s]) => s[1] === name).map(([, i]) => i));
      const now = Date.now() / 1000, items = [];
      for (const [, t, base] of running(D, now, window)) { const k = t.st.findIndex(x => same.has(x[1])); if (k < 0 || k === t.st.length - 1) continue; const tt = base + (t.st[k][3] ?? t.st[k][2]); if (tt < now - 60 || tt > now + window) continue;
        items.push({ time: tt, delay: null, canceled: false, train: [D.routes[t.r], t.n].filter(Boolean).join(' '), type: (D.routes[t.r] || '').split(' ')[0] || null, dest: t.h || D.stops[t.st.at(-1)[1]][1], platform: null, platformChanged: false, occupancy: null }); }
      items.sort((a, b) => a.time - b.time);
      return { value: { station: name, stationId: 'DE:' + D.stops[best.i][0], distanceM: Math.round(best.d), kind: 'scheduled', items }, fetchedAt: c.fetchedAt, stale: c.stale };
    },
    async vehicles(bbox) {
      const c = await data(), D = c.value, now = Date.now() / 1000, out = [];
      for (const [id, t, base] of running(D, now)) { const pts = t.st.map(([, i, a, d]) => ({ lat: D.stops[i][2], lon: D.stops[i][3], name: D.stops[i][1], arr: a != null ? base + a : null, dep: d != null ? base + d : null }));
        const p = interpolate(pts, now); if (!p || !inBox(bbox, p.lat, p.lon)) continue;
        out.push({ id: 'gtfsde:' + id, kind: 'scheduled', mode: 'rail', cc: 'DE', lat: p.lat, lon: p.lon, bearing: p.bearing, line: [D.routes[t.r], t.n].filter(Boolean).join(' '), dest: t.h || pts.at(-1).name, delay: null, next: p.next, source: 'gtfs-de' }); }
      return { items: out, fetchedAt: c.fetchedAt, stale: c.stale };
    },
  };
  return self;
}

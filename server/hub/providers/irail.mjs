// iRail (België, brongegevens NMBS): vertrekborden met echte vertragingen, perronwijzigingen, afschaffingen en
// bezetting, en de ritten van treinen (voor een geschatte positie tussen haltes). Fair use: ≤ 3 verzoeken/s.
import { getJson, setHostGap } from '../fetcher.mjs'; import { interpolate, inBox } from '../gtfs.mjs';
setHostGap('api.irail.be', 350);
const API = 'https://api.irail.be';
const n = (x) => (x == null || x === '' ? null : +x);
export function iRail(hub) {
  const get = (path) => hub.track('irail', () => getJson(API + path, { fetchImpl: hub.fetchImpl, timeout: 12000 }));
  const self = {
    id: 'irail',
    // uic: 7 cijfers (bv. 8814001 Brussel-Zuid)
    async board(uic, { arrdep = 'departure' } = {}) {
      if (!/^88\d{5}$/.test(String(uic || ''))) throw Object.assign(new Error('geen Belgische UIC-code'), { status: 400 });
      return hub.cache.cached(`irail:board:${uic}:${arrdep}`, 60e3, async () => {
        const { json } = await get(`/liveboard/?id=BE.NMBS.00${uic}&format=json&lang=nl&arrdep=${arrdep}`);
        const list = json.departures?.departure || json.arrivals?.arrival || [];
        return { station: json.station, stationId: json.stationinfo?.id, kind: 'realtime', items: list.map(d => ({
          time: n(d.time), delay: n(d.delay) ?? 0, canceled: d.canceled === '1', left: d.left === '1', train: d.vehicleinfo?.shortname || d.vehicle, type: d.vehicleinfo?.type || null,
          vehicleId: d.vehicle, dest: d.station, platform: d.platform || null, platformChanged: d.platforminfo?.normal === '0', occupancy: d.occupancy?.name && d.occupancy.name !== 'unknown' ? d.occupancy.name : null,
        })) };
      }, { staleTtl: 30 * 60e3 });
    },
    async vehicle(id) {
      if (!/^BE\.NMBS\.[A-Z]{1,4}\d{1,6}$/.test(id)) throw Object.assign(new Error('ongeldig rit-id'), { status: 400 });
      return hub.cache.cached(`irail:veh:${id}`, 120e3, async () => {
        const { json } = await get(`/vehicle/?id=${encodeURIComponent(id)}&format=json&lang=nl`);
        const stops = (json.stops?.stop || []).map(s => { const sa = n(s.scheduledArrivalTime), sd = n(s.scheduledDepartureTime);
          return { name: s.station, lat: n(s.stationinfo?.locationY), lon: n(s.stationinfo?.locationX), arr: sa != null ? sa + (n(s.arrivalDelay) || 0) : null, dep: sd != null ? sd + (n(s.departureDelay) || 0) : null, delay: n(s.departureDelay) ?? n(s.arrivalDelay) ?? n(s.delay) ?? 0, canceled: s.canceled === '1' }; });
        return { id, name: json.vehicleinfo?.shortname, type: json.vehicleinfo?.type, stops };
      }, { staleTtl: 20 * 60e3 });
    },
    // Geschatte posities van treinen die vertrekken uit enkele knooppunten (beperkt aantal ritten, fair use).
    // De positie is lineair tussen de haltes geïnterpoleerd uit echte (vertraagde) tijden → kind 'estimated'.
    // Ritset (haltes + echte tijden) één keer per 90 s opbouwen en delen tussen alle aanvragen; de positie wordt per aanvraag opnieuw geïnterpoleerd.
    vehicleSet({ hubs = ['8814001', '8813003', '8812005', '8821006', '8892007', '8841004'], max = 36 } = {}) {
      return hub.cache.cached('irail:vset', 90e3, async () => {
        const now = Date.now() / 1000, ids = new Map();
        for (const h of hubs) { try { const b = (await self.board(h)).value; for (const d of b.items) if (!d.canceled && d.vehicleId && d.time > now - 3600 && d.time < now + 1800 && !ids.has(d.vehicleId)) ids.set(d.vehicleId, d); } catch { } }
        const set = []; let k = 0;
        for (const [id, d] of ids) { if (k++ >= max) break;
          try { const v = (await self.vehicle(id)).value; const pts = v.stops.filter(s => s.lat != null && !s.canceled); if (pts.length >= 2) set.push({ id, name: v.name, delay: d.delay, pts }); } catch { } }
        if (!set.length) throw new Error('geen iRail-ritten beschikbaar');
        return set;
      }, { staleTtl: 20 * 60e3 });
    },
    async vehicles(bbox) {
      const now = Date.now() / 1000, r = await self.vehicleSet(), out = [];
      for (const v of r.value) { const p = interpolate(v.pts, now); if (!p || !inBox(bbox, p.lat, p.lon)) continue;
        out.push({ id: 'irail:' + v.id, kind: 'estimated', mode: 'rail', cc: 'BE', lat: p.lat, lon: p.lon, bearing: p.bearing, line: v.name, dest: v.pts.at(-1)?.name, delay: v.pts[Math.max(0, p.idx)]?.delay ?? v.delay, next: p.next, source: 'irail' }); }
      return { items: out, fetchedAt: r.fetchedAt, stale: r.stale };
    },
  };
  return self;
}

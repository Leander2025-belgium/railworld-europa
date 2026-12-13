// GTFS-Realtime FeedMessage → gewone objecten (velden volgens gtfs-realtime.proto), incl. de OVapi-uitbreidingen (veld 1003).
import { msg, get } from './protobuf.mjs';
const SCHED = ['SCHEDULED', 'ADDED', 'UNSCHEDULED', 'CANCELED', 'REPLACEMENT', 'DUPLICATED', 'DELETED'];
const STOP_REL = ['SCHEDULED', 'SKIPPED', 'NO_DATA', 'UNSCHEDULED'];
function trip(m) { if (!m) return null; const o = { tripId: get.str(m, 1), routeId: get.str(m, 5), directionId: get.u(m, 6), startTime: get.str(m, 2), startDate: get.str(m, 3), rel: SCHED[get.u(m, 4) ?? 0] };
  const x = get.msg(m, 1003); if (x) { o.realtimeTripId = get.str(x, 1); o.shortName = get.str(x, 2); o.mode = get.str(x, 3); } return o; }
const ev = (m) => m && { delay: get.i(m, 1), time: get.i(m, 2), unc: get.i(m, 3) };
function stu(m) { const o = { seq: get.u(m, 1), stopId: get.str(m, 4), arr: ev(get.msg(m, 2)), dep: ev(get.msg(m, 3)), rel: STOP_REL[get.u(m, 5) ?? 0] };
  const x = get.msg(m, 1003); if (x) { o.headsign = get.str(x, 1); o.plannedTrack = get.str(x, 2); o.actualTrack = get.str(x, 3); o.stationId = get.str(x, 4); } return o; }
function vehDesc(m) { return m && { id: get.str(m, 1), label: get.str(m, 2), plate: get.str(m, 3) }; }
export function decodeFeed(buf) {
  const root = msg(buf), h = get.msg(root, 1);
  const header = h && { version: get.str(h, 1), incrementality: get.u(h, 2), timestamp: get.u(h, 3) };
  const entities = [];
  for (const e of get.msgs(root, 2)) {
    const o = { id: get.str(e, 1), deleted: get.u(e, 2) === 1 };
    const tu = get.msg(e, 3); if (tu) { o.tripUpdate = { trip: trip(get.msg(tu, 1)), vehicle: vehDesc(get.msg(tu, 3)), stops: get.msgs(tu, 2).map(stu), timestamp: get.u(tu, 4), delay: get.i(tu, 5) }; const x = get.msg(tu, 1003); if (x) o.tripUpdate.headsign = get.str(x, 1); }
    const vp = get.msg(e, 4); if (vp) { const pos = get.msg(vp, 2); o.vehicle = { trip: trip(get.msg(vp, 1)), vehicle: vehDesc(get.msg(vp, 8)), pos: pos && { lat: get.float(pos, 1), lon: get.float(pos, 2), bearing: get.float(pos, 3), odo: get.double(pos, 4), speed: get.float(pos, 5) }, seq: get.u(vp, 3), stopId: get.str(vp, 7), status: get.u(vp, 4), timestamp: get.u(vp, 5) }; const x = get.msg(vp, 1003); if (x) o.vehicle.delay = get.i(x, 1); }
    const al = get.msg(e, 5); if (al) { const tr = (m) => m ? get.msgs(m, 1).map(t => ({ text: get.str(t, 1), lang: get.str(t, 2) })) : []; o.alert = { header: tr(get.msg(al, 10)), description: tr(get.msg(al, 11)), cause: get.u(al, 6), effect: get.u(al, 7), informed: get.msgs(al, 5).map(s => ({ agencyId: get.str(s, 1), routeId: get.str(s, 2), routeType: get.i(s, 3), stopId: get.str(s, 5), trip: trip(get.msg(s, 4)) })), active: get.msgs(al, 1).map(p => ({ start: get.u(p, 1), end: get.u(p, 2) })) }; }
    entities.push(o);
  }
  return { header, entities };
}

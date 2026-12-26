import { _t } from '../core/i18n.js';
// 9.2 Live Railway Traffic 2.0 (puur, testbaar)
//
// 1. Echte vertrekken → gesimuleerde AI-treinen. De dienstregeling in het spel is gegenereerd (echte lijnen, echte
//    rittijden), maar de treinnummers zijn niet die van de NMBS/NS. Een echt vertrek wordt aan een gesimuleerde rit
//    gekoppeld als de bestemming overeenkomt en de geplande vertrektijd binnen ±3 min ligt (de dichtstbijzijnde wint;
//    elke rit wordt hooguit één keer gekoppeld). Gevolgen:
//      • vertraging  → de rit krijgt die vertraging (nog niet gestart: later vertrek; rijdend: extra halteertijd)
//      • afschaffing → nog niet gestarte rit wordt geannuleerd (een rijdende trein wordt niet weggetoverd)
//      • perronwijziging → het spoor met dat perronnummer in het station (alleen als het bestaat)
//    De AI-treinen blijven gewone gesimuleerde treinen achter de seinen en de interlocking: botsingen met de speler zijn
//    daardoor uitgesloten (geen positie-'teleport' van live gegevens in de 3D-wereld).
// 2. Live voertuigposities → spoorgeometrie. Een positie (lat/lon) wordt op het tracé van de route geprojecteerd
//    (s, zijdelingse afstand). Het type blijft behouden: gps (gemeten), estimated (geschat uit realtime-tijden),
//    scheduled (volgens dienstregeling), unknown. Verder dan 80 m van het spoor → niet op deze route.
export const MATCH_WINDOW = 180;     // s
export const SNAP_MAX = 80;          // m

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b(centraal|central|centrale|hbf|hauptbahnhof|sint|saint|st)\b/g, '').replace(/[^a-z]/g, '');
export function sameDest(a, b) { const x = norm(a), y = norm(b); if (!x || !y) return false; return x === y || x.includes(y) || y.includes(x) || x.slice(0, 6) === y.slice(0, 6); }

// runs: gesimuleerde ritten; stationId; items: [{ time (speltijd s), delay (s), dest, platform, canceled, train }]
// geeft [{ run, item, dt }] terug
export function matchDepartures(runs, stationId, items, used = new Set()) {
  const out = [];
  for (const it of items) {
    let best = null, bd = MATCH_WINDOW + 1;
    for (const r of runs) {
      if (used.has(r.id) || r.player || r.freight) continue; const sp = r.stops.find(x => x.station === stationId); if (!sp || sp.dep == null) continue;
      if (!sameDest(r.dest, it.dest)) continue; const dt = Math.abs(sp.dep - it.time); if (dt < bd) { bd = dt; best = r; }
    }
    if (best) { used.add(best.id); out.push({ run: best, item: it, dt: bd }); }
  }
  return out;
}

// Past een koppeling toe op de simulatie. traffic: TrafficSim; game.platformChanges (Map) optioneel.
// Geeft een beschrijving terug van wat er veranderd is.
export function applyLive(m, traffic, station, platformChanges) {
  const { run, item } = m, sim = traffic.byId.get(run.id), res = { run: run.id, train: item.train, changes: [] };
  run.live = { train: item.train, delay: item.delay || 0, canceled: !!item.canceled, platform: item.platform || null, at: traffic.time };
  if (item.canceled) { if (!run.spawned && !run.cancelled) { run.cancelled = true; res.changes.push(_t('afgeschaft')); } else if (sim) res.changes.push(_t('afgeschaft (rijdt al: niet verwijderd)')); return res; }
  const want = Math.max(0, item.delay || 0);
  if (want > 0) {
    if (!run.spawned && !sim) { const add = want - (run.liveShift || 0); if (add > 0) { run.spawnTime += add; run.liveShift = want; res.changes.push(_t('vertrek +{m} min', { m: Math.round(add / 60) })); } }
    else if (sim) { const add = want - Math.max(0, sim.delay || 0); if (add > 30) { sim.extraDwell = (sim.extraDwell || 0) + add; res.changes.push(`+${Math.round(add / 60)} min halteren`); } }
  }
  if (item.platform && station && platformChanges) {
    const tr = station.tracks.find(t => String(t.no) === String(item.platform) && t.dir === run.dir && t.platform && !t.closed);
    const sp = run.stops.find(x => x.station === station.id);
    if (tr && sp && tr.id !== sp.trackId) { platformChanges.set(station.id + '|' + run.id, tr.id); sp.trackId = tr.id; res.changes.push(`${_t('spoor')} ${item.platform}`); }
  }
  return res;
}

// Projecteert een live voertuig op het tracé. route: Route (project, nearest)
export function snapVehicle(route, v) {
  if (!Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return null;
  const [x, z] = route.project(v.lat, v.lon); const r = route.nearest(x, z, 8);
  if (!r || r.dist > SNAP_MAX) return { ...v, onRoute: false, dist: r ? r.dist : null };
  const kind = ['gps', 'estimated', 'scheduled'].includes(v.kind) ? v.kind : 'unknown';
  return { ...v, kind, onRoute: true, s: r.s, lateral: r.lat, dist: r.dist, track: r.lat >= 0 ? 1 : -1 };
}

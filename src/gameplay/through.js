// 9.7.1 Continuous Journey Engine 2.0 – doorgaande diensten over meerdere routes.
//
// Een dienst (bv. ICE Köln → München Hbf) heeft vaak een eindbestemming buiten de geladen route. Deze module zoekt over de
// ECHTE overstapstations (data/routes/connections.json: zelfde UIC/Wikidata) een keten van speelbare routes tot die
// bestemming en deelt ze op in 'delen' (legs):
//   - binnen een deel rijdt de trein door zonder te keren; meerdere routes worden één doorlopend tracé
//     (continental.composeJourney), gecontroleerd zoals de reisplanner (geen sprong, knik of kopmaken bij een overgang);
//   - tussen twee delen ligt een station waar de trein in werkelijkheid keert (kopstation, bv. Frankfurt (Main) Hbf) of
//     waar de tracés niet naadloos aansluiten. Daar wordt tijdens de halte overgegaan op het volgende deel; de trein blijft
//     aan hetzelfde perron staan (Game.handover).
// Er worden geen verbindingen verzonnen: ontbreekt een route of is de trein er niet toegelaten, dan eindigt het speelbare
// traject daar en wordt dat vóór de start gemeld (playableEnd + reason).
import { _t } from '../core/i18n.js';
import { composeJourney } from '../world/continental.js';
import { Route } from '../world/routeCore.js';
import { candidateChains, checkJunctions } from './planner.js';
import { compat } from '../core/compat.js';

const KX = 111320, KZ = 110540, D2R = Math.PI / 180;
// tweetalige of afgekorte namen in dienstregelingen → stationsnaam in de routedata (alleen hetzelfde fysieke station)
const ALIAS = { 'bruxelles midi': 'brussel zuid', 'bruxelles nord': 'brussel noord', 'bruxelles central': 'brussel centraal', 'frankfurt m hbf': 'frankfurt main hbf', 'brennero brenner': 'brenner brennero', 'brenner brennero': 'brenner brennero' };
const norm0 = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/hauptbahnhof/g, 'hbf').replace(/[^a-z0-9]+/g, ' ').replace(/ hb$/, ' hbf').trim(); // 'Zürich HB' = Hauptbahnhof
export const normName = (n) => { const k = norm0(n); return ALIAS[k] || k; };

// alle (route, station) met deze naam: overstapstations + hoofdstations uit de route-index
export function stationsNamed(conn, index, name) {
  const k = normName(name), out = [], seen = new Set(); if (!k) return out;
  for (const list of Object.values(conn?.stations || {})) for (const e of list) if (normName(e.name) === k && !seen.has(e.route + '|' + e.station)) { seen.add(e.route + '|' + e.station); out.push({ route: e.route, station: e.station, name: e.name }); }
  for (const r of index || []) if (!r.journey) for (const st of r.start || []) if (normName(st.name) === k && !seen.has(r.id + '|' + st.id)) { seen.add(r.id + '|' + st.id); out.push({ route: r.id, station: st.id, name: st.name }); }
  // zelfde fysieke station (zelfde UIC/Wikidata-groep) onder een andere naam, bv. Brussel-Zuid / Bruxelles-Midi
  for (const list of Object.values(conn?.stations || {})) if (list.some(e => seen.has(e.route + '|' + e.station))) for (const e of list) if (!seen.has(e.route + '|' + e.station)) { seen.add(e.route + '|' + e.station); out.push({ route: e.route, station: e.station, name: e.name }); }
  return out;
}
// rijrichting (eenheidsvector oost/noord) aan een station: aankomst over de laatste ~300 m of vertrek over de eerste ~300 m
export function bearingAt(data, sid, mode, fwd) {
  const W = data.waypoints, i = W.findIndex(w => w.station === sid); if (i < 0) return null; const st = data.stations.find(s => s.id === sid);
  const step = (mode === 'arr') === fwd ? -1 : 1; let j = i, acc = 0, prev = st, far = st;
  while (acc < 300) { j += step; if (j < 0 || j >= W.length) break; const w = W[j]; if (w.lat == null) continue; acc += Math.hypot((w.lon - prev.lon) * Math.cos(st.lat * D2R) * KX, (w.lat - prev.lat) * KZ); prev = w; far = w; }
  if (far === st) return null; let x = (st.lon - far.lon) * Math.cos(st.lat * D2R) * KX, y = (st.lat - far.lat) * KZ; if (mode === 'dep') { x = -x; y = -y; } const l = Math.hypot(x, y) || 1; return [x / l, y / l];
}
const order = (data, a, b) => { const ia = data.waypoints.findIndex(w => w.station === a), ib = data.waypoints.findIndex(w => w.station === b); return ib >= ia; };
// keert de trein bij de overgang van segment g (route-data A) naar h (route-data B)?
export function reversesAt(A, g, B, h) {
  const a = bearingAt(A, g.to, 'arr', order(A, g.from, g.to)), b = bearingAt(B, h.from, 'dep', order(B, h.from, h.to)); if (!a || !b) return { rev: false, deg: null };
  const deg = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]))) / D2R; return { rev: deg > 100, deg: Math.round(deg) };
}

// ctx = { conn, index, trains (lijst), termini ({ stationId: naam }), load(id) -> routedata }
// svc = { route, from, dir, lastStop (laatste halte van de dienst op deze route), dest (naam), trainId }
export async function planThrough(ctx, svc, opts = {}) {
  const res = { finalDest: svc.dest, reachable: false, legs: [], playableEnd: null, reason: null, tried: [] };
  const idx = new Map((ctx.index || []).filter(r => !r.journey).map(r => [r.id, r])); const train = (ctx.trains || []).find(t => t.id === svc.trainId);
  const curData = await ctx.load(svc.route), names = new Map(curData.stations.map(s => [normName(s.name), s.id]));
  const single = (why) => { const to = svc.lastStop || (svc.dir > 0 ? curData.waypoints.filter(w => w.station).at(-1).station : curData.waypoints.find(w => w.station).station);
    res.legs = [{ kind: 'route', id: svc.route, segments: [{ route: svc.route, from: svc.from, to }], from: svc.from, to, dir: svc.dir }]; res.playableEnd = curData.stations.find(s => s.id === to)?.name || null; res.reason = why; return res; };
  if (!svc.dest || names.has(normName(svc.dest))) { res.reachable = true; return single(null); } // bestemming ligt op deze route
  const targets = stationsNamed(ctx.conn, ctx.index, svc.dest).filter(t => t.route !== svc.route && idx.has(t.route));
  if (!targets.length) return single(_t('Eindbestemming {d} ligt niet op een speelbare route', { d: svc.dest }));
  let chains = [];
  for (const t of targets) chains.push(...candidateChains(ctx.conn, { route: svc.route, station: svc.from }, { route: t.route, station: t.station }, { maxLegs: opts.maxLegs || 6, limit: 24, routeOk: (r) => idx.has(r) }));
  // de dienst rijdt op deze route tot zijn laatste halte; daar moet de keten de route verlaten
  if (svc.lastStop) chains = chains.filter(c => c[0].to === svc.lastStop);
  chains.sort((a, b) => a.length - b.length);
  const cache = new Map(), load = async (id) => { if (!cache.has(id)) cache.set(id, await ctx.load(id)); return cache.get(id); };
  for (const chain of chains.slice(0, opts.maxChains || 8)) {
    try {
      // treintoelating op elk segment
      if (train) for (const g of chain) { if (g.route === svc.route) continue; /* de dienst rijdt hier al */ const c = compat(train, idx.get(g.route)); if (!c.ok) throw new Error(`${train.name || train.id} ${_t('niet toegelaten op')} ${idx.get(g.route)?.name || g.route} (${c.problems.filter(p => p.hard).map(p => p.key + (p.country ? " " + p.country : "")).join(", ")})`); }
      const datas = await Promise.all(chain.map(g => load(g.route))); chain.forEach((g, k) => { g.dir = order(datas[k], g.from, g.to) ? 1 : -1; });
      // opdelen bij keerpunten
      const groups = [[0]]; const revs = [];
      for (let k = 1; k < chain.length; k++) { const r = reversesAt(datas[k - 1], chain[k - 1], datas[k], chain[k]);
        // kopstation zonder keren = een tracé loopt door het station heen (datafout, bv. München–Salzburg door de S-Bahn-stamlijn)
        const term = ctx.termini && (ctx.termini[chain[k - 1].to] || ctx.termini[chain[k].from]); if (term && !r.rev) throw new Error(`${_t('tracé loopt door kopstation')} ${term} ${_t('zonder te keren (routedata niet gevalideerd)')}`);
        if (r.rev) { groups.push([k]); revs.push({ station: chain[k].from, deg: r.deg }); } else groups[groups.length - 1].push(k); }
      const legs = [];
      for (const gk of groups) {
        if (gk.length === 1) { const g = chain[gk[0]]; legs.push({ kind: 'route', id: g.route, segments: [g], from: g.from, to: g.to, dir: order(datas[gk[0]], g.from, g.to) ? 1 : -1 }); continue; }
        // naadloos samenstellen; mislukt de controle bij een overgang, dan daar splitsen (overgang tijdens de halte)
        let cur = [gk[0]];
        const flush = (part) => { if (part.length === 1) { const g = chain[part[0]]; legs.push({ kind: 'route', id: g.route, segments: [g], from: g.from, to: g.to, dir: order(datas[part[0]], g.from, g.to) ? 1 : -1 }); return; }
          const segs = part.map(k => chain[k]); const id = 'reis:auto:' + segs.map(g => g.route + '@' + g.from + '>' + g.to).join('+'); legs.push({ kind: 'journey', id, segments: segs, from: segs[0].from, to: segs.at(-1).to, dir: 1, name: segs.map(g => idx.get(g.route)?.name || g.route).join(' · ') }); };
        for (let q = 1; q < gk.length; q++) { const trial = [...cur, gk[q]];
          let ok = true; try { const J = composeJourney(trial.map(k => ({ data: datas[k], from: chain[k].from, to: chain[k].to })), { id: 'reis:test', name: '', trim: 400 }); checkJunctions(new Route(J), J); } catch (e) { ok = false; res.tried.push({ at: chain[gk[q]].from, why: e.message }); }
          if (ok) cur = trial; else { flush(cur); cur = [gk[q]]; } }
        flush(cur);
      }
      legs.forEach((L, i) => { L.reverseAtStart = i > 0 && revs.some(r => r.station === L.from); L.startName = datas[chain.indexOf(L.segments[0])]?.stations.find(s => s.id === L.from)?.name; L.endName = datas[chain.indexOf(L.segments.at(-1))]?.stations.find(s => s.id === L.to)?.name; });
      res.legs = legs; res.reachable = true; res.playableEnd = legs.at(-1).endName; res.chain = chain; res.reversals = revs; return res;
    } catch (e) { res.tried.push({ chain: chain.map(g => g.route), why: e.message }); }
  }
  return single(res.tried.length ? _t('Geen geldige doorgaande verbinding: ') + res.tried[0].why : _t('Geen aansluitende speelbare route naar ') + svc.dest);
}

// Het spel is al geladen op de huidige route: begint het eerste deel met die route en loopt het naadloos verder, dan wordt
// het eerste deel 'huidige route tot de laatste halte' en de rest een volgend deel (overgang tijdens de halte, zonder keren).
export function splitForLoaded(plan, routeId) {
  const L0 = plan.legs[0]; if (!L0 || L0.kind !== 'journey' || L0.segments[0].route !== routeId) return plan;
  const [g0, ...rest] = L0.segments; const legs = [{ kind: 'route', id: g0.route, segments: [g0], from: g0.from, to: g0.to, dir: g0.dir ?? 1, startName: L0.startName, reverseAtStart: false }, legOf(rest, plan), ...plan.legs.slice(1)];
  return { ...plan, legs };
}
function legOf(segs, plan) {
  const endName = plan.legs.find(L => L.segments.includes(segs.at(-1)))?.endName;
  if (segs.length === 1) { const g = segs[0]; return { kind: 'route', id: g.route, segments: [g], from: g.from, to: g.to, dir: g.dir ?? 1, reverseAtStart: false, endName }; }
  return { kind: 'journey', id: 'reis:auto:' + segs.map(g => g.route + '@' + g.from + '>' + g.to).join('+'), segments: segs, from: segs[0].from, to: segs.at(-1).to, dir: 1, reverseAtStart: false, endName };
}
// reis-ingang voor DATA.journeys / de route-index (zoals de reisplanner die maakt), zodat loadRoute het deel kan samenstellen
export function journeyEntry(leg, index, trainId) {
  const idx = new Map((index || []).map(r => [r.id, r])); const segIdx = leg.segments.map(g => idx.get(g.route)).filter(Boolean);
  const cc = [...new Set(segIdx.flatMap(i => i.countries || [i.country]).filter(Boolean))];
  return { id: leg.id, journey: true, auto: true, name: leg.segments.map(g => idx.get(g.route)?.name || g.route).join(' · '), country: cc[0], countries: cc,
    electrification: [...new Set(segIdx.map(i => i.electrification).filter(Boolean))].join(' / '), protection: [...new Set(segIdx.map(i => i.protection).filter(Boolean))].join(' / '),
    minPlatform: Math.min(...segIdx.map(i => i.minPlatform ?? 400)), defaultTrain: trainId || segIdx[0]?.defaultTrain, segments: leg.segments.map(g => ({ route: g.route, from: g.from, to: g.to })), start: [] };
}

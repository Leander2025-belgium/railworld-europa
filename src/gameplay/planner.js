// 8.0 (P2): vrije internationale routeplanning. Van een willekeurig station naar een willekeurig ander station over de
// speelbare routes: zoekt ketens via de echte overstapstations (data/routes/connections.json, zelfde UIC/Wikidata), stelt
// er één doorlopend tracé van samen (continental.composeJourney) en controleert het zoals tools/routegen/journeys.mjs:
// geen sprong (> 25 m) of knik (> 20° over 60 m) bij een overgang, geen kopmaken (> 100°), gelijke spoorwijdte, en minstens
// één trein die op alle segmenten is toegelaten. Lukt een keten niet, dan wordt de volgende geprobeerd.
import { _t } from '../core/i18n.js';
import { composeJourney } from '../world/continental.js';
import { Route, DS } from '../world/routeCore.js';
import { compat } from '../core/compat.js';

const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
// (route|station) -> overstapgroep
export function transferIndex(conn) { const by = new Map(), groups = conn.stations || {}; for (const [key, list] of Object.entries(groups)) for (const e of list) by.set(e.route + '|' + e.station, key); return { by, groups }; }
// kandidaat-ketens (breedte eerst, minste overstappen eerst); segment = { route, from, to }
export function candidateChains(conn, from, to, { maxLegs = 5, limit = 16, routeOk = () => true } = {}) {
  const { groups } = transferIndex(conn); const onRoute = new Map();
  for (const [key, list] of Object.entries(groups)) for (const e of list) { if (!onRoute.has(e.route)) onRoute.set(e.route, []); onRoute.get(e.route).push({ key, station: e.station }); }
  const out = []; let frontier = [{ route: from.route, entry: from.station, segs: [], used: new Set([from.route]) }];
  for (let legs = 1; legs <= maxLegs && frontier.length && out.length < limit; legs++) {
    const next = [];
    for (const s of frontier) {
      if (s.route === to.route) { if (s.entry !== to.station) out.push([...s.segs, { route: s.route, from: s.entry, to: to.station }]); if (out.length >= limit) break; continue; }
      for (const t of onRoute.get(s.route) || []) { if (t.station === s.entry) continue;
        for (const e of groups[t.key]) { if (e.route === s.route || s.used.has(e.route) || !routeOk(e.route)) continue;
          next.push({ route: e.route, entry: e.station, segs: [...s.segs, { route: s.route, from: s.entry, to: t.station }], used: new Set([...s.used, e.route]) }); } }
    }
    frontier = next;
  }
  return out.filter(c => c.length >= 2);
}
// controles op het samengestelde tracé bij elke overgang
export function checkJunctions(route, J) {
  const checks = [];
  for (const g of J.segments) if (g.until) {
    const s = route.stationById[g.until].s; let maxStep = 0; const a = {}, b = {};
    for (let x = Math.max(0, s - 400); x < Math.min(route.L - DS, s + 400); x += DS) { route.frame(x, a); route.frame(x + DS, b); maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.z - a.z)); }
    const turn = Math.abs(wrap(route.heading(Math.min(route.L - 1, s + 350)) - route.heading(Math.max(0, s - 350)))) * 180 / Math.PI;
    let kink = 0; for (let x = s - 300; x < s + 300; x += 10) kink = Math.max(kink, Math.abs(wrap(route.heading(x + 30) - route.heading(x - 30))) * 180 / Math.PI);
    checks.push({ at: g.until, maxStepM: +maxStep.toFixed(2), turnDeg: +turn.toFixed(1), kink60mDeg: +kink.toFixed(1) });
    if (maxStep > 25) throw new Error(`${_t('sprong van')} ${maxStep.toFixed(1)} m ${_t('bij')} ${g.until}`); if (turn > 100) throw new Error(`${_t('kopmaken nodig bij')} ${g.until}`); if (kink > 20) throw new Error(`${_t('knik van')} ${kink.toFixed(0)}° ${_t('bij')} ${g.until}`);
  }
  return checks;
}
// plant en valideert; ctx = { conn, index (routes), trains, load(id) -> routedata (async) }
export async function planJourney(ctx, from, to, opts = {}) {
  if (from.route === to.route) return { direct: true, route: from.route, from: from.station, to: to.station };
  const idx = new Map(ctx.index.filter(r => !r.journey).map(r => [r.id, r])); const tried = [];
  const chains = candidateChains(ctx.conn, from, to, { ...opts, routeOk: (r) => idx.has(r) });
  for (const chain of chains) {
    try {
      const datas = await Promise.all(chain.map(g => ctx.load(g.route)));
      const id = 'reis:plan:' + from.station + '>' + to.station; const J = composeJourney(chain.map((g, k) => ({ data: datas[k], from: g.from, to: g.to })), { id, name: '', trim: 400 });
      const route = new Route(J); const checks = checkJunctions(route, J);
      const segIdx = chain.map(g => idx.get(g.route)); const ok = (t) => t && segIdx.every(i => i && compat(t, i).ok);
      const pref = segIdx.map(i => i.defaultTrain).filter(Boolean); const train = (pref.map(p => ctx.trains.find(t => t.id === p)).find(ok) || ctx.trains.find(ok) || {}).id;
      if (!train) throw new Error(_t('geen trein toegelaten op alle segmenten'));
      const cc = [...new Set(route.countries.map(c => c.cc))]; const name = route.stations[0].name + ' – ' + route.stations.at(-1).name;
      const entry = { id, journey: true, planned: true, name, country: cc[0], countries: cc, from: route.stations[0].name, to: route.stations.at(-1).name, narrow: false, minPlatform: Math.min(...segIdx.map(i => i.minPlatform ?? 400)),
        electrification: J.electrification, protection: J.protection, defaultTrain: train, segments: chain, km: +(route.L / 1000).toFixed(1), stations: route.stations.length, junctions: checks,
        start: route.stations.filter(st => st.cat >= 2 || J.segments.some(g => g.until === st.id)).map(st => ({ id: st.id, name: st.name, lat: st.lat, lon: st.lon, cat: st.cat })) };
      return { entry, tried };
    } catch (e) { tried.push({ chain: chain.map(g => g.route).join(' → '), reason: e.message }); }
  }
  return { entry: null, tried, reason: chains.length ? _t('alle ketens afgekeurd') : _t('geen verbinding gevonden') };
}

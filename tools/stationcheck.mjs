// 8.1: automatische bereikbaarheidscontrole van stations. Bouwt echte StationViews (zonder browser) uit de routedata en
// laat een virtuele speler (Player, echte botsing en vloeren) over een raster lopen (BFS met tryMove-stappen).
// Gebruik: node --import ./tests/three-loader.mjs tools/stationcheck.mjs [routeId[:stationId] ...] > rapport.json
import fs from 'node:fs';
const noop = () => { };
globalThis.document = globalThis.document || { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(k) ? () => ({ addColorStop: noop }) : (k === 'getImageData' || k === 'createImageData') ? () => ({ data: new Uint8ClampedArray(4) }) : noop }) }) };
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem: noop };
const THREE = await import('three');
const { Route } = await import('../src/world/routeCore.js'); const { Infra } = await import('../src/railway/infra.js');
const { TerrainCore } = await import('../src/world/terrainCore.js'); const { StationView } = await import('../src/stations/stations.js');
const { Player } = await import('../src/passengers/player.js');
const CACHE = new Map();
export function routeCtx(routeId) { if (CACHE.has(routeId)) return CACHE.get(routeId); CACHE.clear();
  const R = new Route(JSON.parse(fs.readFileSync(`data/routes/${routeId}.json`, 'utf8'))); const infra = new Infra(R);
  const terrain = new TerrainCore(R, infra.stations.filter(s => s.passenger !== false)); const c = { R, infra, terrain }; CACHE.set(routeId, c); return c; }
export function buildStation(routeId, stId) {
  const { R, infra, terrain } = routeCtx(routeId);
  const st = infra.stations.find(s => s.id === stId || String(s.id).endsWith(':' + stId)); if (!st) return null;
  return new StationView({ route: R, infra, assets: null, terrain, feat: null }, st, new THREE.Scene());
}
export function stationIds(routeId) { const { infra } = routeCtx(routeId); return infra.stations.filter(s => s.passenger !== false && s.platforms && s.platforms.length && s.layout !== false).map(s => s.id); }
// rasterbereikbaarheid vanaf een startknoop; stappen van 0,35 m in 8 richtingen via Player.tryMove (inclusief trappen/hellingen)
export { reach, canReach } from '../src/stations/nav.js'; // 8.1: gedeeld met de navigatie in het spel
import { reach, canReach, pathToPlatform, navBudget } from '../src/stations/nav.js';
// 8.1: loop het navigatiepad écht af met Player.update (1/30 s), zoals in het spel; geeft per perron ok/vast
export function walkPlatforms(sv, start) { const out = []; for (const pl of sv.st.platforms) { const path = pathToPlatform(sv, start, pl, { max: navBudget(sv, 1.0, 120000) }); if (!path) { out.push({ id: pl.id, ok: false, why: 'geen pad' }); continue; }
  const P = new Player(); P.enterStation(sv, start.x, start.y, start.z); let ok = true, mj = 0; for (const w of path.slice(1)) { let t = 0; const lim = Math.max(120, Math.hypot(w.x - P.p.x, w.z - P.p.z) / 0.9); /* 9.0: lange onderdoorgangen (Brussel-Zuid 200 m) */ while (Math.hypot(w.x - P.p.x, w.z - P.p.z) > 0.35 && t < lim) { P.yaw = Math.atan2(w.z - P.p.z, w.x - P.p.x); const q = { ...P.p }; P.update(1 / 30, { fw: 1, st: 0 }, null); mj = Math.max(mj, Math.hypot(P.p.x - q.x, P.p.z - q.z)); t += 1 / 30; } if (t >= lim || Math.abs(P.p.y - w.y) > 0.8) { ok = false; break; } }
  out.push({ id: pl.id, ok, maxStep: +mj.toFixed(3) }); } return out; }
// doelen: elk perron (midden en bij de trap), onderdoorgang, plein/ingang
export function targets(sv) {
  const T = []; const PH = 0.76; const st = sv.st;
  for (const [i, pl] of st.platforms.entries()) { const zc = (pl.lat0 + pl.lat1) / 2; for (const x of [-st.platLen * 0.3, 0, st.platLen * 0.3]) T.push({ id: `perron${i + 1}@${Math.round(x)}`, x, y: PH, z: zc }); }
  for (const [k, n] of Object.entries(sv.nodes)) if (/under|square|entr|hall|plaza|street/i.test(k)) T.push({ id: 'node:' + k, x: n.x, y: n.y, z: n.z });
  return T;
}
export function checkStation(routeId, stId) {
  const sv = buildStation(routeId, stId); if (!sv) return { route: routeId, station: stId, error: 'station niet gevonden' };
  const T = targets(sv); const start = sv.nodes.plaza || sv.nodes.entrance || sv.nodes.square || sv.nodes.under || T[0];
  const R = reach(sv, start); const res = T.map(t => ({ id: t.id, ok: R.startOk && canReach(R, t) })); const walk = walkPlatforms(sv, start); for (const w of walk) if (!w.ok) res.push({ id: 'lopen→' + w.id, ok: false });
  return { route: routeId, station: stId, name: sv.st.name, access: sv.style.access, start: Object.keys(sv.nodes).find(k => sv.nodes[k] === start) || 'perron', cells: R.seen.size, walked: walk.filter(w => w.ok).length + '/' + walk.length, ok: res.every(r => r.ok), fail: res.filter(r => !r.ok).map(r => r.id), nodes: Object.keys(sv.nodes) };
}
if (import.meta.url === 'file://' + process.argv[1]) {
  let args = process.argv.slice(2); const out = [];
  if (args[0] === '--all') { const ids = fs.readdirSync('data/routes').filter(f => f.endsWith('.json') && !['index.json', 'connections.json', 'journeys.json'].includes(f)).map(f => f.slice(0, -5)).filter((f, i) => { const m = /^(\d+)\/(\d+)$/.exec(process.env.SHARD || ''); return !m || i % +m[2] === +m[1]; }); /* SHARD=k/n: deel k van n */ args = ids.flatMap(r => stationIds(r).map(s => r + ':' + s)); }
  for (const a of args) { const [r, s] = a.split(':'); let res; try { res = checkStation(r, s); } catch (e) { res = { route: r, station: s, error: String(e.message || e).slice(0, 200) }; } delete res.nodes; out.push(res); console.error(JSON.stringify(res)); }
  console.log(JSON.stringify(out, null, 1));
}

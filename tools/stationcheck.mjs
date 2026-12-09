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
export function reach(sv, start, { step = 0.5, max = 400000 } = {}) {
  const P = new Player(); P.enterStation(sv, start.x, start.y, start.z); const fy = P.floorAt(start.x, start.z, start.y + 0.3); if (fy == null) return { seen: new Map(), startOk: false };
  const key = (x, y, z) => Math.round(x / step) + ',' + Math.round(z / step) + ',' + Math.round(y * 2);
  const seen = new Map(); const q = [{ x: start.x, y: fy, z: start.z }]; seen.set(key(start.x, fy, start.z), q[0]); const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  let qi = 0; while (qi < q.length && seen.size < max) { const c = q[qi++];
    for (const [dx, dz] of D) { P.p.x = c.x; P.p.y = c.y; P.p.z = c.z; if (!P.tryMove(dx * step, dz * step, null)) continue;
      // vloer volgen zoals Player.update (meerdere stappen om op een helling te convergeren)
      const f = P.floorAt(P.p.x, P.p.z, P.p.y); if (f == null) continue; const n = { x: P.p.x, y: f, z: P.p.z }; const k = key(n.x, n.y, n.z); if (seen.has(k)) continue; seen.set(k, n); q.push(n); } }
  return { seen, startOk: true };
}
export function canReach(R, pt, tol = 0.8) { for (const n of R.seen.values()) if (Math.abs(n.x - pt.x) < tol && Math.abs(n.z - pt.z) < tol && Math.abs(n.y - pt.y) < 0.6) return true; return false; }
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
  const R = reach(sv, start); const res = T.map(t => ({ id: t.id, ok: R.startOk && canReach(R, t) }));
  return { route: routeId, station: stId, name: sv.st.name, access: sv.style.access, start: Object.keys(sv.nodes).find(k => sv.nodes[k] === start) || 'perron', cells: R.seen.size, ok: res.every(r => r.ok), fail: res.filter(r => !r.ok).map(r => r.id), nodes: Object.keys(sv.nodes) };
}
if (import.meta.url === 'file://' + process.argv[1]) {
  let args = process.argv.slice(2); const out = [];
  if (args[0] === '--all') { const ids = fs.readdirSync('data/routes').filter(f => f.endsWith('.json') && !['index.json', 'connections.json', 'journeys.json'].includes(f)).map(f => f.slice(0, -5)); args = ids.flatMap(r => stationIds(r).map(s => r + ':' + s)); }
  for (const a of args) { const [r, s] = a.split(':'); let res; try { res = checkStation(r, s); } catch (e) { res = { route: r, station: s, error: String(e.message || e).slice(0, 200) }; } delete res.nodes; out.push(res); console.error(JSON.stringify(res)); }
  console.log(JSON.stringify(out, null, 1));
}

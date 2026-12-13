// Web Worker: berekent terreinhoogtes en -kleuren asynchroon (houdt de hoofdthread vrij).
import { Route } from './routeCore.js';
import { TerrainCore, computeChunk, computeFar } from './terrainCore.js';
let core = null, route = null;
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') { route = new Route(m.route); core = new TerrainCore(route, m.stations, m.lc || null); core.cityRects = m.cityRects || null; self.postMessage({ type: 'ready' }); return; }
    if (m.type === 'chunk') {
      const r = computeChunk(route, core, m); self.postMessage(r, [r.pos.buffer, r.col.buffer]); return;
    }
    if (m.type === 'far') {
      const r = computeFar(route, core, m); self.postMessage(r, [r.pos.buffer, r.col.buffer]); return;
    }
    if (m.type === 'heights') { const out = new Float32Array(m.pts.length / 2); for (let i = 0; i < out.length; i++) out[i] = core.height(m.pts[2 * i], m.pts[2 * i + 1]); self.postMessage({ type: 'heights', id: m.id, out }, [out.buffer]); }
  } catch (err) { self.postMessage({ type: 'error', id: m.id, msg: String(err && err.stack || err) }); }
};

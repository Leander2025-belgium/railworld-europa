// Web Worker: berekent terreinhoogtes en -kleuren asynchroon (houdt de hoofdthread vrij).
import { Route } from './routeCore.js';
import { TerrainCore, chunkCols } from './terrainCore.js';
let core = null, route = null;
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') { route = new Route(m.route); core = new TerrainCore(route, m.stations); self.postMessage({ type: 'ready' }); return; }
    if (m.type === 'chunk') {
      const { s0, s1, step, W, season, snow, id } = m;
      const covL = core.coverage(s0, s1, -1, W), covR = core.coverage(s0, s1, 1, W);
      const cols = chunkCols(covL, covR);
      const rows = Math.round((s1 - s0) / step) + 1, nc = cols.length;
      const f0 = route.frame(s0), bx = f0.x, bz = f0.z;
      const pos = new Float32Array(rows * nc * 3), col = new Float32Array(rows * nc * 3), F = {};
      for (let r = 0; r < rows; r++) { const s = s0 + (s1 - s0) * r / (rows - 1); route.frame(s, F);
        for (let c = 0; c < nc; c++) { const lat = cols[c]; const x = F.x - F.tz * lat, z = F.z + F.tx * lat; const h = core.height(x, z); const k = (r * nc + c) * 3; pos[k] = x - bx; pos[k + 1] = h; pos[k + 2] = z - bz; const cc = core.color(x, z, h, season, snow); col[k] = cc[0]; col[k + 1] = cc[1]; col[k + 2] = cc[2]; } }
      self.postMessage({ type: 'chunk', id, rows, cols: nc, pos, col, bx, bz, covL, covR }, [pos.buffer, col.buffer]); return;
    }
    if (m.type === 'far') {
      const { cx, cz, size, n, season, snow, id, cover } = m; const N = n + 1, pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = cx - size / 2 + size * i / n, z = cz - size / 2 + size * j / n; let h = core.height(x, z); const nr = core.near(x, z);
        if (Math.abs(nr.lat) < cover - 40 && nr.dist < 9000) h -= 8;
        const k = (j * N + i) * 3; pos[k] = x - cx; pos[k + 1] = h; pos[k + 2] = z - cz; const cc = core.color(x, z, h, season, snow); col[k] = cc[0]; col[k + 1] = cc[1]; col[k + 2] = cc[2];
      }
      self.postMessage({ type: 'far', id, n, pos, col, cx, cz }, [pos.buffer, col.buffer]); return;
    }
    if (m.type === 'heights') { const out = new Float32Array(m.pts.length / 2); for (let i = 0; i < out.length; i++) out[i] = core.height(m.pts[2 * i], m.pts[2 * i + 1]); self.postMessage({ type: 'heights', id: m.id, out }, [out.buffer]); }
  } catch (err) { self.postMessage({ type: 'error', id: m.id, msg: String(err && err.stack || err) }); }
};

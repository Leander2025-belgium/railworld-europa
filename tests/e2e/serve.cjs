// Playwright-hulp: serveert de spelmap vanaf schijf via request-interceptie (geen webserver nodig).
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const BASE = 'http://tsd.local/';
// opts.api: basis-URL van een echte RailWorld API Hub; /api/v1/* wordt daarheen doorgestuurd (9.1 live-tests)
async function serve(context, base = BASE, opts = {}) {
  await context.route(base + '**', async (route) => {
    const u = new URL(route.request().url()); let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
    if (p.startsWith('/api/v1/')) { if (!opts.api) return route.fulfill({ status: 404, body: 'geen hub' }); try { const r = await fetch(opts.api + p + u.search); return route.fulfill({ status: r.status, body: Buffer.from(await r.arrayBuffer()), contentType: r.headers.get('content-type') || 'application/json' }); } catch (e) { return route.fulfill({ status: 502, body: JSON.stringify({ error: e.message }) }); } }
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'not found' });
    route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
  });
}
const SECURE_BASE = 'http://localhost:7777/'; // beveiligde context (WebGPU vraagt https of localhost); ook onderschept, geen server nodig
// screenshot: WebGPU-beelden via renderer.capture() (offscreen render target), WebGL2 via de gewone paginascreenshot
async function shot(p, file) {
  const url = await p.evaluate(async () => { const r = window.__game?.r; if (!r || r.backend !== 'webgpu' || !r.capture) return null; const c = await r.capture(); return c.toDataURL('image/png'); });
  if (url) { fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); return 'capture'; }
  await p.screenshot({ path: file }); return 'page';
}
module.exports = { serve, BASE, SECURE_BASE, ROOT, shot };

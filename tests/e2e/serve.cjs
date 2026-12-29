// Playwright-hulp: serveert de spelmap vanaf schijf via request-interceptie (geen webserver nodig).
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const BASE = 'http://tsd.local/';
// opts.api: basis-URL van een echte RailWorld API Hub; /api/v1/* wordt daarheen doorgestuurd (9.1 live-tests)
// opts.apiHandler(pad, query) → { status, body, contentType }: /api/v1/* zelf beantwoorden (10.1: opgenomen hubantwoorden afspelen)
async function serve(context, base = BASE, opts = {}) {
  await context.route(base + '**', async (route) => {
    const u = new URL(route.request().url()); let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
    if (p.startsWith('/api/v1/') && opts.apiHandler) { const r = await opts.apiHandler(p, u.search); return route.fulfill({ status: r.status, body: r.body, contentType: r.contentType || 'application/json' }); } // 10.1: vaste testgegevens (opnemen/afspelen)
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
// 9.3: screenshot + controle dat het beeld niet zwart/leeg is (gemiddelde helderheid, spreiding, aandeel bijna-zwarte pixels).
// Een test mag niet slagen als de scène zwart blijft: gebruik black === true als fout.
async function shotChecked(p, file) {
  const via = await shot(p, file); const b64 = fs.readFileSync(file).toString('base64');
  const st = await p.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const w = 160, h = Math.max(1, Math.round(im.height / im.width * 160)); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
    let s = 0, s2 = 0, dark = 0, n = w * h; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; s += l; s2 += l * l; if (l < 24) dark++; } const m = s / n; return { mean: +m.toFixed(1), sd: +Math.sqrt(Math.max(0, s2 / n - m * m)).toFixed(1), dark: +(dark / n).toFixed(3) }; }, b64);
  return { via, ...st, black: st.dark > 0.85 || st.sd < 6 };
}
module.exports = { serve, BASE, SECURE_BASE, ROOT, shot, shotChecked };

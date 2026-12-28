// 10.1: echte HTTP-server voor browsertests (geen Playwright-interceptie), zodat de service worker in Chromium, WebKit en
// Firefox echt werkt. Met storingsinjectie voor de opstarttests:
//   faults.fail[pad]    = { status, times }   -> pad geeft <times> keer (Infinity = altijd) status <status> terug
//   faults.mime[pad]    = 'text/plain'        -> verkeerd MIME-type
//   faults.delay[pad]   = ms                  -> vertraging
//   faults.body[pad]    = 'tekst'             -> 10.0.2: andere inhoud (bv. kapotte JavaScript) met het normale MIME-type
// Paden zijn relatief aan de spelmap (bv. 'src/main.js'). Querystring telt niet mee.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.wasm': 'application/wasm',
  '.ktx2': 'image/ktx2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webp': 'image/webp', '.gz': 'application/gzip' };
function start(port = 0, root = ROOT) {
  const faults = { fail: {}, mime: {}, delay: {}, body: {}, hits: {} };
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'); let p = decodeURIComponent(u.pathname).replace(/^\/+/, ''); if (p === '' || p.endsWith('/')) p += 'index.html';
    faults.hits[p] = (faults.hits[p] || 0) + 1;
    if (faults.delay[p]) await new Promise((r) => setTimeout(r, faults.delay[p]));
    const f = faults.fail[p]; if (f && f.times > 0) { f.times--; res.writeHead(f.status, { 'content-type': 'text/plain' }); return res.end('injected ' + f.status); }
    const file = path.join(root, p); if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    const h = { 'content-type': faults.mime[p] || TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' };
    if (faults.body[p] != null) { res.writeHead(200, h); return res.end(faults.body[p]); }
    if (p === 'sw.js') h['service-worker-allowed'] = '/';
    res.writeHead(200, h); fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok({ srv, faults, port: srv.address().port, base: 'http://localhost:' + srv.address().port + '/', close: () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); }) })));
}
module.exports = { start, ROOT };

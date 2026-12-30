// RailWorld Europe – lokale wereldserver + Control Center (geen afhankelijkheden, Node 18+).
// Gebruik: node server.mjs [poort]   ·   omgeving: HOST (standaard 127.0.0.1; in Docker 0.0.0.0)
// Endpoints: /               → het spel
//            /control        → Control Center (status, regio's, importtaken)
//            /api/status     → CPU, RAM, opslag, uptime, verzoeken, fouten
//            /api/regions    → speelbare routes + geïmporteerde landen (km, bestandsgroottes)
//            /api/assets     → ontbrekende assets en licentiecontrole (tools/assetcheck.mjs)
//            /api/jobs       → GET: takenlijst · POST {type:'routegen', id} start route-generatie (alleen vanaf localhost)
//            /api/v1/*       → RailWorld API Hub 9.2 (live weer, vertrekborden, voertuigposities, bronnen) – zie server/hub en docs/LIVE.md
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import zlib from 'node:zlib';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const ROOT = path.dirname(fileURLToPath(import.meta.url));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.md': 'text/plain; charset=utf-8' };
const stats = { started: Date.now(), requests: 0, bytes: 0, errors: 0, notFound: 0 };
const jobs = []; const MAX_JOBS = 50;
const readJSON = p => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p))); } catch { return null; } };
const PKG_VERSION = readJSON('package.json')?.version || '?';
const dirSize = d => { let n = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) n += e.isDirectory() ? dirSize(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size; } catch { } return n; };
let cpuPrev = os.cpus().map(c => c.times);
function cpuLoad() { const now = os.cpus().map(c => c.times); let idle = 0, tot = 0; now.forEach((t, i) => { const p = cpuPrev[i] || t; const d = k => t[k] - p[k]; const all = d('user') + d('nice') + d('sys') + d('idle') + d('irq'); tot += all; idle += d('idle'); }); cpuPrev = now; return tot ? Math.round((1 - idle / tot) * 100) : 0; }
export function status() {
  let disk = null; try { const s = fs.statfsSync(ROOT); disk = { totalGB: +(s.blocks * s.bsize / 1e9).toFixed(1), freeGB: +(s.bavail * s.bsize / 1e9).toFixed(1) }; } catch { }
  const m = process.memoryUsage();
  return { app: `RailWorld Europe ${PKG_VERSION}`, node: process.version, platform: `${os.platform()} ${os.arch()}`, uptimeS: Math.round((Date.now() - stats.started) / 1000),
    cpu: { cores: os.cpus().length, loadPct: cpuLoad(), loadavg: os.loadavg().map(x => +x.toFixed(2)) }, ram: { totalMB: Math.round(os.totalmem() / 1048576), freeMB: Math.round(os.freemem() / 1048576), serverRssMB: Math.round(m.rss / 1048576) },
    disk, data: { worldMB: +(dirSize(path.join(ROOT, 'data/world')) / 1048576).toFixed(1), routesMB: +(dirSize(path.join(ROOT, 'data/routes')) / 1048576).toFixed(1), demCacheMB: +(dirSize(path.join(ROOT, 'tools/cache/dem')) / 1048576).toFixed(1) },
    http: { ...stats, started: undefined }, jobs: { running: jobs.filter(j => j.state === 'running').length, total: jobs.length } };
}
export function regions() {
  const idx = readJSON('data/routes/index.json') || { routes: [] }; const st = readJSON('data/world/stats.json') || {}; const net = path.join(ROOT, 'data/world/network');
  const files = fs.existsSync(net) ? fs.readdirSync(net).filter(f => f.endsWith('.json')) : [];
  const countries = ['DE', 'BE', 'NL', 'LU', 'FR', 'CH', 'AT', 'DK'].map(cc => { const f = files.find(x => x === cc + '.json'); const km = Object.entries(st.km || {}).filter(([k]) => k.startsWith(cc + ':')).reduce((a, [, v]) => a + v, 0);
    const routes = idx.routes.filter(r => (r.countries || [r.country]).includes(cc)).map(r => r.id); return { cc, importedKm: Math.round(km), networkMB: f ? +(fs.statSync(path.join(net, f)).size / 1048576).toFixed(1) : 0, stations: (st.stations || {})[cc] ?? null, playableRoutes: routes, status: routes.length ? 'playable' : f ? 'imported' : 'missing' }; });
  return { routes: idx.routes, countries, source: st.source || null };
}
const ROUTE_SPECS = () => ((readJSON('tools/routegen/routes.json') || {}).routes || []).map(r => r.id);
export function startJob(body, remote) {
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(remote || '') && process.env.RW_ALLOW_REMOTE_JOBS !== '1') return { code: 403, body: { error: 'importtaken alleen vanaf localhost' } };
  if (!body || body.type !== 'routegen' || typeof body.id !== 'string' || !ROUTE_SPECS().includes(body.id)) return { code: 400, body: { error: 'onbekende taak of route', routes: ROUTE_SPECS() } };
  if (jobs.some(j => j.state === 'running')) return { code: 409, body: { error: 'er loopt al een taak' } };
  const job = { id: jobs.length + 1, type: body.type, arg: body.id, state: 'running', started: new Date().toISOString(), log: [] };
  const p = spawn(process.execPath, [path.join(ROOT, 'tools/routegen/routegen.mjs'), body.id], { cwd: ROOT });
  const add = d => { for (const l of String(d).split('\n')) if (l.trim()) job.log.push(l.slice(0, 300)); if (job.log.length > 400) job.log.splice(0, job.log.length - 400); };
  p.stdout.on('data', add); p.stderr.on('data', add); p.on('error', e => { job.state = 'failed'; add(e.message); });
  p.on('close', c => { job.state = c === 0 ? 'done' : 'failed'; job.exit = c; job.ended = new Date().toISOString(); });
  const to = setTimeout(() => { if (job.state === 'running') { p.kill(); job.state = 'failed'; add('time-out na 30 min'); } }, 30 * 60e3); to.unref?.();
  jobs.push(job); if (jobs.length > MAX_JOBS) jobs.shift(); return { code: 202, body: { id: job.id } };
}
function send(req, res, code, body, type = 'application/json') {
  let data = Buffer.isBuffer(body) || typeof body === 'string' ? Buffer.from(body) : Buffer.from(JSON.stringify(body)); const h = { 'Content-Type': type, 'Cache-Control': type.startsWith('application/json') && req.url.startsWith('/api') ? 'no-store' : /javascript|html|css/.test(type) || /\/(i18n|packs)\//.test(req.url) ? 'no-cache' : 'max-age=60', /* 9.7.1: code altijd hervalideren → geen mengeling van versies na een update */ 'X-Content-Type-Options': 'nosniff' };
  if (data.length > 2048 && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && /json|javascript|html|css/.test(type)) { data = zlib.gzipSync(data, { level: 5 }); h['Content-Encoding'] = 'gzip'; }
  h['Content-Length'] = data.length; res.writeHead(code, h); res.end(req.method === 'HEAD' ? undefined : data); stats.bytes += data.length;
}
let hubP = null; const getHub = () => hubP || (hubP = import('./server/hub/hub.mjs').then(m => m.createHub()));
const cors = () => ({ 'Access-Control-Allow-Origin': process.env.RW_HUB_CORS || '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Max-Age': '600' });
export async function handle(req, res) {
  stats.requests++;
  try {
    const u = new URL(req.url, 'http://x'); let p = decodeURIComponent(u.pathname);
    if (p.startsWith('/api/v1/')) { if (req.method === 'OPTIONS') { res.writeHead(204, cors()); return res.end(); } if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, { error: 'alleen GET' });
      const hub = await getHub(); const r = await hub.handle(p, u); for (const [k, v] of Object.entries(cors())) res.setHeader(k, v); return send(req, res, r.code, r.body); }
    if (p === '/api/status') return send(req, res, 200, status());
    if (p === '/api/regions') return send(req, res, 200, regions());
    if (p === '/api/assets') { const { checkAssets } = await import('./tools/assetcheck.mjs'); return send(req, res, 200, checkAssets(ROOT)); }
    if (p === '/api/jobs' && req.method === 'GET') return send(req, res, 200, jobs.map(j => ({ ...j, log: u.searchParams.get('log') ? j.log : j.log.slice(-8) })));
    if (p === '/api/jobs' && req.method === 'POST') { let raw = ''; for await (const c of req) { raw += c; if (raw.length > 4096) return send(req, res, 413, { error: 'te groot' }); } let b = null; try { b = JSON.parse(raw); } catch { } const r = startJob(b, req.socket?.remoteAddress); return send(req, res, r.code, r.body); }
    if (p === '/control' || p === '/control/') p = '/tools/control/index.html';
    if (p.endsWith('/')) p += 'index.html';
    const f = path.normalize(path.join(ROOT, p)); if (!f.startsWith(ROOT + path.sep)) return send(req, res, 403, 'verboden', 'text/plain');
    if (/[\\/]\.(git|env)/.test(f) || /[\\/]tools[\\/](cache|assets[\\/](cache|node_modules))[\\/]/.test(f)) return send(req, res, 403, 'verboden', 'text/plain');
    let data; try { data = await fs.promises.readFile(f); } catch { stats.notFound++; return send(req, res, 404, 'niet gevonden', 'text/plain'); }
    return send(req, res, 200, data, T[path.extname(f)] || 'application/octet-stream');
  } catch (e) { stats.errors++; console.error(e); try { send(req, res, 500, { error: 'interne fout' }); } catch { } }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = +process.argv[2] || +process.env.PORT || 8080, host = process.env.HOST || '127.0.0.1';
  const srv = http.createServer(handle); srv.requestTimeout = 30000;
  srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Poort ${port} is al in gebruik – start met: node server.mjs <andere poort>` : e.message); process.exit(1); });
  srv.listen(port, host, () => console.log(`RailWorld Europe ${PKG_VERSION} → http://localhost:${port}/   ·   Control Center → http://localhost:${port}/control   (Ctrl+C om te stoppen)`));
}

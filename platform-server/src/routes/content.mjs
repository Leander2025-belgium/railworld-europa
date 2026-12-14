// Beschermde inhoud: de online game (/play/*), Asset Streaming 2.0 (manifest per account, per-route bundels) en
// tijdelijke downloadlinks. De toegangscontrole gebeurt ALTIJD op de server:
//   productie  – nginx vraagt per bestand /api/internal/authz (auth_request) en serveert daarna zelf (sendfile, Range);
//                downloads lopen via /dl/<token> → X-Accel-Redirect naar een interne nginx-locatie.
//   ontwikkeling (SERVE_STATIC=1) – de API controleert met dezelfde functie en streamt het bestand zelf.
// Optioneel: bestanden uit een private Cloudflare R2-bucket via kortlevende, ondertekende URL's (SigV4).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { HttpError, bad, forbidden, notFound, unauthorized, send, sha256 } from '../http.mjs';
import { createContentIndex, allowed } from './licenses.mjs';
import { subKey } from '../config.mjs';

export const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.zip': 'application/zip', '.exe': 'application/vnd.microsoft.portable-executable', '.appimage': 'application/octet-stream', '.deb': 'application/vnd.debian.binary-package', '.gz': 'application/gzip', '.pbf': 'application/x-protobuf' };
// bestanden die nooit uit de gamemap geserveerd worden (servercode, tools, tests, geheimen)
// mappen van de projectwortel (niet dieper: src/platform/ is gewone gamecode); verborgen bestanden en node_modules overal
export const BLOCK = /(^|\/)(\.|node_modules\/)|^(platform-server|server|tools|tests|deploy|legacy|platform|website|website-src|docs)\/|\.(mjs|cjs|py|sh|env|pem|key|sql|log|zip)$|^(server\.mjs|Dockerfile|docker-compose\.yml|package(-lock)?\.json)$/i;
export const GAME_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://api.open-meteo.com; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

// pad veilig binnen een basismap oplossen (geen ../, geen symlink-uitbraak via realpath-controle)
export function safeJoin(base, rel) {
  const clean = path.posix.normalize('/' + String(rel).replace(/\\/g, '/')).slice(1); if (clean.startsWith('..') || clean.includes('\0')) return null;
  const full = path.join(base, clean); if (!full.startsWith(path.resolve(base) + path.sep) && full !== path.resolve(base)) return null; return { full, rel: clean };
}

// statisch bestand streamen met ETag, Range (hervatbare downloads) en Cache-Control
export function streamFile(req, res, full, { cache = 'public, max-age=300', headers = {}, download = null, status: st0 = 200 } = {}) {
  let st; try { st = fs.statSync(full); } catch { return false; } if (!st.isFile()) return false;
  const ext = path.extname(full).toLowerCase(); const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'ETag': etag, 'Last-Modified': st.mtime.toUTCString(), 'Accept-Ranges': 'bytes', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff', ...headers };
  if (download) h['Content-Disposition'] = `attachment; filename="${download.replace(/[^A-Za-z0-9._-]/g, '_')}"`;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); res.end(); return true; }
  let start = 0, end = st.size - 1, status = st0; const rg = req.headers.range;
  if (rg && (!req.headers['if-range'] || req.headers['if-range'] === etag)) { const m = /^bytes=(\d*)-(\d*)$/.exec(rg);
    if (!m || (m[1] === '' && m[2] === '')) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
    if (m[1] === '') { start = Math.max(0, st.size - +m[2]); } else { start = +m[1]; if (m[2] !== '') end = Math.min(+m[2], st.size - 1); }
    if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
    status = 206; h['Content-Range'] = `bytes ${start}-${end}/${st.size}`; }
  h['Content-Length'] = end - start + 1; res.writeHead(status, h);
  if (req.method === 'HEAD') { res.end(); return true; }
  const s = fs.createReadStream(full, { start, end, highWaterMark: 256 * 1024 }); s.on('error', () => res.destroy()); s.pipe(res); return true; // pipe = tegendruk
}

// ---------------------------------------------------------------- Cloudflare R2 / S3: ondertekende GET-URL (AWS SigV4, query-variant)
export function presignS3({ endpoint, bucket, key, accessKey, secretKey, region = 'auto', expires = 300, now = new Date() }) {
  const u = new URL(endpoint); const amzDate = now.toISOString().replace(/[-:]|\.\d{3}/g, ''); const day = amzDate.slice(0, 8);
  const scope = `${day}/${region}/s3/aws4_request`; const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const canonPath = (bucket ? '/' + enc(bucket) : '') + '/' + String(key).split('/').map(enc).join('/');
  const q = { 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${accessKey}/${scope}`, 'X-Amz-Date': amzDate, 'X-Amz-Expires': String(expires), 'X-Amz-SignedHeaders': 'host' };
  const qs = Object.keys(q).sort().map(k => `${enc(k)}=${enc(q[k])}`).join('&');
  const creq = ['GET', canonPath, qs, `host:${u.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const sts = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(creq)].join('\n');
  const hm = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
  const sig = crypto.createHmac('sha256', hm(hm(hm(hm('AWS4' + secretKey, day), region), 's3'), 'aws4_request')).update(sts).digest('hex');
  return `${u.protocol}//${u.host}${canonPath}?${qs}&X-Amz-Signature=${sig}`;
}

export function registerContentRoutes(app) {
  const { router: r, deps: { cfg, db } } = app; const L = app.licenses;
  const GAME = path.resolve(cfg.paths.game); const DL = path.resolve(cfg.paths.downloads);
  const readJ = (p) => { try { return JSON.parse(fs.readFileSync(path.join(GAME, p), 'utf8')); } catch { return null; } };
  // inhoudsindex (packs-manifest + routes) – herladen als het manifest wijzigt (update van de game)
  let idx = null, idxM = 0;
  const index = () => { let m = 0; try { m = fs.statSync(path.join(GAME, 'data/packs/manifest.json')).mtimeMs; } catch { }
    if (!idx || m !== idxM) { const man = readJ('data/packs/manifest.json'); idx = { man, routes: readJ('data/routes/index.json'), ci: createContentIndex(man, readJ('data/routes/index.json')) }; idxM = m; } return idx; };
  app.contentIndex = index;
  // korte caches: rechten per sessie (30 s) en inhoudsvlaggen (30 s) – authz wordt per bestand aangeroepen
  const entCache = new Map(); let flags = { at: 0, m: new Map() };
  const getFlags = async () => { if (Date.now() - flags.at < 30000) return flags.m; const rows = await db.all('SELECT kind, id, enabled, entitlement FROM content_flags'); flags = { at: Date.now(), m: new Map(rows.map(f => [`${f.kind}:${f.id}`, f])) }; return flags.m; };
  app.invalidateContent = () => { flags.at = 0; entCache.clear(); };
  // licentiewijziging van één gebruiker (inwisselen, betaling, toekennen): diens sessies opnieuw laten berekenen
  app.invalidateUser = (uid) => { for (const [k, v] of entCache) if (v.uid === uid) entCache.delete(k); };
  async function entFor(ctx) {
    if (!ctx.user || ctx.user.pending_mfa) return null; const k = ctx.user.id; const c = entCache.get(k); if (c && Date.now() - c.at < 30000) return c.e;
    const e = await L.entitlements(ctx.user.user_id, ctx); if (entCache.size > 5000) entCache.clear(); entCache.set(k, { at: Date.now(), e, uid: ctx.user.user_id }); return e;
  }
  app.entFor = entFor;
  // centrale beslissing voor één gamebestand
  async function decide(ctx, rel) {
    if (BLOCK.test(rel)) return { code: 404 };
    const res = index().ci.resource(rel);
    // de opstartpagina van de game zelf is publiek (toont het inlogscherm); alles daarachter vereist een licentie
    if (rel === '' || rel === 'index.html' || rel === 'sw.js' || /^(manifest\.webmanifest|icons\/)/.test(rel)) return { code: 200, res };
    const e = await entFor(ctx); if (!e) return { code: 401, res };
    if (!e.valid) return { code: 403, res, reason: 'no_license' };
    if (!allowed(e.ent, res, await getFlags(), index().ci)) return { code: 403, res, reason: 'not_entitled' };
    return { code: 200, res };
  }
  app.decide = decide;

  // nginx auth_request: alleen statuscodes, geen inhoud. X-Original-URI = /play/<pad>
  r.get('/api/internal/authz', async (ctx) => {
    const uri = String(ctx.req.headers['x-original-uri'] || ''); const p = uri.split('?')[0]; if (!p.startsWith('/play/')) return { status: 204, body: '' };
    let rel; try { rel = decodeURIComponent(p.slice(6)); } catch { return { status: 400, body: '' }; }
    const d = await decide(ctx, rel); return { status: d.code === 200 ? 204 : d.code === 404 ? 403 : d.code, body: '', headers: { 'X-RW-Reason': d.reason || '' } };
  }, { public: true, duringMaintenance: true, noIpLimit: true });

  // Asset Streaming 2.0 – manifest gefilterd op de rechten van dit account. Bestanden zonder recht staan erin als 'locked'
  // (de client kan ze tonen als 'niet in je licentie'), zonder hashes van bestanden waar je geen recht op hebt.
  r.get('/api/assets/manifest', async (ctx) => {
    const { man } = index(); const e = await entFor(ctx); const fl = await getFlags(); const ci = index().ci;
    const packs = (man?.packs || []).map(p => { const res = p.id === 'core' ? { kind: 'core' } : p.id === 'trains' ? { kind: 'train', id: '*' } : { kind: 'pack', id: p.id };
      const ok = !!e?.valid && (res.id === '*' ? (e.ent.has('train:*') || e.ent.has('pack:*') || e.ent.has('pack:trains')) : allowed(e.ent, res, fl, ci));
      return { id: p.id, name: p.name, country: p.country, version: p.version, bytes: p.bytes, count: p.files.length, routes: p.routes || [], allowed: ok, ...(ok ? { files: p.files } : {}) }; });
    return { version: man?.version || null, generated: man?.generated || null, packs, deviceQuotaMB: cfg.deviceQuotaMB, storage: cfg.storage.driver };
  }, { auth: true });

  // alleen de bestanden die nodig zijn om één route met één trein te starten, in prioriteitsvolgorde
  r.get('/api/assets/bundle/:route', async (ctx) => {
    const { man, ci } = index(); const route = ctx.params.route; if (!/^[a-z0-9-]{2,80}$/.test(route) || !ci.routeCountry.has(route)) throw notFound('unknown_route', 'onbekende route');
    const train = ctx.url.searchParams.get('train'); if (train && !/^[a-z0-9_]{2,60}$/.test(train)) throw bad('invalid_train');
    const e = await entFor(ctx); if (!e?.valid) throw forbidden('no_license', 'geen geldige licentie'); const fl = await getFlags();
    const rr = ci.resource(`data/routes/${route}.json`); if (!allowed(e.ent, rr, fl, ci)) throw forbidden('not_entitled', 'deze route zit niet in je licentie');
    if (train && !allowed(e.ent, { kind: 'train', id: train }, fl, ci)) throw forbidden('not_entitled', 'deze trein zit niet in je licentie');
    const all = new Map(); for (const p of man?.packs || []) for (const f of p.files) all.set(f.p, f);
    const pick = (re, prio) => { const out = []; for (const [p, f] of all) if (re.test(p)) out.push({ ...f, prio }); return out; };
    const esc = route.replace(/-/g, '\\-');
    const files = [...pick(new RegExp(`^data/(routes|timetables)/${esc}\\.`), 0), ...(train ? pick(new RegExp(`^assets/trains/${train}/`), 1) : []), ...pick(new RegExp(`^data/world/lc/${esc}\\.`), 2)];
    const bytes = files.reduce((a, f) => a + f.b, 0); return { route, train, country: ci.routeCountry.get(route), files, bytes, deviceQuotaMB: cfg.deviceQuotaMB };
  }, { auth: true });

  // ---------------------------------------------------------------- downloads (desktop-EXE, AppImage, DEB, volledige ZIP)
  // DOWNLOADS_DIR/downloads.json: [{ file, name, platform, version, entitlement? }] – sha256 en grootte worden berekend en gecachet
  const shaCache = new Map();
  const fileSha = (full) => new Promise((ok, no) => { const st = fs.statSync(full); const k = full + ':' + st.mtimeMs; if (shaCache.has(k)) return ok(shaCache.get(k));
    const h = crypto.createHash('sha256'); fs.createReadStream(full).on('data', d => h.update(d)).on('error', no).on('end', () => { const v = h.digest('hex'); shaCache.set(k, v); ok(v); }); });
  function catalog() { let list = []; try { list = JSON.parse(fs.readFileSync(path.join(DL, 'downloads.json'), 'utf8')); } catch { }
    return list.filter(d => d && typeof d.file === 'string' && /^[A-Za-z0-9._-]{1,120}$/.test(d.file)).map(d => { const j = safeJoin(DL, d.file); let size = null; try { size = fs.statSync(j.full).size; } catch { } return { ...d, size, present: size != null }; }); }
  r.get('/api/downloads', async (ctx) => {
    const e = await entFor(ctx); const can = (d) => !!e?.valid && e.ent.has(d.entitlement || 'downloads:desktop');
    const out = []; for (const d of catalog()) out.push({ file: d.file, name: d.name || d.file, platform: d.platform || null, version: d.version || null, size: d.size, present: d.present, allowed: can(d), sha256: d.present && can(d) ? await fileSha(path.join(DL, d.file)) : undefined });
    return { downloads: out };
  }, { auth: true });
  const dlKey = () => subKey(cfg, 'download-link');
  r.post('/api/downloads/link', async (ctx) => {
    const d = catalog().find(x => x.file === ctx.body.file); if (!d || !d.present) throw notFound();
    const e = await entFor(ctx); if (!e?.valid || !e.ent.has(d.entitlement || 'downloads:desktop')) throw forbidden('not_entitled', 'deze download zit niet in je licentie');
    const exp = Math.floor(Date.now() / 1000) + 15 * 60; const pl = Buffer.from(JSON.stringify({ f: d.file, u: ctx.user.user_id, exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', dlKey()).update(pl).digest('base64url'); await app.audit(ctx, 'download.link', 'download', d.file);
    return { url: `${cfg.publicUrl}/dl/${pl}.${sig}`, expiresAt: new Date(exp * 1000).toISOString() };
  }, { auth: true, verified: true, rate: { name: 'dllink', rps: 0.2, burst: 10 } });
  // tijdelijke link (15 min) – werkt zonder cookie zodat downloadbeheerders/hervatten werken; elke start wordt gelogd
  r.get('/dl/:token', async (ctx) => {
    const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(ctx.params.token); if (!m) throw notFound();
    const want = crypto.createHmac('sha256', dlKey()).update(m[1]).digest('base64url'); if (!crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) throw forbidden('invalid_link', 'ongeldige link');
    const p = JSON.parse(Buffer.from(m[1], 'base64url').toString()); if (p.exp * 1000 < Date.now()) throw new HttpError(410, 'link_expired', 'link verlopen; vraag een nieuwe aan in je account');
    const j = safeJoin(DL, p.f); if (!j) throw notFound();
    if (!ctx.req.headers.range || /^bytes=0-/.test(ctx.req.headers.range)) db.q('INSERT INTO downloads (user_id, file) VALUES ($1,$2)', [p.u, p.f]).catch(() => { });
    if (cfg.storage.driver === 'r2' && cfg.storage.r2.bucket) { const s = cfg.storage.r2; const url = presignS3({ endpoint: s.endpoint || `https://${s.account}.r2.cloudflarestorage.com`, bucket: s.bucket, key: 'downloads/' + p.f, accessKey: s.key, secretKey: s.secret, expires: 300 });
      ctx.res.writeHead(302, { Location: url, 'Cache-Control': 'no-store' }); ctx.res.end(); return; }
    if (cfg.accel) { ctx.res.writeHead(200, { 'X-Accel-Redirect': '/_protected_downloads/' + encodeURIComponent(p.f), 'Content-Disposition': `attachment; filename="${p.f}"`, 'Cache-Control': 'private, no-store' }); ctx.res.end(); return; }
    if (!streamFile(ctx.req, ctx.res, j.full, { cache: 'private, no-store', download: p.f })) throw notFound(); return;
  }, { public: true });

  // ---------------------------------------------------------------- ontwikkeling: website + game rechtstreeks door de API
  if (cfg.serveStatic) {
    const WEB = path.resolve(cfg.paths.website);
    app.deps.fallback = async (ctx) => {
      const { req, res, url } = ctx; if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed');
      let p; try { p = decodeURIComponent(url.pathname); } catch { throw bad('bad_path'); }
      if (p === '/play') { res.writeHead(301, { Location: '/play/' }); res.end(); return; }
      if (p.startsWith('/play/')) {
        const j = safeJoin(GAME, p.slice(6) || 'index.html'); if (!j) throw notFound();
        const rel = fs.existsSync(j.full) && fs.statSync(j.full).isDirectory() ? path.posix.join(j.rel, 'index.html') : j.rel;
        ctx.session = ctx.session || await (await import('../auth.mjs')).loadSession(db, req, ctx.cookies); ctx.user = ctx.session;
        const d = await decide(ctx, rel); if (d.code !== 200) throw new HttpError(d.code, d.code === 401 ? 'unauthorized' : d.reason || 'forbidden', d.code === 401 ? 'log in om te spelen' : 'geen toegang met je licentie');
        if (!streamFile(req, res, path.join(GAME, rel), { cache: /\.(html|js|json)$/.test(rel) ? 'no-cache' : 'private, max-age=86400', headers: { 'Content-Security-Policy': GAME_CSP, 'Referrer-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin' } })) throw notFound();
        return;
      }
      const j = safeJoin(WEB, p.endsWith('/') ? p + 'index.html' : p); if (!j) throw notFound();
      const full = fs.existsSync(j.full) && fs.statSync(j.full).isDirectory() ? path.join(j.full, 'index.html') : j.full;
      if (!streamFile(req, res, full, { cache: 'no-cache', headers: WEB_HEADERS })) { const nf = path.join(WEB, '404.html'); if (fs.existsSync(nf)) return void streamFile(req, res, nf, { headers: WEB_HEADERS, status: 404, cache: 'no-cache' }); throw notFound(); }
    };
  }
}
export const WEB_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
export const WEB_HEADERS = { 'Content-Security-Policy': WEB_CSP, 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin' };

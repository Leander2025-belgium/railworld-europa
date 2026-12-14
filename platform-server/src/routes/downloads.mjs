// 9.5 Download Center: installatiebestanden (Windows-installer, Linux AppImage/DEB, volledige ZIP).
// - Publieke catalogus: alleen gepubliceerde releases met hun ECHTE grootte en SHA-256 (berekend door de server bij het uploaden).
//   Er wordt nooit een versie, grootte of link getoond die niet als bestand op de server staat.
// - Downloaden: alleen ingelogd, met bevestigd e-mailadres en een licentie met het juiste recht (downloads:desktop);
//   de server geeft een persoonlijke, tijdelijke, met HMAC ondertekende link (/dl/<token>) die bij elke start opnieuw wordt gecontroleerd
//   (release niet ingetrokken). Bestanden staan buiten de webroot; nginx serveert ze via X-Accel-Redirect (Range = hervatbaar).
// - Overbelasting: maximum gelijktijdige downloads (totaal en per account) en optionele bandbreedtelimiet per download.
// - Control Center: hervatbare uploads in stukken, versies, publiceren/intrekken, statistieken en schijfruimte.
// Eerlijk: een tijdelijke link kan na het downloaden gedeeld worden zolang hij geldig is, en een gedownload bestand kan gekopieerd
// worden. Deze maatregelen beperken misbruik; kopiëren onmogelijk maken kan geen enkel systeem.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { Transform } from 'node:stream';
import { HttpError, bad, forbidden, notFound, readBody } from '../http.mjs';
import { subKey } from '../config.mjs';
import { safeJoin, streamFile } from './content.mjs';

export const PLATFORMS = ['windows-x64', 'linux-appimage', 'linux-deb', 'zip-full'];
const EXT = { 'windows-x64': /\.exe$/i, 'linux-appimage': /\.AppImage$/i, 'linux-deb': /\.deb$/i, 'zip-full': /\.zip$/i };
const FILE_RE = /^[A-Za-z0-9._-]{1,120}$/; const VER_RE = /^[0-9]{1,3}(\.[0-9]{1,4}){1,3}(-[A-Za-z0-9.]{1,20})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CHUNK_MAX = 32 * 1024 * 1024;
export const DEFAULTS = { perDownloadKBs: 0, maxConcurrent: 12, perUserConcurrent: 2, linkMinutes: 15, minFreeGB: 5 };

// versies vergelijken (9.5 < 9.5.1 < 9.10); een voorvoegsel-label (-beta.1) komt vóór de gewone versie
export function cmpVersion(a, b) {
  const [x, xs] = String(a).split('-'), [y, ys] = String(b).split('-'); const p = x.split('.').map(Number), q = y.split('.').map(Number);
  for (let i = 0; i < Math.max(p.length, q.length); i++) { const d = (p[i] || 0) - (q[i] || 0); if (d) return Math.sign(d); }
  if (xs && !ys) return -1; if (!xs && ys) return 1; return xs && ys ? (xs < ys ? -1 : xs > ys ? 1 : 0) : 0;
}

// bandbreedtebegrenzing per stroom (token bucket); 0 = onbeperkt
export function throttle(bytesPerSec) {
  const burst = Math.max(16384, bytesPerSec / 8); let allowance = burst, last = Date.now();
  return new Transform({ highWaterMark: 64 * 1024, transform(chunk, _enc, cb) {
    const push = (off) => { const now = Date.now(); allowance = Math.min(burst, allowance + (now - last) / 1000 * bytesPerSec); last = now;
      const n = Math.min(chunk.length - off, Math.max(0, Math.floor(allowance))); if (n > 0) { this.push(chunk.subarray(off, off + n)); allowance -= n; off += n; }
      if (off >= chunk.length) return cb(); setTimeout(() => push(off), Math.max(10, Math.ceil((Math.min(16384, chunk.length - off) - allowance) / bytesPerSec * 1000))); };
    push(0); } });
}

export function registerDownloadRoutes(app) {
  const { router: r, deps: { cfg, db } } = app; const DL = path.resolve(cfg.paths.downloads); const UP = path.join(DL, '.uploads');
  const settings = async () => ({ ...DEFAULTS, ...((await app.settings()).downloads || {}) });
  const dlKey = () => subKey(cfg, 'download-link');
  const active = { total: 0, perUser: new Map() }; app.downloadsActive = active;
  const diskFree = (p) => { try { const s = fs.statfsSync(p); return s.bavail * s.bsize; } catch { return null; } };

  // ---------------------------------------------------------------- oude catalogus (downloads.json uit 9.4) blijft werken
  function legacy() { let list = []; try { list = JSON.parse(fs.readFileSync(path.join(DL, 'downloads.json'), 'utf8')); } catch { }
    return list.filter(d => d && typeof d.file === 'string' && FILE_RE.test(d.file)).map(d => { let size = null; try { size = fs.statSync(path.join(DL, d.file)).size; } catch { } return { ...d, size, present: size != null }; }); }
  const shaCache = new Map();
  const fileSha = (full) => new Promise((ok, no) => { const st = fs.statSync(full); const k = full + ':' + st.mtimeMs + ':' + st.size; if (shaCache.has(k)) return ok(shaCache.get(k));
    const h = crypto.createHash('sha256'); fs.createReadStream(full).on('data', d => h.update(d)).on('error', no).on('end', () => { const v = h.digest('hex'); shaCache.set(k, v); ok(v); }); });
  const present = (file) => { try { return fs.statSync(path.join(DL, file)).isFile(); } catch { return false; } };
  const pub = (x, lang) => ({ id: x.id, version: x.version, platform: x.platform, channel: x.channel, file: x.file, size: Number(x.size_bytes), sha256: x.sha256,
    codeSigned: x.code_signed, publishedAt: x.published_at, notes: lang ? (x.notes?.[lang] || x.notes?.en || x.notes?.nl || '') : x.notes });

  // ---------------------------------------------------------------- publiek: catalogus (geen links, geen bestandspaden)
  r.get('/api/downloads/catalog', async (ctx) => {
    const lang = ['nl', 'en', 'fr', 'de'].includes(ctx.url.searchParams.get('lang')) ? ctx.url.searchParams.get('lang') : 'en';
    const rows = await db.all(`SELECT DISTINCT ON (platform, channel) * FROM releases WHERE status = 'published' ORDER BY platform, channel, published_at DESC`);
    const latest = rows.filter(x => present(x.file)).map(x => pub(x, lang));
    const history = (await db.all(`SELECT version, platform, channel, published_at, notes FROM releases WHERE status = 'published' ORDER BY published_at DESC LIMIT 30`))
      .map(x => ({ version: x.version, platform: x.platform, channel: x.channel, publishedAt: x.published_at, notes: x.notes?.[lang] || x.notes?.en || '' }));
    ctx.headers['Cache-Control'] = 'public, max-age=60'; return { latest, history };
  }, { public: true, rate: { name: 'dlcat', rps: 2, burst: 20 } });

  // ---------------------------------------------------------------- ingelogd: wat mag ik downloaden
  r.get('/api/downloads', async (ctx) => {
    const e = await app.entFor(ctx); const can = (ent) => !!e?.valid && e.ent.has(ent || 'downloads:desktop');
    const out = [];
    for (const x of await db.all(`SELECT DISTINCT ON (platform, channel) * FROM releases WHERE status = 'published' ORDER BY platform, channel, published_at DESC`)) {
      if (x.channel === 'beta' && !(e?.valid && e.ent.has('beta'))) continue;
      out.push({ ...pub(x, null), release: x.id, name: `RailWorld Europe ${x.version}`, present: present(x.file), allowed: can(x.entitlement) }); }
    for (const d of legacy()) if (!out.some(o => o.file === d.file)) out.push({ file: d.file, name: d.name || d.file, platform: d.platform || null, version: d.version || null, size: d.size, present: d.present, allowed: can(d.entitlement),
      sha256: d.present && can(d.entitlement) ? await fileSha(path.join(DL, d.file)) : undefined });
    return { downloads: out };
  }, { auth: true });

  async function resolve(body) {
    if (body.release != null) { const id = Number(body.release); if (!Number.isInteger(id)) throw bad('invalid_id');
      const x = await db.one(`SELECT * FROM releases WHERE id = $1 AND status = 'published'`, [id]); if (!x || !present(x.file)) throw notFound(); return { file: x.file, entitlement: x.entitlement, release: x.id, channel: x.channel }; }
    const x = await db.one(`SELECT * FROM releases WHERE file = $1`, [String(body.file || '')]);
    if (x) { if (x.status !== 'published' || !present(x.file)) throw notFound(); return { file: x.file, entitlement: x.entitlement, release: x.id, channel: x.channel }; }
    const d = legacy().find(y => y.file === body.file); if (!d || !d.present) throw notFound(); return { file: d.file, entitlement: d.entitlement || 'downloads:desktop', release: null };
  }
  function makeLink(f, uid, rel, minutes) { const exp = Math.floor(Date.now() / 1000) + minutes * 60; const pl = Buffer.from(JSON.stringify({ f, u: uid, r: rel, exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', dlKey()).update(pl).digest('base64url'); return { url: `${cfg.publicUrl}/dl/${pl}.${sig}`, path: `/dl/${pl}.${sig}`, expiresAt: new Date(exp * 1000).toISOString() }; }
  app.makeDownloadLink = makeLink;

  r.post('/api/downloads/link', async (ctx) => {
    const d = await resolve(ctx.body); const e = await app.entFor(ctx);
    if (!e?.valid || !e.ent.has(d.entitlement)) throw forbidden('not_entitled', 'deze download zit niet in je licentie');
    if (d.channel === 'beta' && !e.ent.has('beta')) throw forbidden('not_entitled', 'bètaversies zijn alleen voor bètatesters');
    const st = await settings(); await app.audit(ctx, 'download.link', 'download', d.file, { release: d.release });
    return makeLink(d.file, ctx.user.user_id, d.release, Math.min(60, Math.max(2, st.linkMinutes)));
  }, { auth: true, verified: true, rate: { name: 'dllink', rps: 0.2, burst: 10 } });

  // ---------------------------------------------------------------- update-controle voor de desktopapp (zelfde rechten)
  r.get('/api/update/check', async (ctx) => {
    const platform = ctx.url.searchParams.get('platform'), current = ctx.url.searchParams.get('current') || '0.0';
    if (!PLATFORMS.includes(platform) || !VER_RE.test(current)) throw bad('invalid_query', 'platform en current zijn verplicht');
    const e = await app.entFor(ctx); const beta = !!e?.valid && e.ent.has('beta');
    const rows = await db.all(`SELECT * FROM releases WHERE status = 'published' AND platform = $1 AND (channel = 'stable' OR $2) ORDER BY published_at DESC LIMIT 20`, [platform, beta]);
    const best = rows.filter(x => present(x.file)).sort((a, b) => cmpVersion(b.version, a.version))[0];
    if (!best || cmpVersion(best.version, current) <= 0) return { update: false, current };
    const allowed = !!e?.valid && e.ent.has(best.entitlement);
    return { update: true, current, latest: pub(best, ['nl', 'en', 'fr', 'de'].includes(ctx.url.searchParams.get('lang')) ? ctx.url.searchParams.get('lang') : 'en'), allowed,
      ...(allowed ? makeLink(best.file, ctx.user.user_id, best.id, 30) : {}) };
  }, { auth: true, rate: { name: 'upd', rps: 0.1, burst: 6 } });

  // ---------------------------------------------------------------- de tijdelijke link zelf (geen cookie nodig: downloadbeheerders/hervatten)
  r.get('/dl/:token', async (ctx) => {
    const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(ctx.params.token); if (!m) throw notFound();
    const want = crypto.createHmac('sha256', dlKey()).update(m[1]).digest('base64url'); if (!crypto.timingSafeEqual(Buffer.from(want), Buffer.from(m[2]))) throw forbidden('invalid_link', 'ongeldige link');
    let p; try { p = JSON.parse(Buffer.from(m[1], 'base64url').toString()); } catch { throw forbidden('invalid_link'); }
    if (p.exp * 1000 < Date.now()) throw new HttpError(410, 'link_expired', 'link verlopen; vraag een nieuwe aan in je account');
    if (!FILE_RE.test(String(p.f))) throw notFound();
    // ingetrokken release: link werkt meteen niet meer, ook al is hij nog geldig
    const rel = await db.one('SELECT id, status FROM releases WHERE file = $1', [p.f]); if (rel && rel.status !== 'published') throw new HttpError(410, 'revoked', 'deze versie is ingetrokken');
    // geblokkeerd/verwijderd account
    const u = await db.one('SELECT status FROM users WHERE id = $1', [p.u]); if (!u || u.status !== 'active') throw forbidden('account_inactive');
    const j = safeJoin(DL, p.f); if (!j || !present(p.f)) throw notFound();
    const st = await settings(); const rate = Math.max(0, +st.perDownloadKBs || 0) * 1024;
    if (!ctx.req.headers.range || /^bytes=0-/.test(ctx.req.headers.range)) db.q('INSERT INTO downloads (user_id, file, release_id) VALUES ($1,$2,$3)', [p.u, p.f, rel?.id || null]).catch(() => { });
    if (cfg.storage.driver === 'r2' && cfg.storage.r2.bucket) { const { presignS3 } = await import('./content.mjs'); const s = cfg.storage.r2;
      const url = presignS3({ endpoint: s.endpoint || `https://${s.account}.r2.cloudflarestorage.com`, bucket: s.bucket, key: 'downloads/' + p.f, accessKey: s.key, secretKey: s.secret, expires: 300 });
      ctx.res.writeHead(302, { Location: url, 'Cache-Control': 'no-store' }); ctx.res.end(); return; }
    // productie: nginx serveert (sendfile, Range); gelijktijdigheid begrenst nginx met limit_conn op /_protected_downloads/
    if (cfg.accel) { const h = { 'X-Accel-Redirect': '/_protected_downloads/' + encodeURIComponent(p.f), 'Content-Disposition': `attachment; filename="${p.f}"`, 'Cache-Control': 'private, no-store' };
      if (rate) h['X-Accel-Limit-Rate'] = String(rate); ctx.res.writeHead(200, h); ctx.res.end(); return; }
    // zonder nginx (ontwikkeling of kleine installatie): de API streamt zelf, met tellers en bandbreedtelimiet
    const per = active.perUser.get(p.u) || 0;
    if (active.total >= st.maxConcurrent) throw Object.assign(new HttpError(503, 'downloads_busy', 'te veel gelijktijdige downloads, probeer het zo opnieuw'), { retry: 30 });
    if (per >= st.perUserConcurrent) throw Object.assign(new HttpError(429, 'too_many_parallel', 'te veel gelijktijdige downloads voor dit account'), { retry: 10 });
    active.total++; active.perUser.set(p.u, per + 1);
    const done = () => { active.total--; const n = (active.perUser.get(p.u) || 1) - 1; if (n > 0) active.perUser.set(p.u, n); else active.perUser.delete(p.u); };
    ctx.res.once('close', done);
    if (!rate) { if (!streamFile(ctx.req, ctx.res, j.full, { cache: 'private, no-store', download: p.f })) throw notFound(); return; }
    if (!streamFile(ctx.req, ctx.res, j.full, { cache: 'private, no-store', download: p.f, through: throttle(rate) })) throw notFound();
  }, { public: true, noIpLimit: true });

  // ================================================================ Control Center (admin, met 2FA; elke wijziging in audit_log)
  const A = { auth: 'admin' };
  const loadUpload = async (id) => { if (!UUID.test(id)) throw bad('invalid_id'); const u = await db.one('SELECT * FROM uploads WHERE id = $1', [id]); if (!u) throw notFound(); return u; };

  r.get('/api/admin/downloads', async () => {
    const st = await settings();
    const rel = await db.all(`SELECT r.*, (SELECT count(*) FROM downloads d WHERE d.release_id = r.id)::int dl_total,
      (SELECT count(*) FROM downloads d WHERE d.release_id = r.id AND d.at > now() - interval '7 days')::int dl_7d FROM releases r ORDER BY created_at DESC LIMIT 200`);
    const ups = await db.all(`SELECT id, file, size_bytes, received_bytes, status, created_at, updated_at FROM uploads WHERE status = 'open' ORDER BY updated_at DESC LIMIT 50`);
    const perDay = await db.all(`SELECT to_char(date_trunc('day', at), 'YYYY-MM-DD') AS "day", count(*)::int n FROM downloads WHERE at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`);
    let s = null; try { const f = fs.statfsSync(DL); s = { totalGB: +(f.blocks * f.bsize / 1e9).toFixed(1), freeGB: +(f.bavail * f.bsize / 1e9).toFixed(1) }; } catch { }
    let used = 0; try { for (const f of fs.readdirSync(DL)) { try { const x = fs.statSync(path.join(DL, f)); if (x.isFile()) used += x.size; } catch { } } } catch { }
    return { settings: st, releases: rel.map(x => ({ ...pub(x, null), size: Number(x.size_bytes), status: x.status, entitlement: x.entitlement, createdAt: x.created_at, revokedAt: x.revoked_at, revokeReason: x.revoke_reason, present: present(x.file), downloadsTotal: x.dl_total, downloads7d: x.dl_7d })),
      uploads: ups.map(u => ({ ...u, size_bytes: Number(u.size_bytes), received_bytes: Number(u.received_bytes) })), perDay,
      disk: s && { ...s, usedByDownloadsGB: +(used / 1e9).toFixed(2), path: cfg.paths.downloadsHost || DL },
      active: { total: active.total, mode: cfg.accel ? 'nginx' : 'api' }, writable: (() => { try { fs.accessSync(DL, fs.constants.W_OK); return true; } catch { return false; } })() };
  }, A);

  r.put('/api/admin/downloads/settings', async (ctx) => {
    const b = ctx.body, n = (k, lo, hi) => { const v = b[k] === undefined ? undefined : Number(b[k]); if (v !== undefined && (!Number.isInteger(v) || v < lo || v > hi)) throw bad('invalid_number', `${k}: ${lo}–${hi}`); return v; };
    const cur = await settings(); const next = { ...cur };
    for (const [k, lo, hi] of [['perDownloadKBs', 0, 1048576], ['maxConcurrent', 1, 500], ['perUserConcurrent', 1, 10], ['linkMinutes', 2, 60], ['minFreeGB', 1, 1000]]) { const v = n(k, lo, hi); if (v !== undefined) next[k] = v; }
    await db.q(`INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('downloads', $1, now(), $2) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now(), updated_by = $2`, [JSON.stringify(next), ctx.user.user_id]);
    app.invalidateSettings(); await app.audit(ctx, 'downloads.settings', 'settings', 'downloads', next); return { settings: next };
  }, A);

  // hervatbare upload: 1) aanmaken, 2) stukken PUT met Upload-Offset, 3) HEAD/GET voor de huidige positie, 4) afronden → concept-release
  r.post('/api/admin/uploads', async (ctx) => {
    const file = String(ctx.body.file || ''), size = Number(ctx.body.size);
    if (!FILE_RE.test(file) || file.startsWith('.')) throw bad('invalid_file', 'bestandsnaam: letters, cijfers, . _ - (max. 120)');
    if (!Number.isSafeInteger(size) || size <= 0) throw bad('invalid_size');
    if (present(file) || await db.one('SELECT 1 FROM releases WHERE file = $1', [file])) throw new HttpError(409, 'exists', 'er bestaat al een bestand met deze naam');
    const st = await settings(); const free = diskFree(DL);
    if (free != null && free - size < st.minFreeGB * 1e9) throw new HttpError(507, 'insufficient_storage', `te weinig schijfruimte: ${(free / 1e9).toFixed(1)} GB vrij, ${(size / 1e9).toFixed(2)} GB nodig + ${st.minFreeGB} GB reserve`);
    try { fs.mkdirSync(UP, { recursive: true }); } catch (e) { throw new HttpError(500, 'not_writable', 'downloadmap is niet beschrijfbaar: ' + e.code); }
    const u = await db.one('INSERT INTO uploads (file, size_bytes, created_by) VALUES ($1,$2,$3) RETURNING id', [file, size, ctx.user.user_id]);
    fs.writeFileSync(path.join(UP, u.id + '.part'), ''); await app.audit(ctx, 'upload.start', 'upload', u.id, { file, size });
    return { id: u.id, offset: 0, chunkMax: CHUNK_MAX };
  }, A);
  r.get('/api/admin/uploads/:id', async (ctx) => { const u = await loadUpload(ctx.params.id); return { id: u.id, file: u.file, size: Number(u.size_bytes), offset: Number(u.received_bytes), status: u.status, chunkMax: CHUNK_MAX }; }, A);
  r.put('/api/admin/uploads/:id', async (ctx) => {
    const u = await loadUpload(ctx.params.id); if (u.status !== 'open') throw new HttpError(409, 'not_open');
    const off = Number(ctx.req.headers['upload-offset']); if (!Number.isSafeInteger(off)) throw bad('offset_required', 'header Upload-Offset ontbreekt');
    const part = path.join(UP, u.id + '.part'); const have = fs.statSync(part).size;
    // de server is de bron van waarheid: verkeerde positie → 409 met de juiste positie (de client hervat daar)
    if (off !== have) { ctx.req.resume(); throw new HttpError(409, 'offset_mismatch', 'verkeerde positie', { offset: have }); }
    const buf = await readBody(ctx.req, CHUNK_MAX); if (!buf.length) throw bad('empty_chunk');
    if (have + buf.length > Number(u.size_bytes)) throw bad('too_much_data', 'meer data dan aangekondigd');
    fs.appendFileSync(part, buf); const now = have + buf.length;
    await db.q('UPDATE uploads SET received_bytes = $2, updated_at = now() WHERE id = $1', [u.id, now]);
    return { offset: now, size: Number(u.size_bytes) };
  }, { ...A, rawBody: true, noIpLimit: true });
  r.del('/api/admin/uploads/:id', async (ctx) => {
    const u = await loadUpload(ctx.params.id); try { fs.unlinkSync(path.join(UP, u.id + '.part')); } catch { }
    await db.q(`UPDATE uploads SET status = 'aborted', updated_at = now() WHERE id = $1 AND status = 'open'`, [u.id]); await app.audit(ctx, 'upload.abort', 'upload', u.id); return { ok: true };
  }, A);
  r.post('/api/admin/uploads/:id/complete', async (ctx) => {
    const u = await loadUpload(ctx.params.id); if (u.status !== 'open') throw new HttpError(409, 'not_open');
    const b = ctx.body; const version = String(b.version || ''), platform = String(b.platform || ''), channel = b.channel === 'beta' ? 'beta' : 'stable';
    if (!VER_RE.test(version)) throw bad('invalid_version', 'versie zoals 9.5 of 9.5.1'); if (!PLATFORMS.includes(platform)) throw bad('invalid_platform');
    if (!EXT[platform].test(u.file)) throw bad('extension_mismatch', `bestandsnaam past niet bij ${platform}`);
    const part = path.join(UP, u.id + '.part'); const size = fs.statSync(part).size;
    if (size !== Number(u.size_bytes)) throw new HttpError(409, 'incomplete', `upload onvolledig: ${size} van ${u.size_bytes} bytes`, { offset: size });
    const sha = await fileSha(part);
    if (b.sha256 && String(b.sha256).toLowerCase() !== sha) { throw new HttpError(422, 'checksum_mismatch', 'SHA-256 komt niet overeen met wat de browser berekende; upload opnieuw', { sha256: sha }); }
    // eenvoudige echtheidscontrole op het bestandstype (magic bytes), zodat er geen verkeerd bestand als installer gepubliceerd wordt
    const fd = fs.openSync(part, 'r'); const head = Buffer.alloc(8); fs.readSync(fd, head, 0, 8, 0); fs.closeSync(fd);
    const okType = platform === 'windows-x64' ? head.subarray(0, 2).toString() === 'MZ' : platform === 'linux-appimage' ? head.subarray(1, 4).toString() === 'ELF' : platform === 'linux-deb' ? head.subarray(0, 7).toString() === '!<arch>' : head.readUInt32LE(0) === 0x04034b50;
    if (!okType) throw bad('wrong_file_type', 'het bestand is geen geldig ' + platform + '-bestand');
    const notes = {}; for (const l of ['nl', 'en', 'fr', 'de']) if (b.notes?.[l]) notes[l] = String(b.notes[l]).slice(0, 4000);
    const dest = path.join(DL, u.file); if (fs.existsSync(dest)) throw new HttpError(409, 'exists');
    let x; try { x = await db.one(`INSERT INTO releases (version, platform, channel, file, size_bytes, sha256, entitlement, code_signed, notes, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [version, platform, channel, u.file, size, sha, b.entitlement && /^[a-z:*_-]{2,40}$/.test(b.entitlement) ? b.entitlement : 'downloads:desktop', b.codeSigned === true, JSON.stringify(notes), ctx.user.user_id]); }
    catch (e) { if (e.code === '23505') throw new HttpError(409, 'duplicate_version', 'deze versie bestaat al voor dit platform en kanaal'); throw e; }
    fs.renameSync(part, dest); fs.chmodSync(dest, 0o644);
    await db.q(`UPDATE uploads SET status = 'complete', updated_at = now() WHERE id = $1`, [u.id]);
    await app.audit(ctx, 'release.create', 'release', x.id, { version, platform, channel, size, sha256: sha }); return { release: pub(x, null), status: x.status };
  }, A);

  r.post('/api/admin/releases/:id/publish', async (ctx) => {
    const id = Number(ctx.params.id); const x = await db.one('SELECT * FROM releases WHERE id = $1', [id]); if (!x) throw notFound();
    if (!present(x.file)) throw new HttpError(409, 'file_missing', 'bestand ontbreekt op de server');
    if (x.status === 'published') return { ok: true };
    await db.q(`UPDATE releases SET status = 'published', published_at = now(), revoked_at = NULL, revoke_reason = NULL WHERE id = $1`, [id]);
    await app.audit(ctx, 'release.publish', 'release', id, { version: x.version, platform: x.platform }); return { ok: true };
  }, A);
  r.post('/api/admin/releases/:id/revoke', async (ctx) => {
    const id = Number(ctx.params.id); const x = await db.one('SELECT * FROM releases WHERE id = $1', [id]); if (!x) throw notFound();
    const reason = String(ctx.body.reason || '').slice(0, 300); if (!reason) throw bad('reason_required', 'geef een reden op');
    await db.q(`UPDATE releases SET status = 'revoked', revoked_at = now(), revoke_reason = $2 WHERE id = $1`, [id, reason]);
    await app.audit(ctx, 'release.revoke', 'release', id, { reason }); return { ok: true };
  }, A);
  r.patch('/api/admin/releases/:id', async (ctx) => {
    const id = Number(ctx.params.id); const x = await db.one('SELECT * FROM releases WHERE id = $1', [id]); if (!x) throw notFound();
    const notes = { ...x.notes }; if (ctx.body.notes) for (const l of ['nl', 'en', 'fr', 'de']) if (typeof ctx.body.notes[l] === 'string') notes[l] = ctx.body.notes[l].slice(0, 4000);
    await db.q('UPDATE releases SET notes = $2, code_signed = $3 WHERE id = $1', [id, JSON.stringify(notes), ctx.body.codeSigned === undefined ? x.code_signed : ctx.body.codeSigned === true]);
    await app.audit(ctx, 'release.edit', 'release', id); return { ok: true };
  }, A);
  // verwijderen: alleen concept of ingetrokken, en alleen door de eigenaar (bestand weg = niet terug te halen)
  r.del('/api/admin/releases/:id', async (ctx) => {
    const id = Number(ctx.params.id); const x = await db.one('SELECT * FROM releases WHERE id = $1', [id]); if (!x) throw notFound();
    if (x.status === 'published') throw new HttpError(409, 'revoke_first', 'trek de release eerst in');
    if (ctx.body.confirm !== x.file) throw bad('confirm_required', 'typ de bestandsnaam ter bevestiging');
    try { fs.unlinkSync(path.join(DL, x.file)); } catch { }
    await db.q('DELETE FROM releases WHERE id = $1', [id]); await app.audit(ctx, 'release.delete', 'release', id, { file: x.file }); return { ok: true };
  }, { auth: 'owner' });

  // verlaten uploads (> 7 dagen zonder activiteit) opruimen
  const sweep = async () => { try { for (const u of await db.all(`SELECT id FROM uploads WHERE status = 'open' AND updated_at < now() - interval '7 days'`)) {
    try { fs.unlinkSync(path.join(UP, u.id + '.part')); } catch { } await db.q(`UPDATE uploads SET status = 'aborted' WHERE id = $1`, [u.id]); } } catch { } };
  setInterval(sweep, 6 * 3600e3).unref();
}

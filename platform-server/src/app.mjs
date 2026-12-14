// Verzoekverwerking: context per verzoek, sessie, rollen (RBAC), verplichte 2FA voor beheerders, CSRF, rate limiting,
// tegendruk, onderhoudsmodus, foutafhandeling en metingen. Elke beheeractie wordt in audit_log gelogd.
import { Router, HttpError, send, parseCookies, readJson, clientIp, ipPrefix, Metrics, RateLimiter } from './http.mjs';
import { loadSession, checkCsrf } from './auth.mjs';

export const ROLE_RANK = { player: 0, support: 1, admin: 2, owner: 3 };

export function createApp(deps) {
  const { cfg, db } = deps; const router = new Router(); const metrics = new Metrics(); const limiter = new RateLimiter();
  const app = { router, metrics, limiter, deps, settingsCache: { at: 0, v: {} } };
  deps.metrics = metrics; deps.limiter = limiter;

  app.settings = async () => { if (Date.now() - app.settingsCache.at < 5000) return app.settingsCache.v; const rows = await db.all('SELECT key, value FROM settings'); const v = Object.fromEntries(rows.map(r => [r.key, r.value])); app.settingsCache = { at: Date.now(), v }; return v; };
  app.invalidateSettings = () => { app.settingsCache.at = 0; };

  app.audit = (ctx, action, targetType, targetId, data = {}) => db.q('INSERT INTO audit_log (actor_id, action, target_type, target_id, data, ip_prefix) VALUES ($1,$2,$3,$4,$5,$6)',
    [ctx.user?.user_id || null, action, targetType, targetId == null ? null : String(targetId), JSON.stringify(data), ctx.ipPrefix]).catch(e => metrics.error(e, 'audit'));

  app.handle = async (req, res) => {
    const t0 = process.hrtime.bigint(); const url = new URL(req.url, 'http://x'); const ip = clientIp(req, cfg.trustProxy);
    const ctx = { req, res, url, ip, ipPrefix: ipPrefix(ip), cookies: parseCookies(req.headers.cookie), user: null, headers: {} };
    res.on('finish', () => { metrics.inflight--; metrics.record(Number(process.hrtime.bigint() - t0) / 1e6, res.statusCode, +res.getHeader('content-length') || 0); });
    metrics.inflight++;
    try {
      // tegendruk: bij overbelasting snel weigeren in plaats van alles traag te maken
      if (metrics.inflight > cfg.limits.maxConcurrent) { metrics.rejected++; throw new HttpError(503, 'busy', 'server druk, probeer het zo opnieuw'); }
      const m = router.match(req.method, url.pathname);
      // statische gamebestanden en de authz-subrequests van nginx vallen buiten de API-limiet per IP (een route = honderden bestanden)
      if (!(m?.route?.opts.noIpLimit || (!m && deps.fallback))) { const wait = limiter.take('ip:' + ip, cfg.limits.rps, cfg.limits.burst); if (wait) throw Object.assign(new HttpError(429, 'rate_limited', 'te veel verzoeken'), { retry: wait }); }
      if (!m) { if (deps.fallback) return await deps.fallback(ctx); throw new HttpError(404, 'not_found', 'onbekend endpoint'); }
      if (m.allow) throw Object.assign(new HttpError(405, 'method_not_allowed'), { allow: m.allow });
      const o = m.route.opts; ctx.params = m.params;
      if (o.rate) { const k = o.rate.key === 'global' ? 'r:' + o.rate.name : `r:${o.rate.name}:${ip}`; const sc = cfg.limits.routeScale || 1; const w = limiter.take(k, o.rate.rps * sc, o.rate.burst * sc); if (w) throw Object.assign(new HttpError(429, 'rate_limited', 'te veel pogingen, wacht even'), { retry: w }); }
      ctx.session = await loadSession(db, req, ctx.cookies); ctx.user = ctx.session;
      // onderhoudsmodus: alleen beheerders en publieke statusinformatie
      if (!o.public && !o.duringMaintenance) { const st = await app.settings(); if (st.maintenance?.enabled && !(ctx.user && ROLE_RANK[ctx.user.role] >= ROLE_RANK.admin)) throw new HttpError(503, 'maintenance', st.maintenance.message || 'onderhoud'); }
      if (o.auth) {
        if (!ctx.user) throw new HttpError(401, 'unauthorized', 'niet ingelogd');
        if (ctx.user.pending_mfa && !o.allowPendingMfa) throw new HttpError(401, 'mfa_required', 'tweede stap vereist');
        const need = o.auth === true ? 'player' : o.auth;
        if (ROLE_RANK[ctx.user.role] < ROLE_RANK[need]) throw new HttpError(403, 'forbidden', 'onvoldoende rechten');
        // beheerders moeten 2FA hebben ingeschakeld én in deze sessie gebruikt hebben
        if (ROLE_RANK[need] >= ROLE_RANK.support) { if (!ctx.user.totp_enabled_at) throw new HttpError(403, 'mfa_setup_required', 'beheer vereist tweestapsverificatie'); if (!ctx.user.mfa_ok) throw new HttpError(401, 'mfa_required', 'tweede stap vereist'); }
        if (o.verified && !ctx.user.email_verified_at) throw new HttpError(403, 'email_unverified', 'bevestig eerst je e-mailadres');
      }
      checkCsrf(req, ctx.session);
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !o.rawBody) ctx.body = await readJson(req, (o.bodyKB || cfg.limits.bodyKB) * 1024);
      const out = await m.route.handler(ctx, app);
      if (out === undefined || res.headersSent) return; // handler heeft zelf geantwoord (bestand, redirect)
      const env = out && typeof out === 'object' && !Buffer.isBuffer(out) && 'body' in out && (typeof out.status === 'number' || out.headers); // {status, body, headers}-envelop
      send(req, res, env ? out.status || 200 : 200, env ? out.body : out, { ...ctx.headers, ...(env ? out.headers || {} : {}) });
    } catch (e) {
      if (!(e instanceof HttpError)) { metrics.error(e, url.pathname); console.error('[api]', req.method, url.pathname, e); e = new HttpError(500, 'server_error', 'interne fout'); }
      const h = { ...ctx.headers }; if (e.retry) h['Retry-After'] = String(e.retry); if (e.allow) h.Allow = e.allow.join(', ');
      if (!res.headersSent) send(req, res, e.status, { error: e.code, message: e.message, ...(e.extra || {}) }, h); else res.destroy();
    }
  };
  return app;
}

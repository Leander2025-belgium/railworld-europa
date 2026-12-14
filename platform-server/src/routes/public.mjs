// Publieke informatie voor website en game: status, aankondigingen, nieuws, versies en support (tickets van de speler zelf).
import { bad, notFound, HttpError } from '../http.mjs';

export function registerPublicRoutes(app, { hub } = {}) {
  const { router: r, deps: { cfg, db } } = app;
  const started = Date.now();
  // gezondheid voor Docker/monitoring: 200 alleen als de database antwoordt
  r.get('/api/health', async () => { let dbMs = null; try { dbMs = await db.ping(); } catch { throw new HttpError(503, 'db_down', 'database onbereikbaar'); } return { ok: true, version: cfg.version, dbMs, uptimeS: Math.round((Date.now() - started) / 1000) }; },
    { public: true, duringMaintenance: true, noIpLimit: true });
  // publieke statuspagina: geen interne details, wel de beschikbaarheid per onderdeel en de laatste 24 u
  r.get('/api/status', async () => {
    let dbOk = true; try { await db.ping(); } catch { dbOk = false; }
    const st = await app.settings(); const m = app.metrics.summary();
    const hist = dbOk ? await db.all(`SELECT date_trunc('hour', at) h, bool_and(api_ok) ok, round(avg(p50_ms)::numeric, 1)::float p50 FROM status_samples WHERE at > now() - interval '24 hours' GROUP BY 1 ORDER BY 1`) : [];
    let live = null; if (hub) { try { const h = await hub.route('/api/v1/health', new URL('http://x/api/v1/health')); live = { ok: !!h.body?.ok, live: h.body?.live }; } catch { live = { ok: false }; } }
    return { version: cfg.version, components: { website: true, api: true, database: dbOk, accounts: dbOk, licensing: dbOk, cloudSave: dbOk, liveData: live?.ok ?? null },
      maintenance: st.maintenance || { enabled: false }, latencyMs: m.latencyMs, uptimeS: m.uptimeS, history24h: hist, at: new Date().toISOString() };
  }, { public: true, duringMaintenance: true });
  r.get('/api/announcements', async () => ({ announcements: await db.all(`SELECT id, message, level, starts_at, ends_at FROM announcements WHERE starts_at <= now() AND (ends_at IS NULL OR ends_at > now()) ORDER BY id DESC LIMIT 5`) }), { public: true, duringMaintenance: true });
  r.get('/api/news', async (ctx) => { const lang = ['nl', 'en', 'fr', 'de'].includes(ctx.url.searchParams.get('lang')) ? ctx.url.searchParams.get('lang') : 'nl';
    return { news: await db.all(`SELECT DISTINCT ON (slug) slug, lang, title, body, published_at FROM news WHERE published_at IS NOT NULL AND published_at <= now() ORDER BY slug, (lang = $1) DESC, (lang = 'en') DESC, published_at DESC`, [lang]).then(a => a.sort((x, y) => new Date(y.published_at) - new Date(x.published_at)).slice(0, 30)) }; }, { public: true });
  r.get('/api/versions', async () => ({ current: cfg.version, versions: await db.all(`SELECT version, channel, notes, published_at FROM game_versions WHERE published_at IS NOT NULL ORDER BY id DESC LIMIT 30`) }), { public: true });
  r.get('/api/config', async () => { const st = await app.settings(); return { version: cfg.version, registration: st.registration?.open !== false, shop: st.shop?.enabled === true, maintenance: !!st.maintenance?.enabled, devMode: cfg.devMode, offlineLicenseDays: cfg.offlineLicenseDays }; }, { public: true, duringMaintenance: true });

  // support: eigen tickets
  const KINDS = ['support', 'bug', 'feedback', 'report'];
  r.post('/api/support/tickets', async (ctx) => {
    const { kind, subject, body, meta } = ctx.body; if (!KINDS.includes(kind)) throw bad('invalid_kind');
    if (typeof subject !== 'string' || !subject.trim() || subject.length > 200) throw bad('invalid_subject'); if (typeof body !== 'string' || !body.trim() || body.length > 10000) throw bad('invalid_body');
    const m = {}; if (meta && typeof meta === 'object') for (const k of ['gameVersion', 'renderer', 'platform', 'route', 'train', 'fps', 'userAgent']) if (meta[k] != null) m[k] = String(meta[k]).slice(0, 200);
    const t = await db.tx(async t => { const x = await t.one('INSERT INTO tickets (user_id, kind, subject, meta) VALUES ($1,$2,$3,$4) RETURNING id', [ctx.user.user_id, kind, subject.trim(), m]);
      await t.q('INSERT INTO ticket_messages (ticket_id, author_id, body) VALUES ($1,$2,$3)', [x.id, ctx.user.user_id, body.trim()]); return x; });
    return { status: 201, body: { ok: true, id: t.id } };
  }, { auth: true, verified: true, rate: { name: 'ticket', rps: 0.01, burst: 5 } });
  r.get('/api/support/tickets', async (ctx) => ({ tickets: await db.all('SELECT id, kind, subject, status, created_at, updated_at FROM tickets WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 100', [ctx.user.user_id]) }), { auth: true });
  r.get('/api/support/tickets/:id', async (ctx) => { const id = Number(ctx.params.id); if (!Number.isInteger(id)) throw notFound();
    const t = await db.one('SELECT id, kind, subject, status, created_at, updated_at FROM tickets WHERE id = $1 AND user_id = $2', [id, ctx.user.user_id]); if (!t) throw notFound();
    return { ticket: t, messages: await db.all('SELECT staff, body, created_at FROM ticket_messages WHERE ticket_id = $1 ORDER BY id', [id]) }; }, { auth: true });
  r.post('/api/support/tickets/:id/reply', async (ctx) => { const id = Number(ctx.params.id); const body = String(ctx.body.body || '').trim(); if (!body || body.length > 10000) throw bad('invalid_body');
    const t = await db.one(`UPDATE tickets SET status = 'open', updated_at = now() WHERE id = $1 AND user_id = $2 AND status <> 'closed' RETURNING id`, [id, ctx.user.user_id]); if (!t) throw notFound();
    await db.q('INSERT INTO ticket_messages (ticket_id, author_id, body) VALUES ($1,$2,$3)', [id, ctx.user.user_id, body]); return { ok: true }; }, { auth: true, rate: { name: 'ticket', rps: 0.05, burst: 10 } });
}

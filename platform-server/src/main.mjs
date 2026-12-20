// RailWorld Europe 9.4 – platformserver (accounts, licenties, cloud saves, asset streaming, downloads, beheer, live API hub).
// Rendert niets: de game draait volledig in de browser/desktopclient. Start: node src/main.mjs
import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs'; import { createDb } from './db.mjs'; import { migrate } from './migrate.mjs';
import { createMailer } from './mail.mjs'; import { createApp } from './app.mjs'; import { send } from './http.mjs';
import { registerAccountRoutes } from './routes/accounts.mjs';
import { createLicenseService, registerLicenseRoutes } from './routes/licenses.mjs';
import { registerContentRoutes } from './routes/content.mjs';
import { registerDownloadRoutes } from './routes/downloads.mjs';
import { registerSaveRoutes } from './routes/saves.mjs';
import { registerAdminRoutes } from './routes/admin.mjs';
import { registerPaymentRoutes } from './routes/payments.mjs';
import { registerPublicRoutes } from './routes/public.mjs';
import { registerStoreRoutes } from './routes/store.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function startServer({ cfg = loadConfig(), log = console.log, listen = true, fetchImpl } = {}) {
  if (cfg._ephemeral) log('[config] LET OP: geen APP_SECRET gezet – tijdelijk geheim (alleen ontwikkeling; sessies vervallen bij herstart)');
  if (cfg.devMode) log('[config] LOKALE ONTWIKKELMODUS: alle inhoud vrij voor verzoeken vanaf 127.0.0.1 (nooit in productie mogelijk)');
  const db = createDb(cfg);
  for (let i = 0; ; i++) { try { await db.ping(); break; } catch (e) { if (i >= 30) throw e; log(`[db] wacht op database… (${e.code || e.message})`); await new Promise(r => setTimeout(r, 2000)); } }
  await migrate(db, log);
  const mailer = createMailer(cfg, { db }); // 9.7 Mail 2.0: wachtrij met herpogingen
  const app = createApp({ cfg, db, mailer });
  app.licenses = createLicenseService(app);
  // live API hub (9.1–9.3) onder /api/v1 – een externe storing mag de game nooit blokkeren (cache + time-outs in de hub)
  let hub = null;
  if (cfg.hub.enabled) {
    if (cfg.hub.wheaterflowUrl) process.env.RW_WHEATERFLOW_URL ||= cfg.hub.wheaterflowUrl; if (cfg.hub.ovflowUrl) process.env.RW_OVFLOW_URL ||= cfg.hub.ovflowUrl;
    try { const m = await import(path.join(HERE, '..', '..', 'server', 'hub', 'hub.mjs')); hub = m.createHub({ dataDir: process.env.RW_DATA_DIR || path.resolve(cfg.paths.logs, '..', 'hub-cache') }); }
    catch (e) { log('[hub] niet geladen: ' + e.message); }
  }
  registerPublicRoutes(app, { hub });
  registerAccountRoutes(app);
  registerLicenseRoutes(app);
  registerContentRoutes(app);
  registerDownloadRoutes(app);
  registerSaveRoutes(app);
  registerAdminRoutes(app);
  registerPaymentRoutes(app, { fetchImpl });
  // 9.4.1 winkel (bankoverschrijving). Het bronnenregister bepaalt welke live bronnen bij echte verkoop uit moeten.
  let SOURCES = {}; try { SOURCES = (await import(path.join(HERE, '..', '..', 'server', 'hub', 'sources.mjs'))).SOURCES; } catch (e) { log('[store] bronnenregister niet geladen: ' + e.message); }
  registerStoreRoutes(app, { sources: SOURCES });
  if (hub) {
    const hubRoute = async (ctx) => { hub.blocked = await app.store.blockedSources(); const r = await hub.handle(ctx.url.pathname, ctx.url); return { status: r.code, body: r.body, headers: { 'Cache-Control': 'no-store' } }; };
    app.router.get('/api/v1/:rest*', hubRoute, { public: true, rate: { name: 'hub', rps: 10, burst: 40 } });
  }

  // onderhoudstaken: bewaartermijnen (gegevensminimalisatie), verlopen sessies/tokens, definitief wissen, statusmetingen
  const housekeeping = async () => {
    const R = cfg.retention;
    try {
      await db.q(`DELETE FROM sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days'`);
      await db.q(`DELETE FROM email_tokens WHERE expires_at < now() - interval '1 day'`);
      await db.q(`DELETE FROM login_events WHERE at < now() - ($1 || ' days')::interval`, [String(R.loginEventsDays)]);
      await db.q(`DELETE FROM audit_log WHERE at < now() - ($1 || ' days')::interval`, [String(R.auditDays)]);
      await db.q(`DELETE FROM users WHERE status = 'deleted' AND deletion_requested_at < now() - ($1 || ' days')::interval`, [String(R.deletedAccountDays)]);
      await db.q(`DELETE FROM status_samples WHERE at < now() - interval '30 days'`);
      await db.q(`DELETE FROM webhook_events WHERE received_at < now() - interval '90 days'`);
      await db.q(`DELETE FROM mail_outbox WHERE created_at < now() - interval '30 days' AND status <> 'retry'`);
    } catch (e) { app.metrics.error(e, 'housekeeping'); }
  };
  let last = { n: 0, err: 0 };
  const sample = async () => { const m = app.metrics; let dbMs = null; try { dbMs = await db.ping(); } catch { }
    const s = m.summary(); await db.q('INSERT INTO status_samples (api_ok, db_ms, p50_ms, p99_ms, errors, requests) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING', [dbMs != null, dbMs, s.latencyMs.p50, s.latencyMs.p99, m.err - last.err, m.n - last.n]).catch(() => { }); last = { n: m.n, err: m.err }; };
  const mailQueue = async () => { try { await mailer.processQueue(); } catch (e) { app.metrics.error(e, 'mailqueue'); } };
  const timers = [setInterval(housekeeping, 3600e3), setInterval(sample, 300e3), setInterval(mailQueue, 60e3)]; timers.forEach(t => t.unref()); setTimeout(housekeeping, 5000).unref();

  const server = http.createServer({ requestTimeout: 120000, headersTimeout: 20000, keepAliveTimeout: 65000 }, (req, res) => app.handle(req, res).catch(e => { console.error(e); if (!res.headersSent) send(req, res, 500, { error: 'server_error' }); }));
  server.maxHeadersCount = 100;
  if (listen) await new Promise((ok, no) => { server.once('error', no); server.listen(cfg.port, cfg.host, ok); });
  if (listen) log(`[api] RailWorld platform ${cfg.version} luistert op ${cfg.host}:${server.address().port} (${cfg.production ? 'productie' : 'ontwikkeling'}${cfg.serveStatic ? ', serveert website+game' : ''})`);
  const close = async () => { timers.forEach(clearInterval); await new Promise(r => server.close(r)); server.closeAllConnections?.(); await db.end(); };
  return { app, server, db, cfg, close, hub, mailer };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().then(({ close }) => {
    let stopping = false; const stop = (sig) => { if (stopping) return; stopping = true; console.log(`[api] ${sig}: netjes afsluiten…`); const t = setTimeout(() => process.exit(1), 15000); t.unref(); close().then(() => process.exit(0)); };
    process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'));
  }).catch(e => { console.error('[api] start mislukt:', e.message); process.exit(1); });
}

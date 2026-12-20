// 9.7 Control Center 4.0 – storingsmeldingen.
// Controleert alleen wat de API zelf veilig kan zien: schijfruimte (statfs), statusbestanden van de hostscripts (backup.json),
// HTTP-gezondheidscontroles uit de configuratie (HEALTH_URLS, MP_STATUS_URL) en de e-mailwachtrij. Geen Docker-socket, geen shell.
// Elke storing is één rij in admin_alerts; nieuw (of opnieuw) open → één e-mail aan beheerders/eigenaar; verdwenen oorzaak → automatisch afgesloten.
import fs from 'node:fs'; import path from 'node:path';
import { systemStats } from './routes/admin.mjs';

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v != null ? n : d; };
export const cleanUrl = (u) => String(u).replace(/\/\/[^@/]*@/, '//').replace(/[?#].*$/, '');
export function thresholds(env = process.env) {
  return { diskPct: num(env.ALERT_DISK_PCT, 90), diskFreeGB: num(env.ALERT_DISK_FREE_GB, 5), backupMaxH: num(env.ALERT_BACKUP_MAX_HOURS, 30), mailFailed24h: num(env.ALERT_MAIL_FAILED, 1) };
}

// zuivere functie (getest): status → lijst actieve storingen
export function evaluate({ disks = [], backup = null, health = [], mailFailed24h = 0, now = Date.now(), th = thresholds() }) {
  const out = [];
  const seen = new Set(); // paden op hetzelfde bestandssysteem (zelfde grootte en vrije ruimte) maar één keer melden
  for (const d of disks) {
    if (!d) continue; const fs0 = d.totalGB + '/' + d.freeGB; if (seen.has(fs0)) continue; seen.add(fs0); const crit = d.usedPct >= Math.max(th.diskPct, 95) || d.freeGB < Math.min(th.diskFreeGB, 2);
    if (d.usedPct >= th.diskPct || d.freeGB < th.diskFreeGB) out.push({ key: 'disk:' + d.path, level: crit ? 'error' : 'warn', message: `Weinig schijfruimte op ${d.path}: ${d.freeGB} GB vrij (${d.usedPct} % gebruikt)`, data: d });
  }
  if (backup) {
    if (backup.ok === false) out.push({ key: 'backup:failed', level: 'error', message: `Automatische back-up mislukt: ${String(backup.message || 'onbekende fout').slice(0, 200)}`, data: { at: backup.at, file: backup.file } });
    const at = Date.parse(backup.at); if (Number.isFinite(at) && (now - at) / 3600000 > th.backupMaxH) out.push({ key: 'backup:stale', level: 'warn', message: `Laatste back-up is ouder dan ${th.backupMaxH} uur (${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC)`, data: { at: backup.at } });
  }
  for (const h of health) if (!h.ok) out.push({ key: 'health:' + cleanUrl(h.url).slice(0, 180), level: 'error', message: `Gezondheidscontrole faalt: ${cleanUrl(h.url)} (${h.error || 'HTTP ' + h.status})`, data: { status: h.status ?? null, error: h.error ?? null, ms: h.ms } });
  if (mailFailed24h >= th.mailFailed24h && mailFailed24h > 0) out.push({ key: 'mail:failed', level: 'warn', message: `${mailFailed24h} e-mail(s) definitief mislukt in de laatste 24 uur`, data: { n: mailFailed24h } });
  return out;
}

export async function probe(url, ms = 3000) { const t0 = Date.now(); try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); let body = null; try { body = await r.json(); } catch { } return { url: cleanUrl(url), ok: r.ok, status: r.status, ms: Date.now() - t0, body }; } catch (e) { return { url: cleanUrl(url), ok: false, error: e.name, ms: Date.now() - t0 }; } }
export const healthUrls = (env = process.env) => [...(env.HEALTH_URLS || '').split(','), env.MP_STATUS_URL || ''].map(s => s.trim()).filter(u => /^https?:\/\//.test(u));

export function createMonitor({ cfg, db, mailer, log = () => { } }) {
  const statusDir = path.join(path.resolve(cfg.paths.logs), 'status');
  const readBackup = () => { try { return JSON.parse(fs.readFileSync(path.join(statusDir, 'backup.json'), 'utf8')); } catch { return null; } };
  async function gather() {
    const sys = systemStats(cfg); const health = await Promise.all(healthUrls().map(u => probe(u)));
    let mailFailed24h = 0; try { mailFailed24h = (await db.one(`SELECT count(*)::int n FROM mail_outbox WHERE status = 'failed' AND created_at > now() - interval '1 day'`)).n; } catch { }
    return { disks: sys.disks, backup: readBackup(), health, mailFailed24h };
  }
  async function check({ notify = true, input } = {}) {
    const active = evaluate(input || await gather()); const keys = active.map(a => a.key); const opened = [];
    for (const a of active) {
      // nieuw of na herstel opnieuw open → first_at/notified/ack opnieuw; anders alleen bijwerken
      const r = await db.one(`INSERT INTO admin_alerts (key, level, message, data) VALUES ($1,$2,$3,$4)
        ON CONFLICT (key) DO UPDATE SET level = EXCLUDED.level, message = EXCLUDED.message, data = EXCLUDED.data, last_at = now(),
          first_at = CASE WHEN admin_alerts.resolved_at IS NOT NULL THEN now() ELSE admin_alerts.first_at END,
          notified_at = CASE WHEN admin_alerts.resolved_at IS NOT NULL THEN NULL ELSE admin_alerts.notified_at END,
          acked_at = CASE WHEN admin_alerts.resolved_at IS NOT NULL THEN NULL ELSE admin_alerts.acked_at END,
          acked_by = CASE WHEN admin_alerts.resolved_at IS NOT NULL THEN NULL ELSE admin_alerts.acked_by END,
          resolved_at = NULL
        RETURNING key, level, message, notified_at`, [a.key, a.level, a.message.slice(0, 500), JSON.stringify(a.data ?? null)]);
      if (!r.notified_at) opened.push(r);
    }
    const resolved = (await db.q(`UPDATE admin_alerts SET resolved_at = now() WHERE resolved_at IS NULL AND NOT (key = ANY($1::text[]))`, [keys])).rowCount || 0;
    let mailed = 0;
    if (notify && opened.length) {
      // claimen: alleen rijen die nog niet gemeld zijn (twee gelijktijdige controles mailen niet dubbel)
      const claimed = await db.all(`UPDATE admin_alerts SET notified_at = now() WHERE key = ANY($1::text[]) AND notified_at IS NULL RETURNING key, level, message`, [opened.map(o => o.key)]);
      if (claimed.length) {
        const admins = await db.all(`SELECT email, username, locale FROM users WHERE role IN ('admin','owner') AND status = 'active' AND email_verified_at IS NOT NULL`);
        const list = claimed.map(c => `- [${c.level === 'error' ? 'FOUT' : 'LET OP'}] ${c.message}`).join('\n');
        for (const u of admins) { try { const res = await mailer.send('admin_alert', u.email, u.locale || 'nl', { name: u.username, count: claimed.length, list }); if (res?.ok !== false) mailed++; } catch (e) { log('monitor: mail mislukt ' + e.message); } }
      }
    }
    return { active: active.length, opened: opened.length, resolved, mailed };
  }
  const list = async () => ({ open: await db.all(`SELECT a.key, a.level, a.message, a.data, a.first_at, a.last_at, a.notified_at, a.acked_at, u.username acked_by FROM admin_alerts a LEFT JOIN users u ON u.id = a.acked_by WHERE a.resolved_at IS NULL ORDER BY a.level DESC, a.first_at`),
    recent: await db.all(`SELECT key, level, message, first_at, resolved_at FROM admin_alerts WHERE resolved_at IS NOT NULL ORDER BY resolved_at DESC LIMIT 20`), thresholds: thresholds(), urls: healthUrls().map(cleanUrl) });
  return { check, list, gather };
}

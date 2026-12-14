// Cloud Save 1.0: meerdere slots per account, versies, herstelpunten, conflictdetectie (optimistische vergrendeling met
// baseVersion), handmatige synchronisatie en offline saves die bij herverbinding geüpload worden. Elke query filtert op
// user_id uit de sessie: een account kan nooit de saves van een ander account lezen of schrijven.
import { HttpError, bad, notFound, sha256 } from '../http.mjs';

const SLOT = /^[A-Za-z0-9_-]{1,32}$/;
// samenvatting voor lijsten (de client bepaalt de inhoud; de server bewaart alleen deze velden, begrensd)
function cleanSummary(s) {
  if (!s || typeof s !== 'object') return {}; const out = {};
  for (const k of ['route', 'routeName', 'train', 'trainName', 'station', 'mode', 'world', 'money', 'km', 'playtimeS', 'pos', 'platform', 'gameVersion']) {
    const v = s[k]; if (v == null) continue; if (typeof v === 'number' && Number.isFinite(v)) out[k] = v; else if (typeof v === 'string') out[k] = v.slice(0, 120);
    else if (k === 'pos' && Array.isArray(v)) out[k] = v.slice(0, 3).map(Number).filter(Number.isFinite); }
  return out;
}

export function registerSaveRoutes(app) {
  const { router: r, deps: { cfg, db } } = app; const L = app.licenses;
  const keep = cfg.retention.saveVersions;
  const slotOk = (s) => { if (!SLOT.test(s)) throw bad('invalid_slot', 'ongeldige slotnaam'); return s; };

  r.get('/api/saves', async (ctx) => {
    const e = await L.entitlements(ctx.user.user_id, ctx);
    const saves = await db.all(`SELECT s.slot, s.name, s.version, s.size, s.sha256, s.summary, s.updated_at, s.client_time, d.name AS device, d.platform
      FROM saves s LEFT JOIN devices d ON d.id = s.device_id WHERE s.user_id = $1 ORDER BY s.updated_at DESC`, [ctx.user.user_id]);
    return { saves, slots: e.valid ? e.saveSlots : 1, maxKB: cfg.limits.saveKB };
  }, { auth: true });

  r.get('/api/saves/:slot', async (ctx) => {
    const s = await db.one(`SELECT slot, name, version, sha256, summary, updated_at, client_time, convert_from(data, 'UTF8') AS data FROM saves WHERE user_id = $1 AND slot = $2`, [ctx.user.user_id, slotOk(ctx.params.slot)]);
    if (!s) throw notFound('no_save', 'geen save in dit slot'); return { ...s, data: JSON.parse(s.data) };
  }, { auth: true });

  // opslaan. baseVersion = de versie waarop de client verder speelde. Wijkt die af van de serverversie (ander apparaat heeft
  // intussen opgeslagen), dan 409 met de servergegevens, tenzij force=true (bewust overschrijven; de oude versie blijft als
  // 'conflict' bewaard zodat niets verloren gaat).
  r.put('/api/saves/:slot', async (ctx) => {
    const slot = slotOk(ctx.params.slot); const b = ctx.body;
    if (b.data === undefined || b.data === null || typeof b.data !== 'object') throw bad('invalid_data', 'data moet een object zijn');
    const json = JSON.stringify(b.data); const size = Buffer.byteLength(json); if (size > cfg.limits.saveKB * 1024) throw new HttpError(413, 'save_too_large', 'save te groot');
    const kind = ['auto', 'manual', 'exit'].includes(b.kind) ? b.kind : 'auto'; const name = typeof b.name === 'string' ? b.name.slice(0, 60) : '';
    const summary = cleanSummary(b.summary); const hash = sha256(json); const clientTime = b.clientTime && !isNaN(Date.parse(b.clientTime)) ? new Date(b.clientTime) : null;
    const base = Number.isInteger(b.baseVersion) ? b.baseVersion : null;
    // slotlimiet vóór de transactie bepalen: L.entitlements gebruikt de pool; binnen een open transactie zou dat een tweede
    // verbinding vragen en bij een volle pool vastlopen (gevonden in de belastingstest bij 100 gelijktijdige gebruikers).
    let max = null;
    if (!(await db.one('SELECT 1 FROM saves WHERE user_id = $1 AND slot = $2', [ctx.user.user_id, slot]))) { const e = await L.entitlements(ctx.user.user_id, ctx); max = e.valid ? e.saveSlots : 1; }
    return db.tx(async t => {
      const cur = await t.one('SELECT id, version, sha256, summary, updated_at FROM saves WHERE user_id = $1 AND slot = $2 FOR UPDATE', [ctx.user.user_id, slot]);
      if (!cur) {
        if (max === null) throw new HttpError(409, 'save_conflict_retry', 'save is intussen verwijderd, probeer opnieuw');
        const n = (await t.one('SELECT count(*)::int n FROM saves WHERE user_id = $1', [ctx.user.user_id])).n; if (n >= max) throw new HttpError(403, 'slot_limit', `maximaal ${max} save-slot(s) met je licentie`, { max });
        const s = await t.one(`INSERT INTO saves (user_id, slot, name, data, size, sha256, summary, device_id, client_time) VALUES ($1,$2,$3, convert_to($4, 'UTF8'), $5,$6,$7,$8,$9) RETURNING version, updated_at`,
          [ctx.user.user_id, slot, name, json, size, hash, summary, ctx.user.device_id, clientTime]);
        return { ok: true, version: s.version, sha256: hash, updatedAt: s.updated_at, created: true };
      }
      if (cur.sha256 === hash) return { ok: true, version: cur.version, sha256: hash, updatedAt: cur.updated_at, unchanged: true };
      if (base !== null && base !== cur.version && !b.force) throw new HttpError(409, 'save_conflict', 'deze save is intussen op een ander apparaat gewijzigd', { server: { version: cur.version, summary: cur.summary, updatedAt: cur.updated_at } });
      // vorige stand als versie bewaren (bij geforceerd overschrijven als 'conflict')
      await t.q(`INSERT INTO save_versions (save_id, version, data, size, sha256, summary, kind, device_id) SELECT id, version, data, size, sha256, summary, $2, device_id FROM saves WHERE id = $1 ON CONFLICT DO NOTHING`,
        [cur.id, base !== null && base !== cur.version ? 'conflict' : 'auto']);
      const s = await t.one(`UPDATE saves SET version = version + 1, name = CASE WHEN $3 = '' THEN name ELSE $3 END, data = convert_to($4, 'UTF8'), size = $5, sha256 = $6, summary = $7, device_id = $8, client_time = $9, updated_at = now()
        WHERE id = $1 AND user_id = $2 RETURNING version, updated_at`, [cur.id, ctx.user.user_id, name, json, size, hash, summary, ctx.user.device_id, clientTime]);
      // automatische versies beperken; herstelpunten en conflictversies blijven tot de gebruiker ze verwijdert (max. 2× keep)
      await t.q(`DELETE FROM save_versions WHERE save_id = $1 AND kind = 'auto' AND id NOT IN (SELECT id FROM save_versions WHERE save_id = $1 AND kind = 'auto' ORDER BY id DESC LIMIT $2)`, [cur.id, keep]);
      await t.q(`DELETE FROM save_versions WHERE save_id = $1 AND id NOT IN (SELECT id FROM save_versions WHERE save_id = $1 ORDER BY id DESC LIMIT $2)`, [cur.id, keep * 2]);
      return { ok: true, version: s.version, sha256: hash, updatedAt: s.updated_at, kind };
    });
  }, { auth: true, bodyKB: cfg.limits.saveKB + 64, rate: { name: 'save', rps: 0.5, burst: 20 } });

  r.get('/api/saves/:slot/versions', async (ctx) => ({ versions: await db.all(`SELECT v.id, v.version, v.size, v.summary, v.kind, v.label, v.created_at FROM save_versions v JOIN saves s ON s.id = v.save_id
      WHERE s.user_id = $1 AND s.slot = $2 ORDER BY v.id DESC LIMIT 100`, [ctx.user.user_id, slotOk(ctx.params.slot)]) }), { auth: true });

  r.post('/api/saves/:slot/restore-point', async (ctx) => {
    const label = typeof ctx.body.label === 'string' ? ctx.body.label.slice(0, 60) : null;
    const row = await db.one(`INSERT INTO save_versions (save_id, version, data, size, sha256, summary, kind, label, device_id)
      SELECT id, version, data, size, sha256, summary, 'restore_point', $3, $4 FROM saves WHERE user_id = $1 AND slot = $2 ON CONFLICT (save_id, version, kind) DO UPDATE SET label = EXCLUDED.label RETURNING id`, [ctx.user.user_id, slotOk(ctx.params.slot), label, ctx.user.device_id]);
    if (!row) throw notFound('no_save'); return { ok: true, id: row.id };
  }, { auth: true });

  r.post('/api/saves/:slot/restore', async (ctx) => {
    const id = Number(ctx.body.versionId); if (!Number.isInteger(id)) throw bad('invalid_version');
    return db.tx(async t => {
      const v = await t.one(`SELECT v.id, v.data, v.size, v.sha256, v.summary, s.id AS save_id FROM save_versions v JOIN saves s ON s.id = v.save_id WHERE v.id = $1 AND s.user_id = $2 AND s.slot = $3`, [id, ctx.user.user_id, slotOk(ctx.params.slot)]);
      if (!v) throw notFound('no_version');
      await t.q(`INSERT INTO save_versions (save_id, version, data, size, sha256, summary, kind, device_id) SELECT id, version, data, size, sha256, summary, 'auto', device_id FROM saves WHERE id = $1 ON CONFLICT DO NOTHING`, [v.save_id]);
      const s = await t.one(`UPDATE saves SET version = version + 1, data = $2, size = $3, sha256 = $4, summary = $5, device_id = $6, updated_at = now() WHERE id = $1 RETURNING version`, [v.save_id, v.data, v.size, v.sha256, v.summary, ctx.user.device_id]);
      return { ok: true, version: s.version };
    });
  }, { auth: true });

  r.del('/api/saves/:slot', async (ctx) => {
    const n = (await db.q('DELETE FROM saves WHERE user_id = $1 AND slot = $2', [ctx.user.user_id, slotOk(ctx.params.slot)])).rowCount; if (!n) throw notFound('no_save'); return { ok: true };
  }, { auth: true });

  // speelstatistieken (profiel en dashboard). Begrensde verhogingen per aanroep tegen manipulatie van ranglijsten later.
  r.post('/api/stats/play', async (ctx) => {
    const s = Math.max(0, Math.min(900, Math.round(+ctx.body.seconds || 0))); const km = Math.max(0, Math.min(100, +ctx.body.km || 0)); const start = ctx.body.sessionStart === true ? 1 : 0;
    await db.q(`INSERT INTO play_stats (user_id, seconds, km, sessions, last_play) VALUES ($1,$2,$3,$4, now())
      ON CONFLICT (user_id) DO UPDATE SET seconds = play_stats.seconds + $2, km = play_stats.km + $3, sessions = play_stats.sessions + $4, last_play = now()`, [ctx.user.user_id, s, km, start]);
    return { ok: true };
  }, { auth: true, rate: { name: 'stats', rps: 0.2, burst: 5 } });
  r.get('/api/stats/me', async (ctx) => (await db.one('SELECT seconds, km, sessions, last_play FROM play_stats WHERE user_id = $1', [ctx.user.user_id])) || { seconds: 0, km: 0, sessions: 0, last_play: null }, { auth: true });
}

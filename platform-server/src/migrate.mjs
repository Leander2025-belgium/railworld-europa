// Databasemigraties: migrations/NNN_naam.sql in volgorde, elk in één transactie, bijgehouden in schema_migrations.
// Een advisory lock voorkomt dat twee containers tegelijk migreren. Gebruik: node src/migrate.mjs  (of automatisch bij het starten).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs'; import { createDb } from './db.mjs';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
export async function migrate(db, log = console.log) {
  const c = await db.pool.connect(); const applied = [];
  try {
    await c.query('SELECT pg_advisory_lock(940094)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT id FROM schema_migrations')).rows.map(r => r.id));
    for (const f of fs.readdirSync(DIR).filter(f => /^\d{3}_.+\.sql$/.test(f)).sort()) {
      if (done.has(f)) continue; const sql = fs.readFileSync(path.join(DIR, f), 'utf8');
      await c.query('BEGIN'); try { await c.query(sql); await c.query('INSERT INTO schema_migrations(id) VALUES ($1)', [f]); await c.query('COMMIT'); applied.push(f); log(`[migrate] ${f} toegepast`); }
      catch (e) { await c.query('ROLLBACK'); throw new Error(`migratie ${f} mislukt: ${e.message}`); }
    }
  } finally { try { await c.query('SELECT pg_advisory_unlock(940094)'); } catch { } c.release(); }
  return applied;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = createDb(loadConfig()); migrate(db).then(a => { console.log(a.length ? `${a.length} migratie(s) toegepast` : 'database is up-to-date'); return db.end(); }).catch(e => { console.error(e.message); process.exit(1); });
}

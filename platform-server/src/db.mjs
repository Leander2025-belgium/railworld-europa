// PostgreSQL: één connection pool, geparametriseerde queries (geen stringopbouw met gebruikersinvoer), transacties.
import pg from 'pg';
pg.types.setTypeParser(20, v => Number(v)); // int8 → number (tellingen, bytes; ruim binnen 2^53)
export function createDb(cfg) {
  const pool = new pg.Pool({ connectionString: cfg.db.url, max: cfg.db.poolMax, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
    statement_timeout: cfg.db.statementTimeoutMs, application_name: 'railworld-api' });
  pool.on('error', e => console.error('[db] pool-fout', e.message));
  const db = {
    pool,
    q: (text, params) => pool.query(text, params),
    one: async (text, params) => (await pool.query(text, params)).rows[0] || null,
    all: async (text, params) => (await pool.query(text, params)).rows,
    async tx(fn) { const c = await pool.connect(); try { await c.query('BEGIN'); const t = { q: (a, b) => c.query(a, b), one: async (a, b) => (await c.query(a, b)).rows[0] || null, all: async (a, b) => (await c.query(a, b)).rows };
        const r = await fn(t); await c.query('COMMIT'); return r; } catch (e) { try { await c.query('ROLLBACK'); } catch { } throw e; } finally { c.release(); } },
    async ping() { const t = Date.now(); await pool.query('SELECT 1'); return Date.now() - t; },
    stats: () => ({ total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }),
    end: () => pool.end(),
  };
  return db;
}

// Migratie 003 op een bestaande 9.4-database: accounts, licenties, cloud saves en oude bestellingen blijven behouden, winkel gaat dicht, idempotent.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path';
import pg from 'pg';
import { withTempDb } from './helpers.mjs';
import { migrate } from '../src/migrate.mjs';

const DIR = path.join(import.meta.dirname, '..', 'migrations');

test('migratie 9.4 → 9.4.1 behoudt bestaande gegevens', async () => {
  const tdb = await withTempDb(); const pool = new pg.Pool({ connectionString: tdb.url }); const db = { pool };
  try {
    // 9.4-toestand: alleen 001 en 002 toegepast
    await pool.query('CREATE TABLE schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of ['001_core.sql', '002_shop_status.sql']) { await pool.query(fs.readFileSync(path.join(DIR, f), 'utf8')); await pool.query('INSERT INTO schema_migrations(id) VALUES ($1)', [f]); }
    const u = (await pool.query(`INSERT INTO users (email, username, password_hash, email_verified_at) VALUES ('oud@example.test', 'oudespeler', '$argon2id$v=19$x', now()) RETURNING id`)).rows[0].id;
    const lic = (await pool.query(`INSERT INTO licenses (user_id, type_id, source) VALUES ($1, 'premium', 'code') RETURNING id`, [u])).rows[0].id;
    await pool.query(`INSERT INTO saves (user_id, slot, data, size, sha256) VALUES ($1, 'main', '\\x7b7d', 2, 'abc')`, [u]);
    const ord = (await pool.query(`INSERT INTO orders (user_id, product_id, amount_cents, currency, provider, status, license_id, paid_at) VALUES ($1, 'premium', 100, 'EUR', 'test', 'paid', $2, now()) RETURNING id`, [u, lic])).rows[0].id;
    await pool.query(`UPDATE settings SET value = '{"enabled":true}' WHERE key = 'shop'`);
    await pool.query(`INSERT INTO settings (key, value) VALUES ('motd', '{"text":"hallo"}') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    const before = (await pool.query('SELECT id, price_cents FROM products ORDER BY id')).rows;

    const applied = await migrate(db, () => { }); assert.deepEqual(applied.slice(0, 1), ['003_store_bank_transfer.sql']);
    assert.equal((await pool.query('SELECT count(*)::int n FROM users WHERE id = $1', [u])).rows[0].n, 1);
    const l = (await pool.query('SELECT type_id, revoked_at FROM licenses WHERE id = $1', [lic])).rows[0]; assert.equal(l.type_id, 'premium'); assert.equal(l.revoked_at, null);
    assert.equal((await pool.query('SELECT size FROM saves WHERE user_id = $1', [u])).rows[0].size, 2);
    const o = (await pool.query('SELECT status, provider, license_id FROM orders WHERE id = $1', [ord])).rows[0]; assert.deepEqual(o, { status: 'paid', provider: 'test', license_id: lic });
    assert.deepEqual((await pool.query(`SELECT value FROM settings WHERE key = 'shop'`)).rows[0].value, { enabled: false }, 'winkel dicht na de update');
    assert.equal((await pool.query(`SELECT value->>'text' t FROM settings WHERE key = 'motd'`)).rows[0].t, 'hallo');
    for (const k of ['store_bank', 'store_seller', 'commercial_checklist', 'commercial_sources']) assert.deepEqual((await pool.query('SELECT value FROM settings WHERE key = $1', [k])).rows[0].value, {}, k + ' leeg (geen fictieve gegevens)');
    const prods = (await pool.query('SELECT id, name, price_cents, active FROM products ORDER BY id')).rows;
    assert.ok(prods.some(p => p.id === 'demo' && p.price_cents === 0));
    for (const b of before) assert.equal(prods.find(p => p.id === b.id).price_cents, b.price_cents, 'prijzen ongewijzigd');
    assert.equal(prods.find(p => p.id === 'premium').name, 'Premium Edition');
    // nieuwe statussen werken, onbekende niet
    await pool.query(`UPDATE orders SET status = 'license_active' WHERE id = $1`, [ord]);
    await assert.rejects(pool.query(`UPDATE orders SET status = 'bogus' WHERE id = $1`, [ord]));
    await assert.rejects(pool.query(`INSERT INTO order_payments (order_id, kind, amount_cents, currency) VALUES ($1, 'payment', 0, 'EUR')`, [ord]), 'bedrag > 0');
    // tweede keer: niets meer te doen
    assert.deepEqual(await migrate(db, () => { }), []);
  } finally { await pool.end(); await tdb.drop(); }
});

test('migratie op een gewijzigde 9.4-database laat aangepaste producten met rust', async () => {
  const tdb = await withTempDb(); const pool = new pg.Pool({ connectionString: tdb.url });
  try {
    await pool.query('CREATE TABLE schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of ['001_core.sql', '002_shop_status.sql']) { await pool.query(fs.readFileSync(path.join(DIR, f), 'utf8')); await pool.query('INSERT INTO schema_migrations(id) VALUES ($1)', [f]); }
    await pool.query(`UPDATE products SET name = 'Eigen naam', description = 'Eigen tekst', price_cents = 1234 WHERE id = 'standard'`);
    await migrate({ pool }, () => { });
    const p = (await pool.query(`SELECT name, description, price_cents FROM products WHERE id = 'standard'`)).rows[0];
    assert.deepEqual(p, { name: 'Eigen naam', description: 'Eigen tekst', price_cents: 1234 });
  } finally { await pool.end(); await tdb.drop(); }
});

test('migratie 9.4.1 → 9.5 (Download Center + Store 3.0) behoudt bestellingen, downloads en instellingen', async () => {
  const tdb = await withTempDb(); const pool = new pg.Pool({ connectionString: tdb.url });
  try {
    await pool.query('CREATE TABLE schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of ['001_core.sql', '002_shop_status.sql', '003_store_bank_transfer.sql']) { await pool.query(fs.readFileSync(path.join(DIR, f), 'utf8')); await pool.query('INSERT INTO schema_migrations(id) VALUES ($1)', [f]); }
    const u = (await pool.query(`INSERT INTO users (email, username, password_hash) VALUES ('a@example.test', 'speler1', '$argon2id$v=19$x') RETURNING id`)).rows[0].id;
    await pool.query(`INSERT INTO downloads (user_id, file) VALUES ($1, 'RailWorld-Setup-9.4.exe')`, [u]);
    await pool.query(`UPDATE settings SET value = '{"enabled":true}' WHERE key = 'shop'`);
    const applied = await migrate({ pool }, () => { }); assert.deepEqual(applied.slice(0, 2), ['004_download_center.sql', '005_store_terms.sql']); // latere migraties (006+) volgen erna
    assert.equal((await pool.query('SELECT count(*)::int n FROM downloads WHERE release_id IS NULL')).rows[0].n, 1, 'oude downloadlog behouden');
    assert.deepEqual((await pool.query(`SELECT value FROM settings WHERE key = 'shop'`)).rows[0].value, { enabled: true }, 'winkelstatus niet aangeraakt');
    assert.equal((await pool.query(`SELECT value->>'maxConcurrent' v FROM settings WHERE key = 'downloads'`)).rows[0].v, '12');
    assert.equal((await pool.query('SELECT count(*)::int n FROM releases')).rows[0].n, 0, 'geen fictieve releases');
    assert.deepEqual((await pool.query(`SELECT value FROM settings WHERE key = 'store_terms'`)).rows[0].value, { reminderDays: [7], autoCancel: true, graceDays: 7 }, '005: standaardtermijnen');
    await assert.rejects(pool.query(`INSERT INTO releases (version, platform, file, size_bytes, sha256) VALUES ('9.5', 'windows-x64', '../x.exe', 1, '${'0'.repeat(64)}')`), 'geen padtekens');
    await assert.rejects(pool.query(`INSERT INTO releases (version, platform, file, size_bytes, sha256) VALUES ('9.5', 'macos', 'x.dmg', 1, '${'0'.repeat(64)}')`), 'onbekend platform');
    assert.deepEqual(await migrate({ pool }, () => { }), []);
  } finally { await pool.end(); await tdb.drop(); }
});

test('migratie 9.6.2 → 9.7 (Mail 2.0 + Control Center 4.0) is alleen toevoegend: gebruikers, bestellingen en instellingen ongewijzigd', async () => {
  const tdb = await withTempDb(); const pool = new pg.Pool({ connectionString: tdb.url });
  try {
    await pool.query('CREATE TABLE schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of ['001_core.sql', '002_shop_status.sql', '003_store_bank_transfer.sql', '004_download_center.sql', '005_store_terms.sql']) { await pool.query(fs.readFileSync(path.join(DIR, f), 'utf8')); await pool.query('INSERT INTO schema_migrations(id) VALUES ($1)', [f]); }
    await pool.query(`INSERT INTO users (email, username, password_hash) VALUES ('b@example.test', 'speler2', '$argon2id$v=19$x')`);
    const before = (await pool.query(`SELECT (SELECT count(*) FROM users)::int u, (SELECT json_agg(s ORDER BY key) FROM settings s) st`)).rows[0];
    const applied = await migrate({ pool }, () => { }); assert.deepEqual(applied, ['006_mail_outbox.sql', '007_admin_alerts.sql']);
    const after = (await pool.query(`SELECT (SELECT count(*) FROM users)::int u, (SELECT json_agg(s ORDER BY key) FROM settings s) st`)).rows[0];
    assert.deepEqual(after, before, 'bestaande gegevens ongewijzigd');
    await assert.rejects(pool.query(`INSERT INTO mail_outbox (kind, to_addr, status, expires_at) VALUES ('verify', 'x', 'bogus', now())`), 'status beperkt');
    await assert.rejects(pool.query(`INSERT INTO admin_alerts (key, level, message) VALUES ('x', 'bogus', 'm')`), 'niveau beperkt');
    assert.deepEqual(await migrate({ pool }, () => { }), [], 'idempotent');
  } finally { await pool.end(); await tdb.drop(); }
});

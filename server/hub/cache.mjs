// Cache voor de API Hub: in het geheugen (met maximaal aantal sleutels) en optioneel op schijf (DATA_DIR),
// zodat de hub na een herstart of zonder internet de laatst bekende gegevens kan leveren.
// cached(): vers → teruggeven; verlopen → opnieuw laden; mislukt laden → oude waarde met stale=true (tot staleTtl).
// Gelijktijdige verzoeken voor dezelfde sleutel delen één laadoperatie.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
export class Cache {
  constructor({ dir = null, maxKeys = 5000 } = {}) { this.dir = dir; this.maxKeys = maxKeys; this.mem = new Map(); this.loading = new Map(); this.stats = { hits: 0, misses: 0, stale: 0, errors: 0 }; if (dir) fs.mkdirSync(dir, { recursive: true }); }
  file(key) { return this.dir && path.join(this.dir, crypto.createHash('sha1').update(key).digest('hex') + '.json'); }
  peek(key) {
    let e = this.mem.get(key);
    if (!e && this.dir) { try { e = JSON.parse(fs.readFileSync(this.file(key), 'utf8')); this.mem.set(key, e); } catch { } }
    return e || null;
  }
  put(key, value, ttl, { persist = false } = {}) {
    const e = { value, at: Date.now(), exp: Date.now() + ttl }; this.mem.delete(key); this.mem.set(key, e);
    if (this.mem.size > this.maxKeys) this.mem.delete(this.mem.keys().next().value); // oudste eruit
    if (persist && this.dir) { try { const f = this.file(key); fs.writeFileSync(f + '.tmp', JSON.stringify(e)); fs.renameSync(f + '.tmp', f); } catch (err) { this.stats.errors++; } }
    return e;
  }
  async cached(key, ttl, loader, { staleTtl = 24 * 3600e3, persist = false } = {}) {
    const e = this.peek(key), now = Date.now();
    if (e && e.exp > now) { this.stats.hits++; return { value: e.value, fetchedAt: e.at, stale: false, cache: 'hit' }; }
    if (this.loading.has(key)) return this.loading.get(key);
    this.stats.misses++;
    const p = (async () => {
      try { const v = await loader(e?.value); const ne = this.put(key, v, ttl, { persist }); return { value: v, fetchedAt: ne.at, stale: false, cache: 'miss' }; }
      catch (err) {
        this.stats.errors++;
        if (e && now - e.at < staleTtl) { this.stats.stale++; return { value: e.value, fetchedAt: e.at, stale: true, cache: 'stale', error: err.message }; }
        throw err;
      } finally { this.loading.delete(key); }
    })();
    this.loading.set(key, p); return p;
  }
}

// 9.0 Wereldpakketten: downloadbeheer op Cache Storage (offline spelen via sw.js).
// Installeren met voortgang, pauzeren/hervatten (reeds gecontroleerde bestanden worden overgeslagen), SHA-256-controle per bestand,
// updates (gewijzigde hashes), verwijderen en benodigde ruimte. Werkt alleen in een veilige context (https of localhost).
export const CACHE = 'rw-packs-v1';
const hex = (b) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export class PackManager {
  constructor(base = new URL('../../', import.meta.url).href) { this.base = base; this.manifest = null; this.jobs = new Map(); }
  get supported() { return typeof caches !== 'undefined' && !!globalThis.crypto?.subtle; }
  async load() { if (!this.manifest) this.manifest = await (await fetch(this.base + 'data/packs/manifest.json', { cache: 'no-cache' })).json(); return this.manifest; }
  url(f) { return this.base + f.p; }
  async status(pk) { const c = await caches.open(CACHE); let have = 0, bytes = 0, stale = 0;
    for (const f of pk.files) { const r = await c.match(this.url(f)); if (!r) continue; if (r.headers.get('x-sha256') === f.h) { have++; bytes += f.b; } else stale++; }
    return { have, total: pk.files.length, bytes, need: pk.bytes - bytes, stale, installed: have === pk.files.length, running: this.jobs.has(pk.id) }; }
  // 9.0: staan de bestanden al in deze installatie (volledige release, lokale server)? Dan is downloaden nooit nodig.
  async local(pk, onProgress = () => { }) { if (this._local?.has(pk.id)) return this._local.get(pk.id); let ok = 0, i = 0; const miss = []; const list = pk.files;
    const one = async (f) => { try { const r = await fetch(this.url(f), { method: 'HEAD', cache: 'no-store' }); if (r.ok) ok++; else miss.push(f.p); } catch { miss.push(f.p); } };
    while (i < list.length) { await Promise.all(list.slice(i, i + 12).map(one)); i += 12; onProgress(Math.min(i, list.length), list.length); }
    const res = { ok, total: list.length, missing: miss, complete: ok === list.length }; (this._local || (this._local = new Map())).set(pk.id, res); return res; }
  async space() { try { return await navigator.storage.estimate(); } catch { return null; } }
  // install of update: onProgress({ done, total, bytes, file }); pauzeren = pause(id); hervatten = opnieuw install()
  async install(pk, onProgress = () => { }) {
    if (this.jobs.has(pk.id)) return 'busy'; const ac = new AbortController(); this.jobs.set(pk.id, ac);
    try { try { await navigator.storage?.persist?.(); } catch { }
      const c = await caches.open(CACHE); let done = 0, bytes = 0, errors = [];
      for (const f of pk.files) { if (ac.signal.aborted) return 'paused';
        const old = await c.match(this.url(f)); if (old && old.headers.get('x-sha256') === f.h) { done++; bytes += f.b; continue; }
        try { const r = await fetch(this.url(f), { signal: ac.signal, cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status); const buf = await r.arrayBuffer();
          const h = hex(await crypto.subtle.digest('SHA-256', buf)); if (h !== f.h) throw new Error('hash klopt niet');
          await c.put(this.url(f), new Response(buf, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'x-sha256': h } })); done++; bytes += f.b;
        } catch (e) { if (ac.signal.aborted) return 'paused'; errors.push(f.p + ': ' + e.message); }
        onProgress({ done, total: pk.files.length, bytes, file: f.p }); }
      return errors.length ? { errors } : 'ok';
    } finally { this.jobs.delete(pk.id); } }
  pause(id) { this.jobs.get(id)?.abort(); }
  // integriteit: alle opgeslagen bestanden opnieuw hashen
  async verify(pk) { const c = await caches.open(CACHE); const bad = []; let ok = 0;
    for (const f of pk.files) { const r = await c.match(this.url(f)); if (!r) continue; const h = hex(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())); if (h === f.h) ok++; else bad.push(f.p); }
    return { ok, bad }; }
  async remove(pk) { const c = await caches.open(CACHE); let n = 0; for (const f of pk.files) if (await c.delete(this.url(f))) n++; return n; }
}

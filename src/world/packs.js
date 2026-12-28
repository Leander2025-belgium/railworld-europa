import { _t } from '../core/i18n.js';
// 9.0 Wereldpakketten: downloadbeheer op Cache Storage (offline spelen via sw.js).
// 9.4 Asset Streaming 2.0: online (platform) komt de lijst uit /api/assets/manifest, met per pakket of het in je licentie zit
// (bestandenlijst alleen dan); vóór een rit worden alleen de bestanden voor die route + trein opgehaald (/api/assets/bundle),
// met voortgang, hervatten, SHA-256-controle en een opslaglimiet. Reparatie = controleren + beschadigde opnieuw ophalen.
// De beveiliging zit op de server: elk bestand wordt bij het downloaden opnieuw per licentie gecontroleerd en krijgt
// 'Cache-Control: private' (nooit in een gedeelde cache zoals Cloudflare). Lokaal (ZIP) verandert er niets.
// Installeren met voortgang, pauzeren/hervatten (reeds gecontroleerde bestanden worden overgeslagen), SHA-256-controle per bestand,
// updates (gewijzigde hashes), verwijderen en benodigde ruimte. Werkt alleen in een veilige context (https of localhost).
export const CACHE = 'rw-packs-v2'; // 10.0.1: was rw-packs-v1; de service worker en migratePackCache() zetten de oude cache over
export const OLD_CACHES = ['rw-packs-v1'];
// 10.0.1: oude pakketcache overzetten (eerst kopiëren, dan verwijderen). Ook hier, want zonder service worker (noodmodus, ?nosw) moet het ook werken.
export async function migratePackCache() {
  if (typeof caches === 'undefined') return 0;
  const run = async () => { const dst = await caches.open(CACHE); let moved = 0;
    for (const old of OLD_CACHES) { if (!(await caches.has(old))) continue; const src = await caches.open(old); const keys = await src.keys(); let missing = 0;
      for (const req of keys) { if (await dst.match(req)) continue; const r = await src.match(req); if (r) { await dst.put(req, r); moved++; } }
      for (const req of keys) if (!(await dst.match(req))) missing++;
      if (!missing) await caches.delete(old); } // pas verwijderen als alles in de nieuwe cache staat
    return moved; };
  return globalThis.navigator?.locks?.request ? navigator.locks.request('rw-cache-migrate', run) : run(); // zelfde lock als sw.js
}
const hex = (b) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
// 9.4 F15 (vastlopende downloads): een verbinding die stilvalt bleef eeuwig hangen (geen time-out) en grote bestanden
// toonden geen voortgang. Nu: lezen per blok met een stilstand-bewaking (geen bytes binnen stallMs = afbreken),
// tot 3 pogingen met oplopende wachttijd, en voortgang per ontvangen blok. Een pauze (extern signaal) breekt meteen af.
export async function fetchBytes(url, { signal, stallMs = 30000, tries = 3, onBytes, init = {} } = {}) {
  let last;
  for (let a = 0; a < tries; a++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const ac = new AbortController(); const stop = () => ac.abort(); signal?.addEventListener('abort', stop, { once: true });
    let timer = null; const arm = () => { clearTimeout(timer); timer = setTimeout(() => ac.abort(), stallMs); };
    try {
      arm(); const r = await fetch(url, { ...init, signal: ac.signal }); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      if (!r.body?.getReader) { const b = await r.arrayBuffer(); onBytes?.(b.byteLength); return { buf: b, type: r.headers.get('content-type') }; }
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { arm(); const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.byteLength; onBytes?.(n); }
      const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.byteLength; }
      return { buf: out.buffer, type: r.headers.get('content-type') };
    } catch (e) {
      last = signal?.aborted ? e : (e.name === 'AbortError' ? new Error(_t('verbinding stilgevallen ({s} s geen data)', { s: Math.round(stallMs / 1000) })) : e);
      if (signal?.aborted || (e.status && e.status < 500 && e.status !== 408 && e.status !== 429)) throw last; // 4xx (bv. 403 licentie) niet herhalen
      if (a < tries - 1) await new Promise(r => setTimeout(r, 1000 * 2 ** a));
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
  }
  throw last;
}
export class PackManager {
  constructor(base = new URL('../../', import.meta.url).href) { this.base = base; this.manifest = null; this.jobs = new Map(); }
  get supported() { return typeof caches !== 'undefined' && !!globalThis.crypto?.subtle; }
  get online() { return globalThis.__RW_ONLINE?.mode === 'online'; }
  async load() {
    if (this.manifest) return this.manifest;
    if (this.online) { const r = await fetch('/api/assets/manifest', { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const m = await r.json(); m.packs = m.packs.map((p) => ({ ...p, files: p.files || [], locked: !p.allowed })); return (this.manifest = m); }
    return (this.manifest = await (await fetch(this.base + 'data/packs/manifest.json', { cache: 'no-cache' })).json()); }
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
      let lastP = 0; const tick = (force, extra) => { const now = Date.now(); if (force || now - lastP > 250) { lastP = now; onProgress({ done, total: pk.files.length, bytes, ...extra }); } };
      for (const f of pk.files) { if (ac.signal.aborted) return 'paused';
        const old = await c.match(this.url(f)); if (old && old.headers.get('x-sha256') === f.h) { done++; bytes += f.b; tick(false, { file: f.p, cached: true }); continue; }
        try { const { buf, type } = await fetchBytes(this.url(f), { signal: ac.signal, init: { cache: 'no-cache' }, onBytes: (n) => tick(false, { file: f.p, partial: Math.min(n, f.b) }) });
          const h = hex(await crypto.subtle.digest('SHA-256', buf)); if (h !== f.h) throw new Error(_t('hash klopt niet'));
          await c.put(this.url(f), new Response(buf, { headers: { 'content-type': type || 'application/octet-stream', 'x-sha256': h } })); done++; bytes += f.b;
        } catch (e) { if (ac.signal.aborted) return 'paused'; errors.push(f.p + ': ' + e.message); }
        tick(true, { file: f.p }); }
      return errors.length ? { errors } : 'ok';
    } finally { this.jobs.delete(pk.id); } }
  pause(id) { this.jobs.get(id)?.abort(); }
  // integriteit: alle opgeslagen bestanden opnieuw hashen
  async verify(pk) { const c = await caches.open(CACHE); const bad = []; let ok = 0;
    for (const f of pk.files) { const r = await c.match(this.url(f)); if (!r) continue; const h = hex(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())); if (h === f.h) ok++; else bad.push(f.p); }
    return { ok, bad }; }
  // beschadigde of verouderde bestanden verwijderen en opnieuw ophalen
  async repair(pk, onProgress) { const { bad } = await this.verify(pk); const c = await caches.open(CACHE); for (const p of bad) await c.delete(this.base + p); const r = await this.install(pk, onProgress); return { repaired: bad.length, result: r }; }
  // 9.4: alleen wat één rit nodig heeft (route + dienstregeling, trein, landgebruik). Fouten blokkeren de rit nooit: de game laadt
  // ontbrekende bestanden zelf gewoon via het netwerk. onProgress({ done, total, bytes, totalBytes, file }).
  async prefetch(route, train, onProgress = () => { }, { quotaMB = null, signal } = {}) {
    if (!this.online || !this.supported) return { skipped: 'not-online' };
    const q = new URLSearchParams(); if (train) q.set('train', train);
    let b; try { const r = await fetch('/api/assets/bundle/' + encodeURIComponent(route) + (train ? '?' + q : ''), { credentials: 'same-origin', cache: 'no-store', signal }); if (!r.ok) return { skipped: 'HTTP ' + r.status }; b = await r.json(); } catch (e) { return { skipped: e.message }; }
    const est = await this.space(); const free = est?.quota ? est.quota - est.usage : Infinity; const qm = quotaMB ?? b.deviceQuotaMB; const lim = qm ? qm * 1e6 - (est?.usage || 0) : Infinity; // limiet geldt voor het totale gebruik op dit toestel
    const c = await caches.open(CACHE); const todo = []; let have = 0;
    for (const f of b.files.sort((x, y) => x.prio - y.prio)) { const old = await c.match(this.url(f)); if (old && old.headers.get('x-sha256') === f.h) have += f.b; else todo.push(f); }
    const need = todo.reduce((a, f) => a + f.b, 0); if (need > Math.min(free, lim)) return { skipped: 'quota', need, free };
    let done = b.files.length - todo.length, bytes = have; const errors = []; const total = b.files.length, totalBytes = b.bytes; onProgress({ done, total, bytes, totalBytes });
    for (const f of todo) { if (signal?.aborted) return { paused: true, done, total };
      try { let lp = 0; const { buf, type } = await fetchBytes(this.url(f), { signal, init: { cache: 'no-cache', credentials: 'same-origin' }, onBytes: (n) => { const t = Date.now(); if (t - lp > 250) { lp = t; onProgress({ done, total, bytes: bytes + Math.min(n, f.b), totalBytes, file: f.p }); } } });
        const h = hex(await crypto.subtle.digest('SHA-256', buf)); if (h !== f.h) throw new Error(_t('hash klopt niet'));
        await c.put(this.url(f), new Response(buf, { headers: { 'content-type': type || 'application/octet-stream', 'x-sha256': h } }));
      } catch (e) { if (signal?.aborted) return { paused: true, done, total }; errors.push(f.p + ': ' + e.message); }
      done++; bytes += f.b; onProgress({ done, total, bytes, totalBytes, file: f.p }); }
    return { ok: !errors.length, errors, files: total, downloaded: todo.length - errors.length, bytes: need };
  }
  async remove(pk) { const c = await caches.open(CACHE); let n = 0; for (const f of pk.files) if (await c.delete(this.url(f))) n++; return n; }
}

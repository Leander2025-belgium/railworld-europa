import { _t } from '../core/i18n.js';
// 9.4 Cloud Save (alleen online platform). Het hele spelersprofiel – savegames (auto + 3 handmatig), carrière, portemonnee,
// woning, eigen scenario's/livreien – gaat als één 'profiel' naar slot "profile" op de server. Zo werkt het ook met een demo
// (1 slot). Extra slots ("cloud-1" …) zijn bewuste kopieën ("opslaan als") voor licenties met meer slots.
//
//  - conflictdetectie: baseVersion = laatst gesynchroniseerde serverversie. Heeft een ander apparaat intussen opgeslagen, dan
//    weigert de server (409) en kiest de speler: deze stand houden (de serverstand blijft als 'conflict'-versie bewaard) of de
//    serverstand laden (de lokale stand gaat eerst naar een lokale reservekopie).
//  - offline: wijzigingen blijven lokaal 'vuil' en gaan mee bij de volgende synchronisatie (online-event, interval, afsluiten).
//  - versies en herstelpunten: op de server (GET versions, POST restore-point, POST restore).
//  - nooit cross-account: de server filtert elke query op het account uit de sessie.
export const SYNC_KEYS = ['tsd2.saves', 'tsd2.career', 'rw.wallet', 'rw.housing', 'rw.scenarios', 'rw.liveries', 'rw.route', 'rw.recent.v1', 'rw.fav.v1', 'rw.company', 'rw.life'];
// 9.7: sleutels die pas vanaf snapshotversie 2 meegaan (recente ritten, favoriete routes). Een oudere cloudstand (v1) kent ze
// niet: bij het laden daarvan blijven de lokale waarden staan in plaats van gewist te worden. Ze tellen niet als 'spelvoortgang'.
// 9.7 P2: maatschappij en life-simulatie vanaf versie 3 (zelfde regel: een oudere cloudstand wist ze niet).
const SINCE = { 'rw.recent.v1': 2, 'rw.fav.v1': 2, 'rw.company': 3, 'rw.life': 3 }, SNAP_V = 3;
const SINCE_V2 = new Set(Object.keys(SINCE));
const META = 'rw.cloud.meta', BACKUP = 'rw.cloud.localBackup';
// korte, snelle inhoudshash (geen beveiliging; alleen "is er iets veranderd?")
export function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0') + ':' + str.length; }

export class CloudSave {
  constructor({ api, storage = globalThis.localStorage, slot = 'profile', keys = SYNC_KEYS, gameVersion = '9.4', now = () => Date.now() } = {}) {
    Object.assign(this, { api, st: storage, slot, keys, gameVersion, now }); this.state = 'idle'; this.conflict = null; this.lastError = null; this.listeners = new Set();
  }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  emit() { for (const f of this.listeners) try { f(this.info()); } catch { } }
  meta() { try { return JSON.parse(this.st.getItem(META) || 'null') || {}; } catch { return {}; } }
  setMeta(m) { try { this.st.setItem(META, JSON.stringify({ ...this.meta(), ...m })); } catch { } }
  snapshot() { const keys = {}; for (const k of this.keys) { const v = this.st.getItem(k); if (v != null) keys[k] = v; } return { v: SNAP_V, keys }; }
  hash(snap = this.snapshot()) { return fnv(JSON.stringify(snap.keys)); }
  get dirty() { return this.hash() !== this.meta().hash; }
  summary() {
    let c = {}, w = {}, last = null; try { c = JSON.parse(this.st.getItem('tsd2.career') || '{}'); } catch { } try { w = JSON.parse(this.st.getItem('rw.wallet') || '{}'); } catch { }
    try { const s = JSON.parse(this.st.getItem('tsd2.saves') || '{}'); last = Object.values(s).map((x) => x.meta).filter(Boolean).sort((a, b) => b.time - a.time)[0] || null; } catch { }
    return { mode: last?.mode || undefined, trainName: last?.train || undefined, km: Number.isFinite(c?.stats?.km) ? Math.round(c.stats.km) : undefined, money: Number.isFinite(w?.balance) ? w.balance : undefined, gameVersion: this.gameVersion };
  }
  info() { const m = this.meta(); return { state: this.state, version: m.version ?? null, syncedAt: m.syncedAt || null, dirty: this.dirty, conflict: this.conflict, error: this.lastError }; }
  apply(snap) {
    // huidige lokale stand eerst bewaren (één niveau terug), dan de sleutels vervangen
    try { this.st.setItem(BACKUP, JSON.stringify({ at: this.now(), ...this.snapshot() })); } catch { }
    for (const k of this.keys) { if (snap.keys && k in snap.keys) this.st.setItem(k, snap.keys[k]); else if (!((SINCE[k] || 1) > (snap.v || 1))) this.st.removeItem(k); }
  }
  // uploaden. force = bewust de serverstand overschrijven (die blijft als conflictversie bewaard)
  async push({ force = false, kind = 'auto', name, keepalive = false } = {}) {
    if (!this.dirty && !force && this.meta().version != null) return { unchanged: true };
    const snap = this.snapshot(), m = this.meta(); this.state = 'syncing'; this.emit();
    try {
      const r = await this.api('PUT', '/saves/' + this.slot, { data: snap, baseVersion: m.version ?? null, force, kind, name, summary: this.summary(), clientTime: new Date(this.now()).toISOString() }, { keepalive });
      this.setMeta({ version: r.version, hash: this.hash(snap), syncedAt: this.now() }); this.state = 'ok'; this.conflict = null; this.lastError = null; this.emit(); return r;
    } catch (e) { return this.fail(e); }
  }
  // server bekijken; is die nieuwer en lokaal niets gewijzigd → binnenhalen. Lokaal ook gewijzigd → conflict.
  async pull() {
    this.state = 'syncing'; this.emit();
    try {
      const list = await this.api('GET', '/saves'); this.slots = list.slots; const srv = (list.saves || []).find((s) => s.slot === this.slot); const m = this.meta();
      if (!srv) { this.state = 'ok'; this.emit(); return { none: true }; }
      if (m.version != null && srv.version === m.version) { this.state = 'ok'; this.emit(); return { upToDate: true }; }
      if (m.version != null && this.dirty || (m.version == null && this.hasLocalProgress())) { this.conflict = { server: { version: srv.version, summary: srv.summary, updatedAt: srv.updated_at, device: srv.device } }; this.state = 'conflict'; this.emit(); return { conflict: this.conflict }; }
      return await this.download(srv.version);
    } catch (e) { return this.fail(e); }
  }
  hasLocalProgress() { return this.keys.some((k) => k !== 'rw.route' && !SINCE_V2.has(k) && this.st.getItem(k) != null); }
  async download() {
    const s = await this.api('GET', '/saves/' + this.slot); if (!s?.data?.keys) throw new Error(_t('ongeldige cloudsave'));
    this.apply(s.data); this.setMeta({ version: s.version, hash: this.hash(), syncedAt: this.now() }); this.state = 'ok'; this.conflict = null; this.emit(); return { downloaded: true, version: s.version };
  }
  // conflict oplossen: 'local' = deze stand naar de server (server bewaart de andere als conflictversie); 'server' = serverstand laden
  async resolve(choice) { if (choice === 'server') { try { return await this.download(); } catch (e) { return this.fail(e); } } return this.push({ force: true, kind: 'manual' }); }
  fail(e) {
    if (e?.status === 409 && e.code === 'save_conflict') { this.conflict = { server: e.data?.server || null }; this.state = 'conflict'; this.emit(); return { conflict: this.conflict }; }
    const offline = !e?.status || e.code === 'offline' || e.name === 'AbortError'; this.state = offline ? 'offline' : 'error'; this.lastError = offline ? null : (e.message || String(e)); this.emit();
    return offline ? { offline: true } : { error: this.lastError, code: e.code };
  }
  versions() { return this.api('GET', '/saves/' + this.slot + '/versions'); }
  restorePoint(label) { return this.api('POST', '/saves/' + this.slot + '/restore-point', { label }); }
  async restore(versionId) { await this.api('POST', '/saves/' + this.slot + '/restore', { versionId }); return this.download(); }
  localBackup() { try { return JSON.parse(this.st.getItem(BACKUP) || 'null'); } catch { return null; } }
  // automatische synchronisatie: interval, bij terug online, bij verbergen/afsluiten
  autoSync({ everyMs = 90000 } = {}) {
    const tick = () => { if (this.state !== 'conflict' && this.state !== 'syncing' && this.dirty) this.push(); };
    const id = setInterval(tick, everyMs); addEventListener('online', tick); addEventListener('pagehide', () => { if (this.dirty && this.state !== 'conflict') this.push({ keepalive: true }); });
    document.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') tick(); });
    return () => clearInterval(id);
  }
}

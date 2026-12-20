// Opslag: meerdere savegames (auto + 3 handmatig), carrière, met versie en migratie van v1-gegevens.
export const SAVE_VERSION = 2;
const KEY = 'tsd2.saves', CAREER = 'tsd2.career';
export class SaveStore {
  constructor(storage = globalThis.localStorage) { this.st = storage; }
  _get(k, def) { try { const v = this.st.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  _set(k, v) { try { this.st.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  list() { const all = this._get(KEY, {}); return ['auto', 'quick', '1', '2', '3'].map(id => ({ id, ...(all[id] ? { meta: all[id].meta } : {}) })); }
  save(slot, data) { const all = this._get(KEY, {}); all[slot] = { v: SAVE_VERSION, meta: { time: Date.now(), label: data.label || '', mode: data.mode, train: data.trainName || '', gameTime: data.gameTime }, data }; return this._set(KEY, all); }
  load(slot) { const all = this._get(KEY, {}); const s = all[slot]; if (!s) return null; return this.migrate(s).data; }
  remove(slot) { const all = this._get(KEY, {}); delete all[slot]; this._set(KEY, all); }
  latest() { const l = this.list().filter(s => s.meta).sort((a, b) => b.meta.time - a.meta.time); return l[0] || null; }
  migrate(s) { if (!s.v || s.v < 2) { s.v = 2; s.data = s.data || {}; } return s; }
  career() { const c = this._get(CAREER, null); if (c) return c; const fresh = { rank: 0, xp: 0, money: 0, certs: [], passed: [], stats: { km: 0, hours: 0, stops: 0, onTime: 0, spads: 0, pzb: 0, energy: 0, shifts: 0 }, reports: [], achievements: [], legacy: {} };
    // v1-records overnemen (bestaande compatibele gegevens behouden)
    try { for (let i = 0; i < this.st.length; i++) { const k = this.st.key(i); if (k && k.startsWith('ts_best_')) fresh.legacy[k.slice(8)] = +this.st.getItem(k) || 0; } } catch (e) { }
    return fresh; }
  saveCareer(c) { return this._set(CAREER, c); }
}

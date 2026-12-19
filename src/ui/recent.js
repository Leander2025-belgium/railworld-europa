// 9.6.2 QoL: recente ritten en favoriete routes (lokaal per speler; sinds 9.7 gesynchroniseerd via Cloud Save, zie SYNC_KEYS in save/cloud.js).
const KR = 'rw.recent.v1', KF = 'rw.fav.v1', MAX = 8;
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
// pure: nieuwe rit vooraan, dubbele (zelfde route+trein+vertrek+richting+modus) verwijderd, max. MAX
export function pushRecent(list, cfg, now = Date.now()) {
  if (!cfg?.route || cfg.mode === 'dispatcher' && !cfg.route) return list || [];
  const e = { route: cfg.route, trainId: cfg.trainId || null, from: cfg.from || null, to: cfg.to || null, dir: cfg.dir ?? 1, mode: cfg.mode || 'driver', time: cfg.time ?? null, weather: cfg.weather || null, at: now };
  const key = x => [x.route, x.trainId, x.from, x.dir, x.mode].join('|');
  return [e, ...(list || []).filter(x => key(x) !== key(e))].slice(0, MAX);
}
export function toggleFav(list, id) { list = list || []; return list.includes(id) ? list.filter(x => x !== id) : [...list, id]; }
export const recent = { list: () => read(KR, []), add: (cfg) => write(KR, pushRecent(read(KR, []), cfg)), clear: () => write(KR, []) };
export const favs = { list: () => read(KF, []), has: (id) => read(KF, []).includes(id), toggle: (id) => { const l = toggleFav(read(KF, []), id); write(KF, l); return l.includes(id); } };
// laadscherm: echte ritgegevens (geen verzonnen waarden; ontbrekende velden worden weggelaten)
export function rideSummary(cfg, D) {
  const RI = (D?.index || []).find(r => r.id === cfg.route) || {}, tr = (D?.trains?.trains || []).find(x => x.id === cfg.trainId);
  const st = D?.route?.id === cfg.route || D?.routeId === cfg.route ? (D.route?.stations || []) : [];
  const name = id => st.find(s => s.id === id)?.name; const from = name(cfg.from) || (cfg.dir < 0 ? RI.to : RI.from), to = name(cfg.to) || (cfg.dir < 0 ? RI.from : RI.to);
  let stops = null, km = RI.km ?? null;
  // stationsposities langs de route (km): uit s, of uit de waypoints (stationsmarkers tussen de coördinaten)
  const pos = new Map(); for (const x of st) if (x.s != null) pos.set(x.id, x.s / 1000);
  if (!pos.size && st.length && Array.isArray(D.route?.waypoints)) { let acc = 0, prev = null; const R = 6371, rad = Math.PI / 180; for (const w of D.route.waypoints) { if (w.station) { if (!pos.has(w.station)) pos.set(w.station, acc); continue; } if (w.lat == null) continue; if (prev) { const dl = (w.lat - prev.lat) * rad, dn = (w.lon - prev.lon) * rad * Math.cos((w.lat + prev.lat) / 2 * rad); acc += R * Math.hypot(dl, dn); } prev = w; } }
  if (st.length && cfg.from && pos.has(cfg.from)) { const order = st.filter(x => pos.has(x.id)).sort((x, y) => pos.get(x.id) - pos.get(y.id)); const a = order.findIndex(x => x.id === cfg.from), b = cfg.to ? order.findIndex(x => x.id === cfg.to) : (cfg.dir < 0 ? 0 : order.length - 1);
    if (a >= 0 && b >= 0) { const lo = Math.min(a, b), hi = Math.max(a, b); stops = order.slice(lo, hi + 1).filter(x => x.layout || x.passenger !== false).length; km = Math.round(Math.abs(pos.get(order[b].id) - pos.get(order[a].id)) * 10) / 10; } }
  return { route: RI.name || cfg.route, train: tr ? tr.name : null, model: tr?.model || null, from, to, km, stops, weather: cfg.weather || null, mode: cfg.mode };
}

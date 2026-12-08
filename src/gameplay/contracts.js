// 8.0 (P3): loopbaan-opdrachten. Elke dag drie vaste opdrachten (deterministisch per datum en rang), gekozen uit
// de speelbare routes en compatibele treinen. Voltooien = rit afgerond met genoeg sterren, zonder STS-passage,
// en (bij 'stipt') minstens 80% van de haltes op tijd. Beloning: bonus in euro en XP bovenop het rapport.
import { randomService } from './scenarios.js';
export function seeded(str) { let h = 2166136261 >>> 0; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return (h >>> 0) / 4294967296; }; }
const KINDS = [{ id: 'dienst', stars: 2 }, { id: 'stipt', stars: 3, punctual: 0.8 }, { id: 'nacht', stars: 2, night: true }, { id: 'winter', stars: 2, season: 'winter' }];
export function dailyContracts(index, trains, date, rank = 0) {
  const rng = seeded(date + '|' + rank), out = [], used = new Set();
  for (let i = 0; i < 12 && out.length < 3; i++) {
    const K = KINDS[(Math.floor(rng() * KINDS.length) + out.length) % KINDS.length]; const cfg = randomService(index, trains, rng); if (!cfg || used.has(cfg.route)) continue; used.add(cfg.route);
    if (K.night) cfg.time = (21 + Math.floor(rng() * 3)) * 3600; if (K.season) { cfg.season = K.season; cfg.weather = 'snow'; }
    const R = index.find(r => r.id === cfg.route) || {}; const km = R.km || 50;
    out.push({ id: date + ':' + out.length, kind: K.id, minStars: K.stars, punctual: K.punctual || 0, cfg, km, bonus: Math.round(40 + km * (0.6 + rank * 0.15) * (K.punctual ? 1.4 : 1)), xp: Math.round(60 + km * 0.8) });
  }
  return out;
}
export function contractResult(ct, report) {
  if (!ct || !report) return { ok: false, why: 'none' };
  if ((report.events || []).some(e => e.kind === 'spad')) return { ok: false, why: 'spad' };
  if ((report.stars || 0) < ct.minStars) return { ok: false, why: 'stars' };
  const st = report.stops || []; if (ct.punctual && st.length && st.filter(s => s.delay <= 60).length / st.length < ct.punctual) return { ok: false, why: 'late' };
  return { ok: true, bonus: ct.bonus, xp: ct.xp };
}
export function applyContract(C, ct, res) { C.contracts ||= { done: [] }; if (!res.ok || C.contracts.done.includes(ct.id)) return false;
  C.contracts.done.push(ct.id); if (C.contracts.done.length > 60) C.contracts.done.shift(); C.money += res.bonus; C.xp += res.xp; return true; }
export const today = (d = new Date()) => d.toISOString().slice(0, 10);

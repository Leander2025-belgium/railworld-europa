// Algemene hulpfuncties (puur, zonder three.js) – ook bruikbaar in Node-tests en workers.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const DEG = Math.PI / 180;
export const KMH = 1 / 3.6;

export function mulberry(seed) {
  return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export class Rng {
  constructor(seed = 1) { this.f = mulberry(seed); }
  next() { return this.f(); }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function hash2(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); n += a; f *= 2.03; a *= 0.5; } return s / n; }

export const fmtTime = (t, sec = true) => { t = Math.floor(((t % 86400) + 86400) % 86400); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + (sec ? ':' + String(s).padStart(2, '0') : ''); };
export const parseTime = (str) => { const [h, m, s] = str.split(':').map(Number); return h * 3600 + m * 60 + (s || 0); };
export const fmtDur = (s) => { const neg = s < 0; s = Math.abs(Math.round(s)); const m = Math.floor(s / 60); return (neg ? '-' : '') + m + ':' + String(s % 60).padStart(2, '0'); };
export const fmtDist = (m) => (Math.abs(m) >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m');

// Binair zoeken in oplopende array
export function lowerBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }

// Eenvoudige event-bus
export class Bus {
  constructor() { this.h = new Map(); }
  on(ev, fn) { if (!this.h.has(ev)) this.h.set(ev, new Set()); this.h.get(ev).add(fn); return () => this.h.get(ev).delete(fn); }
  emit(ev, data) { const s = this.h.get(ev); if (s) for (const fn of [...s]) { try { fn(data); } catch (e) { console.error('[bus]', ev, e); } } }
}
export const bus = new Bus();
// RC2: abonnement dat bij een rit hoort; met Game.listen wordt het bij dispose() opgezegd (geen geheugenlek bij een nieuwe rit zonder herladen)
export const listenOn = (g, ev, fn) => (g && typeof g.listen === 'function' ? g.listen(ev, fn) : bus.on(ev, fn));

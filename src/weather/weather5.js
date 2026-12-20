// 9.7 Weather 5.0: ruimtelijk weer langs de route (puur en deterministisch, headless testbaar).
//  - Lokale buien: bij buiïg weer wisselen bui-cellen (2–6 km) en opklaringen af; de cellen drijven met de wind mee,
//    zodat een trein er doorheen rijdt. Gesimuleerd patroon, GEEN radar- of echte neerslaggegevens.
//  - Mistbanken: bij mist en op koude herfst-/winterochtenden plaatselijk dichtere mist.
//  - Bladeren op het spoor (herfst): plaatselijke stukken met minder adhesie (bladfilm), nat erger dan droog.
// Positie s = afstand langs de route (m), t = speltijd (s).
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
export const SHOWERY = new Set(['lightRain', 'heavyRain', 'thunder', 'hail', 'storm']);

// 0..1: hoeveel van de 'volle' regen van dit weertype hier en nu valt
export function showerFactor(type, s, t, wind = 0.5, seed = 1) {
  if (!SHOWERY.has(type)) return 1;
  const drift = (3 + wind * 12) * t, cell = type === 'heavyRain' || type === 'thunder' ? 4200 : 3000; // cellen drijven met ~3–19 m/s
  const n = vnoise((s - drift) / cell + seed * 17.3) * 0.65 + vnoise((s - drift) / (cell * 0.37) + seed * 3.1) * 0.35;
  const lo = type === 'lightRain' ? 0.5 : 0.42, hi = lo + 0.22; const k = Math.min(1, Math.max(0, (n - lo) / (hi - lo)));
  return 0.08 + 0.92 * k * k * (3 - 2 * k); // tussen de buien: hooguit wat motregen
}
// 0..1 extra mistdichtheid (mistbank) op deze plek
export function fogBank(type, season, hour, s, seed = 1) {
  const cold = (season === 'autumn' || season === 'winter') && hour >= 5 && hour <= 10;
  if (type !== 'fog' && !(cold && (type === 'clear' || type === 'cloudy' || type === 'frost'))) return 0;
  const n = vnoise(s / 1800 + seed * 5.7); const k = Math.min(1, Math.max(0, (n - 0.55) / 0.2));
  return (type === 'fog' ? 0.6 : 1) * k * k * (3 - 2 * k);
}
// lokale adhesiefactor (1 = geen bladeren). Ongeveer 15 % van de route heeft in de herfst een bladfilm.
export function leafFactor(season, wet, s, seed = 1) {
  if (season !== 'autumn') return 1;
  const n = vnoise(s / 450 + seed * 9.1); if (n < 0.72) return 1; const k = Math.min(1, (n - 0.72) / 0.12);
  return 1 - k * (0.12 + 0.28 * Math.min(1, wet / 0.5)); // droog: tot −12 %, nat: tot −40 %
}
// naderend onweer: hoeveel seconden van tevoren de lucht al begint te betrekken en de speler een waarschuwing krijgt
export const STORM_LEAD = 300;
export const STORMY = new Set(['thunder', 'storm', 'hail']);

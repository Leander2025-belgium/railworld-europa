// 10.1 Stability: automatische kwaliteitsaanpassing op basis van gemeten frametijd (logica uit 7.0/8.0, ongewijzigd, nu los
// testbaar). Twee trappen met hysterese: eerst de renderresolutie (snel, per seconde), pas als die op het minimum zit en het
// nog te traag blijft een kwaliteitstrap omlaag (na 4 s); omhoog pas na een lange rustige periode (12 s) op volle resolutie.
// Geen temperatuur of batterij: die zijn in de browser niet betrouwbaar leesbaar.
export const AQ = { emaK: 0.05, minWin: 1.0, minFrames: 20, resDown: 1.2, resUp: 0.8, stepRes: 0.1, stepResUp: 0.05, slowK: 1.25, fastK: 0.7, slowAt: 0.61, fastAt: 0.99, slowSec: 4, fastSec: 12, maxLevel: 3 };
export const newAQState = () => ({ ema: 1 / 60, t: 0, n: 0, slow: 0, fast: 0 });
// D: toestand (newAQState); dt: frametijd (s); cap: fps-limiet (0 = geen); io: { res() → huidige schaal, setRes(f), level, dynRes, adaptive }
// Geeft het nieuwe kwaliteitsniveau terug (gelijk aan io.level als er niets verandert).
export function autoQuality(D, dt, cap, io) {
  D.ema += (dt - D.ema) * AQ.emaK; D.t += dt; D.n++;
  if (io.dynRes === false || !io.setRes || D.t < AQ.minWin || D.n < AQ.minFrames) return io.level;
  const target = 1 / Math.min(cap || 60, 60), sc = io.res() || 1, win = D.t; D.t = 0; D.n = 0;
  const floor = io.minRes || 0; // 10.2: laagste schaal van het profiel (Mobile HD 0,8); daaronder eerst kwaliteitstrappen
  if (D.ema > target * AQ.resDown) { if (sc > floor + 1e-6) io.setRes(Math.max(floor, sc - AQ.stepRes)); } else if (D.ema < target * AQ.resUp && sc < 1) io.setRes(sc + AQ.stepResUp);
  if (io.adaptive === false) return io.level;
  const r = io.res() || 1;
  D.slow = D.ema > target * AQ.slowK && r <= Math.max(AQ.slowAt, floor + 0.01) ? D.slow + win : 0; D.fast = D.ema < target * AQ.fastK && r >= AQ.fastAt ? D.fast + win : 0;
  let L = io.level; if (D.slow > AQ.slowSec && L < AQ.maxLevel) { L++; D.slow = 0; } else if (D.fast > AQ.fastSec && L > 0) { L--; D.fast = 0; }
  return L;
}

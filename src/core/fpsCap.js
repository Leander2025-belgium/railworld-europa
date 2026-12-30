// 10.2 Ultra Mobile: 60 FPS waar het toestel ze volhoudt, anders een stabiele 30. Schommelende 40–50 bps voelen slechter
// aan dan vaste 30 en houden de GPU op vol vermogen (warmte). Puur en getest (tests/mobile102b.test.mjs).
// - start op 60; is het gemiddelde langer dan 6 s trager dan 50 bps → 30
// - na 120 s op 30 een proef op 60; lukt die niet, dan na 3 s alweer terug (slowT start halfvol)
export const FPSCAP = { downFps: 50, downSec: 6, probeSec: 120, probeHead: 3 };
export function newCapState() { return { cap30: false, slowT: 0, probeT: 0, ema: 1 / 60, switches: 0 }; }
export function effectiveCap(S, dt, base, fallback) {
  if (!fallback || base !== 60 || !(dt > 0)) return base;
  S.ema += (Math.min(dt, 0.25) - S.ema) * 0.05;
  if (!S.cap30) {
    if (S.ema > 1 / FPSCAP.downFps) S.slowT += dt; else S.slowT = Math.max(0, S.slowT - dt);
    if (S.slowT > FPSCAP.downSec) { S.cap30 = true; S.slowT = 0; S.probeT = 0; S.switches++; }
  } else { S.probeT += dt; if (S.probeT > FPSCAP.probeSec) { S.cap30 = false; S.probeT = 0; S.slowT = FPSCAP.downSec - FPSCAP.probeHead; S.ema = 1 / 60; S.switches++; } }
  return S.cap30 ? 30 : 60;
}
// cabine op mobiele profielen: de dynamische resolutie zakt daar niet onder 90 % – de instrumenten en schermen in de cabine
// blijven scherp; de kwaliteitstrappen verlagen eerst schaduwen, vegetatie en zichtafstand.
export function resFloorFor(profileId, camMode, base = 0) { return Math.max(base || 0, camMode === 'cab' && /^mobile|^tablet/.test(profileId || '') ? 0.9 : 0); }

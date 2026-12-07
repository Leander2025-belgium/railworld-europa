// 7.0 Smooth Motion: gedeelde hulpfuncties voor vloeiende trein- en camerabeweging.
// - continue (geïnterpoleerde) boogkromming i.p.v. de getrapte radiusAt-buckets (die gaven sprongen in de wagenkanteling)
// - framerate-onafhankelijke demping
// - camerapresets (Stable is standaard: géén kunstmatige trillingen of extra kanteling)
import { settings } from './settings.js';

export const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
// getekende kromming (1/m) uit het koersverschil over ±20 m; continu omdat heading() langs de spline interpoleert
export function curvature(route, s) {
  const a = Math.max(0, s - 20), b = Math.min(route.L, s + 20); if (b - a < 1) return 0;
  let da = route.heading(b) - route.heading(a); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  return da / (b - a);
}
export const CAM_PRESETS = {
  stable:    { camShake: 0,    camSway: 0,   camVert: 0,   camTilt: 0,   camSmooth: 0.3 },
  realistic: { camShake: 0.2,  camSway: 0.35, camVert: 0.35, camTilt: 0.5, camSmooth: 0.45 },
  cinematic: { camShake: 0.45, camSway: 0.8, camVert: 0.7, camTilt: 1,   camSmooth: 0.75 }
};
export const CAM_KEYS = ['camShake', 'camSway', 'camVert', 'camTilt', 'camSmooth'];
export function applyCamPreset(name) { const p = CAM_PRESETS[name]; if (!p) return; Object.assign(settings, p); settings.camPreset = name; }
export const camVal = (k) => { const v = settings[k]; return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : CAM_PRESETS.stable[k]; };
// renderpositie van een trein: lineaire interpolatie tussen de vorige en de huidige vaste fysicastap (alpha = accumulator / stap)
export function renderS(sim, alpha) {
  const s = sim.sFront, p = sim._sPrev;
  if (p == null || sim._dPrev !== sim.dir || Math.abs(s - p) > 80) return s; // sprong (koppelen, kopmaken, routewissel): niet interpoleren
  return p + (s - p) * alpha;
}

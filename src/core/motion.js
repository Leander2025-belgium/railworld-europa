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
// wagenkanteling (rad, positief = …) als verkantingsprofiel: verzadigde kanteling uit de kromming, gemiddeld over ±24 m,
// zodat ze lineair op- en afloopt zoals in een overgangsboog (ook bij tegenbogen geen sprong). Lui berekend per blok van 2 km,
// tabel met 2 m resolutie, gecachet op het route-object.
const RES = 2, BLK = 1000;
function rollRaw(route, s) { return Math.max(-0.08, Math.min(0.08, -curvature(route, s) * 260)); }
export function cantAt(route, s) {
  const C = route._cant || (route._cant = new Map()); const x = Math.max(0, Math.min(route.L, s)) / RES, i0 = Math.floor(x), f = x - i0;
  const get = (i) => { const b = Math.floor(i / BLK); let T = C.get(b); if (!T) { T = new Float32Array(BLK); for (let k = 0; k < BLK; k++) { const sc = (b * BLK + k) * RES; let a = 0; for (let j = -6; j <= 6; j++) a += rollRaw(route, sc + j * 4); T[k] = a / 13; } C.set(b, T); } return T[i - b * BLK]; };
  return get(i0) * (1 - f) + get(i0 + 1) * f;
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

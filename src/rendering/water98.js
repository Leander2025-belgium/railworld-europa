// 9.8: eigen golf-normal map voor water (vervangt de betonkaart die sinds 9.0 als golfbenadering diende).
// Tegelbare som van richtingsgolven (gehele golfgetallen per tegel → naadloos) plus fijne rimpels; uit de hoogte
// worden normalen berekend. Eenmalig op de CPU (256²), gedeeld door rivieren/kanalen (osmFeatures) en de zee (city/streets).
import * as THREE from 'three';
let TEX = null;
export function waterNormal() {
  if (TEX) return TEX; if (typeof document === 'undefined') return null;
  const S = 256, h = new Float32Array(S * S); const waves = [[3, 1, 1.0, 0.3], [-2, 3, 0.7, 1.1], [5, -2, 0.45, 2.0], [1, 6, 0.35, 0.7], [-7, -4, 0.22, 2.6], [11, 3, 0.14, 0.4], [-4, 13, 0.1, 1.9], [17, -9, 0.06, 0.9]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const [kx, ky, a, ph] of waves) { const t = 2 * Math.PI * (kx * x + ky * y) / S + ph; v += a * (Math.sin(t) + 0.25 * Math.sin(2 * t + 1.3)); } h[y * S + x] = v; }
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const im = g.createImageData(S, S); const k = 0.55;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const H = (a, b) => h[((b + S) % S) * S + ((a + S) % S)]; const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); TEX = new THREE.CanvasTexture(c); TEX.wrapS = TEX.wrapT = THREE.RepeatWrapping; TEX.anisotropy = 8; TEX.needsUpdate = true; return TEX;
}

import { _t } from '../core/i18n.js';
// 7.2/8.0 (P3): fotomodus-uitbreiding. 8.0: scherptediepte (8), brandpuntsafstand (−/=), focus (,/.), camerapad (J sleutel, L afspelen), 1-3× PNG, balk verbergen (`).
// Filters (live op het canvas en in de opgeslagen foto), vignet en bijschrift.
// Toetsen in fotomodus: 1-7 filter, 0 vignet, 9 bijschrift, Enter foto opslaan. Ook klikbaar via de fotobalk.
/* i18n-lijst:1 – filternamen worden bij gebruik met _t() vertaald */
export const FILTERS = [
  ['none', 'Geen', ''], ['warm', 'Warm', 'sepia(0.22) saturate(1.15) brightness(1.03)'], ['cool', 'Koel', 'hue-rotate(-12deg) saturate(0.9) brightness(1.02)'],
  ['bw', 'Zwart-wit', 'grayscale(1) contrast(1.12)'], ['sepia', 'Sepia', 'sepia(0.85) contrast(1.05)'], ['vivid', 'Levendig', 'saturate(1.45) contrast(1.08)'], ['film', 'Film', 'contrast(1.18) saturate(0.82) brightness(0.96) sepia(0.12)']];
export const photo = { filter: 0, vignette: false, caption: false, dof: false, focus: 30, aperture: 0.0004, fov: 60, hires: 2, hideBar: false, path: [], play: null };
// 8.0 (P3): brandpuntsafstand (mm, 35mm-equivalent) <-> verticale FOV
export const FOCALS = [14, 18, 24, 28, 35, 50, 70, 85, 105, 135, 200];
export const mmToFov = (mm) => 2 * Math.atan(12 / mm) * 180 / Math.PI;
export const fovToMm = (f) => 12 / Math.tan(f * Math.PI / 360);
const stepFocal = (d) => { photo.fovSet = true; const mm = fovToMm(photo.fov); let i = FOCALS.findIndex(x => x >= mm - 0.5); if (i < 0) i = FOCALS.length - 1; i = Math.max(0, Math.min(FOCALS.length - 1, i + d)); photo.fov = mmToFov(FOCALS[i]); };
export const dofParams = () => ({ on: photo.dof, focus: photo.focus, aperture: photo.aperture, maxblur: 0.012 });
// camerapad: sleutelposities (x,y,z,yaw,pitch) met Catmull-Rom-interpolatie; yaw wordt ontwonden
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
export function pathAdd(f) {
  const k = { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch }; const prev = photo.path[photo.path.length - 1];
  if (prev) { while (k.yaw - prev.yaw > Math.PI) k.yaw -= 2 * Math.PI; while (k.yaw - prev.yaw < -Math.PI) k.yaw += 2 * Math.PI; }
  photo.path.push(k); return photo.path.length;
}
export function pathSample(P, u) { // u in [0,1] over het hele pad
  if (!P.length) return null; if (P.length === 1) return { ...P[0] };
  const n = P.length - 1, x = Math.max(0, Math.min(1, u)) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, g = (j) => P[Math.max(0, Math.min(n, j))], o = {};
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch']) o[key] = cr(g(i - 1)[key], g(i)[key], g(i + 1)[key], g(i + 2)[key], t);
  return o;
}
export function pathLength(P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z); return L; }
// afspelen: ~12 m/s, minimaal 4 s
export function pathStep(dt) {
  const pl = photo.play; if (!pl || photo.path.length < 2) { photo.play = null; return null; }
  pl.t += dt; const T = Math.max(4, pathLength(photo.path) / 12); if (pl.t >= T) { photo.play = null; return pathSample(photo.path, 1); }
  const s = pl.t / T, e = s * s * (3 - 2 * s); return pathSample(photo.path, e);
}
export const cssFilter = () => FILTERS[photo.filter]?.[2] || '';
export function applyLive(canvas, active) { if (canvas) canvas.style.filter = active ? cssFilter() : ''; }
// sneltoetsen; geeft true als er iets veranderde
export function photoKeys(I) {
  let ch = false; for (let i = 1; i <= FILTERS.length; i++) if (I.hit('Digit' + i)) { photo.filter = i - 1; ch = true; }
  if (I.hit('Digit0')) { photo.vignette = !photo.vignette; ch = true; } if (I.hit('Digit9')) { photo.caption = !photo.caption; ch = true; }
  if (I.hit('Digit8')) { photo.dof = !photo.dof; ch = true; }
  if (I.hit('Minus')) { stepFocal(-1); ch = true; } if (I.hit('Equal')) { stepFocal(1); ch = true; }
  if (I.hit('Comma')) { photo.focus = Math.max(2, photo.focus / 1.25); ch = true; } if (I.hit('Period')) { photo.focus = Math.min(2000, photo.focus * 1.25); ch = true; }
  if (I.hit('Backquote')) { photo.hideBar = !photo.hideBar; ch = true; }
  if (I.hit('KeyL')) { photo.play = photo.play ? null : (photo.path.length >= 2 ? { t: 0 } : null); ch = true; }
  return ch;
}
// opgeslagen foto: filter + vignet + bijschrift in een 2D-canvas
export function composePhoto(src, captionText) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d');
  x.filter = cssFilter() || 'none'; x.drawImage(src, 0, 0); x.filter = 'none';
  if (photo.vignette) { const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.35, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) / 2); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  if (photo.caption && captionText) { const fs = Math.round(c.height * 0.028); x.font = `600 ${fs}px system-ui, sans-serif`; const w = x.measureText(captionText).width; x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(fs * 0.8, c.height - fs * 2.6, w + fs * 1.2, fs * 1.8); x.fillStyle = '#fff'; x.fillText(captionText, fs * 1.4, c.height - fs * 1.25); }
  return c;
}
// fotobalk (alleen zichtbaar in fotomodus via body.photo)
export function mountPhotoBar(parent, onSave) {
  let bar = document.getElementById('photoBar'); if (bar) bar.remove(); bar = document.createElement('div'); bar.id = 'photoBar';
  const draw = () => { bar.innerHTML = FILTERS.map(([id, name], i) => `<button data-f="${i}" class="${i === photo.filter ? 'on' : ''}">${i + 1} ${_t(name)}</button>`).join('') + `<button data-v class="${photo.vignette ? 'on' : ''}">0 ${_t('Vignet')}</button><button data-c class="${photo.caption ? 'on' : ''}">9 ${_t('Bijschrift')}</button><button data-d class="${photo.dof ? 'on' : ''}">8 ${_t('Scherptediepte')}</button><button data-fm>−</button><span class="pv">${Math.round(fovToMm(photo.fov))} mm</span><button data-fp>+</button><button data-zm>‹</button><span class="pv">${_t('focus')} ${photo.focus < 100 ? photo.focus.toFixed(1) : Math.round(photo.focus)} m</span><button data-zp>›</button><button data-k>＋ ${_t('Pad')} (${photo.path.length})</button><button data-l class="${photo.play ? 'on' : ''}">L ▶ ${_t('Pad')}</button><button data-x>✕ ${_t('Pad')}</button><button data-r class="${photo.hires > 1 ? 'on' : ''}">${photo.hires}× PNG</button><button data-h>\` ${_t('Verberg')}</button><button data-s class="primary">⏎ ${_t('Foto')}</button>`;
    bar.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { photo.filter = +b.dataset.f; draw(); }); bar.querySelector('[data-v]').onclick = () => { photo.vignette = !photo.vignette; draw(); };
    bar.querySelector('[data-c]').onclick = () => { photo.caption = !photo.caption; draw(); }; bar.querySelector('[data-s]').onclick = onSave;
    const on = (sel, fn) => { bar.querySelector(sel).onclick = () => { fn(); draw(); }; };
    on('[data-d]', () => photo.dof = !photo.dof); on('[data-fm]', () => stepFocal(-1)); on('[data-fp]', () => stepFocal(1));
    on('[data-zm]', () => photo.focus = Math.max(2, photo.focus / 1.25)); on('[data-zp]', () => photo.focus = Math.min(2000, photo.focus * 1.25));
    on('[data-k]', () => bar.onKey?.()); on('[data-l]', () => photo.play = photo.play ? null : (photo.path.length >= 2 ? { t: 0 } : null)); on('[data-x]', () => { photo.path.length = 0; photo.play = null; });
    on('[data-r]', () => photo.hires = photo.hires >= 3 ? 1 : photo.hires + 1); on('[data-h]', () => photo.hideBar = true);
    bar.classList.toggle('hidden', photo.hideBar); };
  bar.redraw = draw; draw(); parent.appendChild(bar); return bar;
}

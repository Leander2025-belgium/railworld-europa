// 7.2 (P3): fotomodus-uitbreiding. Filters (live op het canvas en in de opgeslagen foto), vignet en bijschrift.
// Toetsen in fotomodus: 1-7 filter, 0 vignet, 9 bijschrift, Enter foto opslaan. Ook klikbaar via de fotobalk.
export const FILTERS = [
  ['none', 'Geen', ''], ['warm', 'Warm', 'sepia(0.22) saturate(1.15) brightness(1.03)'], ['cool', 'Koel', 'hue-rotate(-12deg) saturate(0.9) brightness(1.02)'],
  ['bw', 'Zwart-wit', 'grayscale(1) contrast(1.12)'], ['sepia', 'Sepia', 'sepia(0.85) contrast(1.05)'], ['vivid', 'Levendig', 'saturate(1.45) contrast(1.08)'], ['film', 'Film', 'contrast(1.18) saturate(0.82) brightness(0.96) sepia(0.12)']];
export const photo = { filter: 0, vignette: false, caption: false };
export const cssFilter = () => FILTERS[photo.filter]?.[2] || '';
export function applyLive(canvas, active) { if (canvas) canvas.style.filter = active ? cssFilter() : ''; }
// sneltoetsen; geeft true als er iets veranderde
export function photoKeys(I) {
  let ch = false; for (let i = 1; i <= FILTERS.length; i++) if (I.hit('Digit' + i)) { photo.filter = i - 1; ch = true; }
  if (I.hit('Digit0')) { photo.vignette = !photo.vignette; ch = true; } if (I.hit('Digit9')) { photo.caption = !photo.caption; ch = true; } return ch;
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
  const draw = () => { bar.innerHTML = FILTERS.map(([id, name], i) => `<button data-f="${i}" class="${i === photo.filter ? 'on' : ''}">${i + 1} ${name}</button>`).join('') + `<button data-v class="${photo.vignette ? 'on' : ''}">0 Vignet</button><button data-c class="${photo.caption ? 'on' : ''}">9 Bijschrift</button><button data-s class="primary">⏎ Foto</button>`;
    bar.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { photo.filter = +b.dataset.f; draw(); }); bar.querySelector('[data-v]').onclick = () => { photo.vignette = !photo.vignette; draw(); };
    bar.querySelector('[data-c]').onclick = () => { photo.caption = !photo.caption; draw(); }; bar.querySelector('[data-s]').onclick = onSave; };
  bar.redraw = draw; draw(); parent.appendChild(bar); return bar;
}

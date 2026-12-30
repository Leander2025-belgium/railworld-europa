// Procedurele PBR-texturen (albedo + normal + roughness) gegenereerd op canvas.
import * as THREE from 'three';
import { PIX, sizeOf } from './texgen.js';

const cache = new Map();
let SIZE = 512;
export function setTextureSize(s) { SIZE = s; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
// 10.2 Instant Loading: de pixels komen uit texgen.js (zonder DOM), zodat ze ook vooraf in een Web Worker berekend kunnen
// worden (prefetchTextures); hier worden ze op canvassen gezet. Zelfde bytes als 10.1 (zie tests/load102.test.mjs).
function fromData(d) {
  const mk = (arr) => { const c = canvas(d.w, d.h), g = c.getContext('2d'), img = g.createImageData(d.w, d.h); img.data.set(arr.length > img.data.length ? arr.subarray(0, img.data.length) : arr); g.putImageData(img, 0, 0); return c; };
  return { map: tex(mk(d.a)), roughnessMap: tex(mk(d.r), false), normalMap: tex(mk(d.n), false) };
}
const PRE = new Map(); // naam|grootte → bytes uit de worker
const pixels = (name, S) => { const k = name + '|' + S, d = PRE.get(k); if (d) { PRE.delete(k); return d; } return PIX[name](S); };
const GEN = {
  sleepers(S) {
    const b = fromData(pixels('ballast', S)); // ballast als basis + betonnen dwarsligger in het midden van de tegel (v = 0.6 m)
    const c = canvas(S, S / 2), g = c.getContext('2d'); g.drawImage(b.map.image, 0, 0, S, S / 2);
    g.fillStyle = '#9d988f'; g.fillRect(S * 0.03, S * 0.06, S * 0.94, S * 0.2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(S * 0.03, S * 0.24, S * 0.94, S * 0.02);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${90 + Math.random() * 40},${88 + Math.random() * 40},${84 + Math.random() * 40},.4)`; g.fillRect(S * 0.03 + Math.random() * S * 0.94, S * 0.06 + Math.random() * S * 0.2, 2, 2); }
    g.fillStyle = '#2d2b29'; for (const x of [0.225, 0.745]) g.fillRect(S * x, S * 0.08, S * 0.03, S * 0.16);
    return { map: tex(c), roughnessMap: null, normalMap: null };
  },
};
for (const n of Object.keys(PIX)) GEN[n] = (S) => fromData(pixels(n, S));
export function getSet(name) {
  if (!cache.has(name)) cache.set(name, GEN[name](sizeOf(name, SIZE)));
  return cache.get(name);
}
export function pbr(name, opts = {}) {
  const s = getSet(name); const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap || null, roughnessMap: s.roughnessMap || null, roughness: opts.roughness ?? 1, metalness: opts.metalness ?? 0, color: opts.color ?? 0xffffff, side: opts.side ?? THREE.FrontSide });
  if (s.normalMap && opts.normalScale) m.normalScale.set(opts.normalScale, opts.normalScale);
  return m;
}
// tekst-textuur (stationsborden, displays)
export function textTexture(text, o = {}) {
  const w = o.w || 1024, h = o.h || 192, c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = o.bg || '#0a3d91'; g.fillRect(0, 0, w, h);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = o.bw || 12; g.strokeRect((o.bw || 12) / 2, (o.bw || 12) / 2, w - (o.bw || 12), h - (o.bw || 12)); }
  g.fillStyle = o.fg || '#fff'; g.font = `${o.weight || 700} ${o.size || Math.round(h * 0.55)}px ${o.font || '"DB Sans","Helvetica Neue",Helvetica,Arial,sans-serif'}`;
  g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
  const lines = String(text).split('\n'); lines.forEach((ln, i) => g.fillText(ln, o.align === 'left' ? (o.pad || 30) : w / 2, h / 2 + (i - (lines.length - 1) / 2) * (o.size || h * 0.55) * 1.15 + (o.dy || 3)));
  const t = tex(c, true, false); t.anisotropy = 4; return t;
}
export function canvasTexture(w, h, draw, srgb = true) { const c = canvas(w, h); draw(c.getContext('2d'), w, h); return tex(c, srgb, false); }
export function radialDot() { return canvasTexture(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }); }

// 10.2 Instant Loading: procedurele texturen op de achtergrond voorberekenen (Web Worker), terwijl de rit opgebouwd wordt.
// getSet() gebruikt het resultaat als het er is en rekent anders zelf (zelfde bytes). Zonder workers: niets.
export function prefetchTextures(names = Object.keys(PIX)) {
  if (typeof Worker === 'undefined') return Promise.resolve(0); const todo = names.filter(n => PIX[n] && !cache.has(n) && !PRE.has(n + '|' + sizeOf(n, SIZE))); if (!todo.length) return Promise.resolve(0);
  return new Promise((done) => { let w; try { w = new Worker(new URL('./texWorker.js', import.meta.url), { type: 'module' }); } catch (e) { return done(0); }
    let n = 0; const end = () => { try { w.terminate(); } catch (e) { } done(n); }; const to = setTimeout(end, 30000);
    w.onmessage = (e) => { const d = e.data; if (d?.done) { clearTimeout(to); end(); return; } if (d?.name && !cache.has(d.name)) { PRE.set(d.name + '|' + d.S, d); n++; } };
    w.onerror = () => { clearTimeout(to); end(); };
    w.postMessage({ jobs: todo.map(name => ({ name, S: sizeOf(name, SIZE) })) }); });
}

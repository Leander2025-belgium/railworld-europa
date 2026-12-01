// Procedurele PBR-texturen (albedo + normal + roughness) gegenereerd op canvas.
import * as THREE from 'three';
import { mulberry, vnoise, fbm } from '../core/util.js';

const cache = new Map();
let SIZE = 512;
export function setTextureSize(s) { SIZE = s; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
// hoogte (Float32Array) → normal map
function normalFromHeight(H, w, h, strength = 2) {
  const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hl = H[y * w + ((x - 1 + w) % w)], hr = H[y * w + ((x + 1) % w)], hu = H[((y - 1 + h) % h) * w + x], hd = H[((y + 1) % h) * w + x];
    let nx = (hl - hr) * strength, ny = (hu - hd) * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = nz * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return tex(c, false);
}
function fromFields(w, h, fn, nStrength = 2) {
  const ca = canvas(w, h), cr = canvas(w, h), ga = ca.getContext('2d'), gr = cr.getContext('2d');
  const A = ga.createImageData(w, h), Rr = gr.createImageData(w, h), H = new Float32Array(w * h);
  const out = { r: 0, g: 0, b: 0, h: 0, rough: 0.8 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    fn(x, y, out); const i = (y * w + x) * 4;
    A.data[i] = out.r; A.data[i + 1] = out.g; A.data[i + 2] = out.b; A.data[i + 3] = 255;
    const rv = Math.max(0, Math.min(255, out.rough * 255)); Rr.data[i] = rv; Rr.data[i + 1] = rv; Rr.data[i + 2] = rv; Rr.data[i + 3] = 255;
    H[y * w + x] = out.h;
  }
  ga.putImageData(A, 0, 0); gr.putImageData(Rr, 0, 0);
  return { map: tex(ca), roughnessMap: tex(cr, false), normalMap: normalFromHeight(H, w, h, nStrength) };
}
// tegelbare ruis
const tn = (x, y, p, s) => { const f = s; const a = vnoise(x * f, y * f), b = vnoise((x - p) * f, y * f), c = vnoise(x * f, (y - p) * f), d = vnoise((x - p) * f, (y - p) * f); const u = x / p, v = y / p; return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v; };
function tfbm(x, y, p, s, oct = 4) { let r = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { r += a * tn(x, y, p, s); n += a; s *= 2; a *= 0.5; } return r / n; }

const GEN = {
  ballast(S) {
    const rnd = mulberry(11); const stones = []; for (let i = 0; i < S * 5; i++) stones.push([rnd() * S, rnd() * S, 2 + rnd() * S / 70, rnd()]);
    const grid = new Map(); const C = 16; for (const st of stones) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const k = Math.floor((st[0] + ox) / C) + ',' + Math.floor((st[1] + oy) / C); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([st[0] + ox, st[1] + oy, st[2], st[3]]); } }
    return fromFields(S, S, (x, y, o) => {
      let best = 0, col = 0; const k0 = Math.floor(x / C), k1 = Math.floor(y / C);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = grid.get((k0 + a) + ',' + (k1 + b)); if (!l) continue; for (const st of l) { const d = Math.hypot(x - st[0], y - st[1]) / st[2]; if (d < 1) { const hh = Math.sqrt(1 - d * d); if (hh > best) { best = hh; col = st[3]; } } } }
      const n = tfbm(x, y, S, 0.05, 3); const base = 105 + col * 70 + n * 25; const warm = col > 0.7 ? 14 : 0;
      const sh = 0.55 + 0.45 * best; o.r = base * sh + warm; o.g = base * sh * 0.96; o.b = base * sh * 0.9; o.h = best; o.rough = 0.92;
    }, 3);
  },
  sleepers(S) {
    const b = GEN.ballast(S); // ballast als basis + betonnen dwarsligger in het midden van de tegel (v = 0.6 m)
    const c = canvas(S, S / 2), g = c.getContext('2d'); g.drawImage(b.map.image, 0, 0, S, S / 2);
    g.fillStyle = '#9d988f'; g.fillRect(S * 0.03, S * 0.06, S * 0.94, S * 0.2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(S * 0.03, S * 0.24, S * 0.94, S * 0.02);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${90 + Math.random() * 40},${88 + Math.random() * 40},${84 + Math.random() * 40},.4)`; g.fillRect(S * 0.03 + Math.random() * S * 0.94, S * 0.06 + Math.random() * S * 0.2, 2, 2); }
    g.fillStyle = '#2d2b29'; for (const x of [0.225, 0.745]) g.fillRect(S * x, S * 0.08, S * 0.03, S * 0.16);
    return { map: tex(c), roughnessMap: null, normalMap: null };
  },
  concrete(S) { return fromFields(S, S, (x, y, o) => { const n = tfbm(x, y, S, 0.02, 5), s = tfbm(x, y, S, 0.004, 2); const v = 150 + n * 40 - s * 30; o.r = v; o.g = v * 0.985; o.b = v * 0.96; o.h = n * 0.3; o.rough = 0.85 + n * 0.1; }, 1.5); },
  paving(S) { const t = S / 4; return fromFields(S, S, (x, y, o) => { const gx = x % t, gy = y % (t / 2); const joint = gx < 2 || gy < 2; const n = tfbm(x, y, S, 0.06, 3); const tile = Math.floor(x / t) * 7 + Math.floor(y / (t / 2)) * 3; const tv = ((tile * 37) % 17) / 17; const v = joint ? 95 : 155 + n * 22 + tv * 14; o.r = v; o.g = v * 0.98; o.b = v * 0.95; o.h = joint ? 0 : 0.6 + n * 0.1; o.rough = joint ? 1 : 0.8; }, 2.5); },
  asphalt(S) { return fromFields(S, S, (x, y, o) => { const n = tfbm(x, y, S, 0.08, 4), s = tfbm(x, y, S, 0.01, 2); const sp = vnoise(x * 0.9, y * 0.9) > 0.82 ? 25 : 0; const v = 58 + n * 22 + sp - s * 10; o.r = v; o.g = v; o.b = v * 1.03; o.h = n; o.rough = 0.88; }, 1.5); },
  brick(S) { const bw = S / 8, bh = S / 20; return fromFields(S, S, (x, y, o) => { const row = Math.floor(y / bh), off = (row % 2) * bw / 2; const gx = (x + off) % bw, gy = y % bh; const mortar = gx < 2.5 || gy < 2.5; const id = Math.floor((x + off) / bw) * 13 + row * 7; const tv = ((id * 2654435761) >>> 0) % 100 / 100; const n = tfbm(x, y, S, 0.08, 3); if (mortar) { o.r = 175; o.g = 168; o.b = 158; o.h = 0; o.rough = 0.95; } else { o.r = 150 + tv * 50 + n * 20; o.g = 70 + tv * 25 + n * 12; o.b = 52 + tv * 18 + n * 10; o.h = 0.6 + n * 0.2; o.rough = 0.85; } }, 3); },
  plaster(S) { return fromFields(S, S, (x, y, o) => { const n = tfbm(x, y, S, 0.08, 5); const v = 222 + n * 22; o.r = v; o.g = v * 0.985; o.b = v * 0.95; o.h = n; o.rough = 0.92; }, 1.2); },
  roofTiles(S) { const rh = S / 16, tw = S / 10; return fromFields(S, S, (x, y, o) => { const row = Math.floor(y / rh), off = (row % 2) * tw / 2; const gy = (y % rh) / rh, gx = ((x + off) % tw) / tw; const shade = 0.65 + 0.35 * gy; const edge = gx < 0.04 ? 0.6 : 1; const n = tfbm(x, y, S, 0.05, 3); const tv = (((Math.floor((x + off) / tw) * 31 + row * 17) * 2654435761) >>> 0) % 100 / 100; o.r = (200 + tv * 30 + n * 25) * shade * edge; o.g = (200 + tv * 25 + n * 20) * shade * edge; o.b = (200 + n * 20) * shade * edge; o.h = gy * edge; o.rough = 0.75; }, 4); },
  metal(S) { return fromFields(S, S, (x, y, o) => { const n = tfbm(x, y, S, 0.03, 4); const seam = (x % (S / 4)) < 2 ? 0.6 : 1; const v = (190 + n * 25) * seam; o.r = v; o.g = v; o.b = v; o.h = seam < 1 ? 0 : 0.5; o.rough = 0.45 + n * 0.2; }, 1.5); },
  grass(S) { return fromFields(S, S, (x, y, o) => { const n = tfbm(x, y, S, 0.05, 4), m = tfbm(x + 50, y, S, 0.012, 3); const blade = vnoise(x * 0.7, y * 0.25); o.r = 200 + n * 40 - blade * 30 + m * 20; o.g = 210 + n * 35 - blade * 25; o.b = 190 + n * 30 - blade * 40; o.h = blade; o.rough = 0.95; }, 2); },
  wood(S) { return fromFields(S, S, (x, y, o) => { const plank = Math.floor(y / (S / 6)); const n = tfbm(x * 0.2 + plank * 30, y * 3, S, 0.05, 3); const gap = (y % (S / 6)) < 2; const v = gap ? 40 : 120 + n * 60 + (plank % 3) * 8; o.r = v; o.g = v * 0.7; o.b = v * 0.45; o.h = gap ? 0 : 0.5 + n * 0.3; o.rough = 0.8; }, 2); },
  tactile(S) { return fromFields(S, S / 4, (x, y, o) => { const gx = x % 16 - 8, gy = y % 16 - 8; const d = Math.hypot(gx, gy); const dot = d < 4 ? Math.sqrt(1 - (d / 4) ** 2) : 0; o.r = 235; o.g = 235; o.b = 232; o.h = dot; o.rough = 0.7; }, 4); },
};
export function getSet(name) {
  if (!cache.has(name)) cache.set(name, GEN[name](name === 'tactile' ? 128 : name === 'ballast' || name === 'sleepers' ? 256 : SIZE));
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

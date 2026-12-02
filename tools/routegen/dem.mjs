// Hoogtegegevens: Terrarium-tegels (AWS Open Data 'elevation-tiles-prod', o.a. SRTM/GMTED/EU-DEM; zie LICENSES.md).
// Tegels worden lokaal gecachet in tools/cache/dem/z/x/y.png. Eigen minimale PNG-decoder (geen afhankelijkheden).
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
export function decodePNG(buf) {
  let o = 8, w = 0, h = 0, ct = 0, bd = 0; const idat = [];
  while (o < buf.length) { const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; } else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break; o += 12 + len; }
  if (bd !== 8 || (ct !== 2 && ct !== 6)) throw new Error('PNG-type niet ondersteund ' + bd + '/' + ct);
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = out.subarray(y * stride, (y + 1) * stride), up = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? row[x - bpp] : 0, b = up ? up[x] : 0, c = up && x >= bpp ? up[x - bpp] : 0; let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[x] = v & 255; } }
  const hts = new Float32Array(w * h); for (let i = 0; i < w * h; i++) hts[i] = out[i * bpp] * 256 + out[i * bpp + 1] + out[i * bpp + 2] / 256 - 32768;
  return { w, h, hts };
}
export class DEM {
  constructor(cacheDir, z = 12) { this.dir = cacheDir; this.z = z; this.tiles = new Map(); this.fetched = 0; this.cached = 0; }
  key(x, y) { return x + '/' + y; }
  async ensure(x, y) {
    const k = this.key(x, y); if (this.tiles.has(k)) return; const f = path.join(this.dir, String(this.z), String(x), y + '.png');
    let buf = null;
    if (fs.existsSync(f)) { buf = fs.readFileSync(f); this.cached++; }
    else { for (let a = 0; a < 4 && !buf; a++) { try { const r = await fetch(`${URL}/${this.z}/${x}/${y}.png`); if (!r.ok) throw new Error('HTTP ' + r.status); buf = Buffer.from(await r.arrayBuffer()); } catch (e) { if (a === 3) throw e; await new Promise(r => setTimeout(r, 800 * (a + 1))); } }
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); this.fetched++; }
    this.tiles.set(k, decodePNG(buf));
  }
  px(lon, lat) { const n = 2 ** this.z, x = (lon + 180) / 360 * n, lr = lat * Math.PI / 180, y = (1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2 * n; return [x * 256, y * 256]; }
  async prefetch(lonlats) { const need = new Set(); for (const [lo, la] of lonlats) { const [X, Y] = this.px(lo, la); for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) need.add(Math.floor((X + dx) / 256) + '/' + Math.floor((Y + dy) / 256)); }
    const list = [...need].filter(k => !this.tiles.has(k)); for (let i = 0; i < list.length; i += 16) await Promise.all(list.slice(i, i + 16).map(k => { const [x, y] = k.split('/').map(Number); return this.ensure(x, y); })); }
  rawAt(X, Y) { const tx = Math.floor(X / 256), ty = Math.floor(Y / 256), t = this.tiles.get(tx + '/' + ty); if (!t) return null; return t.hts[(Math.floor(Y) - ty * 256) * 256 + (Math.floor(X) - tx * 256)]; }
  at(lon, lat) { const [X, Y] = this.px(lon, lat); const x0 = Math.floor(X - 0.5), y0 = Math.floor(Y - 0.5), fx = X - 0.5 - x0, fy = Y - 0.5 - y0;
    const a = this.rawAt(x0, y0), b = this.rawAt(x0 + 1, y0), c = this.rawAt(x0, y0 + 1), d = this.rawAt(x0 + 1, y0 + 1); if (a === null || b === null || c === null || d === null) return null;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; }
}

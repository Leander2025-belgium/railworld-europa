// Echt hoogtemodel van een route (puur; draait in worker en hoofdthread).
// Fijn raster: 1-km-tegels met 21×21 punten (50 m) rond het spoor; grof raster (400 m) tot ~16 km voor de horizon.
// Waarden: Int16 = hoogte × scale (base64 in de routedata, gegenereerd door tools/routegen uit Terrarium-DEM).
function b64i16(s) {
  const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
  const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int16Array(u8.buffer);
}
export class DemGrid {
  constructor(d) {
    this.T = d.tile; this.n = d.n; this.k = 1 / d.scale; this.step = d.tile / (d.n - 1); this.src = d.tiles; this.cache = new Map();
    const f = d.far; this.far = { ...f, h: b64i16(f.data) };
  }
  tile(tx, tz) { const key = tx + ',' + tz; let t = this.cache.get(key); if (t === undefined) { const s = this.src[key]; t = s ? b64i16(s) : null; this.cache.set(key, t); } return t; }
  fine(x, z) {
    const tx = Math.floor(x / this.T), tz = Math.floor(z / this.T), t = this.tile(tx, tz); if (!t) return null;
    const u = (x - tx * this.T) / this.step, v = (z - tz * this.T) / this.step, n = this.n; const c0 = Math.min(n - 2, Math.floor(u)), r0 = Math.min(n - 2, Math.floor(v)), fu = u - c0, fv = v - r0;
    const H = (r, c) => t[r * n + c];
    return ((H(r0, c0) * (1 - fu) + H(r0, c0 + 1) * fu) * (1 - fv) + (H(r0 + 1, c0) * (1 - fu) + H(r0 + 1, c0 + 1) * fu) * fv) * this.k;
  }
  coarse(x, z) {
    const f = this.far, u = (x - f.x0) / f.step, v = (z - f.z0) / f.step; if (u < 0 || v < 0 || u > f.nx - 1 || v > f.nz - 1) return null;
    const c0 = Math.min(f.nx - 2, Math.floor(u)), r0 = Math.min(f.nz - 2, Math.floor(v)), fu = u - c0, fv = v - r0, H = (r, c) => f.h[r * f.nx + c];
    return ((H(r0, c0) * (1 - fu) + H(r0, c0 + 1) * fu) * (1 - fv) + (H(r0 + 1, c0) * (1 - fu) + H(r0 + 1, c0 + 1) * fu) * fv) * this.k;
  }
  at(x, z) { const a = this.fine(x, z); return a !== null ? a : this.coarse(x, z); }
}

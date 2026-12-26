import { _t } from '../core/i18n.js';
// Echt landgebruik langs de route (OpenStreetMap via Overture Maps, ODbL), voorbewerkt door
// tools/import/landcover_raster.mjs: wereldtegels van 512 m met cellen van 8 m (klasse + perceelvariant).
// Puur (geen DOM/three): draait in de hoofdthread én in de terreinworker.
export const LC = { none: 0, farmland: 1, meadow: 2, forest: 3, residential: 6, industrial: 7, water: 8, wetland: 9, orchard: 10, scrub: 11, sand: 12, rock: 13, park: 14, railway: 15, road: 16, cemetery: 17, snow: 18, farmyard: 19, construction: 20, vineyard: 21, garden: 22, sport: 23, paved: 25, moss: 26 };
export class LandCover {
  constructor(buf) { // buf: ArrayBuffer (ontpakt)
    const dv = new DataView(buf), n = dv.getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    this.buf = buf; this.head = head; this.T = head.tile; this.C = head.cell; this.N = this.T / this.C; this.body = new Uint8Array(buf, 4 + n); this.idx = new Map(head.tiles.map((k, i) => [k, i]));
    this.source = head.source; this._k = null; this._o = -1;
  }
  off(x, z) { const tx = Math.floor(x / this.T), tz = Math.floor(z / this.T); const k = tx * 100003 + tz; if (k !== this._k) { this._k = k; const i = this.idx.get(tx + ',' + tz); this._o = i === undefined ? -1 : i * this.N * this.N * 2; } if (this._o < 0) return -1;
    const gx = Math.floor(x / this.C) - tx * this.N, gz = Math.floor(z / this.C) - tz * this.N; return this._o + gz * this.N + gx; }
  at(x, z) { const o = this.off(x, z); return o < 0 ? 0 : this.body[o]; }
  variant(x, z) { const o = this.off(x, z); return o < 0 ? 0 : this.body[o + this.N * this.N]; }
  has(x, z) { return this.off(x, z) >= 0; }
  // aandeel van klasse(n) in een straal (grof, 3×3 monsters)
  share(x, z, r, set) { let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (set.has(this.at(x + i * r, z + j * r))) n++; return n / 9; }
}
export async function gunzip(resp) {
  if (typeof DecompressionStream !== 'undefined') { const ds = resp.body.pipeThrough(new DecompressionStream('gzip')); return await new Response(ds).arrayBuffer(); }
  throw new Error(_t('DecompressionStream niet beschikbaar'));
}
// laadt raster + objecten (gebouwen, wegen, waterlijnen); bij ontbreken: null (procedureel terrein blijft werken)
export async function loadLandCover(id, base) {
  const get = async (f) => { const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 30000); try { const r = await fetch(new URL('data/world/lc/' + id + f, base), { signal: ac.signal }); if (!r.ok) return null; const ab = await r.arrayBuffer(); return ab; } finally { clearTimeout(to); } };
  try {
    const [lc, ft] = await Promise.all([get('.lc.gz'), get('.feat.gz')]); if (!lc) return null;
    const un = async (ab) => { const u8 = new Uint8Array(ab); if (u8[0] === 0x1f && u8[1] === 0x8b) return gunzip(new Response(ab)); return ab; }; // server kan al ontpakt hebben
    const buf = await un(lc); const feat = ft ? JSON.parse(new TextDecoder().decode(await un(ft))) : null;
    return { lc: new LandCover(buf), buf, feat };
  } catch (e) { console.warn('landgebruik niet geladen:', e.message || e); return null; }
}
// regionale profielen: bepaalt boomsoorten, gevelstijl, hagen
export function regionOf(routeId, lat) {
  if (/albula|garmisch|innsbruck/.test(routeId)) return lat > 47.3 ? 'alpine-low' : 'alpine';
  if (/oostende|antwerpen/.test(routeId)) return 'flanders';
  if (/brussel-koeln/.test(routeId)) return 'flanders';
  if (/luxembourg/.test(routeId)) return 'ardennes';
  if (/kobenhavn/.test(routeId)) return 'denmark';
  return 'germany-north';
}

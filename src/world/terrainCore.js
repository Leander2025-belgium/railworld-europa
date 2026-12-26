// Terreinhoogte en -kleur (puur; draait ook in een Web Worker).
// Spoordijk/insnijding met taluds 1:1,6, vlakke stations/emplacementen, rivierbeddingen, glooiend landschap.
import { clamp, lerp, smooth, fbm, vnoise, hash2 } from '../core/util.js';
import { LandCover, LC } from './landcover.js';
import { CompositeLandCover } from './continental.js';

const SEASON = {
  spring: { grass: [0.33, 0.50, 0.19], crops: [[0.78, 0.70, 0.20], [0.40, 0.62, 0.24], [0.45, 0.34, 0.22], [0.50, 0.66, 0.30]], forest: [0.22, 0.32, 0.14] },
  summer: { grass: [0.30, 0.44, 0.18], crops: [[0.60, 0.53, 0.33], [0.27, 0.40, 0.16], [0.56, 0.50, 0.32], [0.36, 0.46, 0.20]], forest: [0.20, 0.28, 0.13] },
  autumn: { grass: [0.40, 0.46, 0.22], crops: [[0.43, 0.33, 0.23], [0.66, 0.58, 0.40], [0.38, 0.30, 0.22], [0.52, 0.52, 0.30]], forest: [0.30, 0.24, 0.12] },
  winter: { grass: [0.40, 0.43, 0.31], crops: [[0.36, 0.30, 0.25], [0.44, 0.42, 0.33], [0.33, 0.28, 0.23], [0.40, 0.40, 0.30]], forest: [0.22, 0.22, 0.17] }
};
const lin = c => c.map(v => Math.pow(v, 2.2));
const _LCO = [0, 0, 0, 0];
// 9.0: zomerpalet gedempt naar luchtfoto-albedo (rijpe tarwe is beige-oker, geen felgeel; bieten/maïs donkergroen)
// gewaskleuren per seizoen: tarwe, maïs, aardappel, suikerbiet, gerst, grasland, geploegd, groenten  (rows: rijenstructuur zichtbaar)
const LCS = {
  spring: { crop: [[0.38, 0.56, 0.22], [0.44, 0.36, 0.26], [0.46, 0.38, 0.28], [0.42, 0.34, 0.25], [0.42, 0.60, 0.24], [0.36, 0.56, 0.22], [0.45, 0.36, 0.26], [0.40, 0.52, 0.26]], rows: [1, 1, 1, 1, 1, 0, 1, 1], hay: [0.40, 0.58, 0.22], floor: [0.24, 0.30, 0.15], lawn: [0.32, 0.54, 0.21], lawn2: [0.28, 0.56, 0.19], reed: [0.40, 0.50, 0.26], orchard: [0.38, 0.54, 0.22], scrub: [0.30, 0.40, 0.18], alp: [0.42, 0.50, 0.26] },
  summer: { crop: [[0.60, 0.53, 0.33], [0.25, 0.38, 0.15], [0.29, 0.40, 0.18], [0.24, 0.36, 0.15], [0.64, 0.58, 0.39], [0.30, 0.42, 0.18], [0.40, 0.33, 0.25], [0.31, 0.42, 0.19]], rows: [1, 1, 1, 1, 1, 0, 1, 1], hay: [0.45, 0.47, 0.26], floor: [0.22, 0.26, 0.13], lawn: [0.28, 0.44, 0.18], lawn2: [0.26, 0.52, 0.17], reed: [0.44, 0.50, 0.28], orchard: [0.32, 0.48, 0.18], scrub: [0.30, 0.38, 0.17], alp: [0.40, 0.48, 0.24] },
  autumn: { crop: [[0.62, 0.54, 0.36], [0.62, 0.54, 0.30], [0.44, 0.36, 0.26], [0.30, 0.40, 0.18], [0.56, 0.50, 0.36], [0.36, 0.48, 0.20], [0.42, 0.32, 0.22], [0.40, 0.44, 0.24]], rows: [1, 1, 1, 1, 1, 0, 1, 1], hay: [0.42, 0.48, 0.22], floor: [0.34, 0.24, 0.12], lawn: [0.32, 0.46, 0.19], lawn2: [0.28, 0.48, 0.18], reed: [0.56, 0.48, 0.30], orchard: [0.42, 0.42, 0.20], scrub: [0.42, 0.32, 0.16], alp: [0.48, 0.42, 0.24] },
  winter: { crop: [[0.40, 0.44, 0.30], [0.38, 0.32, 0.25], [0.36, 0.30, 0.24], [0.36, 0.30, 0.24], [0.40, 0.42, 0.30], [0.40, 0.44, 0.30], [0.34, 0.28, 0.22], [0.38, 0.38, 0.28]], rows: [1, 1, 1, 1, 1, 0, 1, 1], hay: [0.42, 0.44, 0.32], floor: [0.24, 0.22, 0.16], lawn: [0.38, 0.42, 0.30], lawn2: [0.36, 0.42, 0.29], reed: [0.52, 0.46, 0.34], orchard: [0.40, 0.42, 0.31], scrub: [0.32, 0.30, 0.22], alp: [0.46, 0.44, 0.36] }
};

export class TerrainCore {
  constructor(route, stations, lcBuf) {
    this.r = route; this.lc = lcBuf ? (lcBuf instanceof LandCover || lcBuf instanceof CompositeLandCover ? lcBuf : lcBuf.composite ? new CompositeLandCover(lcBuf, route) : new LandCover(lcBuf)) : null;
    this.st = stations; // [{s, half, len, layout, yard?:{side, lat0, lat1, len}}]
    this.rivers = route.rivers.map(rv => ({ ...rv, seg: rv.P.slice(0, -1).map((p, i) => { const q = rv.P[i + 1]; return { ax: p[0], az: p[1], bx: q[0], bz: q[1], minx: Math.min(p[0], q[0]) - rv.width, maxx: Math.max(p[0], q[0]) + rv.width, minz: Math.min(p[1], q[1]) - rv.width, maxz: Math.max(p[1], q[1]) + rv.width }; }) }));
    this.coarse = new Map();
  }
  // 9.3: binnen een showcasestad ligt het routeterrein iets lager; de stadslaag tekent er een eigen, exacte bodem over
  // (straten, voetpaden en pleinen liggen zo nooit onder het grovere terreinnet). Niet in de spoorcorridor of stationszones.
  cityDip(x, z) {
    const R = this.cityRects; if (!R || !R.length) return 0; let edge = 0; for (const b of R) if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) edge = Math.max(edge, Math.min(1, Math.min(x - b[0], b[2] - x, z - b[1], b[3] - z) / 80)); if (!edge) return 0;
    const n = this.r.nearest(x, z, 3); if (!n) return edge; const al = Math.abs(n.lat), ch = this.corridorHalf(n.s, Math.sign(n.lat) || 1);
    for (const st of this.st) if (st.layout && st.layout !== 'yard' && st.layout !== 'siding' && Math.abs(n.s - st.s) < st.len / 2 + 80 && al < st.half + 90) return 0;
    return edge * Math.max(0, Math.min(1, (al - ch - 12) / 18));
  }
  near(x, z) {
    const r = this.r.nearest(x, z, 7); if (r) return r;
    const C = 600, k = Math.floor(x / C) + ',' + Math.floor(z / C);
    if (!this.coarse.has(k)) { const q = this.r.nearest((Math.floor(x / C) + 0.5) * C, (Math.floor(z / C) + 0.5) * C, 40) || { s: 0, lat: 9999, dist: 9999 }; this.coarse.set(k, { s: q.s, lat: q.lat, dist: 9999 }); }
    return this.coarse.get(k);
  }
  corridorHalf(s, side) {
    let h = 6.9;
    for (const st of this.st) {
      const d = Math.abs(s - st.s); if (d > st.len / 2 + 450) continue;
      const k = 1 - smooth(st.len / 2 + 120, st.len / 2 + 450, d);
      h = Math.max(h, lerp(6.9, st.half, k));
      if (st.yard && st.yard.side === side && d < st.yard.len / 2) h = Math.max(h, st.yard.lat1 * (1 - smooth(st.yard.len / 2 - 300, st.yard.len / 2, d)) + 6.9);
      if (st.hall && st.hall.side === side && d < st.hall.len / 2 + 40) h = Math.max(h, st.hall.lat1 * (1 - smooth(st.hall.len / 2, st.hall.len / 2 + 40, d))); // 10.0: betreedbaar stationsgebouw + plein
      if (st.halls) for (const hh of st.halls) if (hh.side === side && d < hh.len / 2 + 40) h = Math.max(h, hh.lat1 * (1 - smooth(hh.len / 2, hh.len / 2 + 40, d))); // 10.0: extra vlakke zones (Oostende: busstation + plein)
      if (st.sid && st.sid.side === side && d < st.sid.len / 2 + 30) h = Math.max(h, st.sid.lat1 * (1 - smooth(st.sid.len / 2, st.sid.len / 2 + 30, d)) + 1); // 9.0: echte zijsporen
    }
    return h;
  }
  // 9.0: breedte van het grind (alleen echte sporen en perrons, per kant) – smaller dan corridorHalf, dat ook de vlakke stationszone omvat
  ballastHalf(s, side) {
    let h = 6.9;
    for (const st of this.st) {
      const d = Math.abs(s - st.s); if (d > st.len / 2 + 450) continue;
      const k = 1 - smooth(st.len / 2 + 60, st.len / 2 + 300, d), b = st.bal ? st.bal[side > 0 ? 1 : 0] : st.half;
      h = Math.max(h, lerp(6.9, Math.max(6.9, b), k));
      if (st.yard && st.yard.side === side && d < st.yard.len / 2) h = Math.max(h, st.yard.lat1 * (1 - smooth(st.yard.len / 2 - 300, st.yard.len / 2, d)) + 6.9);
      if (st.sid && st.sid.side === side && d < st.sid.len / 2 + 30) h = Math.max(h, st.sid.lat1 * (1 - smooth(st.sid.len / 2, st.sid.len / 2 + 30, d)) + 1);
    }
    return h;
  }
  amp(s) { const km = s / 1000; let a = 7; if (km > 88 && km < 135) a = 16; if (km < 16 || km > 165) a = 2.5; for (const st of this.st) if (st.layout !== 'siding' && Math.abs(st.s - s) < 2500) a = Math.min(a, st.layout === 'hbf' ? 1 : 4); return a; }
  river(x, z) {
    let best = null;
    for (const rv of this.rivers) for (const g of rv.seg) {
      if (x < g.minx - 80 || x > g.maxx + 80 || z < g.minz - 80 || z > g.maxz + 80) continue;
      const dx = g.bx - g.ax, dz = g.bz - g.az, l2 = dx * dx + dz * dz; const t = clamp(((x - g.ax) * dx + (z - g.az) * dz) / l2, 0, 1);
      const d = Math.hypot(x - g.ax - dx * t, z - g.az - dz * t); if (!best || d < best.d) best = { d, rv };
    }
    return best;
  }
  natural(x, z, n) {
    if (this.r.dem) { const h = this.r.dem.at(x, z); if (h !== null) return h + (fbm(x * 0.02, z * 0.02, 2) - 0.5) * 0.8; } // echte hoogte + fijn reliëf (< 1 m)
    const base = this.r.elev(n.s) - 0.7;
    const a = this.amp(n.s);
    const hills = (fbm(x * 0.00055 + 31, z * 0.00055 - 7, 4) - 0.5) * 2 * a * 1.6 + (fbm(x * 0.004, z * 0.004, 2) - 0.5) * 2.2;
    return base + hills * smooth(40, 650, Math.abs(n.lat));
  }
  height(x, z) {
    const n = this.near(x, z), lat = n.lat, al = Math.abs(lat);
    let h = this.natural(x, z, n);
    if (this.lc && al > 9) { const w = this.waterDepth(x, z); if (w > 0) h -= w * smooth(9, 17, al); }
    const rv = this.river(x, z);
    let water = false;
    if (rv && rv.d < rv.rv.width / 2 + 70) { const bed = rv.rv.level - 2.8; const k = smooth(rv.rv.width / 2 - 4, rv.rv.width / 2 + 70, rv.d); h = lerp(bed, Math.max(h, rv.rv.level + 0.8), k); water = rv.d < rv.rv.width / 2; }
    if (al < 900) {
      const half = this.corridorHalf(n.s, Math.sign(lat) || 1);
      const fy = this.r.elev(n.s) - 0.7;
      const tun = this.r.tunnels && this.r.tunnelAt(n.s);
      if (tun && !this.inHallZone(n.s, Math.sign(lat) || 1, al)) { // tunnel: terrein blijft staan; minimaal ~8 m dekking boven de buis (ondiepe/stedelijke tunnels)
        const ramp = Math.min(n.s - tun.s0, tun.s1 - n.s); const cover = fy + 0.7 + 8.5, k = (1 - smooth(10, 34, al)) * smooth(0, 25, ramp);
        if (h < cover) h = lerp(h, cover, k);
        return h;
      }
      const br = this.r.bridges && this.r.bridgeAt(n.s, -8);
      if (br && h < fy - 2.5 && al < 60) { // brug: dal/water onder het dek niet ophogen
        return Math.min(h, fy - 4);
      }
      if (!(water || (rv && rv.d < rv.rv.width / 2 + 12))) {
        if (al < half) { h = fy; const ze = this.hallElev(n.s, Math.sign(lat) || 1, al); if (ze != null) h = Math.min(h, ze - 0.75); } /* RC2+: onder hal + plein vlak op stationshoogte (halvloer = spoorhoogte van het station, niet van het spoor ernaast: Hamburg Hbf helt) */
        else { const diff = h - fy, k = al - half, need = Math.abs(diff) * 1.6; if (k < need) h = fy + Math.sign(diff) * k / 1.6; }
      }
    }
    return h;
  }
  // OSM-water (raster): verlaging van het maaiveld zodat er een wateroppervlak in past (sloten ondieper)
  waterDepth(x, z) { const lc = this.lc; if (!lc.has(x, z)) return 0; let n = 0, dsum = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = x + i * 5, Z = z + j * 5; if (lc.at(X, Z) === LC.water) { n++; dsum += lc.variant(X, Z) === 1 ? 1.1 : 1.9; } } return n ? dsum / 9 : 0; }
  // kleur + materiaal per landgebruikklasse (lineair RGB, materiaal: 1 gras, 2 bodem/verhard, 3 water, 4 akker met rijen, 5 bos, 6 kale akker/zand, 7 rots)
  lcColor(cls, v, season, out) {
    const P = SEASON[season] || SEASON.summer, S = LCS[season] || LCS.summer; let c, m = 1;
    switch (cls) {
      case LC.farmland: { const k = v % S.crop.length; c = S.crop[k]; m = S.rows[k] ? 4 : 6; break; }
      case LC.meadow: c = v & 1 ? P.grass : S.hay; break;
      case LC.forest: c = S.floor; m = 5; break;
      case LC.residential: c = [0.34, 0.40, 0.27]; break;
      case LC.garden: case LC.park: case LC.cemetery: c = S.lawn; break;
      case LC.sport: c = v & 2 ? [0.48, 0.30, 0.22] : S.lawn2; m = v & 2 ? 2 : 1; break;
      case LC.industrial: c = [0.44, 0.43, 0.41]; m = 2; break;
      case LC.paved: c = [0.40, 0.39, 0.37]; m = 2; break;
      case LC.railway: c = v % 4 === 0 ? [0.42, 0.42, 0.34] : [0.33, 0.42, 0.21]; m = v % 4 === 0 ? 2 : 1; break; // spoorterrein: vooral begroeide taluds
      case LC.construction: c = [0.50, 0.42, 0.32]; m = 2; break;
      case LC.farmyard: c = [0.42, 0.40, 0.33]; m = 2; break;
      case LC.water: c = v === 1 ? [0.22, 0.30, 0.14] : [0.14, 0.17, 0.14]; m = v === 1 ? 1 : 3; break; // sloot: begroeide oever (water zelf = lint)
      case LC.wetland: c = S.reed; break;
      case LC.orchard: case LC.vineyard: c = S.orchard; m = 4; break;
      case LC.scrub: c = S.scrub; break;
      case LC.sand: c = [0.78, 0.72, 0.56]; m = 6; break;
      case LC.rock: c = [0.50, 0.48, 0.45]; m = 7; break;
      case LC.moss: c = S.alp; break;
      case LC.snow: c = [0.92, 0.93, 0.95]; m = 2; break;
      case LC.road: c = [0.31, 0.43, 0.19]; m = 1; break; // weg zelf = lint (osmFeatures); raster toont berm
      default: return null;
    }
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = m; return out;
  }
  color(x, z, h, season, snow) {
    const P = SEASON[season] || SEASON.summer; const n = this.near(x, z), al = Math.abs(n.lat);
    if (this.lc && al > this.corridorHalf(n.s, Math.sign(n.lat) || 1) + 1.5) { const cls = this.lc.at(x, z); if (cls) { const o = this.lcColor(cls, this.lc.variant(x, z), season, _LCO);
      if (o) { const v = fbm(x * 0.013, z * 0.013, 2); let c = [o[0] * (0.88 + v * 0.24), o[1] * (0.88 + v * 0.24), o[2] * (0.88 + v * 0.24)];
        if (cls !== LC.water && h > 700) c = this.alpine(c, x, z, h, season, v, n);
        if (snow > 0 && cls !== LC.water) { const s = clamp(snow * (0.85 + v * 0.3), 0, 1); c = c.map(q => lerp(q, 0.92, s)); } return lin(c); } } }
    let c = P.grass.slice();
    const v = fbm(x * 0.01, z * 0.01, 3); c = c.map((q, i) => q * (0.82 + v * 0.36));
    // akkers (gedraaid raster)
    const ang = vnoise(x * 0.00025, z * 0.00025) * 3.1, ca = Math.cos(ang), sa = Math.sin(ang);
    const u = x * ca - z * sa, w = x * sa + z * ca; const fx = Math.floor(u / 170), fz = Math.floor(w / 120);
    const fh = hash2(fx, fz); const isField = al > 25 && fh < 0.55 && fbm(x * 0.0009 + 5, z * 0.0009, 2) > 0.42;
    if (isField) { const crop = P.crops[Math.floor(hash2(fx + 7, fz - 3) * 4)]; const edge = Math.min((u / 170 - fx), 1 - (u / 170 - fx), (w / 120 - fz), 1 - (w / 120 - fz)); const rows = 0.93 + 0.07 * Math.sin(u * 2.2); c = crop.map(q => q * rows * (edge < 0.03 ? 0.85 : 1)); }
    const forest = this.forestDensity(x, z, al) * (h > 1600 ? this.treeLine(x, z, h) : 1);
    if (forest > 0.5) c = c.map((q, i) => lerp(q, P.forest[i], smooth(0.5, 0.7, forest)));
    // spoorwegterrein: grind/aarde
    if (al < this.corridorHalf(n.s, Math.sign(n.lat) || 1) + 1.5) c = [0.36, 0.33, 0.29];
    // oevers
    const rv = this.river(x, z); if (rv && rv.d < rv.rv.width / 2 + 14) c = c.map((q, i) => lerp(q, [0.55, 0.5, 0.38][i], 0.6));
    // stedelijk
    for (const st of this.st) { if (st.layout === 'hbf' && Math.abs(st.s - n.s) < 2200 && al < 1500) c = c.map((q, i) => lerp(q, [0.42, 0.42, 0.40][i], 0.45)); }
    if (h > 700 && al > this.corridorHalf(n.s, Math.sign(n.lat) || 1) + 1.5) c = this.alpine(c, x, z, h, season, v, n);
    if (snow > 0) { const s = clamp(snow * (0.85 + v * 0.3), 0, 1); c = c.map(q => lerp(q, 0.92, s)); }
    return lin(c);
  }
  // 8.0 (P1): bergen - hoogtezones en helling. Boomgrens (~1900 m), alpenweide, rotswanden op steile hellingen met
  // gelaagdheid, puin aan de voet, en een seizoensafhankelijke sneeuwgrens (alleen op hellingen waar sneeuw blijft liggen).
  alpine(c, x, z, h, season, v, n) {
    const d = 3, gx = (this.natural(x + d, z, n) - this.natural(x - d, z, n)) / (2 * d), gz = (this.natural(x, z + d, n) - this.natural(x, z - d, n)) / (2 * d), sl = Math.hypot(gx, gz);
    const jitter = (vnoise(x * 0.004, z * 0.004) - 0.5) * 160;
    const meadow = smooth(1750, 2050, h + jitter); if (meadow > 0) c = c.map((q, i) => lerp(q, [0.47, 0.5, 0.3][i] * (0.9 + v * 0.2), meadow * 0.75));
    const strata = 0.9 + 0.1 * Math.sin(h * 0.35 + vnoise(x * 0.02, z * 0.02) * 4);
    const rock = smooth(0.55, 0.95, sl) * smooth(700, 1300, h) + smooth(2300, 2700, h + jitter) * 0.6; if (rock > 0) c = c.map((q, i) => lerp(q, [0.47, 0.45, 0.42][i] * strata * (0.85 + v * 0.3), clamp(rock, 0, 1)));
    const scree = smooth(0.35, 0.55, sl) * (1 - smooth(0.6, 0.9, sl)) * smooth(1600, 2100, h); if (scree > 0) c = c.map((q, i) => lerp(q, [0.6, 0.58, 0.55][i], scree * 0.5));
    const line = { winter: 900, spring: 2000, summer: 2900, autumn: 2400 }[season] ?? 2900;
    const sn = smooth(line - 150, line + 150, h + jitter) * (1 - smooth(0.85, 1.25, sl)); if (sn > 0) c = c.map(q => lerp(q, 0.93, sn));
    return c;
  }
  // boomgrens: boven ~1900 m (met ruis) geen bos meer
  treeLine(x, z, h) { return h == null ? 1 : 1 - smooth(1800, 2050, h + (vnoise(x * 0.004, z * 0.004) - 0.5) * 160); }
  forestDensity(x, z, al) { if (al < 18) return 0;
    if (this.lc && this.lc.has(x, z)) { const c = this.lc.at(x, z); return c === LC.forest ? 1 : c === LC.scrub ? 0.45 : c === LC.wetland ? 0.25 : c === LC.park || c === LC.cemetery ? 0.18 : 0; } const f = fbm(x * 0.0016 + 11, z * 0.0016 - 4, 4); const heath = 1; return clamp((f - 0.45) * 3.2 * heath, 0, 1); }
  // laterale dekking van een nabije chunk (binnenbocht beperkt)
  coverage(s0, s1, side, W) {
    let rmin = 1e9; for (let s = s0; s <= s1; s += 25) { if (this.r.curveSign(s) === side) rmin = Math.min(rmin, this.r.radiusAt(s)); }
    let c = Math.min(W, rmin * 0.55);
    /* RC2+: het fijne terreinnet moet het hele vlak onder een betreedbaar stationsgebouw + plein dekken. Anders tekende het grove verre
       terrein (cellen ~125 m, natuurlijke hoogte) erdoor: gras door de halvloer (Hamburg Hbf: binnenbocht, straal beperkte de dekking). */
    const need = this.hallNeed(s0, s1, side); if (need > c) { const col = LAT_COLS.find(v => v >= need) || need; c = Math.min(W, Math.max(c, Math.min(col, rmin * 0.95))); }
    return c;
  }
  hallNeed(s0, s1, side) { let need = 0;
    for (const st of this.st) for (const z of [st.hall, ...(st.halls || [])]) { if (!z || z.side !== side) continue; if (s1 >= st.s - z.len / 2 - 40 && s0 <= st.s + z.len / 2 + 40) need = Math.max(need, z.lat1 + 6); }
    return need; }
  // RC2+: ligt (s, kant, lat) in het vlakke gebied van een stationsgebouw/plein? (daar geen tunneldekking: Lille-Europe ligt onder een overkapping die OSM als tunnel taggt)
  hallElev(s, side, al) { for (const st of this.st) { if (!st.hall || st.hall.side !== side) continue; const d = Math.abs(s - st.s); if (d < st.hall.len / 2 && al < st.hall.lat1 && al > (st.bal ? st.bal[side > 0 ? 1 : 0] : 0) + 1) return this.r.elev(st.s); } return null; }
  inHallZone(s, side, al) { for (const st of this.st) { const d = Math.abs(s - st.s); for (const z of [st.hall, ...(st.halls || [])]) if (z && z.side === side && d < z.len / 2 && al < z.lat1 && al > st.half * 0.5) return true; } return false; }
}
export const LAT_COLS = [0, 2.3, 4.6, 6.9, 9, 12, 16, 22, 30, 40, 55, 75, 100, 130, 170, 220, 280, 350, 440, 550, 680, 820, 1000, 1200, 1400];

export function chunkCols(covL, covR) {
  const cols = []; for (let i = LAT_COLS.length - 1; i > 0; i--) if (LAT_COLS[i] <= covL) cols.push(-LAT_COLS[i]); cols.push(0); for (let i = 1; i < LAT_COLS.length; i++) if (LAT_COLS[i] <= covR) cols.push(LAT_COLS[i]);
  if (cols[0] > -covL + 1) cols.unshift(-covL); if (cols[cols.length - 1] < covR - 1) cols.push(covR); return cols;
}

// Pure rekenfuncties voor chunk- en ver-terrein: gebruikt door de worker én als fallback in de hoofdthread.
export function computeChunk(route, core, m) {
      const { s0, s1, step, W, season, snow, id } = m;
      const covL = core.coverage(s0, s1, -1, W), covR = core.coverage(s0, s1, 1, W);
      const cols = chunkCols(covL, covR);
      const rows = Math.round((s1 - s0) / step) + 1, nc = cols.length;
      const f0 = route.frame(s0), bx = f0.x, bz = f0.z;
      const pos = new Float32Array(rows * nc * 3), col = new Float32Array(rows * nc * 3), F = {};
      for (let r = 0; r < rows; r++) { const s = s0 + (s1 - s0) * r / (rows - 1); route.frame(s, F);
        for (let c = 0; c < nc; c++) { const lat = cols[c]; const x = F.x - F.tz * lat, z = F.z + F.tx * lat; const h = core.height(x, z); const k = (r * nc + c) * 3; pos[k] = x - bx; pos[k + 1] = h - 2.2 * core.cityDip(x, z); pos[k + 2] = z - bz; const cc = core.color(x, z, h, season, snow); col[k] = cc[0]; col[k + 1] = cc[1]; col[k + 2] = cc[2]; } }
  return { type: 'chunk', id, rows, cols: nc, pos, col, bx, bz, covL, covR };
}
export function computeFar(route, core, m) {
      const { cx, cz, size, n, season, snow, id, cover } = m; const N = n + 1, pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = cx - size / 2 + size * i / n, z = cz - size / 2 + size * j / n; let h = core.height(x, z); const nr = core.near(x, z);
        if (Math.abs(nr.lat) < cover - 40 && nr.dist < 9000) h -= 8; else h -= 4 * core.cityDip(x, z);
        const k = (j * N + i) * 3; pos[k] = x - cx; pos[k + 1] = h; pos[k + 2] = z - cz; const cc = core.color(x, z, h, season, snow); col[k] = cc[0]; col[k + 1] = cc[1]; col[k + 2] = cc[2];
      }
  return { type: 'far', id, n, pos, col, cx, cz };
}

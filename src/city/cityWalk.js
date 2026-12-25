// 9.3 Player System 3.0 – lopen door de stad (wereldcoördinaten).
// Vloer = exacte stadsbodem (TerrainCore.height) + het oppervlak dat er echt getekend is: rijbaan (+0,11), voetpad (+0,25),
// bodem (+0,02). Botsingen tegen echte gebouwvoetafdrukken (cirkel tegen veelhoekranden), lantaarnpalen en meubilair.
// Overgangen: station ↔ stad zonder teleport (het stationsplein en de stadsbodem raken elkaar; zie game.js leave/enter).
import { CAR_ROADS, SIDEWALK, distToSeg, pointInPoly, bridgeDeckY, alongRoad } from './cityData.js';
import { nearestRoadIn } from './streets.js';

export function cityAt(layer, x, z) { for (const c of layer.cities) if (c.contains(x, z, 60)) return c; return null; }
// hoogte van het oppervlak waarop de speler staat; null = niet beloopbaar (in een gebouw, in zee)
export function cityFloor(layer, x, z) {
  const city = cityAt(layer, x, z); if (!city) return null; const ctx = city.ctx;
  if (ctx.inBuilding(x, z)) return null;
  const H = ctx.H(x, z); if (H < city.seaY + 0.3 && seaAt(city, x, z)) return null; // niet de zee in
  if (city.platforms100) for (const q of city.platforms100) { const dx = q.bx - q.ax, dz = q.bz - q.az, L2 = dx * dx + dz * dz || 1, t = ((x - q.ax) * dx + (z - q.az) * dz) / L2; if (t < 0 || t > 1) continue; if (Math.hypot(q.ax + dx * t - x, q.az + dz * t - z) <= q.hw) return q.top; } // 10.0: tramperrons
  const r = nearestRoadIn(city, x, z, 14); let off = 0.02;
  if (r && !r.r.bridge) { const half = r.r.w / 2, sw = SIDEWALK[r.r.cls] || 0; if (r.d <= half) off = 0.11; else if (sw && r.d <= half + sw) off = 0.25; }
  if (r?.r.bridge && r.d <= r.r.w / 2) return bridgeDeckY(r.r, alongRoad(r.r, x, z), ctx.H);
  return H + off;
}
function seaAt(city, x, z) { for (const c of city.cellsAround(x, z, 0)) for (const p of c.poly) if ((p.kind === 'sea') && x >= p.bb[0] && x <= p.bb[2] && z >= p.bb[1] && z <= p.bb[3] && pointInPoly(x, z, p.P)) return true; return false; }
// cirkel (straal rad) uit gebouwen duwen; geeft de gecorrigeerde positie terug
export function cityCollide(layer, x, z, rad) {
  const city = cityAt(layer, x, z); if (!city) return [x, z];
  for (let it = 0; it < 3; it++) { let moved = false;
    for (const c of city.cellsAround(x, z, 1)) for (const b of c.b) { if (b.blocked || x < b.bb[0] - rad || x > b.bb[2] + rad || z < b.bb[1] - rad || z > b.bb[3] + rad) continue;
      const inside = pointInPoly(x, z, b.P); let best = null;
      for (let i = 0; i < b.P.length; i++) { const a = b.P[i], e = b.P[(i + 1) % b.P.length]; const q = distToSeg(x, z, a[0], a[1], e[0], e[1]); if (!best || q.d < best.d) best = q; }
      if (!best) continue; if (inside) { const dx = best.x - x, dz = best.z - z, d = Math.hypot(dx, dz) || 1; x = best.x + dx / d * rad; z = best.z + dz / d * rad; moved = true; }
      else if (best.d < rad) { const dx = x - best.x, dz = z - best.z, d = best.d || 1e-6; x = best.x + dx / d * rad; z = best.z + dz / d * rad; moved = true; } }
    // palen (lantaarns, verkeerslichten) en meubilair uit de OSM-data
    for (const c of city.cellsAround(x, z, 0)) for (const o of c.i) { if (o.line || !SOLID.has(o.c)) continue; const r0 = SOLID.get(o.c) + rad, d = Math.hypot(x - o.x, z - o.z); if (d < r0 && d > 1e-6) { x = o.x + (x - o.x) / d * r0; z = o.z + (z - o.z) / d * r0; moved = true; } }
    if (!moved) break; }
  return [x, z];
}
const SOLID = new Map([['street_lamp', 0.15], ['bollard', 0.1], ['fire_hydrant', 0.15], ['post_box', 0.3], ['waste_basket', 0.28], ['fountain', 2.3], ['artwork', 0.6], ['information', 0.4]]);
// derdepersoonscamera: niet door gevels (straal langs de lijn speler → camera)
export function cityCamHit(layer, x, z) { const city = cityAt(layer, x, z); return city ? city.ctx.inBuilding(x, z) : false; }
export function roadInfo(layer, x, z) { const city = cityAt(layer, x, z); if (!city) return null; const r = nearestRoadIn(city, x, z, 30); return r ? { name: r.r.name, cls: r.r.cls, d: r.d } : null; }
export { CAR_ROADS };

// 9.3: interactieve stadsgebouwen. De ingangen worden bij het bouwen van de gedetailleerde gevels vastgelegd
// (architecture.js → b.entr); hier worden ze in de buurt van de speler aangeboden als interactie (E / tik).
// Winkels gebruiken het bestaande virtuele aankoopsysteem (gameplay/shops.js: spelgeld, openingsuren, geen echte betalingen).
// Namen op uithangborden en in het menu zijn fictief: echte zaaknamen uit Overture worden niet als merk getoond.
import { cityFloor } from '../city/cityWalk.js';
// beloopbaar punt voor de ingang (stoep vóór de gevel); eenmalig gezocht en bewaard
export function entrySpot(layer, e) { if (e.walk !== undefined) return e.walk; const nx = Math.cos(e.yaw + Math.PI), nz = Math.sin(e.yaw + Math.PI); let best = null;
  for (let d = 0; d <= 4.5 && !best; d += 0.5) for (const s of [0, 0.6, -0.6, 1.2, -1.2]) { const x = e.x + nx * d - nz * s, z = e.z + nz * d + nx * s; const y = cityFloor(layer, x, z); if (y != null && [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([a, b]) => cityFloor(layer, x + a, z + b) != null)) { best = { x, z, y }; break; } }
  return e.walk = best; }
export const CITY_SHOP_TYPE = { bakery: 'bakery', cafe: 'coffee', grocery: 'market', pharmacy: 'pharmacy', shop: 'gifts', fashion: 'fashion', electronics: 'electronics', bar: 'bar', restaurant: 'eatery' };
export function cityInteractables(layer, P, r = 12) {
  const out = []; if (!layer) return out;
  for (const city of layer.cities) { if (!city.contains(P.p.x, P.p.z)) continue;
    for (const c of city.cellsAround(P.p.x, P.p.z, 1)) for (const b of c.b) { if (!b.entr || b.blocked) continue;
      for (const e of b.entr) { if (Math.abs(e.x - P.p.x) > r || Math.abs(e.z - P.p.z) > r) continue; const type = CITY_SHOP_TYPE[e.kind]; if (!type) continue;
        const w = entrySpot(layer, e); if (!w) continue; out.push({ kind: 'shop', type, name: e.name, x: w.x, z: w.z, y: w.y, city: city.id, b: b.id }); } } }
  return out;
}
export function installCityInteract(game) { game.cityInteractables = (P) => cityInteractables(game.world?.city, P); }

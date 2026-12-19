// 9.6.2 Sound 5.0: omgevingsfactoren voor het ambient-geluid (puur, testbaar).
// Belgische kustlijn benaderd als lijnstuk De Panne (51.09, 2.55) → Knokke (51.35, 3.30).
const A = { lat: 51.09, lon: 2.55 }, B = { lat: 51.35, lon: 3.30 };
const KM_LAT = 111.2, KM_LON = 111.2 * Math.cos(51.2 * Math.PI / 180);
export function coastDistanceKm(lat, lon) {
  if (lat == null || lon == null) return Infinity;
  const px = (lon - A.lon) * KM_LON, py = (lat - A.lat) * KM_LAT, bx = (B.lon - A.lon) * KM_LON, by = (B.lat - A.lat) * KM_LAT;
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by)));
  // zee ligt ten noordwesten van de lijn: punten aan zeezijde tellen als 0
  const d = Math.hypot(px - t * bx, py - t * by), side = bx * py - by * px;
  return side > 0 && t > 0 && t < 1 ? 0 : d;
}
// kustfactor 0..1 rond het dichtstbijzijnde station met coördinaten (afstand langs het spoor + afstand tot de kust)
export function coastFactor(stations, camS) {
  let best = null, bd = Infinity; for (const st of stations || []) { if (st.lat == null) continue; const d = Math.abs(st.s - camS); if (d < bd) { bd = d; best = st; } }
  if (!best || bd > 6000) return 0; const km = coastDistanceKm(best.lat, best.lon) + bd / 1000;
  return Math.max(0, Math.min(1, 1 - (km - 0.6) / 2.4));
}
// vogels: overdag, droog, weinig wind, niet in een tunnel
export function birdFactor(night, rain, wind, tunnel) { return Math.max(0, (1 - night * 1.6) * (1 - Math.min(1, rain * 2)) * (1 - Math.min(1, (wind || 0) * 0.8)) * (1 - (tunnel || 0))) * 0.6; }

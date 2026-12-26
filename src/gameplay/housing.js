// 9.3: Property & Hotel 1.0. Hotels en woningen zijn ECHTE gebouwen uit de Overture-data van de showcasestad
// (hotelcategorie / appartementsgebouwen); namen zijn fictief (geen echte merken of zaaknamen), adressen = echte
// straatnaam van de dichtstbijzijnde weg. Betalen gebeurt met virtueel spelgeld (economy.js). Toestand lokaal in
// localStorage 'rw.housing' en in savegames. Slapen versnelt de tijd, behalve in Live-modus (echte klok).
import { _t } from '../core/i18n.js';
import { pay, fmtEur } from './economy.js';
import { profile } from '../city/architecture.js';
import { okAt } from '../city/cityNav.js';

const KEY = 'rw.housing';
const HOTEL_NAMES = ['Hotel Zeezicht', 'Hotel Ensorhof', 'Hotel De Pier', 'Hotel Branding', 'Hotel Duinenhof', 'Hotel Kaai', 'Hotel Noorderlicht', 'Hotel Golfslag'];
export const HOTEL_NIGHT = [79, 95, 119, 139, 89, 105, 129, 99]; // per nacht, spelgeld
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } };
const write = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* privévenster */ } };
export const state = () => read();
export function restore(s) { if (s && typeof s === 'object') write(s); }
const h32 = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return (n ^ (n >>> 15)) >>> 0; };

// deur van een gebouw: midden van de gevelzijde die het dichtst bij een rijbaan ligt, 1 m naar buiten (stadsbodem)
export function doorOf(city, b) {
  const P = b.P; let best = null;
  for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.5) continue;
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, tx = (c[0] - a[0]) / L, tz = (c[1] - a[1]) / L, sg = ((mx - b.cx) * tz - (mz - b.cz) * tx) >= 0 ? 1 : -1, nx = tz * sg, nz = -tx * sg; // buitennormaal: weg van het zwaartepunt
    const r = city.ctx?.nearestRoad(mx + nx * 3, mz + nz * 3, 60); const d = r ? r.d : 99;
    if (!best || d < best.d) best = { d, x: mx + nx * 1.1, z: mz + nz * 1.1, yaw: Math.atan2(nz, nx), street: r?.r?.name || '' };
  }
  if (best) { const nx = Math.cos(best.yaw), nz = Math.sin(best.yaw); let ok = null; // eerste beloopbare plek vóór de deur (stoep), zelfde eis als de padzoeker
    for (let d = 0; d <= 6 && !ok; d += 0.5) for (const sd of [0, 0.7, -0.7, 1.4, -1.4]) { const x = best.x + nx * d - nz * sd, z = best.z + nz * d + nx * sd; if (okAt(L0(city), x, z) != null) { ok = { x, z }; break; } }
    if (ok) { best.x = ok.x; best.z = ok.z; } else best.unwalkable = true; }
  return best;
}
const L0 = (city) => ({ cities: [city] }); // minimale laag voor cityFloor/okAt
// hotels: gebouwen met een hotel-POI; fictieve naam per gebouw
export function hotels(layer, x, z, max = 8) {
  const out = []; if (!layer) return out;
  for (const city of layer.cities) for (const b of city.buildings) { if (b.blocked || !b.shops?.some(s => s.kind === 'hotel')) continue; const d = Math.hypot(b.cx - x, b.cz - z); out.push({ city, b, d }); }
  return out.sort((a, b) => a.d - b.d).slice(0, max * 2).map(({ city, b, d }) => { const k = h32(b.id) % HOTEL_NAMES.length, door = doorOf(city, b); if (!door || door.unwalkable) return null; return { id: city.id + ':' + b.id, city: city.id, bId: b.id, name: HOTEL_NAMES[k], night: HOTEL_NIGHT[k], d: Math.round(d), door, street: door?.street || '' }; }).filter(Boolean).slice(0, max);
}
// woningen: appartementsgebouwen (profiel 'apt') binnen 2 km van het centrum; deterministische aanbiedingen
export function properties(layer, x, z, max = 8) {
  const out = []; if (!layer) return out;
  for (const city of layer.cities) for (const b of city.buildings) { if (b.blocked || b.area < 120 || b.shops?.some(s => s.kind === 'hotel')) continue; const d = Math.hypot(b.cx - x, b.cz - z); if (d > 1600 || h32(b.id * 7) % 9) continue;
    let pr; try { pr = profile(b, city, city.ctx); } catch (e) { continue; } if (pr.kind !== 'apt') continue; out.push({ city, b, d, pr }); }
  return out.sort((a, b) => a.d - b.d).slice(0, max * 2).map(({ city, b, d, pr }) => { const r = h32(b.id * 13), door = doorOf(city, b); if (!door || door.unwalkable) return null; const m2 = 55 + r % 60, sea = pr.seaD < 200;
    return { id: city.id + ':' + b.id, city: city.id, bId: b.id, floor: 1 + r % Math.max(1, pr.floors - 1), m2, rooms: m2 > 85 ? 2 : 1, sea, rent: Math.round((540 + m2 * 7.5 + (sea ? 180 : 0)) / 10) * 10, buy: Math.round((140000 + m2 * 2900 + (sea ? 60000 : 0)) / 1000) * 1000, d: Math.round(d), door, street: door?.street || '' }; }).filter(Boolean).slice(0, max);
}
// huren (eerste maand) of kopen; één woning tegelijk
export function takeHome(p, how, time) {
  const s = read(); if (s.home && s.home.id === p.id) return { ok: false, why: 'already' };
  const price = how === 'buy' ? p.buy : p.rent; const r = pay(price, (how === 'buy' ? _t('Aankoop woning') : _t('Huur (1e maand)')) + ' ' + p.street, 'home', time); if (!r.ok) return r;
  s.home = { id: p.id, city: p.city, bId: p.bId, how, street: p.street, floor: p.floor, m2: p.m2, door: p.door, since: time }; write(s); return { ok: true, home: s.home, balance: r.balance };
}
export function bookHotel(h, nights, time) {
  const s = read(); if (s.hotel && !s.hotel.out) return { ok: false, why: 'booked' }; const r = pay(h.night * nights, `${h.name}: ${nights} nacht(en)`, 'hotel', time); if (!r.ok) return r;
  s.hotel = { id: h.id, city: h.city, bId: h.bId, name: h.name, nights, left: nights, door: h.door, booked: time, inn: false, out: false }; write(s); return { ok: true, hotel: s.hotel, balance: r.balance };
}
export function checkIn() { const s = read(); if (!s.hotel || s.hotel.out) return { ok: false, why: 'none' }; s.hotel.inn = true; write(s); return { ok: true, hotel: s.hotel }; }
export function checkOut() { const s = read(); if (!s.hotel || !s.hotel.inn) return { ok: false, why: 'none' }; s.hotel.out = true; s.hotel.inn = false; write(s); return { ok: true }; }
// slapen tot 07:00 (hotel na inchecken, of thuis). Live-modus: de tijd volgt de echte klok → niet versnellen.
export function sleepPlan(game, where) {
  if (game.worldMode === 'live') return { ok: false, why: 'live' };
  const s = read(); if (where === 'hotel' && !(s.hotel?.inn)) return { ok: false, why: 'checkin' }; if (where === 'home' && !s.home) return { ok: false, why: 'nohome' };
  const day = 86400, t = game.time, wake = Math.floor(t / day) * day + 7 * 3600; const until = wake > t + 1800 ? wake : wake + day; // until > 1 dag = volgende dienstdag (tijdsprong)
  if (where === 'hotel') { s.hotel.left = Math.max(0, s.hotel.left - 1); write(s); }
  return { ok: true, until, hours: +((until - t) / 3600).toFixed(1) };
}
export { fmtEur };

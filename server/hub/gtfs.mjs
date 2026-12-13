// GTFS-hulpmiddelen: CSV (RFC 4180), tijdzones, afstanden, interpolatie van posities.
export function parseCsv(text, wanted = null) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = []; let row = [], f = '', q = false, i = 0; const n = text.length;
  while (i < n) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } q = false; i++; continue; } f += c; i++; continue; }
    if (c === '"') { q = true; i++; continue; }
    if (c === ',') { row.push(f); f = ''; i++; continue; }
    if (c === '\n' || c === '\r') { row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; i += c === '\r' && text[i + 1] === '\n' ? 2 : 1; continue; }
    f += c; i++;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift() || []; const idx = Object.fromEntries(head.map((h, k) => [h.trim(), k]));
  const cols = wanted || head.map(h => h.trim());
  return rows.map(r => { const o = {}; for (const k of cols) o[k] = idx[k] != null ? r[idx[k]] ?? '' : ''; return o; });
}
// "HH:MM:SS" (mag > 24 u) → seconden
export const hms = (s) => { if (!s) return null; const [h, m, x] = s.split(':').map(Number); return h * 3600 + m * 60 + (x || 0); };
// Epoch (s) van middernacht – 12 u, de GTFS-referentie ("noon minus 12h"), voor een dienstdag YYYYMMDD in een tijdzone
export function serviceDayStart(ymd, tz) {
  const y = +ymd.slice(0, 4), mo = +ymd.slice(4, 6), d = +ymd.slice(6, 8);
  const noonUtc = Date.UTC(y, mo - 1, d, 12); const off = tzOffsetMin(noonUtc, tz);
  return Math.round((noonUtc - off * 60000) / 1000) - 12 * 3600;
}
export function tzOffsetMin(utcMs, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utcMs)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(utcMs / 1000) * 1000) / 60000;
}
export function ymdIn(utcMs, tz) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(utcMs)).map(x => [x.type, x.value])); return p.year + p.month + p.day; }
export const weekday = (ymd) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay(); // 0 = zondag
export function addDays(ymd, k) { const t = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) + k * 864e5); return t.toISOString().slice(0, 10).replace(/-/g, ''); }
export function distM(lat1, lon1, lat2, lon2) { const R = 6371000, r = Math.PI / 180; const a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); }
export function bearing(lat1, lon1, lat2, lon2) { const r = Math.PI / 180; const y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r), x = Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r); return (Math.atan2(y, x) / r + 360) % 360; }
// Positie tussen haltes op tijdstip t (s). pts: [{lat, lon, arr, dep, name}] met tijden in epoch-seconden.
// Lineair tussen de coördinaten van de haltes – geen spoorgeometrie, daarom altijd als "geschat" gemarkeerd.
export function interpolate(pts, t) {
  if (!pts.length) return null; const first = pts[0], last = pts[pts.length - 1];
  if (t < (first.arr ?? first.dep) || t > (last.dep ?? last.arr)) return null; // ook stilstaand in de eerste/laatste halte
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = p.arr ?? p.dep, d = p.dep ?? p.arr;
    if (t >= a && t <= d) return { lat: p.lat, lon: p.lon, atStop: p.name, next: pts[i + 1]?.name ?? null, idx: i, bearing: pts[i + 1] ? bearing(p.lat, p.lon, pts[i + 1].lat, pts[i + 1].lon) : null };
    const q = pts[i + 1]; if (!q) break; const qa = q.arr ?? q.dep;
    if (t > d && t < qa) { const f = (t - d) / Math.max(1, qa - d); return { lat: p.lat + (q.lat - p.lat) * f, lon: p.lon + (q.lon - p.lon) * f, atStop: null, prev: p.name, next: q.name, idx: i, bearing: bearing(p.lat, p.lon, q.lat, q.lon) }; }
  }
  return null;
}
export const inBox = (b, lat, lon) => !b || (lon >= b[0] && lat >= b[1] && lon <= b[2] && lat <= b[3]);

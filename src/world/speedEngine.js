import { _t } from '../core/i18n.js';
// Speed Engine 5.0 (9.5) – baanvaksnelheden per route, puur (geen three.js).
//
// Wat er anders is dan vóór 9.5 (zie docs/SPEED-ENGINE-95.md):
//  * boogstraal uit de koersverandering over 60 m én 180 m: een losse knik in de OSM-geometrie geeft geen schijnbaar krappe boog meer;
//  * boogsnelheid met de gangbare formule V = √(R·(h+I)/11,8) (h = verkanting, I = verkantingstekort, mm; samen 250 mm, HSL 280 mm)
//    in plaats van een te strenge benadering (≈ 160 mm);
//  * echte baanvaksnelheden uit OpenStreetMap (maxspeed, tools/speed/osm-maxspeed.mjs) gaan vóór de benaderde stationsvakken;
//  * zones worden samengevoegd: geen korte versnellingen tussen twee beperkingen, minimumlengte per zone;
//  * elke zone heeft een bron, betrouwbaarheid en reden (Route.speedZones);
//  * modi: realistic | balanced (aanbevolen) | free (Free Drive: geen afgedwongen limieten, instelbare beveiliging).
//
// Uitvoer (Float32Array per 25 m-emmer): line (beperkende baanvaksnelheid), lzb (LZB/ETCS-snelheid of 0), radius (m),
// plus zones: [{ s0, s1, kmh, src, conf, why }].

export const SPEED_MODES = ['realistic', 'balanced', 'free'];
const STEPS = [30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 220, 230, 250, 270, 280, 300, 320];
export const floorStep = (v) => { let q = STEPS[0]; for (const x of STEPS) if (x <= v + 1e-6) q = x; return q; };
// toegelaten boogsnelheid (km/h) voor straal R (m); hI = verkanting + verkantingstekort in mm
export const curveSpeed = (R, hI = 250) => Math.sqrt(Math.max(0, R) * hI / 11.8);

// bron → betrouwbaarheid
const CONF = { osm: 'high', editor: 'high', profile: 'low', curve: 'medium', station: 'estimated', end: 'high', default: 'low' };

/**
 * @param {object} R  Route (met L, heading(s), stations, stationById, data, nearest/project)
 * @param {object} o  { mode, LB }
 */
export function buildSpeedProfile(R, o = {}) {
  const LB = o.LB || 25, mode = SPEED_MODES.includes(o.mode) ? o.mode : 'balanced';
  const nb = Math.ceil(R.L / LB) + 1;
  const nominal = new Float32Array(nb), nomSrc = new Array(nb), nomWhy = new Array(nb), lzbNom = new Float32Array(nb), radius = new Float32Array(nb), curveV = new Float32Array(nb).fill(999);
  // 1) nominale baanvaksnelheid: benaderd per stationsvak (oud), overschreven door OSM-zones en editorzones
  const segs = (R.data.speedProfile || []).map(p => ({ s0: Math.min(R.stationById[p.from]?.s ?? 0, R.stationById[p.to]?.s ?? 0), s1: Math.max(R.stationById[p.from]?.s ?? 0, R.stationById[p.to]?.s ?? 0), kmh: p.kmh, lzb: p.lzb || 0 }));
  for (let b = 0; b < nb; b++) { const s = b * LB; const g = segs.find(x => s >= x.s0 && s <= x.s1); nominal[b] = g ? g.kmh : (segs.length ? nearestSeg(segs, s).kmh : 80); lzbNom[b] = g ? g.lzb : 0; nomSrc[b] = g ? 'profile' : 'default'; }
  const ext = (list, src) => { for (const z of list) { const b0 = Math.max(0, Math.floor(Math.min(z.s0, z.s1) / LB)), b1 = Math.min(nb - 1, Math.ceil(Math.max(z.s0, z.s1) / LB));
    for (let b = b0; b <= b1; b++) { nominal[b] = z.kmh; nomSrc[b] = src; nomWhy[b] = z.why; if (z.lzb != null) lzbNom[b] = z.lzb; } } };
  // 9.6: OSM-zones boven de hoogste profielsnelheid van de route (+10 %) negeren: dat is vrijwel altijd een parallel spoor
  // (bv. SBB-normaalspoor naast RhB-smalspoor in Chur) dat binnen de koppeltolerantie valt. Zones eronder blijven gelden.
  const vCap = segs.length ? Math.max(...segs.map(x => x.kmh)) * 1.1 : Infinity;
  const osmZ = projectZones(R, R.data.speedZones); const osmOk = osmZ.filter(z => z.kmh <= vCap); R.osmRejected = osmZ.length - osmOk.length;
  ext(osmOk, 'osm');
  ext(projectZones(R, R.data.speedOverrides), 'editor');
  if (o.overrides) ext(projectZones(R, o.overrides), 'editor');
  // 2) boogstraal (robuust) en boogsnelheid
  const hd = new Float32Array(nb); for (let b = 0; b < nb; b++) hd[b] = R.heading(Math.min(b * LB, R.L));
  const dA = (s, w) => { let d = R.heading(Math.min(R.L, s + w / 2)) - R.heading(Math.max(0, s - w / 2)); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
  // meetvenster schaalt mee met de baanvaksnelheid: op een HSL (300 km/h) zijn overgangsbogen en bogen honderden meters lang,
  // dus een korte zigzag in de kaartgeometrie mag daar geen beperking geven; op gewone lijnen blijft het venster 180 m
  for (let b = 0; b < nb; b++) { const s = b * LB; const w = Math.min(500, Math.max(180, nominal[b] * 1.6)); const Rs = 60 / (dA(s, 60) + 1e-7), Rl = w / (dA(s, w) + 1e-7);
    radius[b] = Math.min(99999, Math.max(Rs, Rl * 0.85)); }
  const hiSpeed = (b) => nominal[b] >= 200;
  for (let b = 0; b < nb; b++) curveV[b] = floorStep(curveSpeed(radius[b], hiSpeed(b) ? 280 : 250));
  // 3) bochtzones: aaneengesloten stukken waar de boog beperkt, ±50 m verlengd, samengevoegd als ze dicht bij elkaar liggen
  const lim = (b) => Math.min(nominal[b], curveV[b]);
  let zones = []; for (let b = 0; b < nb; b++) { if (curveV[b] >= nominal[b]) continue; let e = b; let v = curveV[b]; while (e + 1 < nb && curveV[e + 1] < nominal[e + 1]) { e++; v = Math.min(v, curveV[e]); } zones.push({ b0: b, b1: e, v }); b = e; }
  const pad = Math.round(50 / LB), gapMax = Math.round((mode === 'realistic' ? 400 : 800) / LB);
  zones = zones.map(z => ({ ...z, b0: Math.max(0, z.b0 - pad), b1: Math.min(nb - 1, z.b1 + pad) }));
  const merged = []; for (const z of zones) { const p = merged[merged.length - 1]; if (p && z.b0 - p.b1 <= gapMax && Math.abs(p.v - z.v) <= 20) { p.b1 = Math.max(p.b1, z.b1); p.v = Math.min(p.v, z.v); } else merged.push({ ...z }); }
  // Balanced: kleine boogbeperkingen (≤ 10 km/h onder de baanvaksnelheid en korter dan 500 m) vervallen; die liggen binnen de onzekerheid van de geometrie
  const curveZones = merged.filter(z => { if (mode === 'realistic') return true; let nomMin = 999; for (let b = z.b0; b <= z.b1; b++) nomMin = Math.min(nomMin, nominal[b]); return !(nomMin - z.v <= 10 && (z.b1 - z.b0) * LB < 500); });
  // 4) samenstellen met bron per emmer
  const line = new Float32Array(nb), src = new Array(nb), why = new Array(nb);
  for (let b = 0; b < nb; b++) { line[b] = nominal[b]; src[b] = nomSrc[b]; why[b] = nomSrc[b] === 'osm' ? _t('baanvaksnelheid (OSM maxspeed)') : nomSrc[b] === 'editor' ? _t('handmatig (Route Speed Editor)') + (nomWhy[b] ? ': ' + String(nomWhy[b]).slice(0, 120) : '') : _t('baanvaksnelheid (benaderd per stationsvak)'); }
  for (const z of curveZones) for (let b = z.b0; b <= z.b1; b++) if (z.v < line[b] && src[b] !== 'editor') { line[b] = z.v; src[b] = 'curve'; why[b] = `${_t('boog')} R≈${Math.round(minR(radius, z.b0, z.b1))} m`; }
  for (let b = 0; b < nb; b++) { const s = b * LB;
    for (const st of R.stations) { if (st.layout !== 'hbf' || src[b] === 'editor') continue; const d = Math.abs(s - st.s);
      if (d < 520 && line[b] > 60) { line[b] = 60; src[b] = 'station'; why[b] = `${_t('wisselstraten')} ${st.name}`; } else if (d < 1000 && line[b] > 100) { line[b] = 100; src[b] = 'station'; why[b] = `${_t('stationsaanloop')} ${st.name}`; } }
    if ((s < 300 || s > R.L - 300) && line[b] > 40) { line[b] = 40; src[b] = 'end'; why[b] = _t('begin/einde van de route (stootjuk of aansluiting)'); } }
  // 5) geen korte versnellingen: een zone korter dan MIN die hoger ligt dan beide buren krijgt de hoogste burenwaarde
  const MIN = Math.round((mode === 'realistic' ? 300 : 1000) / LB);
  for (let pass = 0; pass < 3; pass++) { const runs = runsOf(line); for (let i = 1; i < runs.length - 1; i++) { const r = runs[i], a = runs[i - 1], c = runs[i + 1];
    if (r.b1 - r.b0 + 1 < MIN && r.v > a.v && r.v > c.v) { const v = Math.max(a.v, c.v); for (let b = r.b0; b <= r.b1; b++) { line[b] = v; src[b] = a.v >= c.v ? src[a.b0] : src[c.b0]; why[b] = (a.v >= c.v ? why[a.b0] : why[c.b0]) + ' (samengevoegd)'; } } } }
  // 6) LZB/ETCS: alleen waar het baanvak het heeft, niet in boog-/stationsbeperkingen boven de lijnsnelheid
  const lzb = new Float32Array(nb); for (let b = 0; b < nb; b++) { if (!lzbNom[b] || src[b] === 'station' || src[b] === 'end') continue; lzb[b] = Math.min(lzbNom[b], src[b] === 'curve' ? line[b] + 0 : floorStep(curveSpeed(radius[b], 280))); }
  // 7) zones met bron, betrouwbaarheid en reden
  const out = []; for (const r of runsOf(line)) out.push({ s0: r.b0 * LB, s1: Math.min(R.L, (r.b1 + 1) * LB), kmh: r.v, src: src[r.b0], conf: CONF[src[r.b0]] || 'low', why: why[r.b0] });
  return { line, lzb, radius, nominal, curveV, zones: out, mode };
}
function runsOf(a) { const out = []; let b0 = 0; for (let b = 1; b <= a.length; b++) if (b === a.length || a[b] !== a[b0]) { out.push({ b0, b1: b - 1, v: a[b0] }); b0 = b; } return out; }
function minR(r, b0, b1) { let m = 1e9; for (let b = b0; b <= b1; b++) m = Math.min(m, r[b]); return m; }
function nearestSeg(segs, s) { let best = segs[0], d = 1e18; for (const g of segs) { const x = s < g.s0 ? g.s0 - s : s > g.s1 ? s - g.s1 : 0; if (x < d) { d = x; best = g; } } return best; }
// zones met geografische ankers {a:[lat,lon], b:[lat,lon], kmh, lzb?} of met {s0,s1} → route-positie
export function projectZones(R, list) {
  if (!Array.isArray(list)) return [];
  const out = []; for (const z of list) {
    if (z.s0 != null && z.s1 != null) { out.push({ s0: z.s0, s1: z.s1, kmh: z.kmh, lzb: z.lzb, why: z.why }); continue; }
    if (!z.a || !z.b) continue; const P = [z.a, z.b].map(([la, lo]) => { const [x, y] = R.project(la, lo); const n = R.nearest(x, y, 6); return n && n.dist < 60 ? n.s : null; });
    if (P[0] == null || P[1] == null || Math.abs(P[1] - P[0]) < 20) continue; out.push({ s0: Math.min(P[0], P[1]), s1: Math.max(P[0], P[1]), kmh: z.kmh, lzb: z.lzb, why: z.why }); }
  return out.sort((a, b) => a.s0 - b.s0);
}

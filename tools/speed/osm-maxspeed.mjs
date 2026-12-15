#!/usr/bin/env node
// Speed Engine 5.0: echte baanvaksnelheden uit OpenStreetMap (tag maxspeed op railway=rail), via de Overpass API.
// Licentie van de gegevens: ODbL (© OpenStreetMap-bijdragers) – naamsvermelding staat in het spel en op de website.
// Er wordt niets verzonnen: een stuk route zonder maxspeed in OSM houdt zijn oude (benaderde) snelheid en wordt zo gemarkeerd.
//
// Per route schrijft het script in data/routes/<id>.json:
//   speedZones: [{ a:[lat,lon], b:[lat,lon], kmh, ways:[osm-id …] }]   (geografische ankers, robuust bij hergeneratie)
//   speedZonesSource: { source, license, fetched, coveragePct }
// Gebruik: node tools/speed/osm-maxspeed.mjs [--dry] [--cache dir] [id ...]
// Overpass-gebruiksregels: één verzoek tegelijk, pauze tussen verzoeken, beperkte grootte (we vragen alleen sporen langs het tracé).
import fs from 'node:fs'; import path from 'node:path';
import { Route } from '../../src/world/routeCore.js';

const args = process.argv.slice(2), DRY = args.includes('--dry'); const ci = args.indexOf('--cache'); const CACHE = ci >= 0 ? args[ci + 1] : 'tools/speed/.cache';
const li = args.indexOf('--limit'), LIMIT = li >= 0 ? +args[li + 1] : Infinity, SKIP_DONE = args.includes('--skip-done'); // 9.6: hervatbaar in delen
const IDS = args.filter((a, i) => !a.startsWith('--') && (ci < 0 || i !== ci + 1) && (li < 0 || i !== li + 1));
const API = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const UA = 'RailWorld-routegen/9.5 (speed import; one request at a time)';
fs.mkdirSync(CACHE, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export function parseMaxspeed(t) {
  const one = (v) => { if (v == null) return null; const m = String(v).trim().match(/^(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh)?$/i); if (!m) return null; const n = +m[1] * (/mph/i.test(m[2] || '') ? 1.609 : 1); return n >= 5 && n <= 400 ? Math.round(n) : null; };
  const v = one(t.maxspeed); if (v) return v;
  const f = one(t['maxspeed:forward']), b = one(t['maxspeed:backward']); if (f && b) return Math.min(f, b); return f || b || null;
}

async function overpass(q, key) {
  const f = path.join(CACHE, key + '.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let attempt = 0; attempt < 5; attempt++) {
    try { const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body: 'data=' + encodeURIComponent(q) });
      if (r.status === 429 || r.status === 504 || r.status === 502 || r.status === 503) { await sleep(15000 * (attempt + 1)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await sleep(2500); return j; }
    catch (e) { if (attempt === 4) throw e; await sleep(8000 * (attempt + 1)); }
  }
}

// tracé in stukken van ±40 km als polyline voor (around:…)
function chunks(R, step = 250, size = 40000) {
  const out = []; for (let s0 = 0; s0 < R.L; s0 += size) { const pts = []; for (let s = s0; s <= Math.min(R.L, s0 + size + step); s += step) { const f = R.frame(s); const [la, lo] = R.unproject(f.x, f.z); pts.push(la.toFixed(5), lo.toFixed(5)); } out.push(pts.join(',')); }
  return out;
}

export function zonesFromWays(R, ways, BIN = 50) {
  const nb = Math.ceil(R.L / BIN) + 1, best = new Float32Array(nb), wid = new Array(nb);
  for (const w of ways) {
    const kmh = parseMaxspeed(w.tags || {}); if (!kmh || !w.geometry) continue;
    const S = []; for (let i = 0; i < w.geometry.length; i++) { const g = w.geometry[i]; const [x, z] = R.project(g.lat, g.lon); const n = R.nearest(x, z, 6);
      if (!n || n.dist > 4.5) { S.push(null); continue; } // alleen de hoofdsporen (±2,25 m); stations- en zijsporen liggen verder
      // richting van de way moet met het tracé overeenkomen (geen kruisende lijn)
      const g2 = w.geometry[Math.min(w.geometry.length - 1, i + 1)], g1 = w.geometry[Math.max(0, i - 1)]; const [ax, az] = R.project(g1.lat, g1.lon), [bx, bz] = R.project(g2.lat, g2.lon);
      const f = R.frame(n.s), l = Math.hypot(bx - ax, bz - az) || 1; if (Math.abs(((bx - ax) * f.tx + (bz - az) * f.tz) / l) < 0.94) { S.push(null); continue; } S.push(n.s); }
    for (let i = 0; i + 1 < S.length; i++) { if (S[i] == null || S[i + 1] == null) continue; const a = Math.min(S[i], S[i + 1]), b = Math.max(S[i], S[i + 1]); if (b - a > 1500) continue;
      for (let k = Math.floor(a / BIN); k <= Math.ceil(b / BIN) && k < nb; k++) if (kmh > best[k]) { best[k] = kmh; wid[k] = w.id; } }
  }
  // kleine gaten (< 300 m) tussen gelijke waarden opvullen (wissels, kunstwerken zonder tag)
  for (let k = 1; k < nb - 1; k++) { if (best[k]) continue; let e = k; while (e < nb && !best[e]) e++; if (e < nb && k > 0 && best[k - 1] && best[e] === best[k - 1] && (e - k) * BIN < 300) for (let j = k; j < e; j++) { best[j] = best[k - 1]; wid[j] = wid[k - 1]; } k = e; }
  let covered = 0; for (let k = 0; k < nb; k++) if (best[k]) covered++;
  const zones = []; let k0 = 0; for (let k = 1; k <= nb; k++) { if (k < nb && best[k] === best[k0]) continue; if (best[k0] && (k - k0) * BIN >= 100) { const s0 = k0 * BIN, s1 = Math.min(R.L, k * BIN);
      const A = R.frame(s0), B = R.frame(s1); const a = R.unproject(A.x, A.z), b = R.unproject(B.x, B.z);
      const ids = new Set(); for (let j = k0; j < k; j++) if (wid[j]) ids.add(wid[j]);
      zones.push({ a: a.map(v => +v.toFixed(6)), b: b.map(v => +v.toFixed(6)), kmh: best[k0], ways: [...ids].slice(0, 12) }); } k0 = k; }
  return { zones, coveragePct: +(covered / nb * 100).toFixed(1) };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('osm-maxspeed.mjs')) {
  const files = fs.readdirSync('data/routes').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => !IDS.length || IDS.includes(id)).sort();
  const RP = path.join(CACHE, 'report.json'); const report = fs.existsSync(RP) ? JSON.parse(fs.readFileSync(RP, 'utf8')) : {}; let n = 0;
  for (const id of files) {
    const p = `data/routes/${id}.json`, data = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (SKIP_DONE && data.speedZonesSource?.fetched) continue; if (n++ >= LIMIT) break; let R; try { R = new Route(data); } catch { continue; }
    const ways = new Map();
    try { let i = 0; for (const poly of chunks(R)) { const q = `[out:json][timeout:120];way["railway"~"^(rail|light_rail)$"]["maxspeed"](around:15,${poly});out tags geom;`;
        const j = await overpass(q, `${id}-${i++}`); for (const e of j.elements || []) ways.set(e.id, e); } }
    catch (e) { console.log(id, 'Overpass-fout:', e.message); report[id] = { error: e.message }; continue; }
    const { zones, coveragePct } = zonesFromWays(R, [...ways.values()]);
    report[id] = { ways: ways.size, zones: zones.length, coveragePct }; console.log(id.padEnd(30), `${ways.size} ways, ${zones.length} zones, dekking ${coveragePct} %`);
    if (!DRY) { data.speedZones = zones; data.speedZonesSource = { source: 'OpenStreetMap maxspeed (Overpass API)', license: 'ODbL 1.0 – © OpenStreetMap-bijdragers', fetched: new Date().toISOString().slice(0, 10), coveragePct };
      fs.writeFileSync(p, JSON.stringify(data)); }
    fs.writeFileSync(RP, JSON.stringify(report, null, 1));
  }
  const left = SKIP_DONE ? fs.readdirSync('data/routes').filter(f => f.endsWith('.json') && f !== 'index.json' && (!IDS.length || IDS.includes(f.slice(0, -5)))).filter(f => { try { const d = JSON.parse(fs.readFileSync('data/routes/' + f, 'utf8')); return !d.speedZonesSource?.fetched && !report[f.slice(0, -5)]?.error; } catch { return false; } }).length : 0;
  console.log('RESTEREND', left);
}

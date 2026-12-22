#!/usr/bin/env node
// 9.8 Infrastructure 3.0: echte baaninfrastructuur uit OpenStreetMap (Overpass API), licentie ODbL (© OpenStreetMap-bijdragers).
//   - kilometerpalen: railway=milestone met railway:position (echte lijnkilometrering i.p.v. afstand vanaf het routebegin)
//   - wissels: railway=switch met railway:switch (default, abt, double_slip, single_slip, three_way, wye) en railway:turnout_side
// Niets wordt verzonnen: routes zonder deze objecten in OSM houden de oude (berekende) hectometerpaaltjes en krijgen geen
// wisseltypes. Draait op een GitHub-runner (vanuit de ontwikkelcontainer is Overpass niet bereikbaar), zie
// .github/workflows/osm-trackside-import.yml. Gebruik: node tools/osm/trackside98.mjs [--dry] [--skip-done] [--limit n] [id ...]
import fs from 'node:fs'; import path from 'node:path';
import { Route } from '../../src/world/routeCore.js';

const args = process.argv.slice(2), DRY = args.includes('--dry'), SKIP_DONE = args.includes('--skip-done');
const li = args.indexOf('--limit'), LIMIT = li >= 0 ? +args[li + 1] : Infinity, ci = args.indexOf('--cache'), CACHE = ci >= 0 ? args[ci + 1] : 'tools/osm/.cache';
const IDS = args.filter((a, i) => !a.startsWith('--') && i !== li + 1 && (ci < 0 || i !== ci + 1));
// hoofdinstantie + openbare Overpass-spiegels (zelfde OSM-gegevens, ODbL); bij netwerkfouten/429 wordt per poging gewisseld
const APIS = process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const UA = 'RailWorld-routegen/9.8 (trackside import; one request at a time)';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// railway:position → km (getal). Voorbeelden: "12.3", "12,3", "km 12.3", "12.345", "mi:3.2" (mijl → km), "-0.4"
export function parsePosition(t = {}) {
  const raw = t['railway:position:exact'] ?? t['railway:position'] ?? t['railway:position:km']; if (raw == null) return null;
  const s = String(raw).trim().toLowerCase().replace(',', '.'); const mi = /^mi:/.test(s);
  const m = s.replace(/^(km|mi):?\s*/, '').match(/^(-?\d+(?:\.\d+)?)(?:\s*\+\s*(\d+))?$/); if (!m) return null;
  let km = +m[1] + (m[2] ? +m[2] / 1000 : 0); if (mi) km *= 1.609344; return Number.isFinite(km) && Math.abs(km) < 2000 ? +km.toFixed(3) : null;
}
const SWITCH_TYPES = new Set(['default', 'abt', 'double_slip', 'single_slip', 'three_way', 'wye', 'crossing', 'spring', 'resilient']);
export function parseSwitch(t = {}) { const ty = String(t['railway:switch'] || 'default').toLowerCase(); return { type: SWITCH_TYPES.has(ty) ? ty : 'other', side: /^(left|right)$/.test(t['railway:turnout_side'] || '') ? t['railway:turnout_side'] : null, ref: t.ref || null, local: t['railway:switch:local_operated'] === 'yes' || undefined, electric: t['railway:switch:electric'] === 'yes' ? true : t['railway:switch:electric'] === 'no' ? false : undefined }; }

// knooppunten projecteren op het tracé; maxDist: max. afstand tot de routeas (m). pos = [lat, lon] (bij het laden opnieuw
// geprojecteerd, zodat samengestelde routes kloppen), off = zijdelingse afstand tot de as (m), s alleen ter informatie
export function project(R, nodes, kind, maxDist) {
  const out = [];
  for (const n of nodes) { if (n.lat == null) continue; const [x, z] = R.project(n.lat, n.lon); const q = R.nearest(x, z, 6); if (!q || q.dist > maxDist) continue;
    const lat = q.lat;
    const pos = [+n.lat.toFixed(6), +n.lon.toFixed(6)], off = +lat.toFixed(1);
    if (kind === 'milestone') { const km = parsePosition(n.tags); if (km == null) continue; out.push({ s: Math.round(q.s * 10) / 10, km, pos, off, osm: n.id, line: n.tags['railway:position:line'] || n.tags.line || undefined }); }
    else out.push({ s: Math.round(q.s * 10) / 10, ...parseSwitch(n.tags), pos, off, osm: n.id }); }
  return out.sort((a, b) => a.s - b.s);
}
// paaltjes die elkaar binnen 20 m dupliceren (beide spoorzijden) samenvoegen; uitschieters (km springt > 5 km t.o.v. buren) weglaten
export function cleanMilestones(ms) {
  const out = []; for (const m of ms) { const p = out[out.length - 1]; if (p && Math.abs(p.s - m.s) < 20 && Math.abs(p.km - m.km) < 0.05) continue; out.push(m); }
  return out.filter((m, i) => { const a = out[i - 1], b = out[i + 1]; const bad = x => x && Math.abs(Math.abs(x.km - m.km) - Math.abs(x.s - m.s) / 1000) > 5; return !(bad(a) && bad(b)); });
}

// OSM-XML (Overpass-uitvoer) → { elements: [{ type:'node', id, lat, lon, tags }], remark }
export function osmXml(x) {
  const elements = []; const re = /<node\b([^>]*?)(\/>|>([\s\S]*?)<\/node>)/g; let m;
  const attr = (a, k) => { const r = a.match(new RegExp('\\b' + k + '="([^"]*)"')); return r ? r[1] : null; };
  const ent = t => t.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  while ((m = re.exec(x))) { const tags = {}; for (const t of (m[3] || '').matchAll(/<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g)) tags[ent(t[1])] = ent(t[2]);
    elements.push({ type: 'node', id: +attr(m[1], 'id'), lat: +attr(m[1], 'lat'), lon: +attr(m[1], 'lon'), tags }); }
  const rm = x.match(/<remark>([\s\S]*?)<\/remark>/); return { elements, ...(rm ? { remark: ent(rm[1]).trim() } : {}) };
}
async function overpass(q, key) {
  const f = path.join(CACHE, key + '.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let attempt = 0; attempt < 5; attempt++) {
    const API = APIS[attempt % APIS.length];
    try { const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(200000) }); // 9.8: hangende verbinding na 200 s afbreken
      if ([429, 502, 503, 504].includes(r.status)) { if (attempt === 4) throw new Error('HTTP ' + r.status + ' na 5 pogingen'); await sleep(20000 * (attempt + 1)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status); const txt = await r.text();
      // Overpass meldt een time-out/overbelasting soms als XML/HTML met status 200: tekst tonen en langer wachten
      let j;
      if (txt.trimStart().startsWith('{')) j = JSON.parse(txt);
      else if (/<osm[\s>]/.test(txt)) j = osmXml(txt); // sommige spiegels antwoorden in XML
      else { const why = (txt.match(/(?:Error<\/strong>:|<remark>)\s*([^<]{0,200})/) || [])[1] || txt.replace(/<[^>]+>/g, ' ').replace(/The data included[^.]*\.[^.]*\./, '').slice(0, 200); console.log('  Overpass (' + API.split('/')[2] + '):', why.replace(/\s+/g, ' ').trim()); if (attempt === 4) throw new Error('geen JSON: ' + why.slice(0, 80)); await sleep(30000 * (attempt + 1)); continue; }
      if (j.remark) console.log('  Overpass (' + API.split('/')[2] + ') remark:', j.remark.slice(0, 160)); if (j.remark && /error|timed out|out of memory/i.test(j.remark)) { if (attempt === 4) throw new Error(j.remark.slice(0, 100)); await sleep(30000 * (attempt + 1)); continue; }
      fs.writeFileSync(f, JSON.stringify(j)); await sleep(2500); return j; }
    catch (e) { console.log('  Overpass (' + API.split('/')[2] + ') fout:', String(e.message || e).slice(0, 120)); if (attempt === 4) throw e; await sleep(8000 * (attempt + 1)); }
  }
  throw new Error('Overpass: geen antwoord');
}
// 9.8: kleinere stukken (15 km) zodat grote routes niet op een Overpass-time-out stranden
function chunks(R, step = 300, size = 15000) {
  const out = []; for (let s0 = 0; s0 < R.L; s0 += size) { const pts = []; for (let s = s0; s <= Math.min(R.L, s0 + size + step); s += step) { const f = R.frame(s); const [la, lo] = R.unproject(f.x, f.z); pts.push(la.toFixed(5), lo.toFixed(5)); } out.push(pts.join(',')); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('trackside98.mjs')) {
  fs.mkdirSync(CACHE, { recursive: true });
  const files = fs.readdirSync('data/routes').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => !IDS.length || IDS.includes(id)).sort();
  const RP = path.join(CACHE, 'report.json'); const report = fs.existsSync(RP) ? JSON.parse(fs.readFileSync(RP, 'utf8')) : {}; let n = 0, left = 0;
  for (const id of files) {
    const p = `data/routes/${id}.json`, data = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (SKIP_DONE && data.tracksideSource?.fetched) continue; if (n >= LIMIT) { left++; continue; } n++;
    let R; try { R = new Route(data); } catch { continue; }
    const nodes = new Map();
    try { let i = 0; for (const poly of chunks(R)) { const q = `[out:json][timeout:120];(node["railway"="milestone"](around:30,${poly});node["railway"="switch"](around:12,${poly}););out body;`;
        const j = await overpass(q, `ts15-${id}-${i++}`); for (const e of j.elements || []) nodes.set(e.id, e); } }
    catch (e) { console.log(id, 'Overpass-fout:', e.message); report[id] = { error: e.message }; continue; }
    const all = [...nodes.values()];
    const milestones = cleanMilestones(project(R, all.filter(e => e.tags?.railway === 'milestone'), 'milestone', 30));
    const switches = project(R, all.filter(e => e.tags?.railway === 'switch'), 'switch', 12);
    report[id] = { milestones: milestones.length, switches: switches.length }; console.log(id.padEnd(30), `${milestones.length} kilometerpalen, ${switches.length} wissels`);
    if (!DRY) { data.milestones = milestones; data.osmSwitches = switches; data.tracksideSource = { source: 'OpenStreetMap railway=milestone / railway=switch (Overpass API)', license: 'ODbL 1.0 – © OpenStreetMap-bijdragers', fetched: new Date().toISOString().slice(0, 10) }; fs.writeFileSync(p, JSON.stringify(data)); }
    fs.writeFileSync(RP, JSON.stringify(report, null, 1));
  }
  console.log('RESTEREND', left);
}

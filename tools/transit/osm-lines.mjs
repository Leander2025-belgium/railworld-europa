// 9.7 Public Transport 3.0: echte tram- en metrolijnen (lijnnummer, naam, eindpunten, kleur, haltes in volgorde,
// spoorgeometrie) uit OpenStreetMap-routerelaties via de Overpass API, per showcasestad. Geen dienstregelingen:
// die staan niet in OSM; de game gebruikt een als benadering gelabelde frequentie.
// Gebruik: node tools/transit/osm-lines.mjs [stad ...]   → data/world/transit/<stad>.json
import fs from 'node:fs';
import { CITY_BBOX } from '../../src/city/cityData.js';

const API = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const UA = 'RailWorld-routegen/9.7 (transit import; one request at a time)';
const MARGIN = 0.004; // ~300-450 m rond de stadsgrens
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CITY_BBOX).filter(c => c !== 'oostende'); // Oostende: Kusttram (9.3) blijft
const r6 = (x) => Math.round(x * 1e6) / 1e6;

async function overpass(q) {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body: 'data=' + encodeURIComponent(q) });
      if (r.ok) return await r.json(); console.warn('HTTP', r.status); } catch (e) { console.warn(e.message); }
    await new Promise(r => setTimeout(r, 5000 * (i + 1)));
  }
  throw new Error('Overpass niet bereikbaar');
}
// relatie-ways (in volgorde) aan elkaar rijgen; ontbrekende aansluitingen beginnen een nieuw stuk
function stitch(ways) {
  const parts = []; let cur = null; const eq = (a, b) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
  for (const w of ways) { let g = w.geometry; if (!g || g.length < 2) continue; g = g.map(p => ({ ...p, tu: w.tu ? 1 : 0 }));
    if (!cur) { cur = g.slice(); continue; }
    const end = cur[cur.length - 1], st = cur[0];
    if (eq(end, g[0])) cur.push(...g.slice(1)); else if (eq(end, g[g.length - 1])) cur.push(...g.slice().reverse().slice(1));
    else if (cur.length === w.geometry.length || parts.length === 0 && (eq(st, g[0]) || eq(st, g[g.length - 1]))) { // eerste way stond omgekeerd
      if (eq(st, g[g.length - 1])) cur = g.concat(cur.slice(1)); else if (eq(st, g[0])) cur = g.slice().reverse().concat(cur.slice(1)); else { parts.push(cur); cur = g.slice(); } }
    else { parts.push(cur); cur = g.slice(); } }
  if (cur) parts.push(cur); return parts;
}
const inside = (p, b) => p.lon >= b[0] - MARGIN && p.lon <= b[2] + MARGIN && p.lat >= b[1] - MARGIN && p.lat <= b[3] + MARGIN;
// langste aaneengesloten stuk binnen de (ruime) stadsgrens
function clip(parts, b) { let best = []; for (const P of parts) { let run = []; for (const p of P) { if (inside(p, b)) run.push(p); else { if (run.length > best.length) best = run; run = []; } } if (run.length > best.length) best = run; } return best; }

for (const id of ids) {
  const b = CITY_BBOX[id]; if (!b) { console.warn('onbekende stad', id); continue; }
  const q = `[out:json][timeout:150];relation["type"="route"]["route"~"^(tram|subway|light_rail)$"](${b[1]},${b[0]},${b[3]},${b[2]});out geom;`;
  const d = await overpass(q); const lines = [];
  // tunnels (premetro/metro): way-tags staan niet in 'out geom' van relaties → aparte query op de ways van deze relaties
  const tq = `[out:json][timeout:120];relation["type"="route"]["route"~"^(tram|subway|light_rail)$"](${b[1]},${b[0]},${b[3]},${b[2]})->.r;way(r.r)["tunnel"]["tunnel"!="no"];out ids;`;
  const tun = new Set(((await overpass(tq)).elements || []).map(w => w.id)); await new Promise(r => setTimeout(r, 2000));
  for (const e of d.elements || []) { const t = e.tags || {};
    const ways = e.members.filter(m => m.type === 'way' && !/platform/.test(m.role)).map(m => ({ ...m, tu: tun.has(m.ref) })), stops = e.members.filter(m => m.type === 'node' && /^stop/.test(m.role) && m.lat != null);
    const path = clip(stitch(ways), b); if (path.length < 2) continue;
    const st = []; for (const m of stops) { if (!inside(m, b)) continue; const nm = (d.elements.find(x => x.id === m.ref)?.tags?.name) || null; st.push({ ref: m.ref, lon: r6(m.lon), lat: r6(m.lat), name: nm }); }
    lines.push({ id: e.id, mode: t.route, ref: t.ref || '', name: t.name || '', from: t.from || '', to: t.to || '', colour: t.colour || null, network: t.network || '', operator: t.operator || '', path: path.map(p => [r6(p.lon), r6(p.lat)]), tu: path.some(p => p.tu) ? path.map(p => p.tu) : null, stops: st });
  }
  // haltenamen: aparte query op de stopnodes (out geom geeft bij relaties geen tags van leden)
  const refs = [...new Set(lines.flatMap(l => l.stops.map(s => s.ref)))];
  if (refs.length) { const nd = await overpass(`[out:json][timeout:90];node(id:${refs.join(',')});out tags;`); const nm = new Map((nd.elements || []).map(n => [n.id, n.tags?.name || null]));
    for (const l of lines) { for (const s of l.stops) s.name = nm.get(s.ref) || s.name; l.stops = l.stops.filter(s => s.name); } }
  const out = { city: id, source: 'OpenStreetMap-routerelaties (Overpass API)', license: 'ODbL 1.0 – © OpenStreetMap-bijdragers', fetched: new Date().toISOString().slice(0, 10),
    note: 'Lijnnummers, eindpunten, haltes en sporen uit OSM. Geen dienstregeling: frequenties in de game zijn een benadering.', lines: lines.filter(l => l.stops.length >= 2).sort((a, b2) => (a.mode + a.ref).localeCompare(b2.mode + b2.ref, 'nl', { numeric: true })) };
  fs.mkdirSync('data/world/transit', { recursive: true }); fs.writeFileSync(`data/world/transit/${id}.json`, JSON.stringify(out));
  console.log(id, out.lines.length, 'lijnen:', [...new Set(out.lines.map(l => l.mode + ' ' + l.ref))].join(', '));
  await new Promise(r => setTimeout(r, 3000));
}

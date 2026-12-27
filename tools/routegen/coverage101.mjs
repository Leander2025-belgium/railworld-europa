#!/usr/bin/env node
// 10.1 Connected Europe 7.0 – spoorgraaf-analyse en dekking van de prioritaire internationale verbindingen.
// Alles wordt berekend uit de echte bestanden in de repository (geen schattingen):
//  1. graaf (data/world/network/*.json, OSM via Overture): samenhangende componenten, losse eindpunten bij de landsgrenzen,
//     grensoverschrijdende verbindingen per landenpaar, dubbele randen;
//  2. per prioritaire verbinding: doorgaande speelbare reis (data/routes/journeys.json, één trein), één route,
//     of alleen met echte overstappen in de offline reisplanner (data/network/europlan100.json), of niet speelbaar.
// Gebruik: node tools/routegen/coverage101.mjs [--md docs/NETWORK-101-COVERAGE.md] [--json docs/network-101.json]
import fs from 'node:fs'; import { RailNetwork, decodeLine, llDist } from '../../src/world/network.js';
import { buildPlanner, findNode, journeys } from '../../src/gameplay/europlanner.js';
const A = process.argv.slice(2); const arg = (k) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const files = fs.readdirSync('data/world/network').filter(f => /^[A-Z]{2}\.json$/.test(f)).sort(); const nets = files.map(f => J('data/world/network/' + f));

// 1. graafanalyse
const owner = new Map(), deg = new Map(), pos = new Map(); let edges = 0; const dup = new Map();
for (const f of nets) for (const e of f.edges) { edges++; for (const n of [e.a, e.b]) { deg.set(n, (deg.get(n) || 0) + 1); if (!owner.has(n)) owner.set(n, new Set()); owner.get(n).add(f.cc); }
  const g = decodeLine(e.g, f.q); pos.set(e.a, g[0]); pos.set(e.b, g[g.length - 1]); const k = [e.a, e.b].sort().join('|') + '|' + Math.round(e.len / 10); dup.set(k, (dup.get(k) || 0) + 1); }
const cross = {}; for (const [n, s] of owner) if (s.size > 1) { const k = [...s].sort().join('–'); cross[k] = (cross[k] || 0) + 1; }
const dupCount = [...dup.values()].filter(v => v > 1).length;
const net = new RailNetwork(nets); const parent = new Map(); const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
for (const n of deg.keys()) parent.set(n, n); for (const e of net.edges) { const a = find(e.a), b = find(e.b); if (a !== b) parent.set(a, b); }
const comp = new Map(); for (const e of net.edges) { const r = find(e.a); comp.set(r, (comp.get(r) || 0) + e.len); }
const comps = [...comp.values()].sort((a, b) => b - a); const total = comps.reduce((s, x) => s + x, 0);
const snapped = net.snapGaps(15); const parent2 = new Map(); const find2 = (x) => { while (parent2.get(x) !== x) { parent2.set(x, parent2.get(parent2.get(x))); x = parent2.get(x); } return x; };
for (const e of net.edges) { for (const n of [e.a, e.b]) if (!parent2.has(n)) parent2.set(n, n); } for (const e of net.edges) { const a = find2(e.a), b = find2(e.b); if (a !== b) parent2.set(a, b); }
const comp2 = new Map(); for (const e of net.edges) { const r = find2(e.a); comp2.set(r, (comp2.get(r) || 0) + e.len); } const comps2 = [...comp2.values()].sort((a, b) => b - a);
const graph = { files: files.length, edges, nodes: deg.size, km: Math.round(total / 1000), components: comps.length, largestPct: +(comps[0] / total * 100).toFixed(1), afterSnap15: { merged: snapped, components: comps2.length, largestPct: +(comps2[0] / total * 100).toFixed(1) },
  componentsOver50km: comps.filter(x => x > 50000).length, crossBorderNodes: cross, duplicateEdges: dupCount, deadEnds: [...deg.values()].filter(d => d === 1).length };

// 2. prioritaire verbindingen (opdracht 10.1, §3.3)
const PRIO = [['Oostende', 'Brussel-Zuid'], ['Brussel-Zuid', 'Amsterdam Centraal'], ['Den Haag HS', 'Rotterdam Centraal'], ['Amsterdam Centraal', 'Oberhausen Hbf'], ['Brussel-Zuid', 'Köln Hbf'], ['Köln Hbf', 'Frankfurt (Main) Hbf'],
  ['Frankfurt (Main) Hbf', 'Basel SBB'], ['Hamburg Hauptbahnhof', 'München Hauptbahnhof'], ['Frankfurt (Main) Hbf', 'München Hauptbahnhof'], ['Berlin Hauptbahnhof', 'Praha hlavní nádraží'], ['Berlin Hauptbahnhof', 'Warszawa Centralna'],
  ['Paris Nord', 'Brussel-Zuid'], ['Gare de Lyon', 'Marseille Saint-Charles'], ['Paris Gare de l\'Est', 'Offenburg'], ['Gare de Lyon', 'Barcelona Sants'], ['Figueres Vilafant', 'Barcelona Sants'], ['Gare de Perpignan', 'Barcelona Sants'], ['Zürich HB', 'Basel SBB'],
  ['Zürich HB', 'Milano Centrale'], ['München Hauptbahnhof', 'Wien Hauptbahnhof'], ['Wien Hauptbahnhof', 'Budapest-Kelenföld'], ['Innsbruck Hauptbahnhof', 'Verona Porta Nuova'], ['Milano Centrale', 'Roma Termini'],
  ['London St Pancras International', 'Brussel-Zuid'], ['London St Pancras International', 'Paris Nord'], ['Amsterdam Centraal', 'London St Pancras International']];
const P = buildPlanner(J('data/network/europlan100.json')); const JS = J('data/routes/journeys.json').journeys, IDX = J('data/routes/index.json').routes;
const nm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hasStation = (r, q) => (r.start || []).some(s => nm(s.name).startsWith(nm(q).split(' ')[0]) && (nm(s.name).includes(nm(q)) || nm(q).includes(nm(s.name))));
const rows = [];
for (const [a, b] of PRIO) { const row = { a, b };
  const jr = JS.find(j => (hasStation(j, a) && hasStation(j, b))); const rr = IDX.find(r => hasStation(r, a) && hasStation(r, b));
  const f = findNode(P, a), t = findNode(P, b); let best = null; if (f != null && t != null) { const js = journeys(P, f, t, 6 * 3600, 3); if (js.length) best = js.reduce((x, y) => (y.changes < x.changes || (y.changes === x.changes && y.arr - y.dep < x.arr - x.dep)) ? y : x); }
  row.journey = jr ? jr.id : null; row.route = rr ? rr.id : (best && !best.changes ? best.legs[0].route : null); row.planner = best ? { changes: best.changes, min: Math.round((best.arr - best.dep) / 60), routes: [...new Set(best.legs.map(l => l.route).filter(Boolean))] } : null;
  row.status = jr || rr ? 'doorgaand' : best ? (best.changes ? 'met echte overstap' : 'doorgaand') : (f == null || t == null ? 'station niet in het spel' : 'geen verbinding');
  rows.push(row); }
const out = { generated: new Date().toISOString().slice(0, 10), graph, links: rows, routes: IDX.filter(r => !r.journey).length, journeys: JS.length };
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
const md = [`# Connected Europe 7.0 – netwerkdekking (${out.generated})`, '', 'Automatisch berekend met `node tools/routegen/coverage101.mjs` uit de bestanden in de repository; niets is geschat of met de hand ingevuld.', '',
  '## Spoorgraaf (OSM via Overture, ODbL)', '', `| Kenmerk | Waarde |`, `|---|---|`, `| Landbestanden | ${graph.files} (incl. XM: onderzeese tunnels) |`, `| Randen / knopen | ${graph.edges} / ${graph.nodes} |`, `| Spoorlengte | ${graph.km} km |`,
  `| Samenhangende componenten | ${graph.components} (grootste ${graph.largestPct} % van de lengte; ${graph.componentsOver50km} componenten > 50 km) |`,
  `| Na samenvoegen van losse eindpunten ≤ 15 m (zelfde regel als routegen RW_SNAP) | ${graph.afterSnap15.merged} samengevoegd → ${graph.afterSnap15.components} componenten (grootste ${graph.afterSnap15.largestPct} %) |`,
  `| Doodlopende eindpunten | ${graph.deadEnds} (veelal echte stootjukken, zijsporen en de rand van het uittreksel) |`, `| Dubbele randen (zelfde knopen en lengte) | ${graph.duplicateEdges} |`, '',
  'Grensoverschrijdende knopen (gedeelde OSM-knopen tussen twee landbestanden):', '', ...Object.entries(graph.crossBorderNodes).sort().map(([k, v]) => `- ${k}: ${v}`), '',
  `## Prioritaire verbindingen (${rows.length})`, '', `Speelbaar: ${out.routes} routes en ${out.journeys} doorgaande reizen. "Doorgaand" = één trein in het spel (route of gecontroleerde reis). "Met echte overstap" = alleen via de reisplanner, met overstap op een echt station.`, '',
  '| Van | Naar | Status | Doorgaande reis / route | Reisplanner (snelste, 06:00) |', '|---|---|---|---|---|',
  ...rows.map(r => `| ${r.a} | ${r.b} | ${r.status} | ${r.journey || r.route || '–'} | ${r.planner ? `${r.planner.changes}× overstap, ${Math.floor(r.planner.min / 60)} u ${String(r.planner.min % 60).padStart(2, '0')} – ${r.planner.routes.join(' → ')}` : '–'} |`)].join('\n');
if (arg('--md')) fs.writeFileSync(arg('--md'), md + '\n'); else console.log(md);
console.log(JSON.stringify({ graph, counts: rows.reduce((m, r) => (m[r.status] = (m[r.status] || 0) + 1, m), {}) }));

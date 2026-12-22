#!/usr/bin/env node
// 9.7.1 Railway Geometry 4.0: kwaliteitsscore per route (gebouwd tracé zoals de speler het ziet + brondata) → data/quality/geometry.json
// (gelezen door het technische Control Center). Er wordt niets gewijzigd: alleen bewezen fouten worden apart, met een eigen tool, hersteld.
// Gebruik: node --import ./tests/three-loader.mjs tools/geometry971.mjs
import fs from 'node:fs';
import { Route } from '../src/world/routeCore.js';
import { auditRoute, auditCenterline } from '../src/world/geometry.js';
const dir = 'data/routes/', out = [];
for (const f of fs.readdirSync(dir).sort()) {
  if (!f.endsWith('.json') || ['index.json', 'journeys.json', 'connections.json'].includes(f)) continue;
  const d = JSON.parse(fs.readFileSync(dir + f, 'utf8')); if (!d.waypoints) continue;
  const c = auditCenterline(new Route(d)), s = auditRoute(d); const byType = {}; for (const i of c.issues) if (i.sev !== 'info') byType[i.type] = (byType[i.type] || 0) + 1;
  out.push({ id: d.id, name: d.name, km: c.lengthKm, score: c.score, sourceScore: s.score, hairpinsRemovedAtLoad: c.hairpinsRemovedAtLoad, runHeadM: c.runHeadM, runTailM: c.runTailM, byType,
    top: c.issues.filter(i => i.sev === 'fout').concat(c.issues.filter(i => i.sev === 'waarschuwing' && i.type !== 'hellingsprong')).slice(0, 6).map(i => ({ type: i.type, sev: i.sev, km: i.km, detail: i.detail })) });
}
fs.mkdirSync('data/quality', { recursive: true });
const sum = { routes: out.length, avgScore: +(out.reduce((a, r) => a + r.score, 0) / out.length).toFixed(1), withErrors: out.filter(r => r.top.some(i => i.sev === 'fout')).length };
fs.writeFileSync('data/quality/geometry.json', JSON.stringify({ generated: new Date().toISOString().slice(0, 10), tool: 'tools/geometry971.mjs', note: 'score 0–100: 100 − 2 × (fout×3 + waarschuwing) per 100 km; gebouwd tracé (na het verwijderen van keerlussen bij het laden)', summary: sum, routes: out }));
console.log(JSON.stringify(sum));

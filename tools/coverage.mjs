#!/usr/bin/env node
// Telt de SPEELBARE wereld eerlijk uit de gegenereerde routebestanden (geen schattingen):
// routes, spoor-km (per route; grensroutes per land gesplitst op stationsland), unieke stations, landen, treinen en 3D-vormen.
// Gebruik: node tools/coverage.mjs [--md docs/WORLD_COVERAGE.md]   (schrijft ook docs/coverage.json)
import fs from 'node:fs';
const J = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const idx = J('data/routes/index.json').routes; const T = J('data/trains.json').trains;
const per = {}; const stIds = new Map(); let km = 0;
for (const r of idx) { const R = J(`data/routes/${r.id}.json`); km += r.km;
  const ccs = R.stations.map(s => s.cc).filter(Boolean); const share = {}; for (const c of ccs) share[c] = (share[c] || 0) + 1;
  for (const [cc, n] of Object.entries(share)) { const P = per[cc] ||= { routes: new Set(), km: 0, stations: new Set() }; P.routes.add(r.id); P.km += r.km * n / ccs.length; }
  for (const s of R.stations) { const key = (s.wikidata || s.uic || s.name) + '|' + (s.cc || ''); stIds.set(key, s); (per[s.cc] ||= { routes: new Set(), km: 0, stations: new Set() }).stations.add(key); } }
const journeys = (() => { try { return J('data/routes/journeys.json').journeys || []; } catch { return []; } })();
const shapes = (() => { try { const m = J('assets/trains/manifest.json').models; const fam = new Set(); for (const t of T) { const des = m.find(x => x.key.startsWith(t.id + ':')); fam.add(t.family + ':' + (t.loco || '')); } return fam.size; } catch { return null; } })();
// Netwerkcomponenten: routes die via overstapstations (data/routes/connections.json) aan elkaar hangen.
const comps = (() => { try { const C = J('data/routes/connections.json').stations; const par = new Map(idx.map(r => [r.id, r.id])); const f = x => { while (par.get(x) !== x) x = par.get(x); return x; };
  for (const list of Object.values(C)) { const ids = [...new Set(list.map(e => e.route))].filter(id => par.has(id)); for (const id of ids.slice(1)) par.set(f(id), f(ids[0])); }
  const g = new Map(); for (const r of idx) { const k = f(r.id); const G = g.get(k) || { routes: 0, km: 0, countries: new Set(), ids: [] }; G.routes++; G.km += r.km; (r.countries || [r.country]).forEach(c => G.countries.add(c)); G.ids.push(r.id); g.set(k, G); }
  return [...g.values()].sort((a, b) => b.km - a.km).map(G => ({ routes: G.routes, km: Math.round(G.km), countries: [...G.countries].sort(), ids: G.routes <= 12 ? G.ids : undefined })); } catch { return null; } })();
const out = { generated: new Date().toISOString(), routes: idx.length, km: Math.round(km), stations: stIds.size, countries: Object.keys(per).sort(), journeys: journeys.length,
  trains: T.length, trainsVariantOnSharedShape: T.filter(t => t.v90).length, shapeFamilies: shapes, components: comps ? comps.length : null, largestComponent: comps ? { routes: comps[0].routes, km: comps[0].km, countries: comps[0].countries } : null,
  perCountry: Object.fromEntries(Object.entries(per).sort().map(([cc, P]) => [cc, { routes: P.routes.size, km: Math.round(P.km), stations: P.stations.size }])) };
fs.mkdirSync(new URL('../docs/', import.meta.url), { recursive: true }); fs.writeFileSync(new URL('../docs/coverage.json', import.meta.url), JSON.stringify(out, null, 1)); if (comps) fs.writeFileSync(new URL('../docs/network_components.json', import.meta.url), JSON.stringify(comps, null, 1));
console.log(JSON.stringify({ ...out, perCountry: undefined }), '\n', Object.entries(out.perCountry).map(([c, v]) => `${c}: ${v.routes} routes, ${v.km} km, ${v.stations} st.`).join('\n '));
if (process.argv.includes('--md')) {
  const names = { AT: 'Oostenrijk', BE: 'België', CH: 'Zwitserland', CZ: 'Tsjechië', DE: 'Duitsland', DK: 'Denemarken', ES: 'Spanje', FR: 'Frankrijk', GB: 'Verenigd Koninkrijk', HU: 'Hongarije', IT: 'Italië', LU: 'Luxemburg', NL: 'Nederland', PL: 'Polen', SE: 'Zweden' };
  const rows = Object.entries(out.perCountry).map(([cc, v]) => `| ${cc} | ${names[cc] || cc} | ${v.routes} | ${v.km.toLocaleString('nl-BE')} | ${v.stations} |`).join('\n');
  const list = idx.map(r => `| ${r.id} | ${r.name} | ${(r.countries || [r.country]).join(', ')} | ${r.km} | ${r.stations} | ${r.defaultTrain || ''} |`).join('\n');
  const md = `# WORLD COVERAGE — RailWorld Europe ${JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}\n\nAutomatisch gegenereerd met \`node tools/coverage.mjs --md\` uit de echte routebestanden (${out.generated.slice(0, 10)}).\nAlleen **speelbare** routes tellen (gegenereerd, met dienstregeling en standaardtrein). Routeringsgrafen zonder route tellen niet.\n\n` +
    `## Totaal\n| Grootheid | Waarde |\n|---|---|\n| Speelbare routes | ${out.routes} |\n| Spoor-km (som van routelengtes, incl. ±2 km uitloop per kopstation) | ${out.km.toLocaleString('nl-BE')} |\n| Unieke stations op speelbare routes | ${out.stations.toLocaleString('nl-BE')} |\n| Landen met speelbare routes | ${out.countries.length} (${out.countries.join(', ')}) |\n| Doorlopende reizen (meerdere routes zonder hoofdmenu) | ${out.journeys} |\n| Treintypes in de catalogus | ${out.trains} (waarvan ${out.trainsVariantOnSharedShape} 9.0-varianten op een gedeelde vormfamilie) |\n| Netwerkcomponenten (routes verbonden via overstapstations) | ${out.components}; grootste: ${out.largestComponent?.routes} routes, ${out.largestComponent?.km.toLocaleString('nl-BE')} km, ${out.largestComponent?.countries.length} landen |\n\n` +
    `## Netwerkcomponenten\nHet net is **niet** volledig samenhangend. Losse delen ontstaan waar de echte verbindingslijn (nog) geen speelbare route is of de OSM-graaf een gat heeft.\n\n| Routes | km | Landen | Routes (kleine delen) |\n|---|---|---|---|\n${(comps || []).map(c => `| ${c.routes} | ${c.km.toLocaleString('nl-BE')} | ${c.countries.join(', ')} | ${(c.ids || []).join(', ')} |`).join('\n')}\n\n` +
    `## Per land\nKm van grensroutes is verdeeld naar het aandeel stations per land.\n\n| Code | Land | Routes (incl. grensroutes) | km | Stations |\n|---|---|---|---|---|\n${rows}\n\n## Alle routes\n| id | Naam | Landen | km | Stations | Standaardtrein |\n|---|---|---|---|---|---|\n${list}\n`;
  fs.writeFileSync(new URL('../WORLD_COVERAGE.md', import.meta.url), md); console.log('WORLD_COVERAGE.md geschreven'); }

#!/usr/bin/env node
// Vergelijkt twee profile-stats-bestanden en schrijft een Markdown-tabel (alle routes, totalen).
// Gebruik: node tools/speed/compare.mjs voor.json na.json [titel] > rapport.md
import fs from 'node:fs';
const [A, B, title = 'Vergelijking baanvaksnelheden'] = process.argv.slice(2);
const a = JSON.parse(fs.readFileSync(A, 'utf8')), b = JSON.parse(fs.readFileSync(B, 'utf8'));
const ids = Object.keys(b).filter(id => a[id]).sort();
const tot = (o) => { const v = ids.map(id => o[id]), km = v.reduce((s, x) => s + x.km, 0); return { km, ch: v.reduce((s, x) => s + x.changes, 0), sh: v.reduce((s, x) => s + x.zonesUnder1km, 0),
  bn: v.reduce((s, x) => s + x.belowNominalPct * x.km, 0) / km, min: v.reduce((s, x) => s + x.idealMin, 0), osm: v.reduce((s, x) => s + (x.osmPct || 0) * x.km, 0) / km }; };
const TA = tot(a), TB = tot(b);
const out = [`# ${title}`, '', `Bron: \`${A}\` → \`${B}\` (${ids.length} routes, ${TB.km.toFixed(0)} km). Gemeten met \`tools/speed/profile-stats.mjs\`.`, '',
  '| | vóór | na |', '|---|---:|---:|',
  `| snelheidswisselingen | ${TA.ch} (${(TA.ch / TA.km * 100).toFixed(1)}/100 km) | ${TB.ch} (${(TB.ch / TB.km * 100).toFixed(1)}/100 km) |`,
  `| zones korter dan 1 km | ${TA.sh} | ${TB.sh} |`, `| afstand onder de baanvaksnelheid | ${TA.bn.toFixed(1)} % | ${TB.bn.toFixed(1)} % |`,
  `| ideale rijtijd alle routes (min) | ${TA.min.toFixed(0)} | ${TB.min.toFixed(0)} |`, `| OSM-maxspeed-dekking | ${TA.osm.toFixed(1)} % | ${TB.osm.toFixed(1)} % |`, '',
  '| route | km | wissel./100 km vóór | na | zones <1 km vóór | na | onder nominaal vóór | na | gem. km/h vóór | na | OSM % |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
for (const id of ids) { const x = a[id], y = b[id]; out.push(`| ${id} | ${y.km} | ${x.perHundredKm} | ${y.perHundredKm} | ${x.zonesUnder1km} | ${y.zonesUnder1km} | ${x.belowNominalPct} % | ${y.belowNominalPct} % | ${x.meanKmh} | ${y.meanKmh} | ${y.osmPct || 0} |`); }
console.log(out.join('\n'));

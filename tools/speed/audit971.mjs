#!/usr/bin/env node
// 9.7.1 Speed 6.1-audit: baanvaksnelheden van de hoofdcorridors controleren tegen hun gedocumenteerde ontwerp-/maximumsnelheid.
// Er wordt NIETS automatisch verhoogd of verlaagd: hoger dan de referentie = fout (te controleren), lager = info (OSM geeft
// plaatselijke beperkingen). Ook: aandeel OSM-gevalideerd vs. benaderd (stationsvakprofiel), korte dips/pieken op open lijn.
// Gebruik: node --import ./tests/three-loader.mjs tools/speed/audit971.mjs [--json uit.json]
import fs from 'node:fs';
import { Route } from '../../src/world/routeCore.js';
import { buildSpeedProfile } from '../../src/world/speedEngine.js';
// referentie = hoogste toegelaten snelheid op het traject volgens openbare lijnbeschrijvingen (lijnnaam erbij, voor controle)
export const SPEED_REF = {
  'koeln-frankfurt': { kmh: 300, line: 'NBS Köln–Rhein/Main' },
  'frankfurt-nuernberg': { kmh: 200, line: 'Frankfurt–Hanau–Würzburg–Nürnberg (ABS)' },
  'nuernberg-muenchen': { kmh: 300, line: 'NBS Nürnberg–Ingolstadt + ABS Ingolstadt–München' },
  'brussel-koeln': { kmh: 160, line: 'L36/L37 (klassieke lijn met stoptreinhaltes; HSL 2/3 is een ander tracé)', note: 'OSM 300 km/h (HSL 2, parallel) en 250 km/h (Düren–Köln, KBS 480) vallen binnen de koppeltolerantie maar worden door de parallelspoorregel geweigerd: het spel kan niet bewijzen dat het tracé op het snelle spoor ligt → niet verhoogd' },
  'oostende-brussel': { kmh: 160, line: 'L50A Oostende–Brugge–Gent–Brussel' },
  'antwerpen-rotterdam': { kmh: 140, line: 'L12 / Staatslijn I via Roosendaal (klassiek; HSL 4/HSL-Zuid is een ander tracé)' },
  'rotterdam-amsterdam': { kmh: 140, line: 'Oude Lijn via Den Haag–Leiden (klassiek; HSL-Zuid is een ander tracé)' },
  'berlin-hannover': { kmh: 250, line: 'SFS Hannover–Berlin' },
  'paris-lille': { kmh: 300, line: 'LGV Nord' },
};
export function auditSpeed(id, data) {
  const R = new Route(data), P = buildSpeedProfile(R), LB = 25, n = P.line.length, ref = SPEED_REF[id];
  const km = {}; for (const z of P.zones) km[z.src] = (km[z.src] || 0) + (z.s1 - z.s0) / 1000;
  for (const k in km) km[k] = +km[k].toFixed(1);
  const total = R.L / 1000, osmKm = km.osm || 0; let maxLine = 0, maxNom = 0; for (let b = 0; b < n; b++) { maxLine = Math.max(maxLine, P.line[b]); maxNom = Math.max(maxNom, P.nominal[b]); }
  const issues = [];
  if (ref && maxLine > ref.kmh) issues.push({ sev: 'fout', type: 'bovenReferentie', detail: `max ${maxLine} km/h > ${ref.kmh} km/h (${ref.line})` });
  if (ref && maxNom < ref.kmh * 0.8) issues.push({ sev: 'info', type: 'onderReferentie', detail: `hoogste baanvaksnelheid ${maxNom} km/h, referentie ${ref.kmh} km/h` });
  // korte geïsoleerde dips op open lijn (< 400 m, ≥ 60 km/h lager dan beide buren, geen station/boog) → te controleren in OSM
  const runs = []; let b0 = 0; for (let b = 1; b <= n; b++) if (b === n || P.line[b] !== P.line[b0]) { runs.push({ b0, b1: b - 1, v: P.line[b0], src: P.zones.find(z => z.s0 <= b0 * LB && z.s1 > b0 * LB)?.src }); b0 = b; }
  for (let i = 1; i < runs.length - 1; i++) { const r = runs[i], a = runs[i - 1], c = runs[i + 1]; const len = (r.b1 - r.b0 + 1) * LB;
    if (len < 400 && r.src === 'osm' && a.v - r.v >= 60 && c.v - r.v >= 60) issues.push({ sev: 'waarschuwing', type: 'korteDip', km: +(r.b0 * LB / 1000).toFixed(2), detail: `${r.v} km/h over ${len} m tussen ${a.v} en ${c.v}` }); }
  return { id, lengthKm: +total.toFixed(1), ref: ref || null, maxLine, maxNominal: maxNom, kmBySource: km, osmShare: +(osmKm / total).toFixed(3), osmRejected: R.osmRejected || 0, issues };
}
if (import.meta.url === 'file://' + process.argv[1] || process.argv[1]?.endsWith('audit971.mjs')) {
  const args = process.argv.slice(2), jo = args.indexOf('--json'); const out = [];
  for (const id of Object.keys(SPEED_REF)) { const r = auditSpeed(id, JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8'))); out.push(r);
    console.log(`${id.padEnd(22)} ${String(r.lengthKm).padStart(6)} km  max ${r.maxLine}/${r.ref.kmh}  OSM ${(r.osmShare * 100).toFixed(0)} %  ${JSON.stringify(r.kmBySource)}  ${r.issues.map(i => i.sev + ':' + i.type + (i.km != null ? '@' + i.km : '')).join(' ')}`); }
  if (jo >= 0) fs.writeFileSync(args[jo + 1], JSON.stringify({ generated: new Date().toISOString().slice(0, 10), note: 'Speed 6.1-audit (9.7.1): niets automatisch gewijzigd', routes: out }, null, 1));
}

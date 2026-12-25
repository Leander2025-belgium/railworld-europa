#!/usr/bin/env node
// 9.0 Wereldpakketten: bouwt data/packs/manifest.json uit de bestanden in git (reproduceerbaar).
// Pakketten: 'core' (spel, code, gedeelde data), 'trains' (3D-treinmodellen), en één pakket per land (routes, dienstregelingen, landgebruik).
// Per bestand: grootte en SHA-256 (integriteitscontrole in de browser). Versie = hash over alle bestandshashes.
// Gebruik: node tools/worldpacks/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const files = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').filter(Boolean).filter(f => fs.existsSync(path.join(ROOT, f)));
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes/index.json'), 'utf8')).routes; const ccOf = new Map(idx.map(r => [r.id, r.country]));
const NAMES = { AT: 'Oostenrijk', BE: 'België', CH: 'Zwitserland', DE: 'Duitsland', DK: 'Denemarken', FR: 'Frankrijk', LU: 'Luxemburg', NL: 'Nederland', GB: 'Verenigd Koninkrijk', IT: 'Italië', ES: 'Spanje', SE: 'Zweden', PL: 'Polen', CZ: 'Tsjechië', HU: 'Hongarije' };
const packs = { core: { id: 'core', name: 'Basisspel (code, interface, gedeelde data)', files: [] }, trains: { id: 'trains', name: 'Treinmodellen (GLB)', files: [] } };
const pack = (cc) => packs[cc] || (packs[cc] = { id: cc, name: 'Land: ' + (NAMES[cc] || cc), country: cc, files: [] });
for (const f of files) {
  let p = null, m;
  if (/^(src|vendor)\//.test(f) || /^index\.html$|^sw\.js$/.test(f) || /^data\/(i18n\/|[^/]+\.json$)/.test(f) || f === 'data/routes/index.json' || /^data\/world\/[^/]+\.json$/.test(f) || /^data\/network\/[^/]+\.json$/.test(f) || /^assets\/(models\/|manifest\.json)/.test(f)) p = 'core';
  else if (/^assets\/trains\//.test(f)) p = 'trains';
  else if (/^data\/world\/city\/[^/]+\.json$/.test(f)) p = 'BE'; // 9.3 showcasesteden (Overture/OSM), allemaal in België
  else if ((m = f.match(/^data\/(?:routes|timetables)\/([^/]+)\.json$/)) || (m = f.match(/^data\/world\/lc\/([^/.]+)\.(?:lc|feat)\.gz$/))) { const cc = ccOf.get(m[1]); if (cc) p = cc; }
  if (!p) continue; const buf = fs.readFileSync(path.join(ROOT, f));
  (packs[p] || pack(p)).files.push({ p: f, b: buf.length, h: crypto.createHash('sha256').update(buf).digest('hex') });
}
const out = { generated: new Date().toISOString().slice(0, 10), packs: Object.values(packs).map(k => ({ ...k, bytes: k.files.reduce((a, f) => a + f.b, 0), routes: k.country ? idx.filter(r => r.country === k.country).map(r => r.id) : undefined,
  version: crypto.createHash('sha256').update(k.files.map(f => f.p + f.h).join()).digest('hex').slice(0, 12) })) };
fs.writeFileSync(path.join(ROOT, 'data/packs/manifest.json'), JSON.stringify(out));
for (const k of out.packs) console.log(k.id.padEnd(7), String(k.files.length).padStart(4), 'bestanden', (k.bytes / 1e6).toFixed(1).padStart(7), 'MB  v' + k.version);

#!/usr/bin/env node
// 9.0 Control Center: detectie van ontbrekende assets en licenties.
// Controleert of alles waar de game naar verwijst echt aanwezig is, of elk extern asset een licentie heeft uit de toegestane lijst,
// en welke bestanden nergens naar verwezen worden (alleen ter info). Exitcode 1 bij ontbrekende bestanden of licentieproblemen.
// Gebruik: node tools/assetcheck.mjs [--json]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// licenties die vrij gebruik in een (ook verspreide) game toestaan; naamsvermelding staat in assets/LICENSES.md
export const OK_LICENCES = /^(CC0|CC-?BY(-SA)?|CC BY(-SA)?|ODbL|MIT|Apache|BSD|public domain|PD$|eigen werk|own work)/i; // 9.6: PD = publiek domein (Commons)

export function checkAssets(root = ROOT) {
  const rd = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
  const has = (p) => { try { return fs.statSync(path.join(root, p)).size > 0; } catch { return false; } };
  const R = { missing: [], licence: [], unused: [], counts: {}, notes: [] };
  const miss = (what, file) => R.missing.push({ what, file });
  // 1) algemene 3D-assets (CC0-bibliotheek)
  const am = rd('assets/manifest.json'), used = new Set();
  for (const a of am.assets) { for (const f of [a.file, a.lod1].filter(Boolean)) { used.add('assets/models/' + f); if (!has('assets/models/' + f)) miss('model ' + a.id, 'assets/models/' + f); }
    if (!a.licence || !OK_LICENCES.test(a.licence)) R.licence.push({ what: 'model ' + a.id, licence: a.licence || null }); }
  R.counts.models = am.assets.length;
  // 2) treinmodellen (eigen werk, CC0)
  const tm = rd('assets/trains/manifest.json'); if (!OK_LICENCES.test(tm.license || '')) R.licence.push({ what: 'treinmodellen', licence: tm.license || null });
  for (const m of tm.models) { used.add('assets/trains/' + m.file); if (!has('assets/trains/' + m.file)) miss('trein ' + m.key, 'assets/trains/' + m.file); }
  R.counts.trainModels = tm.models.length;
  // 3) PBR-texturen
  const pm = rd('assets/pbr/manifest.json'); let tex = 0;
  for (const [k, m] of Object.entries(pm.materials)) { if (!OK_LICENCES.test(m.license || pm.license || '')) R.licence.push({ what: 'textuur ' + k, licence: m.license || null });
    for (const f of Object.values(m.files || {})) { const p = f.path || f; if (typeof p !== 'string') continue; used.add(p); tex++; if (!has(p)) { if (/\/4k\//.test(p)) R.notes.push('4K-textuur niet in de repository (optioneel pakket): ' + p); else miss('textuur ' + k, p); } } }
  R.counts.textures = tex;
  // 4) geluid
  const au = rd('assets/audio/manifest.json'); const snd = Array.isArray(au.sounds) ? au.sounds : Object.values(au.sounds || {});
  for (const s of snd) { const f = s.file || s.path; if (f) { const p = f.startsWith('assets/') ? f : 'assets/audio/' + f; used.add(p); if (!has(p)) miss('geluid ' + (s.id || f), p); }
    if (f && !OK_LICENCES.test(s.license || s.licence || '')) R.licence.push({ what: 'geluid ' + (s.id || f), licence: s.license || s.licence || null }); }
  R.counts.sounds = snd.length; if (!snd.length) R.notes.push('Geen opgenomen geluiden: alle geluid is synthetisch (Web Audio).');
  // 5) routes, standaardtreinen en wereldgegevens
  const idx = rd('data/routes/index.json').routes, trains = new Set(rd('data/trains.json').trains.map(t => t.id));
  for (const r of idx) { if (!has('data/routes/' + r.id + '.json')) miss('route ' + r.id, 'data/routes/' + r.id + '.json');
    if (r.defaultTrain && !trains.has(r.defaultTrain)) miss('standaardtrein van ' + r.id, 'data/trains.json#' + r.defaultTrain);
    for (const ext of ['.lc.gz', '.feat.gz']) if (!has('data/world/lc/' + r.id + ext)) R.notes.push('geen landgebruik/OSM-objecten voor ' + r.id + ' (' + ext + '): eenvoudig terrein'); }
  R.counts.routes = idx.length;
  // 6) licentiebestand aanwezig
  if (!has('assets/LICENSES.md')) miss('licentieoverzicht', 'assets/LICENSES.md');
  // 7) niet-gebruikte modelbestanden (info)
  for (const dir of ['assets/models']) for (const f of fs.readdirSync(path.join(root, dir))) { const p = dir + '/' + f; if (f.endsWith('.glb') && !used.has(p)) R.unused.push(p); }
  R.ok = !R.missing.length && !R.licence.length;
  return R;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const R = checkAssets();
  if (process.argv.includes('--json')) console.log(JSON.stringify(R, null, 1));
  else { console.log(`Assets: ${JSON.stringify(R.counts)}`); console.log(`Ontbrekend: ${R.missing.length}`); for (const m of R.missing.slice(0, 50)) console.log('  ✗ ' + m.what + ' → ' + m.file);
    console.log(`Licentieproblemen: ${R.licence.length}`); for (const l of R.licence) console.log('  ⚠ ' + l.what + ': ' + l.licence);
    console.log(`Niet gebruikt: ${R.unused.length}`); for (const n of [...new Set(R.notes)].slice(0, 20)) console.log('  ℹ ' + n); console.log(R.ok ? 'OK' : 'NIET OK'); }
  process.exit(R.ok ? 0 : 1);
}

// 9.0 wereldpakketten: het manifest moet bij de bestanden passen (anders faalt elke download/controle in de game met "hash klopt niet").
// Code ('core') wordt bij elke release opnieuw gehasht door tools/package_full.py; hier worden de data- en treinpakketten bewaakt.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import crypto from 'node:crypto';
test('pakketmanifest: elke route heeft een landpakket en alle data-/treinhashes kloppen', () => {
  const M = JSON.parse(fs.readFileSync('data/packs/manifest.json', 'utf8')), idx = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
  const inPack = new Set(M.packs.flatMap(p => p.files.map(f => f.p)));
  for (const r of idx) assert.ok(inPack.has('data/routes/' + r.id + '.json'), 'route niet in een pakket: ' + r.id);
  const bad = []; for (const p of M.packs) if (p.id !== 'core') for (const f of p.files) { const h = crypto.createHash('sha256').update(fs.readFileSync(f.p)).digest('hex'); if (h !== f.h) bad.push(f.p); }
  assert.deepEqual(bad, [], 'verouderde hashes; draai: node tools/worldpacks/build.mjs');
});

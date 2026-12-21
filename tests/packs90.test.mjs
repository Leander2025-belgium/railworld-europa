// 9.0 wereldpakketten: het manifest moet bij de bestanden passen (anders faalt elke download/controle in de game met "hash klopt niet").
// 9.7.1: ook 'core' wordt gecontroleerd — update.sh/Docker herbouwen het manifest niet, dus het gecommitte manifest is wat Asset Streaming verifieert.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import crypto from 'node:crypto';
test('pakketmanifest: elke route heeft een landpakket en alle data-/treinhashes kloppen', () => {
  const M = JSON.parse(fs.readFileSync('data/packs/manifest.json', 'utf8')), idx = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
  const inPack = new Set(M.packs.flatMap(p => p.files.map(f => f.p)));
  for (const r of idx) assert.ok(inPack.has('data/routes/' + r.id + '.json'), 'route niet in een pakket: ' + r.id);
  const bad = []; for (const p of M.packs) for (const f of p.files) { const h = crypto.createHash('sha256').update(fs.readFileSync(f.p)).digest('hex'); if (h !== f.h) bad.push(f.p); }
  assert.deepEqual(bad, [], 'verouderde hashes; draai: node tools/worldpacks/build.mjs');
});

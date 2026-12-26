// 10.0 RC2 Train Experience 6.0: elke treinmodel-GLB is structureel geldig en heeft drie LOD's met dalend detail
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { validateGlb } from '../tools/trainmodels/validate_rc2.mjs';
const DIR = new URL('../assets/trains/', import.meta.url).pathname;
test('alle treinmodellen: geldige GLB (buffers, accessors, indices) + LOD0 ≥ LOD1 ≥ LOD2 > 0', () => {
  let n = 0; const bad = [];
  for (const d of fs.readdirSync(DIR)) { const p = path.join(DIR, d); if (!fs.statSync(p).isDirectory()) continue;
    for (const f of fs.readdirSync(p).filter(f => f.endsWith('.glb'))) { n++; const r = validateGlb(fs.readFileSync(path.join(p, f)));
      if (r.err.length) bad.push(`${d}/${f}: ${r.err[0]}`); else if (!(r.lod.every(x => x > 0) && r.lod[0] >= r.lod[1] && r.lod[1] >= r.lod[2])) bad.push(`${d}/${f}: LOD ${r.lod}`); } }
  assert.ok(n >= 300, 'aantal modellen ' + n); assert.deepEqual(bad, []);
});
test('validator vangt kapotte GLB op', () => { assert.deepEqual(validateGlb(Buffer.alloc(20)).err, ['geen glTF-magic']); });

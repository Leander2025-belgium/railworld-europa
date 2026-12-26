// RC2 Desktop Engine 2.0: alle bestandsnamen moeten op Windows uit te checken en uit te pakken zijn (Windows-installer).
// Geen punt of spatie op het einde, geen <>:"|?* of stuurtekens, geen gereserveerde namen (CON, NUL, COM1 …) en geen twee
// paden die alleen in hoofdletters verschillen. Aanleiding: een afgekapte Commons-bestandsnaam liet de Windows-build falen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', 'node_modules', 'dist', 'out', '.cache']);
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
function walk(d, rel = '', out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const r = rel ? rel + '/' + e.name : e.name; out.push(r); if (e.isDirectory()) walk(path.join(d, e.name), r, out); } return out; }
test('bestandsnamen zijn geldig onder Windows', () => {
  const all = walk(ROOT), bad = [];
  for (const r of all) { const n = r.split('/').pop(); if (/[. ]$/.test(n) || /[<>:"|?*\x00-\x1f\\]/.test(n) || RESERVED.test(n)) bad.push(r); }
  assert.deepEqual(bad, []);
  const seen = new Map(), dup = []; for (const r of all) { const k = r.toLowerCase(); if (seen.has(k)) dup.push([seen.get(k), r]); else seen.set(k, r); }
  assert.deepEqual(dup, []);
});

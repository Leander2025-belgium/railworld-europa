// 10.0 RC: elk treinmodel (GLB) heeft in elke LOD een wagenbak met geometrie. Aanleiding: de ICNG-kop (ns_icng/core) werd
// zonder LOD0-romp geëxporteerd (overlappende ramen -> boolean sneed de romp weg), waardoor de trein 'uit elkaar' rendert.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const DIR = path.resolve('assets/trains');
function gltfJson(f) { const b = fs.readFileSync(f); if (b.toString('latin1', 0, 4) !== 'glTF') return null; const n = b.readUInt32LE(12); return JSON.parse(b.toString('utf8', 20, 20 + n)); }
test('elke GLB-trein heeft een wagenbak met driehoeken in LOD0, LOD1 en LOD2', () => {
  const files = fs.readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => fs.readdirSync(path.join(DIR, d.name)).filter(f => f.endsWith('.glb')).map(f => path.join(DIR, d.name, f)));
  assert.ok(files.length > 50, 'treinmodellen gevonden: ' + files.length); const bad = [];
  for (const f of files) {
    const j = gltfJson(f); if (!j) continue;
    for (const nd of j.nodes) {
      if (!/^body[0-2]_/.test(nd.name || '') || nd.children?.length) continue;
      const m = j.meshes?.[nd.mesh]; const cnt = m ? m.primitives.reduce((s, p) => s + (p.indices != null ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count), 0) : 0;
      if (cnt < 3) bad.push(path.relative(DIR, f) + ':' + nd.name);
    }
  }
  assert.deepEqual(bad, [], 'wagenbak zonder geometrie');
});

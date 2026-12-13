// 9.2: GLB-modellen comprimeren met EXT_meshopt_compression (meshoptimizer) – optioneel.
// De game laadt zowel gecomprimeerde als ongecomprimeerde modellen (src/rendering/gltf.js).
// Kwaliteit: posities 16 bit (op een rijtuig van 27 m ≈ 0,4 mm), normalen 12 bit, UV 14 bit → visueel verliesvrij.
// Standaard alleen een proefrun met het resultaat per bestand; --write overschrijft (maak eerst een kopie of gebruik git).
// Gebruik: node tools/assets/compress_glb.mjs <map-of-bestand> [--write] [--out <map>]
import fs from 'fs'; import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const args = process.argv.slice(2), write = args.includes('--write'), oi = args.indexOf('--out'), outDir = oi >= 0 ? args[oi + 1] : null, target = args.find(a => !a.startsWith('--') && a !== outDir);
if (!target) { console.log('gebruik: node tools/assets/compress_glb.mjs <map-of-bestand> [--write] [--out <map>]'); process.exit(2); }
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const files = fs.statSync(target).isDirectory() ? fs.readdirSync(target, { recursive: true }).map(f => path.join(target, String(f))).filter(f => f.endsWith('.glb')) : [target];
let a = 0, b = 0;
for (const f of files) {
  const before = fs.statSync(f).size; const doc = await io.read(f);
  if (doc.getRoot().listExtensionsUsed().some(e => e.extensionName === 'EXT_meshopt_compression')) { console.log('al gecomprimeerd', f); continue; }
  await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }));
  const buf = await io.writeBinary(doc); a += before; b += buf.length;
  const dst = outDir ? path.join(outDir, path.relative(fs.statSync(target).isDirectory() ? target : path.dirname(target), f)) : f;
  if (write || outDir) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, buf); }
  console.log(`${path.basename(f)}: ${(before / 1e6).toFixed(2)} → ${(buf.length / 1e6).toFixed(2)} MB${write || outDir ? '' : ' (proef)'}`);
}
console.log(`totaal ${(a / 1e6).toFixed(1)} → ${(b / 1e6).toFixed(1)} MB (${a ? Math.round(100 - b / a * 100) : 0}% kleiner)`);

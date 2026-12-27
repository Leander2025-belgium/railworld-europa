// RC2 eind: verwijdert driehoeken met oppervlakte nul uit Blender-treinmodellen (ontstaan bij het snijden langs de kleurgrenzen,
// crisp_split, en in de ringkappen van de kop). Ze zijn onzichtbaar (geen oppervlak) maar kosten rekenwerk; het beeld verandert niet.
// Gebruikt door build98.mjs na elke bouw; ook los uit te voeren op bestaande modellen:
//   node tools/blender/degen98.mjs            (alle blender98-modellen in assets/trains, manifest wordt bijgewerkt)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';

const AREA2 = 1e-12; /* (2 x oppervlakte)^2 in m^4: < 5e-7 m^2 telt als nul */
export function dropDegenerate(doc) {
  const lods = []; const root = doc.getRoot().listScenes()[0].listChildren()[0]; let removed = 0;
  const walk = (n, lod) => { const L = lod ?? (/LOD([0-9])/.exec(n.getName() || '')?.[1]); const m = n.getMesh();
    if (m) for (const p of m.listPrimitives()) { const idx = p.getIndices(), pos = p.getAttribute('POSITION'); if (!idx || !pos || p.getMode() !== 4) { if (L != null && idx) lods[L] = (lods[L] || 0) + idx.getCount() / 3; continue; }
      const I = idx.getArray(), keep = []; const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
      for (let k = 0; k < I.length; k += 3) { pos.getElement(I[k], a); pos.getElement(I[k + 1], b); pos.getElement(I[k + 2], c);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z >= AREA2) keep.push(I[k], I[k + 1], I[k + 2]); }
      if (keep.length < I.length) { removed += (I.length - keep.length) / 3; idx.setArray(new I.constructor(keep)); }
      if (L != null) lods[L] = (lods[L] || 0) + keep.length / 3; }
    for (const ch of n.listChildren()) walk(ch, L); };
  walk(root); return { removed, lods };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'assets/trains');
  const req = createRequire(new URL('../assets/package.json', import.meta.url)); const imp = (n) => import(pathToFileURL(req.resolve(n)).href);
  const { NodeIO } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'); const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const mf = path.join(OUT, 'manifest.json'), man = JSON.parse(fs.readFileSync(mf, 'utf8')); let tot = 0;
  for (const e of man.models.filter(x => x.blender98 && !x.aliasOf)) { const doc = await io.read(path.join(OUT, e.file)); const { removed, lods } = dropDegenerate(doc); if (!removed) continue;
    const root = doc.getRoot().listScenes()[0].listChildren()[0], ex = root.getExtras(); if (ex?.lods) { ex.lods.forEach((l, i) => { if (lods[i] != null) l.triangles = lods[i]; }); root.setExtras({ ...ex }); }
    const buf = Buffer.from(await io.writeBinary(doc)); fs.writeFileSync(path.join(OUT, e.file), buf); tot += removed;
    Object.assign(e, { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), triangles: e.triangles.map((t, i) => lods[i] ?? t) });
    for (const al of man.models.filter(x => x.aliasOf === e.key)) Object.assign(al, { ...e, key: al.key, aliasOf: e.key });
    for (const d of man.models.filter(x => x !== e && !x.aliasOf && x.file === e.file)) Object.assign(d, { bytes: e.bytes, sha256: e.sha256, triangles: e.triangles });
    console.log(e.file.padEnd(28), 'verwijderd', removed, 'nu', e.triangles.join(' / ')); }
  fs.writeFileSync(mf, JSON.stringify(man, null, 1) + '\n'); console.log('totaal verwijderd', tot);
}

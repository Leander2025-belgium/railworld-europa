#!/usr/bin/env node
// 10.0 RC2 Train Experience 6.0: structurele GLB-validatie van alle treinmodellen (geen visuele beoordeling).
// Per .glb: header (magic/versie/lengte), JSON- en BIN-chunk, elke bufferView binnen de buffer, elke accessor binnen zijn
// bufferView (count × elementgrootte + offset), indexwaarden < vertexaantal, primitieven met POSITION, materiaalverwijzingen geldig,
// en voor rijtuigmodellen de drie LOD-knopen (LOD0, LOD1, LOD2) met dalend aantal driehoeken.
// Gebruik: node tools/trainmodels/validate_rc2.mjs [--json uit.json]
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../..'); const DIR = path.join(ROOT, 'assets/trains');
const CT = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
export function validateGlb(buf) {
  const err = [], warn = []; if (buf.readUInt32LE(0) !== 0x46546c67) return { err: ['geen glTF-magic'] };
  if (buf.readUInt32LE(4) !== 2) err.push('versie ≠ 2'); if (buf.readUInt32LE(8) !== buf.length) err.push('lengte in header klopt niet');
  const jl = buf.readUInt32LE(12); if (buf.readUInt32LE(16) !== 0x4e4f534a) return { err: ['eerste chunk is geen JSON'] };
  const j = JSON.parse(buf.slice(20, 20 + jl).toString('utf8')); let bin = null; const o = 20 + jl;
  if (o + 8 <= buf.length) { const bl = buf.readUInt32LE(o); if (buf.readUInt32LE(o + 4) !== 0x004e4942) err.push('tweede chunk is geen BIN'); bin = buf.slice(o + 8, o + 8 + bl); if (o + 8 + bl > buf.length) err.push('BIN-chunk buiten bestand'); }
  const bvs = j.bufferViews || [], acc = j.accessors || [];
  bvs.forEach((v, i) => { const B = j.buffers?.[v.buffer]; if (!B) err.push(`bufferView ${i}: buffer ontbreekt`); else if ((v.byteOffset || 0) + v.byteLength > B.byteLength) err.push(`bufferView ${i} buiten buffer`); });
  if (j.buffers?.[0] && bin && j.buffers[0].byteLength > bin.length) err.push('buffer 0 groter dan BIN-chunk');
  acc.forEach((a, i) => { if (a.bufferView == null) return; const v = bvs[a.bufferView]; if (!v) { err.push(`accessor ${i}: bufferView ontbreekt`); return; }
    const es = CT[a.componentType] * NC[a.type]; const stride = v.byteStride || es; const need = (a.byteOffset || 0) + stride * (a.count - 1) + es; if (need > v.byteLength) err.push(`accessor ${i} buiten bufferView (${need} > ${v.byteLength})`); });
  const readIdx = (a) => { const v = bvs[a.bufferView], off = (v.byteOffset || 0) + (a.byteOffset || 0); let mx = 0; for (let k = 0; k < a.count; k++) { const x = a.componentType === 5125 ? bin.readUInt32LE(off + 4 * k) : a.componentType === 5123 ? bin.readUInt16LE(off + 2 * k) : bin.readUInt8(off + k); if (x > mx) mx = x; } return mx; };
  const tris = new Map(); let totalTris = 0;
  (j.meshes || []).forEach((m, mi) => { let t = 0; for (const p of m.primitives || []) {
    if (p.attributes?.POSITION == null) { err.push(`mesh ${mi}: primitief zonder POSITION`); continue; } const n = acc[p.attributes.POSITION].count;
    if (p.material != null && !j.materials?.[p.material]) err.push(`mesh ${mi}: materiaal ${p.material} ontbreekt`);
    if (p.indices != null) { const a = acc[p.indices]; if (bin && a.bufferView != null) { const mx = readIdx(a); if (mx >= n) err.push(`mesh ${mi}: index ${mx} ≥ ${n} vertices`); } t += a.count / 3; } else t += n / 3; }
    tris.set(mi, t); totalTris += t; });
  const nodes = j.nodes || []; const triOf = (ni, seen = new Set()) => { if (seen.has(ni)) return 0; seen.add(ni); const n = nodes[ni]; return (n.mesh != null ? tris.get(n.mesh) || 0 : 0) + (n.children || []).reduce((s, c) => s + triOf(c, seen), 0); };
  const lod = ['LOD0', 'LOD1', 'LOD2'].map(name => { const i = nodes.findIndex(n => n.name === name); return i < 0 ? null : Math.round(triOf(i)); });
  return { err, warn, meshes: (j.meshes || []).length, materials: (j.materials || []).length, tris: Math.round(totalTris), lod, ext: j.extensionsUsed || [] };
}
if (process.argv[1]?.endsWith('validate_rc2.mjs')) {
  const out = []; for (const d of fs.readdirSync(DIR).sort()) { const p = path.join(DIR, d); if (!fs.statSync(p).isDirectory()) continue;
    for (const f of fs.readdirSync(p).filter(f => f.endsWith('.glb'))) { const r = validateGlb(fs.readFileSync(path.join(p, f))); out.push({ file: `${d}/${f}`, ...r }); } }
  const carModels = out.filter(r => r.lod.some(x => x != null)); const lod3 = carModels.filter(r => r.lod.every(x => x != null && x > 0) && r.lod[0] >= r.lod[1] && r.lod[1] >= r.lod[2]);
  const bad = out.filter(r => r.err.length);
  const sum = { files: out.length, withErrors: bad.length, carModels: carModels.length, carModelsWith3Lods: lod3.length, noLods: out.filter(r => r.lod.every(x => x == null)).map(r => r.file) };
  console.log(JSON.stringify(sum, null, 1)); for (const b of bad.slice(0, 20)) console.log('FOUT', b.file, b.err.slice(0, 3).join(' | '));
  const ji = process.argv.indexOf('--json'); if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify({ summary: sum, files: out }, null, 1));
  process.exit(bad.length ? 1 : 0);
}

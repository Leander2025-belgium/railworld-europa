#!/usr/bin/env node
// 9.6: extern treinmodel (GLB / glTF / OBJ+MTL, bijv. uit Blender) importeren als speelbaar rijtuigmodel.
//   node tools/assets/import_train.mjs <model.glb|.gltf|.obj> --train <trein-id> --car <rijtuigcode> \
//        --license <CC0-1.0|CC-BY-4.0|CC-BY-3.0|MIT|eigen-model> --author "<maker>" --source "<URL of omschrijving>" \
//        [--up y|z] [--forward +x|-x|+z|-z] [--length <m>] [--own-wheels] [--lod1 0.35] [--lod2 0.1] [--dry-run]
// Stappen:
//   1. licentiecontrole: alleen commercieel bruikbare licenties; maker en bron verplicht (geen NC/ND/SA, geen "onbekend")
//   2. inlezen (glTF-Transform; OBJ via de eigen parser hieronder, met MTL-kleuren en diffuse textuur)
//   3. oriëntatie naar spelruimte (x = rijrichting, y = omhoog), schalen op de rijtuiglengte uit data/trains.json,
//      gecentreerd in x/z, laagste punt = spoorstaaf (y = 0)
//   4. LOD0 (origineel, gelast), LOD1 en LOD2 (meshoptimizer-simplify) in één GLB met dezelfde structuur als de eigen
//      modellen (LOD0/LOD1/LOD2 + optioneel WHEELSET), zodat src/trains/glbTrains.js het zonder aanpassing laadt
//   5. materialen: namen met glass/glas/window/ruit → 'glass' (spelglas: nachtverlichting, doorkijk); PBR-kaarten blijven
//   6. assets/trains/<trein>/<code>.glb + assets/trains/manifest.json (sha256, driehoeken, licentie, maker, bron)
//      + assets/trains/imported.json (licentieregister van geïmporteerde modellen)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, getBounds, mergeDocuments } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
export const LICENSES = new Set(['CC0-1.0', 'CC-BY-4.0', 'CC-BY-3.0', 'MIT', 'eigen-model']);
const GLASS = /glass|glas|window|ruit|vitre|scheibe/i;

export function checkLicense(o) {
  if (!o.license) return 'licentie ontbreekt (--license)'; if (/nc|nd|sa/i.test(o.license.replace(/^CC-BY-[34]\.0$/, ''))) return `licentie ${o.license} is niet commercieel bruikbaar of share-alike`;
  if (!LICENSES.has(o.license)) return `licentie ${o.license} niet toegestaan (${[...LICENSES].join(', ')})`;
  if (!o.author) return 'maker ontbreekt (--author)'; if (!o.source) return 'bron ontbreekt (--source)'; return null;
}

// ---------------------------------------------------------------- OBJ (+MTL) → glTF-Transform-document
export function objToDocument(file) {
  const dir = path.dirname(file), txt = fs.readFileSync(file, 'utf8'); const doc = new Document(); const buf = doc.createBuffer();
  const V = [], N = [], T = [], groups = new Map(); let cur = 'default'; const mtl = {};
  const parseMtl = (f) => { let m = null; for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const [k, ...a] = l.trim().split(/\s+/); if (k === 'newmtl') m = mtl[a.join(' ')] = {}; else if (!m) continue; else if (k === 'Kd') m.kd = a.slice(0, 3).map(Number); else if (k === 'd') m.d = +a[0]; else if (k === 'Tr') m.d = 1 - +a[0]; else if (k === 'Ns') m.ns = +a[0]; else if (k === 'map_Kd') m.map = a[a.length - 1]; } };
  for (const line of txt.split(/\r?\n/)) { const l = line.trim(); if (!l || l[0] === '#') continue; const [k, ...a] = l.split(/\s+/);
    if (k === 'v') V.push(a.slice(0, 3).map(Number)); else if (k === 'vn') N.push(a.slice(0, 3).map(Number)); else if (k === 'vt') T.push(a.slice(0, 2).map(Number));
    else if (k === 'mtllib') { const f = path.join(dir, a.join(' ')); if (fs.existsSync(f)) parseMtl(f); }
    else if (k === 'usemtl') cur = a.join(' ');
    else if (k === 'f') { const idx = (s) => { const [v, t, n] = s.split('/').map(x => x === '' || x == null ? null : +x); const r = (i, L) => i == null ? null : i < 0 ? L.length + i : i - 1; return [r(v, V), r(t, T), r(n, N)]; };
      const pts = a.map(idx); if (!groups.has(cur)) groups.set(cur, []); const g = groups.get(cur); for (let i = 1; i + 1 < pts.length; i++) g.push(pts[0], pts[i], pts[i + 1]); } }
  if (!V.length) throw new Error('OBJ bevat geen hoekpunten');
  const mesh = doc.createMesh('obj'); const scene = doc.createScene('obj'); scene.addChild(doc.createNode('obj').setMesh(mesh));
  for (const [name, tri] of groups) { const n = tri.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let hasN = true, hasT = true;
    tri.forEach(([v, t, nn], i) => { pos.set(V[v], i * 3); if (nn == null || !N[nn]) hasN = false; else nor.set(N[nn], i * 3); if (t == null || !T[t]) hasT = false; else { uv[i * 2] = T[t][0]; uv[i * 2 + 1] = 1 - T[t][1]; } });
    if (!hasN) for (let i = 0; i < n; i += 3) { const p = (k) => [pos[(i + k) * 3], pos[(i + k) * 3 + 1], pos[(i + k) * 3 + 2]]; const A = p(0), B = p(1), C = p(2); const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const L = Math.hypot(...c) || 1; for (let k = 0; k < 3; k++) nor.set(c.map(x => x / L), (i + k) * 3); }
    const m = mtl[name] || {}; const mat = doc.createMaterial(name).setBaseColorFactor([...(m.kd || [0.8, 0.8, 0.8]), m.d ?? 1]).setRoughnessFactor(m.ns != null ? Math.max(0.05, 1 - Math.sqrt(m.ns / 1000)) : 0.6).setMetallicFactor(0);
    if ((m.d ?? 1) < 1) mat.setAlphaMode('BLEND');
    if (m.map && hasT) { const f = path.join(dir, m.map); if (fs.existsSync(f)) mat.setBaseColorTexture(doc.createTexture(m.map).setImage(fs.readFileSync(f)).setMimeType(/\.png$/i.test(f) ? 'image/png' : 'image/jpeg')); }
    const prim = doc.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nor).setBuffer(buf));
    if (hasT) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf));
    mesh.addPrimitive(prim); }
  return doc;
}

const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
async function readAny(file) { return /\.obj$/i.test(file) ? objToDocument(file) : io().read(file); }

// rotatie (quaternion) die het bronassenstelsel naar spelruimte brengt (x vooruit, y omhoog)
export function orientQuat(up = 'y', forward = '+x') {
  const q = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  let r = up === 'z' ? q([1, 0, 0], -Math.PI / 2) : [0, 0, 0, 1]; // z-omhoog (Blender-export zonder +Y up) → y-omhoog: (x,y,z) → (x,z,-y)
  const f = { '+x': 0, '-x': Math.PI, '+z': Math.PI / 2, '-z': -Math.PI / 2 }[forward]; if (f == null) throw new Error('--forward moet +x, -x, +z of -z zijn');
  if (f) r = mul(q([0, 1, 0], f), r); return r; // na de up-correctie: draaien om y zodat 'forward' op +x komt (+z → +x is −90° … zie test)
}

export async function importTrain(file, o) {
  const why = checkLicense(o); if (why) throw new Error('geweigerd: ' + why);
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trains.json'), 'utf8')); const tr = cat.trains.find(t => t.id === o.train); if (!tr) throw new Error('onbekende trein ' + o.train);
  const L = o.length ? +o.length : (cat.carLengths[o.car] ?? cat.carLengths[o.car + 'R']); if (!L) throw new Error(`geen lengte voor rijtuig ${o.car} (gebruik --length)`);
  const levels = [['LOD0', 1, 0.001], ['LOD1', +(o.lod1 ?? 0.35), 0.006], ['LOD2', +(o.lod2 ?? 0.1), 0.02]];
  const out = new Document(); out.createBuffer(); const scene = out.createScene('train'); const root = out.createNode(o.train + ':' + o.car); scene.addChild(root);
  const tris = []; const q = orientQuat(o.up || 'y', o.forward || '+x'); let fit = null;
  for (const [name, ratio, error] of levels) {
    const d = await readAny(file); await d.transform(dedup(), weld(), ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error })] : []), prune());
    for (const m of d.getRoot().listMaterials()) if (GLASS.test(m.getName())) m.setName('glass');
    const map = mergeDocuments(out, d); const lod = out.createNode(name); root.addChild(lod);
    for (const s of d.getRoot().listScenes()) { const s2 = map.get(s); for (const n of s2.listChildren()) { s2.removeChild(n); lod.addChild(n); } s2.dispose(); }
    for (const b of out.getRoot().listBuffers().slice(1)) { for (const a of out.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(out.getRoot().listBuffers()[0]); b.dispose(); }
    lod.setRotation(q);
    if (!fit) { const bb = getBounds(lod); const len = bb.max[0] - bb.min[0]; const s = L / len; fit = { s, src: bb }; }
    lod.setScale([fit.s, fit.s, fit.s]); const bb = getBounds(lod); lod.setTranslation([-(bb.min[0] + bb.max[0]) / 2, -bb.min[1], -(bb.min[2] + bb.max[2]) / 2]);
    let n = 0; lod.traverse(nd => { const me = nd.getMesh(); if (me) for (const p of me.listPrimitives()) n += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; }); tris.push(Math.round(n)); }
  if (o.ownWheels) root.addChild(out.createNode('WHEELSET')); // leeg: geen extra spelwielstellen (het model heeft eigen wielen)
  const bbAll = getBounds(root.listChildren()[0]); const W = bbAll.max[2] - bbAll.min[2], H = bbAll.max[1] - bbAll.min[1];
  const extras = { id: o.train + ':' + o.car, train: o.train, car: o.car, name: (tr.name || o.train) + ' (geïmporteerd model)', lengthM: L, widthM: +W.toFixed(3), heightM: +H.toFixed(3),
    lods: tris.map((t, i) => ({ name: 'LOD' + i, triangles: t, switchM: [0, 70, 220][i] })), lights: { w: [], r: [] }, windows: [], doors: [], imported: true,
    license: o.license, copyright: o.author, author: o.author, source: o.source, provenance: `Geïmporteerd met tools/assets/import_train.mjs uit ${path.basename(file)} (${o.up || 'y'}-omhoog, vooruit ${o.forward || '+x'}, schaal ${fit.s.toFixed(4)})` };
  root.setExtras(extras); out.getRoot().getAsset().copyright = o.author; out.getRoot().getAsset().generator = 'RailWorld Europe tools/assets/import_train.mjs';
  const bin = Buffer.from(await io().writeBinary(out)); const rel = `${o.train}/${o.car}.glb`; const res = { file: rel, bytes: bin.length, triangles: tris, lengthM: L, widthM: extras.widthM, heightM: extras.heightM, scale: +fit.s.toFixed(5), sha256: crypto.createHash('sha256').update(bin).digest('hex') };
  if (o.dryRun) return res;
  const OUT = o.outDir || path.join(ROOT, 'assets/trains'); fs.mkdirSync(path.join(OUT, o.train), { recursive: true }); fs.writeFileSync(path.join(OUT, rel), bin);
  const mf = path.join(OUT, 'manifest.json'); const man = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : { models: [] }; const key = o.train + ':' + o.car;
  man.models = man.models.filter(m => m.key !== key); man.models.push({ key, file: rel, lite: false, bytes: bin.length, sha256: res.sha256, triangles: tris, lengthM: L, alsoFor: [], imported: true, license: o.license, author: o.author, source: o.source });
  fs.writeFileSync(mf, JSON.stringify(man, null, 1));
  const rf = path.join(OUT, 'imported.json'); const reg = fs.existsSync(rf) ? JSON.parse(fs.readFileSync(rf, 'utf8')) : { note: 'Licentieregister van geïmporteerde treinmodellen (tools/assets/import_train.mjs).', models: [] };
  reg.models = reg.models.filter(m => m.key !== key); reg.models.push({ key, file: rel, license: o.license, author: o.author, source: o.source, input: path.basename(file), inputSha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), imported: new Date().toISOString().slice(0, 10), sha256: res.sha256 });
  fs.writeFileSync(rf, JSON.stringify(reg, null, 1)); return res;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
  const file = a.find((x, i) => !x.startsWith('--') && !(i > 0 && a[i - 1].startsWith('--') && !['--own-wheels', '--dry-run'].includes(a[i - 1])));
  if (!file) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(2); }
  try { const r = await importTrain(file, { train: opt('train'), car: opt('car'), license: opt('license'), author: opt('author'), source: opt('source'), up: opt('up'), forward: opt('forward'), length: opt('length'), lod1: opt('lod1'), lod2: opt('lod2'), ownWheels: a.includes('--own-wheels'), dryRun: a.includes('--dry-run'), outDir: opt('out') });
    console.log(JSON.stringify(r, null, 1)); } catch (e) { console.error(e.message); process.exit(1); }
}

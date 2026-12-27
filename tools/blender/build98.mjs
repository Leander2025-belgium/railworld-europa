#!/usr/bin/env node
// 9.8 Graphics: bouwt de Blender-treinmodellen (M7, AM08, ICE 3neo) en neemt ze op in assets/trains (zelfde GLB-structuur
// als tools/trainmodels: LOD0/LOD1/LOD2 + WHEELSET + DOOR, extras op het hoofdknooppunt) + manifest (sha256, driehoeken).
//   node tools/blender/build98.mjs [trein-id ...] [--preview <map>] [--nobake]
// Vereist Blender 4.x (BLENDER=/pad/naar/blender, standaard 'blender'). Lay-out (ramen, lampen, cabine-oog) komt uit het
// vorige model van hetzelfde rijtuig, zodat interieur, doorkijk en verlichting blijven aansluiten.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { dropDegenerate } from './degen98.mjs';
// glTF-Transform uit tools/assets (cd tools/assets && npm install), zoals de importpipeline (tools/assets/import_train.mjs)
const req = createRequire(new URL('../assets/package.json', import.meta.url)); const imp = (n) => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'); const { quantize } = await imp('@gltf-transform/functions'); const { KHRMeshQuantization } = await imp('@gltf-transform/extensions');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); const OUT = path.join(ROOT, 'assets/trains');
const args = process.argv.slice(2); const prevDir = args.includes('--preview') ? args[args.indexOf('--preview') + 1] : null; const nobake = args.includes('--nobake');
const CARS = args.includes('--cars') ? args[args.indexOf('--cars') + 1].split(',') : null; // 10.0: alleen deze rijtuigcodes bouwen
const ids = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--preview' && args[i - 1] !== '--cars'); const TRAINS = ids.length ? ids : ['nmbs_m7', 'nmbs_am08', 'ice408'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rw98-')); const spec = path.join(tmp, 'spec.json');
execFileSync(process.execPath, ['--import', './tests/three-loader.mjs', 'tools/blender/spec98.mjs', spec, ...TRAINS], { cwd: ROOT, stdio: 'inherit' });
const SPEC = JSON.parse(fs.readFileSync(spec, 'utf8')); const man = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
// layout uit het vorige model (eigen of variant); ontbreekt het, dan bepaalt train98.py ze uit de maten
async function layoutOf(tid, code) {
  const FAM = { ice408: 'ice3' }; const FAMC = { 'lineas_hle13:hle13': 'lineas_hle13:br185' }; /* RC2+: HLE 13 kreeg tot RC2 het BR 185-model: lampen/cabine-oog daarvan overnemen */ /* ICE 3neo had geen eigen model: lay-out van de ICE 3-familie */
  const m = man.models.find(x => x.key === tid + ':' + code) || man.models.find(x => x.key === FAMC[tid + ':' + code]) || man.models.find(x => x.key === FAM[tid] + ':' + code) || man.models.find(x => (x.alsoFor || []).includes(tid) && x.key.endsWith(':' + code)); if (!m) return {};
  const f = path.join(OUT, m.aliasOf ? man.models.find(x => x.key === m.aliasOf).file : m.file); const doc = await io.read(f);
  const r = doc.getRoot().listScenes()[0].listChildren()[0]; const ex = r.getExtras() || {}; if (ex.layout98) return ex.layout98; // al herbouwd: oorspronkelijke lay-out
  const w = typeof ex.windows === 'string' ? JSON.parse(ex.windows) : ex.windows;
  return { windows: w || [], lights: ex.lights, cabEye: ex.cabEye, noseStartX: ex.noseStartX, wb: ex.wb };
}
const BL = process.env.BLENDER || 'blender';
for (const tid of TRAINS) for (const code of Object.keys(SPEC.trains[tid].cars)) {
  if (CARS && !CARS.includes(code)) continue;
  const pe = man.models.find(x => x.key === tid + ':' + code); if (pe?.aliasOf) continue; // alias (zelfde exterieur) volgt zijn bron
  const lay = await layoutOf(tid, code); const lf = path.join(tmp, `${tid}_${code}.layout.json`); fs.writeFileSync(lf, JSON.stringify(lay || {})); /* RC2+: nieuw model zonder voorganger (goederenwagens) */
  const raw = path.join(tmp, `${tid}_${code}.glb`); const a = ['-b', '--factory-startup', '-P', path.join(ROOT, 'tools/blender/train98.py'), '--', spec, tid, code, lf, raw];
  if (prevDir) { fs.mkdirSync(prevDir, { recursive: true }); a.push('--preview', path.join(path.resolve(prevDir), `${tid}_${code}.png`)); } if (nobake) a.push('--nobake');
  const t0 = Date.now(); const log = execFileSync(BL, a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }); const ok = log.split('\n').find(l => l.startsWith('RW98 OK')); if (!ok) { console.error(log.slice(-3000)); throw new Error('Blender-export mislukt: ' + tid + ':' + code); }
  // nabewerking: extras als object op het hoofdknooppunt, lege tussenknooppunten behouden, materiaalnamen zoals in het spel
  const doc = await io.read(raw); const root = doc.getRoot().listScenes()[0].listChildren()[0]; const ex = JSON.parse(root.getExtras().rw98); ex.layout98 = lay; root.setExtras(ex); root.setName(ex.id);
  for (const n of root.listChildren()) for (const c of n.listChildren()) c.setExtras({});
  for (const m of doc.getRoot().listMaterials()) m.setName(m.getName().replace(/\.\d+$/, ''));
  // zoals de bestaande pijplijn (tools/trainmodels/lib.mjs): KHR_mesh_quantization voor normalen/kleuren/uv (8 bit), posities blijven float (meters)
  await doc.transform(quantize({ pattern: /^(NORMAL|COLOR_0|TEXCOORD_\d)$/, quantizeNormal: 8, quantizeColor: 8, quantizeTexcoord: 12 }));
  doc.createExtension(KHRMeshQuantization).setRequired(true); // Blender exporteert al int8-normalen: extensie expliciet declareren (geldig glTF)
  { const { lods } = dropDegenerate(doc); ex.lods.forEach((l, i) => { if (lods[i] != null) l.triangles = lods[i]; }); root.setExtras({ ...ex }); } /* RC2 eind: driehoeken zonder oppervlak weg (tools/blender/degen98.mjs) */
  const buf = Buffer.from(await io.writeBinary(doc)); const file = `${tid}/${code}.glb`; fs.mkdirSync(path.join(OUT, tid), { recursive: true }); fs.writeFileSync(path.join(OUT, file), buf);
  const old = man.models.findIndex(x => x.key === tid + ':' + code); const prev = old >= 0 ? man.models[old] : null;
  const entry = { key: tid + ':' + code, file, lite: false, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), triangles: ex.lods.map(l => l.triangles), lengthM: ex.lengthM, blender98: true, alsoFor: prev?.alsoFor || [] };
  if (old >= 0) man.models[old] = entry; else man.models.push(entry);
  for (const al of man.models.filter(x => x.aliasOf === entry.key)) Object.assign(al, { ...entry, key: al.key, aliasOf: entry.key });
  console.log(file.padEnd(26), (buf.length / 1024).toFixed(0).padStart(6), 'KiB', ex.lods.map(l => l.triangles).join(' / '), 'driehoeken', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
man.generated = new Date().toISOString(); fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man, null, 1)); fs.rmSync(tmp, { recursive: true, force: true });

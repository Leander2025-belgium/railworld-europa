#!/usr/bin/env node
// Bouwt de GLB-treinmodellen: node --import ./tests/three-loader.mjs tools/trainmodels/build.mjs
// Uitvoer: assets/trains/<trein>/<rijtuig>.glb (LOD0/LOD1/LOD2 + WHEELSET + DOOR) en assets/trains/manifest.json
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { carDef, carLen } from '../../src/trains/builder.js';
import { buildCar, wheelset, LOD, srgb } from './car.mjs'; import { DESIGNS as D6, MATS } from './designs.mjs'; import { DESIGNS7 } from './designs7.mjs';
const lite = (D) => ({ ...D, fn: (...a) => ({ ...D.fn(...a), lite: true }) }); // 7.x: zelfde ontwerp, lichtere LOD-reeks
const DESIGNS = { ...D6, ...DESIGNS7, eurostar: lite({ ...D6.ice3, also: [], name: 'Eurostar (e320-achtig, ICE 3-vorm)' }), ouigo: lite({ ...D6.tgv_duplex, alias: {}, codes: ['tgvpc', 'tgvdd'], name: 'Ouigo (TGV Duplex)' })};
// 9.0: varianten op bestaande vormfamilies (eigen livery + lengtes, GEEN unieke geometrie)
const V90 = { lner_azuma: 'coradia', avanti_390: 'ice411', gb_class350: 'mireo', fs_etr1000: 'ice3', tn_pop: 'coradia', renfe_s103: 'ice3', renfe_s114: 'ice411', sj_x2000: 'ic101', sj_x55: 'coradia', pkp_ed250: 'ice411', pkp_ed160: 'flirt', cd_railjet: 'obb_railjet', cd_regiopanter: 'talent2', mav_flirt: 'flirt', gwr_800: 'coradia', pkp_eu44: 'obb_railjet' };
const CAT0 = JSON.parse(fs.readFileSync(new URL('../../data/trains.json', import.meta.url), 'utf8'));
for (const [id, src] of Object.entries(V90)) { const S = D6[src] || DESIGNS7[src]; DESIGNS[id] = lite({ ...S, also: [], alias: {}, codes: S.codes.filter(c => CAT0.trains.find(t => t.id === id).formation.some(f => f.replace(/R$/, '') === c)), name: CAT0.trains.find(t => t.id === id)?.name + ' (variant op ' + src + '-vorm)', variantOf: src }); } const ONLY = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
// 9.0: treinen met een eigen vorm (data/trains.json → shape) krijgen een eigen model op basis van het parametrische ontwerp (vervangt V90-varianten)
import { generic } from './designs7.mjs';
for (const t of CAT0.trains) if (t.shape) { const t2 = { ...t, carLengths: CAT0.carLengths }; const codes = [...new Set(t.formation.map(f => f.replace(/R$/, '')))].filter(c => { const cc = carLen(t2, c) ? c : c + 'R'; const d = carDef(cc, t2); return d && !['steam', 'tender', 'hood', 'wagon'].includes(d.kind); });
  DESIGNS[t.id] = { codes, fn: generic, name: t.name + ' (eigen vorm)', also: [], alias: {}, lite: true }; delete DESIGNS[t.id].variantOf; }
import { writeGLB, tris, Model, box, rrect, patch, band } from './lib.mjs';
import * as THREE from 'three';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trains.json'), 'utf8'));
const OUT = path.join(ROOT, 'assets/trains'); const man = { generated: new Date().toISOString(), license: 'CC0-1.0', note: 'Eigen modellen, gegenereerd door tools/trainmodels (geen externe 3D-bronnen).', models: [] };
// deurblad met ruit (lokaal gecentreerd, buitenkant naar +z)
function doorLeaf(w, h, color, winY) { const M = new Model(); const g = box(w, h, 0.035, 0, 0, 0, 0.012); const c = srgb(color); const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => c), 3)); M.add('paint', g);
  const flat = (u, v) => ({ p: new THREE.Vector3(u, v, 0.018), n: new THREE.Vector3(0, 0, 1) }); const bd = rrect(-w / 2 + 0.16, w / 2 - 0.16, winY[0], winY[1], 0.08, 32); M.add('glass', patch(bd, flat, 0.002, 2)); M.add('rubber', band(bd, flat, 0.004, 0.03));
  M.add('black', box(0.02, h - 0.06, 0.01, 0, 0, 0.019)); // stootrand in het midden (dubbele schuifdeur)
  return M.meshes(); }
const prev = (() => { try { return JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8')).models; } catch { return []; } })();
if (ONLY) man.models.push(...prev.filter(m => !ONLY.has(m.key.split(':')[0])));
man.models.push(...prev.filter(m => m.imported && !man.models.some(x => x.key === m.key))); // 9.6: geïmporteerde modellen blijven behouden
for (const [tid, D] of Object.entries(DESIGNS)) { if (ONLY && !ONLY.has(tid)) continue; const tr = { ...CAT.trains.find(t => t.id === tid), carLengths: CAT.carLengths }; fs.mkdirSync(path.join(OUT, tid), { recursive: true });
  for (const code of D.codes) { if (prev.some(m => m.imported && m.key === tid + ':' + code)) continue; /* 9.6: geïmporteerd model (tools/assets/import_train.mjs) niet overschrijven */ const cc = carLen(tr, code) ? code : code + 'R'; const d = carDef(cc, tr), L = carLen(tr, cc); /* stuurstandrijtuigen: alleen ...R in carLengths */ const des = D.fn(code, d, L, tr); const lods = []; let info;
    for (let i = 0; i < LOD.length; i++) { const r = buildCar(des, d, L, i); if (i === 0) info = r; lods.push({ name: LOD[i].name, meshes: r.meshes }); }
    const ws = wheelset(d.axleR || 0.46, 0.75, 2); const door = d.doors?.length ? doorLeaf(1.3, d.doorH || 2.0, tr.livery.body, [0.15, (d.doorH || 2) / 2 - 0.15]) : null;
    const extras = { id: tid + ':' + code, train: tid, car: code, name: D.name, lengthM: L, widthM: d.W, heightM: +(d.by + d.H).toFixed(3), lods: lods.map((l, i) => ({ name: l.name, triangles: tris(l.meshes), switchM: [0, 70, 220][i] })), lights: info.lights, noseStartX: +info.xn.toFixed(3), cabEye: info.cabEye, wheelR: d.axleR || 0.46, bogies: d.bogies || [], wb: (des.bogie?.wb ?? 2.5) / 2, windows: (des.windows || []).map(w => [w.x0, w.x1, w.y0, w.y1].map(v => +v.toFixed(3))), doors: (d.doors || []).map(x => ({ x, y: +(d.by + (d.doorY ?? 0.12)).toFixed(3), h: d.doorH || 2.0, w: 1.3, z: +(d.W / 2 + 0.018).toFixed(3) })),
      license: 'CC0-1.0', copyright: 'RailWorld Europe – eigen model (CC0)', provenance: 'Procedureel gemodelleerd met tools/trainmodels; vorm gereconstrueerd uit openbare foto\'s/maattekeningen; maten uit data/trains.json.' };
    const buf = writeGLB(lods, MATS, extras, [{ name: 'WHEELSET', meshes: ws }, ...(door ? [{ name: 'DOOR', meshes: door }] : [])]);
    const file = `${tid}/${code}.glb`; fs.writeFileSync(path.join(OUT, file), buf);
    man.models.push({ key: tid + ':' + code, file, lite: !!des.lite, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), triangles: extras.lods.map(l => l.triangles), lengthM: L });
    console.log(file.padEnd(28), (buf.length / 1024).toFixed(0).padStart(6), 'KiB', extras.lods.map(l => l.triangles).join(' / '), 'driehoeken');
  }
  for (const [a, b] of Object.entries(D.alias || {})) { const src = man.models.find(m => m.key === tid + ':' + b); man.models.push({ ...src, key: tid + ':' + a, aliasOf: src.key }); fs.rmSync(path.join(OUT, tid, a + '.glb'), { force: true }); } }
for (const m of man.models) m.alsoFor = (DESIGNS[m.key.split(':')[0]]?.also || []).filter(a => !CAT0.trains.find(t => t.id === a)?.shape); // 9.0: eigen vorm wint
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man, null, 1)); console.log(man.models.length, 'modellen');

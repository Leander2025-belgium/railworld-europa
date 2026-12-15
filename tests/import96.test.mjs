// 9.6 A4: import van externe treinmodellen (OBJ/glTF/GLB) → spel-GLB met LOD0/1/2, schaal, oriëntatie en licentiecontrole.
// Vereist de assetpipeline (cd tools/assets && npm install); zonder die modules wordt de test overgeslagen.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as THREE from 'three';
import { makeGLTFLoader } from '../src/rendering/gltf.js';
const HAS = fs.existsSync('tools/assets/node_modules/@gltf-transform/core');
const parse = (buf) => new Promise((res, rej) => makeGLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));

function testObj(dir) { // 'trein' 21 m lang langs +y, 2,9 m breed, z omhoog (Blender-stijl), glasband en neus
  const v = [], f = []; const box = (x0, x1, y0, y1, z0, z1, m) => { const b = v.length; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) v.push([x, y, z]);
    f.push([m, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]].map(q => q.map(i => b + i + 1))]); };
  box(-1.4, 1.4, 0, 20, 0.3, 3.8, 'Body'); box(-1.45, 1.45, 2, 18, 2.0, 3.0, 'Window_Glass'); box(-1.0, 1.0, 20, 21, 0.6, 2.5, 'Body');
  fs.writeFileSync(path.join(dir, 't.mtl'), 'newmtl Body\nKd 0.9 0.9 0.92\nNs 200\nnewmtl Window_Glass\nKd 0.1 0.12 0.14\nd 0.5\n');
  fs.writeFileSync(path.join(dir, 't.obj'), 'mtllib t.mtl\n' + v.map(p => 'v ' + p.join(' ')).join('\n') + '\n' + f.map(([m, qs]) => 'usemtl ' + m + '\n' + qs.map(q => 'f ' + q.join(' ')).join('\n')).join('\n') + '\n');
  return path.join(dir, 't.obj'); }

test('import: licentiecontrole weigert NC/ND/SA en ontbrekende maker/bron', { skip: !HAS && 'assetpipeline niet geïnstalleerd' }, async () => {
  const { checkLicense } = await import('../tools/assets/import_train.mjs');
  for (const l of ['CC-BY-NC-4.0', 'CC-BY-ND-4.0', 'CC-BY-SA-4.0', 'GPL', '', undefined]) assert.ok(checkLicense({ license: l, author: 'a', source: 'b' }), String(l));
  for (const l of ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-3.0', 'MIT', 'eigen-model']) assert.equal(checkLicense({ license: l, author: 'a', source: 'b' }), null, l);
  assert.ok(checkLicense({ license: 'CC0-1.0', source: 'b' })); assert.ok(checkLicense({ license: 'CC0-1.0', author: 'a' }));
});

test('import: OBJ (z-omhoog) → GLB met LOD0/1/2, geschaald, op de spoorstaaf, glas herkend, laadbaar in de game', { skip: !HAS && 'assetpipeline niet geïnstalleerd' }, async () => {
  const { importTrain } = await import('../tools/assets/import_train.mjs'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rwimp-'));
  const r = await importTrain(testObj(dir), { train: 'nmbs_am96', car: 'core', license: 'CC0-1.0', author: 'test', source: 'procedureel testmodel', up: 'z', forward: '-z', outDir: path.join(dir, 'out') });
  assert.equal(r.lengthM, 19.4); assert.ok(Math.abs(r.widthM - 2.9 * r.scale) < 0.01 && Math.abs(r.heightM - 3.5 * r.scale) < 0.01, JSON.stringify(r));
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'out/manifest.json'), 'utf8')); const reg = JSON.parse(fs.readFileSync(path.join(dir, 'out/imported.json'), 'utf8'));
  assert.equal(man.models[0].key, 'nmbs_am96:core'); assert.equal(reg.models[0].license, 'CC0-1.0'); assert.equal(reg.models[0].sha256, r.sha256);
  const g = await parse(fs.readFileSync(path.join(dir, 'out', r.file))); const root = g.scene.children[0]; root.updateMatrixWorld(true);
  assert.deepEqual(['LOD0', 'LOD1', 'LOD2'].map(n => !!root.children.find(c => c.name === n)), [true, true, true]); assert.equal(root.userData.license, 'CC0-1.0');
  const bb = new THREE.Box3().setFromObject(root.children.find(c => c.name === 'LOD0'));
  assert.ok(Math.abs(bb.max.x - bb.min.x - 19.4) < 0.01 && Math.abs(bb.min.y) < 1e-3 && Math.abs(bb.max.z + bb.min.z) < 1e-3, 'lengte langs x, op y = 0, gecentreerd in z');
  // neus (smaller deel, 1 m) moet aan +x liggen: de volle breedte eindigt ~0,9 m vóór het voorste punt
  let wideMax = -1e9; const v = new THREE.Vector3(); root.children.find(c => c.name === 'LOD0').traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (Math.abs(v.z) > 1.2) wideMax = Math.max(wideMax, v.x); } });
  assert.ok(bb.max.x - wideMax > 0.8, 'neus aan +x (vooruit)');
  const mats = new Set(); root.traverse(o => { if (o.isMesh) mats.add(o.material.name); }); assert.ok(mats.has('glass') && mats.has('Body'), [...mats].join());
  fs.rmSync(dir, { recursive: true, force: true });
});

test('cabine 9.6: statusscherm in de landstaal en storingen uit de echte toestand', async () => {
  const { cabLang, cabFaults, STATUS_TXT } = await import('../src/trains/cab.js');
  assert.equal(cabLang('BE'), 'nl'); assert.equal(cabLang('FR'), 'fr'); assert.equal(cabLang('DE'), 'de');
  for (const l of ['nl', 'fr']) assert.deepEqual(Object.keys(STATUS_TXT[l].f).sort(), Object.keys(STATUS_TXT.de.f).sort());
  const ok = { traction: 0.4, mainSwitch: true, panto: true, reverser: 1 };
  assert.deepEqual(cabFaults(ok, { electric: true, phys: { hl: 5 }, doors: 0 }), []);
  assert.deepEqual(cabFaults({ ...ok, panto: false }, { electric: true, phys: { hl: 5 }, doors: 0 }), ['noVoltage', 'pantoDown']);
  assert.deepEqual(cabFaults({ ...ok, panto: false }, { electric: false, phys: { hl: 5 }, doors: 0 }), [], 'diesel: geen stroomafnemer');
  assert.deepEqual(cabFaults({ ...ok, reverser: 0 }, { electric: true, phys: { hl: 4.2 }, doors: 1 }), ['doorsTraction', 'noDir', 'lowPipe']);
  const { gsmrReply, GSMR_TXT } = await import('../src/trains/cab.js');
  for (const l of ['nl', 'fr']) assert.deepEqual(Object.keys(GSMR_TXT[l]).sort(), Object.keys(GSMR_TXT.de).sort());
  assert.match(gsmrReply('nl', { atRed: 'S12', delay: 300 }), /S12/); assert.match(gsmrReply('de', { atRed: null, delay: 300 }), /\+5 min/); assert.equal(gsmrReply('fr', { atRed: null, delay: 10 }), GSMR_TXT.fr.ok);
  assert.deepEqual(cabFaults({ ...ok, traction: 0, brake: 0.4 }, { electric: true, phys: { hl: 4.1 }, doors: 0 }), [], 'remmen is geen storing');
  assert.deepEqual(cabFaults({ ...ok, traction: 0 }, { electric: true, emergency: true, phys: { hl: 0 }, doors: 0 }), ['emergency']);
});

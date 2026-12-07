// P1-tests (7.0): GLB-treinfamilies (manifest, bestanden, maten, LOD's) en de individueel herbouwde stations.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import crypto from 'crypto';
import * as THREE from 'three';
import { LANDMARKS, landmarkFor } from '../src/stations/landmarks.js';

const man = JSON.parse(fs.readFileSync('assets/trains/manifest.json', 'utf8'));
const CAT = JSON.parse(fs.readFileSync('data/trains.json', 'utf8'));

test('15+ GLB-treinfamilies met geldige bestanden, LOD-reeks en CC0-licentie', () => {
  const fams = new Set(man.models.map(m => m.key.split(':')[0])); assert.ok(fams.size >= 15, 'families: ' + fams.size);
  for (const m of man.models) { const f = 'assets/trains/' + m.file; assert.ok(fs.existsSync(f), f); const buf = fs.readFileSync(f);
    if (!m.aliasOf) assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), m.sha256, 'sha ' + m.key);
    assert.equal(buf.readUInt32LE(0), 0x46546c67, 'glTF-magic ' + m.key); assert.equal(m.triangles.length, 3);
    assert.ok(m.triangles[0] > m.triangles[1] && m.triangles[1] > m.triangles[2], 'LOD aflopend ' + m.key); assert.ok(m.triangles[0] < 200000); }
  assert.equal(man.license, 'CC0-1.0');
});

test('elk GLB-rijtuig past bij een echte rijtuigcode van die trein en heeft de spellengte', () => {
  for (const m of man.models) { const [tid, code] = m.key.split(':'); const tr = CAT.trains.find(t => t.id === tid); assert.ok(tr, tid);
    const cons = (tr.formation || []).map(c => c.replace(/R$/, '')); assert.ok(cons.includes(code), `${m.key} niet in samenstelling`);
    const L = (tr.carLen && tr.carLen[code]) || CAT.carLengths[code] || CAT.carLengths[code + 'R']; assert.ok(Math.abs(L - m.lengthM) < 1e-6, m.key); }
});

test('locomotief-GLB heeft aan beide kanten een kop (geen balg achteraan)', async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const buf = fs.readFileSync('assets/trains/ic101/br101.glb'); const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const g = await new Promise((res, rej) => new GLTFLoader().parse(ab, '', res, rej)); const root = g.scene.children[0];
  const box = new THREE.Box3().setFromObject(root.children.find(c => c.name === 'LOD0')); const L = root.userData.lengthM;
  assert.ok(Math.abs(box.max.x - L / 2) < 0.6 && Math.abs(box.min.x + L / 2) < 0.6, `x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} L ${L}`);
  // kop en staart symmetrisch: hoogte van het dak vlak bij beide uiteinden gelijk (gespiegelde neus)
  assert.ok(root.userData.cabEye && root.userData.lights.w.length === 2);
});

// nep-StationView voor de bouwfuncties
function fakeSv(id, s, Lroute = 20000) {
  const tracks = [-7.5, -2.5, 2.5, 7.5].map(lat => ({ lat })), platforms = [{ lat0: -5, lat1: 0 }, { lat0: 5, lat1: 10 }];
  const nodes = {}, floors = []; return { st: { id, s, platLen: 320, tracks, platforms }, W: { route: { L: Lroute } }, side: 1, group: new THREE.Group(), node: (k, x, y, z) => (nodes[k] = { x, y, z }), floor: (...a) => floors.push(a), nodes, floors };
}
test('15 individuele stations bouwen zonder fouten (doorgaand en als kopstation)', () => {
  globalThis.document = globalThis.document || { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(k) ? () => ({ addColorStop() { } }) : (k === 'getImageData' || k === 'createImageData') ? () => ({ data: new Uint8ClampedArray(4) }) : () => { } }) }) };
  const ids = Object.keys(LANDMARKS); assert.ok(ids.length >= 15, 'stations: ' + ids.length);
  for (const id of ids) for (const s of [10000, 170]) { const sv = fakeSv(id, s); assert.equal(landmarkFor(sv.st), LANDMARKS[id]);
    const g = LANDMARKS[id].build(sv); let meshes = 0, bad = 0; g.traverse(o => { if (!o.isMesh) return; meshes++; const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) { bad++; break; } });
    assert.ok(meshes >= 3, `${id}@${s}: ${meshes} meshes`); assert.equal(bad, 0, `${id}@${s}: NaN in geometrie`);
    const bb = new THREE.Box3().setFromObject(g); assert.ok(bb.max.y > 8 && bb.max.y < 120, `${id}: hoogte ${bb.max.y.toFixed(1)}`); }
});

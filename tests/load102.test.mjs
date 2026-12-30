// 10.2 Instant Loading: optimalisaties van de laadketen mogen niets aan de uitkomst veranderen.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { buildShadowProxies } from '../src/rendering/shadowProxy.js';
// referentie: de 10.1-implementatie van de binnenste lus (fromBufferAttribute/applyMatrix4, tekstsleutels)
function refProxies(group, cell = 80) {
  const src = group.children.filter(m => m.isMesh && m.castShadow); const out = []; const M = new THREE.Matrix4(), v = new THREE.Vector3(), I = new THREE.Matrix4();
  const buckets = new Map();
  for (const m of src) { const g = m.geometry, pos = g.attributes.position, idx = g.index; const n = idx ? idx.count : pos.count; m.updateMatrix(); M.copy(m.matrix); const id = M.equals(I); const seg = !idx && g.userData.seg ? g.userData.seg : [[null, 0, n]];
    for (const [k, s, e] of seg) for (let t = s; t + 2 < e; t += 3) { const tri = []; for (let j = 0; j < 3; j++) { const vi = idx ? idx.getX(t + j) : t + j; v.fromBufferAttribute(pos, vi); if (!id) v.applyMatrix4(M); tri.push(v.x, v.y, v.z); }
      const bk = Math.floor((tri[0] + tri[3] + tri[6]) / 3 / cell) + ',' + Math.floor((tri[2] + tri[5] + tri[8]) / 3 / cell); let B = buckets.get(bk); if (!B) buckets.set(bk, B = new Map()); let L = B.get(k); if (!L) B.set(k, L = []); for (const x of tri) L.push(x); } }
  for (const B of buckets.values()) { const all = []; const seg = []; for (const [k, L] of B) { const s0 = all.length / 3; all.push(...L); seg.push([k, s0, all.length / 3]); } out.push({ P: Float32Array.from(all), seg }); }
  return out;
}
test('schaduwproxy: snelle lus geeft exact dezelfde geometrie als 10.1 (geïndexeerd, los, getransformeerd, deelcellen, interleaved)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = new THREE.MeshStandardMaterial(); const mk = () => { seed = 7; const grp = new THREE.Group(); /* zelfde willekeurige geometrie voor beide */
    const a = new THREE.BoxGeometry(3, 4, 5, 3, 2, 2); const m1 = new THREE.Mesh(a, mat); m1.position.set(130, 2, -77); m1.rotation.set(0.3, 1.1, -0.2); m1.scale.set(1.5, 0.7, 2);
    const nb = a.toNonIndexed(); nb.userData.seg = [['c1', 0, 36], ['c2', 36, nb.attributes.position.count]]; const m2 = new THREE.Mesh(nb, mat); m2.position.set(-40, 0, 210);
    const P = new Float32Array(90 * 3); for (let i = 0; i < P.length; i++) P[i] = (rnd() - 0.5) * 400; const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.BufferAttribute(P, 3)); const m3 = new THREE.Mesh(g3, mat);
    const ib = new THREE.InterleavedBuffer(new Float32Array(30 * 6).map(() => (rnd() - 0.5) * 300), 6); const g4 = new THREE.BufferGeometry(); g4.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); const m4 = new THREE.Mesh(g4, mat); m4.rotation.y = 2.2;
    for (const m of [m1, m2, m3, m4]) { m.castShadow = true; grp.add(m); } return grp; };
  const ref = refProxies(mk()); const got = buildShadowProxies(mk());
  assert.equal(got.length, ref.length);
  got.forEach((p, i) => { assert.deepEqual(Array.from(p.geometry.attributes.position.array), Array.from(ref[i].P), 'posities blok ' + i); const sg = p.geometry.userData.seg || null; assert.deepEqual(sg, ref[i].seg.some(x => x[0] !== null) ? ref[i].seg : null); });
});

import { deferredCities, CityData, citiesForRoute } from '../src/city/cityData.js';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
test('steden ver van de start slapen meteen; dichtbij of zonder geldige gegevens: laden zoals vroeger', () => {
  const pre = { a: { b: [0, 0, 100, 100], r: [0, 0, 100, 100] }, b: { b: [10000, 0, 11000, 500], r: [9000, 0, 11000, 500] }, c: { b: [0, 0, 1], r: [0, 0, 1] } };
  assert.deepEqual(deferredCities(['a', 'b', 'c', 'd'], pre, { x: 50, z: 50 }, 3500), ['b']); // c: onvolledig, d: ontbreekt → meteen laden
  assert.deepEqual(deferredCities(['a', 'b'], pre, { x: 5600, z: 0 }, 3500), ['a']); // b binnen 3,5 km, a nu ver
  assert.deepEqual(deferredCities(['a', 'b'], null, { x: 50, z: 50 }, 3500), []);
  assert.deepEqual(deferredCities(['a', 'b'], pre, null, 3500), []);
  assert.deepEqual(deferredCities(['a', 'b'], pre, { x: NaN, z: 0 }, 3500), []);
});
test('rects.json is actueel en gelijk aan de stadsgrenzen die het spel zelf berekent', () => {
  execFileSync(process.execPath, ['tools/world/cityRects.mjs', '--check'], { stdio: 'pipe' }); // exit 1 als verouderd
  const R = JSON.parse(fs.readFileSync('data/world/city/rects.json', 'utf8')).routes['oostende-brussel'];
  const data = JSON.parse(fs.readFileSync('data/routes/oostende-brussel.json', 'utf8')); assert.deepEqual(R.ref, [data.refLat, data.refLon]);
  const cosLat = Math.cos(data.refLat * Math.PI / 180); const route = { id: data.id, project: (lat, lon) => [(lon - data.refLon) * cosLat * 111320, -(lat - data.refLat) * 110540] };
  const C = new CityData('brugge', JSON.parse(fs.readFileSync('data/world/city/brugge.json', 'utf8')), route); assert.deepEqual(R.brugge.b, C.bounds); assert.deepEqual(R.brugge.r, C.groundRect());
  assert.deepEqual(citiesForRoute(data), ['oostende', 'brugge', 'gent', 'brussel']);
});
test('CPU-lagen zonder GPU-textuur worden nergens als materiaal gebruikt', async () => {
  const { CPU_ONLY, CPU_LAYERS } = await import('../src/rendering/scanned.js'); for (const n of CPU_ONLY) assert.ok(CPU_LAYERS.has(n), n);
  const files = execFileSync('git', ['ls-files', 'src'], { encoding: 'utf8' }).split('\n').filter(f => f.endsWith('.js'));
  for (const f of files) { const t = fs.readFileSync(f, 'utf8'); for (const n of CPU_ONLY) for (const re of [new RegExp(`scannedMaterial\\(\\s*'${n}'`), new RegExp(`scanMat\\(\\s*'${n}'`), new RegExp(`\\[\\s*'${n}'\\s*,\\s*\\{`), new RegExp(`scan\\(\\s*'${n}'`)]) assert.ok(!re.test(t), `${f} gebruikt ${n} als materiaal`); }
});
test('procedurele texturen: pixelberekening zonder DOM, deterministisch, juiste maten (byte-gelijkheid met 10.1 gecontroleerd in Chromium)', async () => {
  const { PIX, sizeOf } = await import('../src/rendering/texgen.js');
  assert.deepEqual(Object.keys(PIX).sort(), ['asphalt', 'ballast', 'brick', 'concrete', 'grass', 'metal', 'paving', 'plaster', 'roofTiles', 'tactile', 'wood']);
  for (const n of Object.keys(PIX)) { const S = sizeOf(n, 64) === 64 ? 64 : 32; const a = PIX[n](S), b = PIX[n](S); assert.equal(a.a.length, a.w * a.h * 4); assert.deepEqual(a.a, b.a); assert.deepEqual(a.n, b.n); assert.deepEqual(a.r, b.r); }
  assert.equal(sizeOf('tactile', 512), 128); assert.equal(sizeOf('ballast', 512), 256); assert.equal(sizeOf('asphalt', 1024), 1024);
  const src = fs.readFileSync('src/rendering/texgen.js', 'utf8'); assert.ok(!/document\.|Math\.random\(|from 'three'/.test(src), 'texgen.js moet zonder DOM/three/toeval blijven (worker, byte-identiek)');
});

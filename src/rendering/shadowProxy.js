// 10.1 Stability Engine 7.0 – schaduwproxy's. De schaduwpass tekent alleen diepte; materialen doen daar niet ter zake (behalve
// zijde, alpha-test en transparantie). Een stadstegel heeft ~45 materialen → ~45 schaduw-draw-calls. Hier worden alle opake,
// schaduwwerpende meshes van een groep samengevoegd tot één positie-only mesh per materiaalzijde, op een eigen laag die alleen de
// schaduwcamera van de zon ziet. De zichtbare meshes werpen dan zelf geen schaduw meer. Zelfde geometrie → zelfde schaduw.
import * as THREE from 'three';

export const SHADOW_LAYER = 7;
// zon: schaduwcamera tekent laag 0 (normale objecten) + de proxylaag. Moet vóór het aanmaken van CSM-cascades gebeuren
// (CSMShadowNode kloont light.shadow, inclusief de cameralagen).
export function enableShadowLayer(light) { if (light?.shadow?.camera) light.shadow.camera.layers.enable(SHADOW_LAYER); }

import { freeAfterUpload } from './gpuOnly.js';
export { uploadHookWebGPU } from './gpuOnly.js';
const _mats = new Map();
const proxyMat = (side) => { if (!_mats.has(side)) { const m = new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false }); m.name = 'shadowProxy'; _mats.set(side, m); } return _mats.get(side); };
// komt een mesh in aanmerking? (opaak, werpt schaduw, geen alpha-uitsnede of eigen dieptemateriaal, gewone geometrie)
export function proxyable(m) {
  const mat = m.material; if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.castShadow || Array.isArray(mat) || !mat) return false;
  if (mat.transparent || mat.alphaTest > 0 || mat.alphaMap || mat.displacementMap || m.customDepthMaterial || mat.userData?.depthMat) return false;
  return !!m.geometry?.attributes?.position && !m.geometry.morphAttributes?.position;
}
// Bouwt de proxy's voor de directe mesh-kinderen van group (posities in groepscoördinaten). Behoudt deelcel-segmenten
// (geometry.userData.seg = [[sleutel, start, einde]] in vertices) zodat setSubVisible() de proxy mee kan verbergen.
// Geeft de toegevoegde proxy's terug; de bronmeshes krijgen castShadow = false.
// cell (m): ruimtelijke blokken in groepscoördinaten (x/z). Zonder opdeling zou een proxy de hele tegel beslaan en in de
// schaduwpass nooit weggeknipt worden (frustum culling), terwijl de losse materiaalmeshes dat soms wel werden; gemeten:
// één proxy per tegel = −52 % schaduw-draw-calls maar +91 % schaduwdriehoeken. Blokken houden beide laag.
// meshes: optioneel een expliciete lijst (bijv. de uitvoer van Batch.build: gegarandeerd statisch) i.p.v. alle directe kinderen.
export function buildShadowProxies(group, { minMeshes = 2, cell = 80, meshes = null } = {}) {
  const src = (meshes || group.children).filter(m => m.parent === group && proxyable(m)); if (src.length < minMeshes) return [];
  const bySide = new Map(); for (const m of src) { const s = m.material.shadowSide ?? m.material.side; if (!bySide.has(s)) bySide.set(s, []); bySide.get(s).push(m); }
  const out = [], M = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const [side, list] of bySide) {
    // driehoeken per (blok, deelcel-sleutel); per blok aaneengesloten per sleutel, zodat een verborgen cel één gat geeft
    const buckets = new Map(); // blok → Map(sleutel → number[])
    for (const m of list) { const g = m.geometry, pos = g.attributes.position, idx = g.index; const n = idx ? idx.count : pos.count;
      m.updateMatrix(); M.copy(m.matrix); const id = M.equals(_I); const seg = !idx && g.userData.seg ? g.userData.seg : [[null, 0, n]];
      // 10.2 Instant Loading: rechtstreeks uit de arrays lezen (zelfde getallen en volgorde als fromBufferAttribute/applyMatrix4),
      // zonder per driehoek een array en een tekstsleutel aan te maken; gemeten ~10 % van de wereldopbouw bij de start.
      const fast = !pos.isInterleavedBufferAttribute && !pos.normalized && pos.itemSize === 3 && (!idx || !idx.isInterleavedBufferAttribute);
      const A = pos.array, I = idx ? idx.array : null, e = M.elements; const T = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      const put = (j, vi) => { let x, y, z; if (fast) { const o = vi * 3; x = A[o]; y = A[o + 1]; z = A[o + 2]; } else { v.fromBufferAttribute(pos, vi); x = v.x; y = v.y; z = v.z; }
        if (!id) { const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]); const X = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w, Y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, Z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w; x = X; y = Y; z = Z; }
        T[j] = x; T[j + 1] = y; T[j + 2] = z; };
      for (const [k, s, en] of seg) for (let t = s; t + 2 < en; t += 3) {
          for (let j = 0; j < 3; j++) put(j * 3, idx ? (fast ? I[t + j] : idx.getX(t + j)) : t + j);
          const bk = Math.floor((T[0] + T[3] + T[6]) / 3 / cell) * 1048576 + Math.floor((T[2] + T[5] + T[8]) / 3 / cell); // getal i.p.v. tekst ('bx,bz'): |bz| < 524288 blokken
          let B = buckets.get(bk); if (!B) buckets.set(bk, B = new Map()); let L = B.get(k); if (!L) B.set(k, L = []); L.push(T[0], T[1], T[2], T[3], T[4], T[5], T[6], T[7], T[8]); } }
    for (const B of buckets.values()) { let total = 0; for (const L of B.values()) total += L.length; const P = new Float32Array(total), seg = []; let o = 0;
      for (const [k, L] of B) { const s0 = o / 3; P.set(L, o); o += L.length; seg.push([k, s0, o / 3]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.computeBoundingSphere(); g.userData.owned = true; freeAfterUpload(g); /* nooit geraycast (laag 7) */ if (seg.some(x => x[0] !== null)) g.userData.seg = seg; /* sleutel null = nooit verborgen */
      const pm = new THREE.Mesh(g, proxyMat(side)); pm.name = 'shadowProxy'; pm.castShadow = true; pm.receiveShadow = false; pm.layers.set(SHADOW_LAYER); pm.userData.shadowProxy = true; pm.matrixAutoUpdate = false;
      group.add(pm); out.push(pm); }
    for (const m of list) m.castShadow = false;
  }
  return out;
}
const _I = new THREE.Matrix4();

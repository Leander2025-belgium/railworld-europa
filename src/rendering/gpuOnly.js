// 10.1 Memory: statische geometrie die na het bouwen nooit meer op de CPU gelezen wordt (geen raycast, geen aanpassing),
// geeft haar CPU-kopie vrij zodra de GPU-buffer bestaat. De GPU houdt de data; de CPU-array wordt een lege array van hetzelfde
// type (niet null: pijplijncode leest nog array.constructor/BYTES_PER_ELEMENT; count blijft een eigen eigenschap).
// Voorwaarde voor de aanroeper: begrenzingsbol vooraf berekend en geen latere CPU-toegang (raycast, merge, computeX).
import * as THREE from 'three';
function freeArray() { this.array = new this.array.constructor(0); }
export function freeAfterUpload(geo) {
  if (!geo || geo.userData.gpuOnly) return geo; if (!geo.boundingSphere) geo.computeBoundingSphere();
  for (const k in geo.attributes) { const a = geo.attributes[k]; if (a.isBufferAttribute && !a.isInterleavedBufferAttribute) a.onUpload(freeArray); }
  if (geo.index) geo.index.onUpload(freeArray); geo.userData.gpuOnly = true; return geo;
}
// WebGPU roept onUploadCallback niet aan (three r187). info.createAttribute/createIndexAttribute volgen direct op het
// synchrone aanmaken van de buffer (Attributes.update), en lezen zelf de grootte nog vóór het vrijgeven.
export function uploadHookWebGPU(core) { const info = core?.info; if (!info?.createAttribute || info._rwHook) return; info._rwHook = true;
  for (const fn of ['createAttribute', 'createIndexAttribute']) { if (!info[fn]) continue; const orig = info[fn].bind(info);
    info[fn] = (a) => { orig(a); if (Object.prototype.hasOwnProperty.call(a, 'onUploadCallback')) a.onUploadCallback(); }; } }
// 10.1 Memory: CPU-kopie van een GPU-gecomprimeerde textuur (KTX2: mipmaps[].data) vrijgeven zodra hij geüpload is. three
// roept texture.onUpdate in beide renderers direct na de upload aan. Alleen voor texturen die per spel opnieuw geladen worden
// en nooit opnieuw geüpload hoeven (geen latere needsUpdate of andere sampler-instellingen; zie scanned.js).
function freeTexData(t) { for (const m of t.mipmaps || []) if (m?.data?.length) m.data = new m.data.constructor(0); t.onUpdate = null; t.userData.gpuOnly = true; }
export function freeTexAfterUpload(t) { if (t?.isCompressedTexture && t.mipmaps?.length) t.onUpdate = freeTexData; return t; }
// 10.1 Memory: normalen als genormaliseerde Int8 (3 i.p.v. 12 bytes per vertex; WebGPU vult zelf aan tot snorm8x4). Hoekfout
// ≤ 0,45° (1/127) – onzichtbaar op de vlakke gevels/daken/perrons waar dit voor gebruikt wordt. Alleen voor geometrie die
// daarna niet meer op de CPU met normalen rekent (geen computeTangents, geen samenvoegen achteraf).
export function compactNormals(geo) {
  const n = geo?.attributes?.normal; if (!n || !(n.array instanceof Float32Array) || n.itemSize !== 3 || n.isInterleavedBufferAttribute) return geo;
  const a = n.array, q = new Int8Array(a.length); for (let i = 0; i < a.length; i++) { const v = a[i]; q[i] = v >= 1 ? 127 : v <= -1 ? -127 : Math.round(v * 127); }
  geo.setAttribute('normal', new THREE.BufferAttribute(q, 3, true)); return geo;
}
// 10.1-fix: WebGPURenderer.dispose() brak af zodra één attribuut geen GPU-buffer had (createBuffer mislukt, bv. tijdelijk geen
// geheugen voor mappedAtCreation: three laat dan attribuutdata zonder buffer/ref achter → 'reading destroy' of 'Invalid
// unregisterToken'). Alles na _geometries.dispose (attributen, pijplijnen, nodes, bindings, texturen, het GPU-device) bleef
// dan bestaan: gemeten +300–400 MB heap per nieuw spel onder WebGPU (ook in RC2). Per attribuut opvangen laat de rest opruimen.
export function hardenDisposeWebGPU(core) { const A = core?._attributes; if (!A?.delete || A._safeDel) return; A._safeDel = true; const orig = A.delete.bind(A);
  A.delete = (attr) => { try { return orig(attr); } catch (e) { core._disposeErrors = (core._disposeErrors || 0) + 1; return null; } }; }

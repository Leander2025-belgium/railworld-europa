// 10.1 Memory: statische geometrie die na het bouwen nooit meer op de CPU gelezen wordt (geen raycast, geen aanpassing),
// geeft haar CPU-kopie vrij zodra de GPU-buffer bestaat. De GPU houdt de data; de CPU-array wordt een lege array van hetzelfde
// type (niet null: pijplijncode leest nog array.constructor/BYTES_PER_ELEMENT; count blijft een eigen eigenschap).
// Voorwaarde voor de aanroeper: begrenzingsbol vooraf berekend en geen latere CPU-toegang (raycast, merge, computeX).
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

// 9.2: één GLTFLoader-fabriek voor alle modellen. Ondersteunt naast gewone GLB ook EXT_meshopt_compression (meshopt)
// en KHR_draco_mesh_compression (Draco); de decoders (MIT/Apache-2.0, three.js r187) staan in vendor/three/addons/libs.
// Draco laadt zijn WASM-decoder pas bij het eerste Draco-model (lui). Ongecomprimeerde modellen werken ongewijzigd.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from '../../vendor/three/addons/libs/meshopt_decoder.module.js';
let draco = null;
export function makeGLTFLoader() {
  const l = new GLTFLoader();
  try { l.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* zonder WebAssembly: alleen ongecomprimeerde modellen */ }
  try { if (!draco) { draco = new DRACOLoader(); draco.setDecoderPath(new URL('../../vendor/three/addons/libs/draco/gltf/', import.meta.url).href); draco.setWorkerLimit(2); } l.setDRACOLoader(draco); } catch (e) { }
  return l;
}

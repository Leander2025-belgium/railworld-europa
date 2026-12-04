// GLB-treinmodellen (6.0): eigen modellen uit tools/trainmodels (assets/trains/manifest.json).
// Laadt alleen de modellen van treinen die in de rit voorkomen. Elk model levert drie LOD's, een wielstel en een deurblad;
// builder.carTemplate gebruikt ze in plaats van de procedurele carrosserie. Mislukt het laden, dan blijft de procedurele trein.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TRAIN_GLASS, LAMP, clearTemplateCache } from './builder.js';

export const MODELS = new Map(); let manifest = null; const loader = new GLTFLoader(); const MATS = new Map();
export const glbEnabled = { on: true };
function partsOf(node) { const out = []; node.updateMatrixWorld(true); node.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); out.push({ geo: g, mat: mapMat(o.material) }); }); return out; }
function mapMat(m) { // glas en lampen delen het spelmateriaal (nachtverlichting, koplampen aan/uit)
  if (m.name === 'glass') return TRAIN_GLASS; if (m.name === 'lampHead') return LAMP.head; if (m.name === 'lampTail') return LAMP.tail;
  if (!MATS.has(m.name)) { if (m.name === 'paint' || m.name === 'paintSkirt') m.envMapIntensity = 0.9; MATS.set(m.name, m); } return MATS.get(m.name); }
export async function loadTrainModels(trainIds, base = 'assets/') {
  if (!glbEnabled.on) return 0; try { if (!manifest) { const r = await fetch(base + 'trains/manifest.json'); if (!r.ok) return 0; manifest = await r.json(); } } catch { return 0; }
  const want = manifest.models.filter(m => (trainIds.has(m.key.split(':')[0]) || (m.alsoFor || []).some(a => trainIds.has(a))) && !MODELS.has(m.key)); let n = 0;
  await Promise.all(want.map(async (m) => { try { const g = await loader.loadAsync(base + 'trains/' + m.file); const root = g.scene.children[0]; const ex = root.userData; root.position.set(0, 0, 0); root.updateMatrixWorld(true);
      const by = (name) => root.children.find(c => c.name === name);
      const entry = { ex, lods: ['LOD0', 'LOD1', 'LOD2'].map(n => partsOf(by(n))), wheel: by('WHEELSET') ? partsOf(by('WHEELSET')) : null, door: by('DOOR') ? partsOf(by('DOOR')) : null }; const code = m.key.split(':')[1]; for (const id of [m.key.split(':')[0], ...(m.alsoFor || [])]) MODELS.set(id + ':' + code, entry); n++; } catch (e) { console.warn('GLB-trein niet geladen', m.file, e.message); } }));
  if (n) clearTemplateCache(); return n;
}
export function modelFor(trainId, code) { return MODELS.get(trainId + ':' + code.replace(/R$/, '')) || null; }

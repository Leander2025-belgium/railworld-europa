import * as LIC from '../platform/license.js';
// GLB-treinmodellen (6.0): eigen modellen uit tools/trainmodels (assets/trains/manifest.json).
// Laadt alleen de modellen van treinen die in de rit voorkomen. Elk model levert drie LOD's, een wielstel en een deurblad;
// builder.carTemplate gebruikt ze in plaats van de procedurele carrosserie. Mislukt het laden, dan blijft de procedurele trein.
import * as THREE from 'three';
import { makeGLTFLoader } from '../rendering/gltf.js';
import { TRAIN_GLASS, LAMP, clearTemplateCache } from './builder.js';
import { applyGrime } from '../rendering/grime.js';

export const MODELS = new Map(); let manifest = null; const loader = makeGLTFLoader(); const MATS = new Map();
export const glbEnabled = { on: true };
function partsOf(node) { const out = []; node.updateMatrixWorld(true); node.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); out.push({ geo: g, mat: mapMat(o.material) }); }); return out; }
function mapMat(m) { // glas en lampen delen het spelmateriaal (nachtverlichting, koplampen aan/uit)
  if (m.name === 'glass') return TRAIN_GLASS; if (m.name === 'lampHead') return LAMP.head; if (m.name === 'lampTail') return LAMP.tail;
  if (!MATS.has(m.name)) { if (m.name === 'paint' || m.name === 'paintSkirt') m.envMapIntensity = 0.9; applyGrime(m); /* 9.7: vervuiling */ MATS.set(m.name, m); } return MATS.get(m.name); }
export async function loadTrainModels(trainIds, base = 'assets/') {
  if (!glbEnabled.on) return 0; try { if (!manifest) { const r = await fetch(base + 'trains/manifest.json'); if (!r.ok) return 0; manifest = await r.json(); } } catch { return 0; }
  const want = manifest.models.filter(m => (trainIds.has(m.key.split(':')[0]) || (m.alsoFor || []).some(a => trainIds.has(a))) && !MODELS.has(m.key) && LIC.can('train:' + String(m.file).split('/')[0])); let n = 0; // 9.4 online: geen modellen buiten de licentie opvragen (procedureel model blijft)
  await Promise.all(want.map(async (m) => { try { const g = await loader.loadAsync(base + 'trains/' + m.file); const root = g.scene.children[0]; const ex = root.userData; root.position.set(0, 0, 0); root.updateMatrixWorld(true);
      const by = (name) => root.children.find(c => c.name === name);
      const entry = { ex, lods: ['LOD0', 'LOD1', 'LOD2'].map(n => partsOf(by(n))), wheel: by('WHEELSET') ? partsOf(by('WHEELSET')) : null, door: by('DOOR') ? partsOf(by('DOOR')) : null }; const code = m.key.split(':')[1]; for (const id of [m.key.split(':')[0], ...(m.alsoFor || [])]) MODELS.set(id + ':' + code, entry); n++; } catch (e) { console.warn('GLB-trein niet geladen', m.file, e.message); } }));
  if (n) clearTemplateCache(); return n;
}
export function modelFor(trainId, code) { return MODELS.get(trainId + ':' + code.replace(/R$/, '')) || null; }

// 8.0 (P1/P3): eigen livrei op GLB-modellen. De kleuren zitten als vertexkleuren in het model (lineair). Elke vertexkleur wordt
// ontleed t.o.v. het palet van de originele livrei (romp, streep, front) plus vaste ankers (onderbouw, ruiten): ligt ze op of
// tussen twee paletkleuren (zachte overgang door supersampling), dan wordt dezelfde mengverhouding met de nieuwe kleuren gebruikt.
// Kleuren die niet bij het palet horen (grijs dak, rood licht, logo-vrije details) blijven ongewijzigd.
const RECOL = new Map();
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export function recolorFn(from, to) {
  const P = []; for (const k of ['body', 'stripe', 'front']) if (from[k] && to[k]) P.push({ a: lin(from[k]), b: lin(to[k]) });
  for (const h of ['#4a4e56', '#0c1118']) P.push({ a: lin(h), b: lin(h) }); // ankers blijven gelijk
  const d2 = (x, y) => (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2;
  return (c) => { let best = null, bd = 0.0012; // eerst exact (afstand^2 < 0.0012 ~ 3.5% per kanaal): kleurverschuiving
    for (const p of P) { const d = d2(c, p.a); if (d < bd) { bd = d; best = p; } }
    if (best) return [c[0] + best.b[0] - best.a[0], c[1] + best.b[1] - best.a[1], c[2] + best.b[2] - best.a[2]].map(v => Math.min(1, Math.max(0, v)));
    let bm = null, br = 0.0008; // mengkleur tussen twee paletkleuren
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const A = P[i].a, B = P[j].a, ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; if (L2 < 1e-6) continue;
      const t = ((c[0] - A[0]) * ab[0] + (c[1] - A[1]) * ab[1] + (c[2] - A[2]) * ab[2]) / L2; if (t <= 0 || t >= 1) continue;
      const r = d2(c, [A[0] + ab[0] * t, A[1] + ab[1] * t, A[2] + ab[2] * t]); if (r < br) { br = r; bm = { i, j, t }; } }
    if (bm) { const A = P[bm.i].b, B = P[bm.j].b; return [0, 1, 2].map(k => A[k] + (B[k] - A[k]) * bm.t); }
    return c; };
}
function recolorParts(parts, fn) {
  if (!parts) return parts; return parts.map(p => { const col = p.geo.getAttribute('color'); if (!col || p.mat === TRAIN_GLASS || p.mat === LAMP.head || p.mat === LAMP.tail) return p;
    const g = p.geo.clone(), a = g.getAttribute('color'), n = a.count, memo = new Map();
    for (let i = 0; i < n; i++) { const c = [a.getX(i), a.getY(i), a.getZ(i)], k = ((c[0] * 255) | 0) + ',' + ((c[1] * 255) | 0) + ',' + ((c[2] * 255) | 0); let o = memo.get(k); if (!o) { o = fn(c); memo.set(k, o); } a.setXYZ(i, o[0], o[1], o[2]); }
    a.needsUpdate = true; return { geo: g, mat: p.mat }; });
}
// GLB-model met eigen livrei (gecachet per trein, rijtuig en kleurset); null als er geen GLB is
export function liveryModelFor(train, code) {
  const G = modelFor(train.id, code); if (!G || !train.customLivery || !train._livery0) return G;
  const key = train.id + ':' + code + ':' + ['body', 'stripe', 'front'].map(k => train.livery[k] || '').join('');
  if (RECOL.has(key)) return RECOL.get(key);
  const from = { ...train._livery0, front: train._livery0.front || train._livery0.stripe }, to = { ...train.livery, front: train.livery.front || train.livery.stripe };
  const fn = recolorFn(from, to); const out = { ex: G.ex, lods: G.lods.map(l => recolorParts(l, fn)), wheel: G.wheel, door: recolorParts(G.door, fn) };
  RECOL.set(key, out); return out;
}

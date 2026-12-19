// 9.7 (P1, Trains 7.0): echte doorkijk door de ruiten van GLB-rijtuigen (M7).
// De lak van de modellen is één gesloten oppervlak met 'ingebakken' donkere ruitvlakken; daardoor zag je in 9.6 via het
// doorkijkglas nog altijd de donkere lak i.p.v. het interieur. Dichtbij (zelfde 40 m-zone als SEE_GLASS) krijgt de lak een
// variant die binnen de raamrechthoeken uit de modelgegevens (GLB-extras.windows: [x0, x1, y0, y1], lokaal stelsel) aan de
// zijwanden wegsnijdt (afgeronde rechthoek, iets binnen de rubberrand). Verder weg blijft het goedkope, gesloten model.
import * as THREE from 'three';
import { applyGrime } from '../rendering/grime.js';
const CACHE = new Map(); export const WIN_MAX = 24;
export function windowRects(ex) {
  return (ex?.windows || []).slice(0, WIN_MAX).map(([x0, x1, y0, y1]) => new THREE.Vector4((x0 + x1) / 2, (y0 + y1) / 2, Math.max(0.05, (x1 - x0) / 2 - 0.012), Math.max(0.05, (y1 - y0) / 2 - 0.012)));
}
export function seePaint(base, ex) {
  if (!base || base.name !== 'paint' || !ex?.windows?.length) return null; const key = base.uuid + '|' + ex.id; if (CACHE.has(key)) return CACHE.get(key);
  const R = windowRects(ex), zs = Math.max(0.6, (ex.widthM || 2.8) / 2 - 0.35), N = R.length;
  const m = base.clone(); m.name = 'paint'; m.userData = { ...base.userData, winCut: { R, zs } }; delete m.userData.grime; applyGrime(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => prevKey() + 'win' + N;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r); sh.uniforms.uWin = { value: R }; sh.uniforms.uWinZ = { value: zs };
    sh.fragmentShader = `#define WIN_N ${N}\nuniform vec4 uWin[WIN_N]; uniform float uWinZ;\n` + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (abs(vGrP.z) > uWinZ) { for (int i = 0; i < WIN_N; i++) { vec4 b = uWin[i]; vec2 q = abs(vGrP.xy - b.xy) - b.zw + 0.1; if (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.1 < 0.0) discard; } }`);
  };
  CACHE.set(key, m); return m;
}
// zet de doorkijk-lak aan/uit voor de lakdelen van één rijtuig (c.paint: meshes van LOD0/1)
export function setSeePaint(c, on) {
  for (const mesh of c.paint || []) { const base = mesh.userData.basePaint; if (!base) continue; const see = on ? seePaint(base, c.T.glb) : null; mesh.material = see || base; } // basePaint: WebGL-origineel (view.js); WebGPU zet het via de sweep om
}

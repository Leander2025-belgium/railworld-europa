// 10.2 Freeze Prevention: constant aantal lichten per type.
// three.js (WebGL én WebGPU) compileert de shader van elk belicht materiaal opnieuw zodra het aantal zichtbare punt- of
// spotlichten verandert. De cabine heeft eigen lichten (cabinelamp, vullicht, lichtkegel op de lessenaar); bij een wissel naar
// een buitencamera wordt de cabinegroep verborgen, vallen die lichten weg en moesten in 10.1 tientallen materialen opnieuw
// compileren (gemeten: 35 programma's, 3–4 s hapering bij de eerste wissel cabine → volgcamera, ook na voorbereiden).
// Oplossing: het hoogste aantal per type ('hoogwaterpeil', begrensd) blijft altijd zichtbaar; elk verborgen licht wordt vervangen
// door een onzichtbaar plaatsvervangend licht met intensiteit 0 (geen schaduw, geen kaart). Niets verandert aan het beeld; de
// GPU-kost is die van de cabineweergave. Lichten met schaduw of kaart tellen niet mee (hun telling hoort bij de schaduwen).
const TYPES = ['PointLight', 'SpotLight'];
export const MAX_KEEP = 6; // maximaal zoveel plaatsvervangers per type

// zichtbaarheid in de hiërarchie (een licht in een verborgen groep doet niet mee)
export function effVisible(o, root) { for (let x = o; x; x = x.parent) { if (!x.visible) return false; if (x === root) return true; } return false; }

// make(type) maakt een plaatsvervanger (three: new THREE.PointLight(0xffffff, 0) / SpotLight); geïnjecteerd voor tests
export function createStableLights(scene, make, opt = {}) {
  const O = { rescanMs: 500, now: () => (globalThis.performance ? performance.now() : Date.now()), ...opt }; const S = { lights: [], lastScan: -1e9, hw: { PointLight: 0, SpotLight: 0 }, pool: { PointLight: [], SpotLight: [] }, rig: null, n: 0, placeholders: 0 };
  const eligible = (o) => TYPES.includes(o.type) && !o.userData?.rwPlaceholder && !o.castShadow && !o.map;
  S.rescan = () => { S.lastScan = O.now(); S.lights = []; scene.traverse((o) => { if (eligible(o)) S.lights.push(o); }); };
  S.update = (force) => {
    if (force || O.now() - S.lastScan >= O.rescanMs) S.rescan(); // tijdgebonden (ook bij lage beeldsnelheid binnen 0,5 s geregistreerd)
    const vis = { PointLight: 0, SpotLight: 0 }; for (const L of S.lights) if (L.parent && effVisible(L, scene)) vis[L.type]++;
    let ph = 0;
    for (const T of TYPES) { if (vis[T] > S.hw[T]) S.hw[T] = Math.min(MAX_KEEP, vis[T]); const need = Math.max(0, S.hw[T] - vis[T]); const P = S.pool[T];
      if (need && !S.rig) { S.rig = make('Group'); S.rig.name = 'rwStableLights'; scene.add(S.rig); }
      while (P.length < need) { const L = make(T); L.intensity = 0; L.castShadow = false; L.userData.rwPlaceholder = true; L.position.set(0, -1e4, 0); S.rig.add(L); if (L.target) S.rig.add(L.target); P.push(L); }
      for (let i = 0; i < P.length; i++) P[i].visible = i < need; ph += need; }
    S.placeholders = ph; return S;
  };
  return S;
}

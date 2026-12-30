// 10.2 Freeze Prevention: constant aantal lichten per type.
// three.js (WebGL én WebGPU) compileert de shader van elk belicht materiaal opnieuw zodra het aantal zichtbare punt- of
// spotlichten verandert. De cabine heeft eigen lichten (cabinelamp, vullicht, lichtkegel op de lessenaar); bij een wissel naar
// een buitencamera wordt de cabinegroep verborgen, vallen die lichten weg en moesten in 10.1 tientallen materialen opnieuw
// compileren (gemeten: 35 programma's, 3–4 s hapering bij de eerste wissel cabine → volgcamera, ook na voorbereiden).
// WebGL sleutelt op het aantal lichten per type, WebGPU (three r187, LightsNode.customCacheKey) op de *ids* van de zichtbare
// lichten. Alleen het aantal constant houden (eerste 10.2-aanpak met plaatsvervangers) hielp dus niet onder WebGPU: gemeten
// 51–54 nieuwe pijplijnen en 2,5–3 s hapering bij een wissel, omdat de plaatsvervangers andere ids hebben dan de cabinelichten.
// Oplossing: een vaste pool lichten per type (hoogwaterpeil, begrensd) die de renderer altijd ziet. Elk beeld nemen de pool-
// lichten wereldpositie, kleur, intensiteit, bereik (en bij spots hoek, halfschaduw en richting) over van de zichtbare echte
// lichten; zonder bron intensiteit 0. De echte lichten staan op een laag die geen camera ziet (layers – beide renderers testen
// lichten daarop). Wat niet in de pool past, tekent zichzelf (geen licht verdwijnt). Lichten met schaduw of kaart blijven ongemoeid.
const TYPES = ['PointLight', 'SpotLight'];
export const MAX_KEEP = 6; // maximaal zoveel plaatsvervangers per type

// zichtbaarheid in de hiërarchie (een licht in een verborgen groep doet niet mee)
export function effVisible(o, root) { for (let x = o; x; x = x.parent) { if (!x.visible) return false; if (x === root) return true; } return false; }

export const HIDE_LAYER = 31; // laag die geen camera inschakelt: echte lichten in de pool vallen buiten de lichtlijst

// make(type) maakt een poollicht (three: new THREE.PointLight(0xffffff, 0) / SpotLight / Group); geïnjecteerd voor tests
export function createStableLights(scene, make, opt = {}) {
  const O = { rescanMs: 500, now: () => (globalThis.performance ? performance.now() : Date.now()), ...opt }; const S = { lights: [], lastScan: -1e9, hw: { PointLight: 0, SpotLight: 0 }, pool: { PointLight: [], SpotLight: [] }, rig: null, n: 0, placeholders: 0 };
  const eligible = (o) => TYPES.includes(o.type) && !o.userData?.rwPlaceholder && !o.castShadow && !o.map;
  const hide = (L) => { if (L.userData.rwMask === undefined) L.userData.rwMask = L.layers.mask; L.layers.set(HIDE_LAYER); };
  const show = (L) => { if (L.userData.rwMask !== undefined) L.layers.mask = L.userData.rwMask; };
  S.rescan = () => { S.lastScan = O.now(); const prev = S.lights; S.lights = []; scene.traverse((o) => { if (eligible(o)) S.lights.push(o); }); S.lights.sort((a, b) => a.id - b.id);
    for (const L of prev) if (!S.lights.includes(L)) show(L); }; // niet meer in aanmerking (schaduw aangezet, verwijderd): terug naar normaal
  const wp = { x: 0, y: 0, z: 0 }; const worldPos = (o, out) => { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; out.set(e[12], e[13], e[14]); };
  S.update = (force) => {
    if (force || O.now() - S.lastScan >= O.rescanMs) S.rescan(); // tijdgebonden (ook bij lage beeldsnelheid binnen 0,5 s geregistreerd)
    let ph = 0; void wp;
    for (const T of TYPES) { const vis = []; for (const L of S.lights) if (L.type === T && L.parent && effVisible(L, scene)) vis.push(L);
      if (vis.length > S.hw[T]) S.hw[T] = Math.min(MAX_KEEP, vis.length); const P = S.pool[T];
      if (S.hw[T] && !S.rig) { S.rig = make('Group'); S.rig.name = 'rwStableLights'; scene.add(S.rig); }
      while (P.length < S.hw[T]) { const L = make(T); L.intensity = 0; L.castShadow = false; L.userData.rwPlaceholder = true; L.position.set(0, -1e4, 0); S.rig.add(L); if (L.target) S.rig.add(L.target); P.push(L); }
      for (const L of S.lights) if (L.type === T) { const i = vis.indexOf(L); if (i >= 0 && i >= P.length) show(L); else hide(L); } // in de pool (of verborgen) → eigen laag; overschot tekent zichzelf
      for (let i = 0; i < P.length; i++) { const D = P[i], L = vis[i]; D.visible = true;
        if (!L) { D.intensity = 0; ph++; continue; }
        D.color.copy(L.color); D.intensity = L.intensity; D.distance = L.distance; D.decay = L.decay; worldPos(L, D.position);
        if (T === 'SpotLight') { D.angle = L.angle; D.penumbra = L.penumbra; if (L.target && D.target) worldPos(L.target, D.target.position); } } }
    S.placeholders = ph; return S;
  };
  return S;
}

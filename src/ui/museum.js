// 8.0 (P3): showroom → museum. Museumhal (sokkel met spoor, achterwand, spots), belichtingssfeer, draaitafel,
// GLB-modellen (indien beschikbaar), livrei-voorbeeld (alleen weergave; opslaan gebeurt in de livrei-editor),
// aantal rijtuigen en een PNG van de showroom. Geen merken of logo's.
import * as THREE from 'three';
import { PRESETS } from '../trains/liveries.js';
export const MOODS = [
  { id: 'studio', name: 'Studio', hemi: [0xdfe8ff, 0x3a2a20, 1.2], sun: [0xffd8b0, 3], spot: 0, bg: '#00000000' },
  { id: 'hal', name: 'Museumhal', hemi: [0xfff1dc, 0x2a2018, 0.55], sun: [0xffe2c0, 1.1], spot: 60, bg: '#1b1712' },
  { id: 'avond', name: 'Avond', hemi: [0x6d7fb0, 0x140f0c, 0.35], sun: [0xff9a5a, 1.6], spot: 35, bg: '#0d1322' },
  { id: 'depot', name: 'Depot', hemi: [0xd6e4ff, 0x202428, 0.7], sun: [0xcfe0ff, 0.6], spot: 90, bg: '#15191e' }];
export const LIVERY_PREVIEW = [null, ...Object.keys(PRESETS)];
export function buildHall(s) {
  const g = new THREE.Group(); g.name = 'museumHall';
  const stone = new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.8 }), steel = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.35, metalness: 0.9 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.7 });
  // railtop op y=0 (zoals in het spel); vloer zakt mee onder de sokkel
  s.sc.traverse(o => { if (o.isMesh && o.geometry?.type === 'CircleGeometry') o.position.y = -0.85; });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(70, 0.5, 7), stone); plinth.position.y = -0.6; g.add(plinth);
  const ballast = new THREE.Mesh(new THREE.BoxGeometry(70, 0.12, 3.4), new THREE.MeshStandardMaterial({ color: 0x5a554e, roughness: 1 })); ballast.position.y = -0.29; g.add(ballast);
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.16, 2.6), wood, 116); const m = new THREE.Matrix4();
  for (let i = 0; i < 116; i++) { m.makeTranslation(-34.5 + i * 0.6, -0.25, 0); sl.setMatrixAt(i, m); } g.add(sl);
  for (const z of [-0.7175, 0.7175]) { const r = new THREE.Mesh(new THREE.BoxGeometry(70, 0.17, 0.07), steel); r.position.set(0, -0.085, z); g.add(r); }
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 18), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.9 })); wall.position.set(0, 8.15, -12); g.add(wall);
  for (let i = -4; i <= 4; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 18, 0.6), stone); p.position.set(i * 10, 8.15, -11.6); g.add(p); }
  s.spots = []; for (const x of [-16, 0, 16]) { const L = new THREE.SpotLight(0xfff0d8, 0, 40, 0.5, 0.6, 1.2); L.position.set(x, 14, 9); L.target.position.set(x * 0.6, 1.5, 0); g.add(L, L.target); s.spots.push(L); }
  s.sc.add(g); s.hall = g; return g;
}
export function applyMood(s, i) {
  const M = MOODS[(i + MOODS.length) % MOODS.length]; s.mood = MOODS.indexOf(M);
  s.sc.traverse(o => { if (o.isHemisphereLight) { o.color.setHex(M.hemi[0]); o.groundColor.setHex(M.hemi[1]); o.intensity = M.hemi[2]; } else if (o.isDirectionalLight) { o.color.setHex(M.sun[0]); o.intensity = M.sun[1]; } });
  for (const L of s.spots || []) L.intensity = M.spot; if (s.hall) s.hall.visible = M.id !== 'studio'; s.r.domElement.style.background = M.bg === '#00000000' ? '' : M.bg; return M;
}
// treinspecificatie met een voorbeeldlivrei (geen opslag)
export function previewSpec(spec, liv) {
  if (!liv || !PRESETS[liv]) return spec; const base = spec._livery0 || spec.livery || {};
  return { ...spec, livery: { ...base, ...PRESETS[liv] }, customLivery: true };
}
export function mountMuseumBar(ui, host) {
  let bar = host.querySelector('#museumBar'); if (bar) return bar; bar = document.createElement('div'); bar.id = 'museumBar'; host.appendChild(bar);
  const s = () => ui.showroom; const draw = () => { const S = s(); if (!S) return;
    bar.innerHTML = `<button data-a="rot" class="${S.spin !== false ? 'on' : ''}">↻ Draaitafel</button><button data-a="mood">💡 ${MOODS[S.mood || 0].name}</button><button data-a="liv">🎨 ${S.liv || 'Origineel'}</button><button data-a="cars">🚃 ${S.cars || 2}</button><button data-a="png">📷 PNG</button>`;
    bar.querySelectorAll('button').forEach(b => b.onclick = () => { const S = s(), a = b.dataset.a;
      if (a === 'rot') S.spin = S.spin === false; else if (a === 'mood') applyMood(S, (S.mood || 0) + 1);
      else if (a === 'liv') { const i = LIVERY_PREVIEW.indexOf(S.liv || null); S.liv = LIVERY_PREVIEW[(i + 1) % LIVERY_PREVIEW.length]; ui.showTrain(S.id); }
      else if (a === 'cars') { S.cars = (S.cars || 2) % 4 + 1; ui.showTrain(S.id); }
      else if (a === 'png') { S.r.render(S.sc, S.cam); const a2 = document.createElement('a'); a2.download = 'railworld-museum-' + S.id + '.png'; a2.href = S.r.domElement.toDataURL('image/png'); a2.click(); }
      draw(); }); };
  bar.redraw = draw; draw(); return bar;
}

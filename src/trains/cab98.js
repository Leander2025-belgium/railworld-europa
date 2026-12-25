// 9.8 Cabine-detail voor de vlaggenschipcabines (NMBS M7, NMBS AM08 Desiro, DB ICE 3neo) – bovenop cab.js/cabVariants.js.
// - materialen: soft-touch lessenaar met fijne korrel (normal map), geborstelde aluminium sierlijsten, antislipvloer
// - beeldschermranden met softkeys (DMI-stijl) rond de bestaande werkende schermen
// - knoppenbanken met verlichte ringen op beide lessenaarvleugels, plafondconsole met schakelaars en meldlampen
// - zijwand: brandblusser, documentenhouder, kapstok; deurgreep; voetsteun
// - nachtverlichting: ambergloed onder de zonnekap (lessenaar-led), knopringen en schakelaarverlichting dimmen mee (nightCab)
// Alle bestaande bediening (hendels, knoppen, zonnescherm, wissers, stoel, cabinelicht) blijft ongewijzigd werken.
// De nieuwe knoppenbanken en plafondschakelaars zijn decor (niet klikbaar): ze sturen niets in de simulatie aan.
import * as THREE from 'three';

export const CAB98_TRAINS = new Set(['nmbs_m7', 'nmbs_am08', 'ice408', 'ice3', 'ice406']);
let TEX = null;
function grainTex() { // fijne korrel (tegelbaar) als normal map – eigen canvasruis
  if (TEX) return TEX; const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S); const h = new Float32Array(S * S).map(() => Math.random());
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const H = (a, b) => h[((b + S) % S) * S + ((a + S) % S)]; const dx = (H(x + 1, y) - H(x - 1, y)) * 0.6, dy = (H(x, y + 1) - H(x, y - 1)) * 0.6, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); TEX = t; return t;
}
function plateTex() { // antislip-traanplaat voor de vloer
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#2c3036'; g.fillRect(0, 0, S, S); g.fillStyle = '#3c4148';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.save(); g.translate(x * 16 + 8, y * 16 + 8); g.rotate((x + y) % 2 ? 0.8 : -0.8); g.fillRect(-5, -1.3, 10, 2.6); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
}
export function buildCab98(cab, spec, o) {
  const { ex, ey, ez, CW, wx, dark, add } = o;
  // eigen kopie van het (gedeelde) paneelmateriaal: korrel en nachtgloed mogen niet lekken naar cabines van andere treinen
  const panel = o.panel.clone(); cab.panelShared98 = o.panel; const g = cab.group; const lit = []; cab.night98 = lit;
  const be = /^nmbs/.test(spec.id), ice = /^ice/.test(spec.id);
  // materialen
  panel.normalMap = grainTex(); panel.normalScale = new THREE.Vector2(0.25, 0.25); panel.roughness = 0.62; panel.needsUpdate = true;
  const alu = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.32 }), rubber = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.9 });
  const bezel = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.45, metalness: 0.2 }), key = new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.5 });
  // sierlijst langs de lessenaarrand + leeslichtstrip (amber, nacht)
  add(new THREE.BoxGeometry(0.02, 0.02, CW - 0.16), alu, ex + 0.98, ey - 0.25, 0);
  const led = new THREE.MeshStandardMaterial({ color: 0x1a1410, emissive: 0xffa040, emissiveIntensity: 0, roughness: 0.6 }); lit.push({ m: led, k: 1.6 });
  add(new THREE.BoxGeometry(0.012, 0.008, CW - 0.4), led, ex + 0.95, ey - 0.275, 0);
  // 9.8: tweede amber strip op de achterrand van de lessenaar (zichtbaar vanaf de stoel) + instrumentgloed op het paneel ('s nachts)
  add(new THREE.BoxGeometry(0.01, 0.006, CW - 0.7), led, ex + 0.31, ey - 0.55 + 0.01 * 0.15 + 0.008, 0); cab.panel98 = panel; panel.emissive = new THREE.Color(0x18202c); panel.emissiveIntensity = 0;
  // schermranden + softkeys rond de werkende schermen (snelheid, MFD's)
  for (const sc of [cab.speedo, cab.mfd1, cab.mfd2].filter(Boolean)) { const m = sc.m, p = m.geometry.parameters; const b = new THREE.Mesh(new THREE.BoxGeometry(p.width + 0.05, p.height + 0.07, 0.018), bezel);
    b.position.copy(m.position); b.quaternion.copy(m.quaternion); b.translateZ(-0.011); g.add(b);
    for (let i = 0; i < 5; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(p.width / 6.5, 0.014, 0.008), key); k.position.copy(m.position); k.quaternion.copy(m.quaternion); k.translateY(-p.height / 2 - 0.022); k.translateX((i - 2) * p.width / 5); k.translateZ(0.002); g.add(k); } }
  // zonnekappen boven de schermen (tegen reflectie van de voorruit) met zijwangen
  for (const sc of [cab.speedo, cab.mfd1, cab.mfd2].filter(Boolean)) { const m = sc.m, p = m.geometry.parameters;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(p.width + 0.07, 0.012, 0.15), bezel); hood.position.copy(m.position); hood.quaternion.copy(m.quaternion); hood.translateY(p.height / 2 + 0.042); hood.translateZ(0.07); hood.rotateX(0.12); g.add(hood);
    for (const sd of [1, -1]) { const ch = new THREE.Mesh(new THREE.BoxGeometry(0.01, p.height * 0.55, 0.12), bezel); ch.position.copy(m.position); ch.quaternion.copy(m.quaternion); ch.translateX(sd * (p.width / 2 + 0.03)); ch.translateY(p.height * 0.2); ch.translateZ(0.06); g.add(ch); } }
  // ontwasemingsrooster langs de voorruit (lamellen)
  { const n = Math.floor((CW - 0.5) / 0.035), slat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.006, 0.012), rubber, n), M4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { M4.makeTranslation(ex + 0.9, ey - 0.244, -(CW - 0.5) / 2 + i * 0.035); slat.setMatrixAt(i, M4); } g.add(slat);
    add(new THREE.BoxGeometry(0.13, 0.004, CW - 0.46), new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 1 }), ex + 0.9, ey - 0.251, 0); }
  // knoppenbanken met lichtringen op beide lessenaarvleugels (2 rijen × 6)
  const deskY = (x) => ey - 0.55 + (x - (ex + 0.3)) * 0.15, cols = [0x20b050, 0xf0c400, 0x3a7fd5, 0xe0e0e0, 0xd0302a, 0x20b050];
  const ringGeo = new THREE.TorusGeometry(0.013, 0.003, 6, 16), capGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.01, 14);
  for (const sd of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    const x = ex + 0.3 + r * 0.06, z = ez + sd * (CW / 2 - 0.2 - i * 0.045); if (Math.abs(z - ez) < 0.86) continue; const y = deskY(x) + 0.012;
    const c = cols[(i + r * 2) % cols.length]; const rm = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: 0.15 }); lit.push({ m: rm, k: 0.9, base: 0.15 });
    const ring = new THREE.Mesh(ringGeo, rm); ring.position.set(x, y, z); ring.rotation.x = Math.PI / 2; ring.rotation.z = 0.15; g.add(ring);
    const cap = new THREE.Mesh(capGeo, key); cap.position.set(x, y, z); cap.rotation.z = 0.15; g.add(cap);
  }
  // plafondconsole (schakelaars + meldlampen), alleen als de variant er geen heeft
  if (!cab.variant?.switches?.length) { const cx = ex + 0.55, cy = ey + 0.68; add(new THREE.BoxGeometry(0.42, 0.07, CW * 0.55), new THREE.MeshStandardMaterial({ color: 0x8f969d, roughness: 0.6, metalness: 0.05 }), cx, cy, 0, 0, 0, -0.25);
    for (let i = 0; i < 9; i++) { const z = -CW * 0.22 + i * CW * 0.055; const sw = add(new THREE.BoxGeometry(0.012, 0.035, 0.012), alu, cx - 0.02, cy - 0.055, z, 0, 0, 0.35);
      const lm = new THREE.MeshStandardMaterial({ color: 0x101010, emissive: i % 3 ? 0x30d060 : 0xffb030, emissiveIntensity: 0.2 }); lit.push({ m: lm, k: 1.0, base: 0.2 }); add(new THREE.BoxGeometry(0.012, 0.012, 0.02), lm, cx + 0.1, cy - 0.03, z, 0, 0, -0.25); } }
  // zijwand: brandblusser, documentenhouder, deurgreep; voetsteun en antislipvloer
  const sz = -(CW / 2 - 0.12); const red = new THREE.MeshStandardMaterial({ color: 0xb0181c, roughness: 0.35, metalness: 0.2 });
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 16), red, ex - 0.95, ey - 1.3, sz); add(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), dark, ex - 0.95, ey - 1.06, sz);
  add(new THREE.BoxGeometry(0.32, 0.24, 0.03), dark, ex - 0.5, ey - 0.85, -sz - 0.02 * Math.sign(-sz)); add(new THREE.BoxGeometry(0.28, 0.2, 0.005), new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.9 }), ex - 0.5, ey - 0.83, -sz - 0.04 * Math.sign(-sz));
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), alu, ex - 1.2, ey - 0.6, 0.55, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.28, 0.03, 0.45), rubber, ex + 0.62, ey - 1.5, ez, 0, 0, 0.35); // voetsteun
  const pl = new THREE.MeshStandardMaterial({ map: plateTex(), roughness: 0.75, metalness: 0.4 }); add(new THREE.BoxGeometry(2.4, 0.01, CW - 0.1), pl, ex + 0.05, ey - 1.575, 0);
  // stuurstandspecifiek: ICE met middenstoel en Sifa-pedaal, NMBS met TBL1+-kastje (al in cab.js) en spreeksleutel
  if (ice) add(new THREE.BoxGeometry(0.16, 0.02, 0.12), rubber, ex + 0.45, ey - 1.55, ez + 0.18, 0, 0, 0.25);
  if (be) { const ym = new THREE.MeshStandardMaterial({ color: 0xf6c400, roughness: 0.5 }); add(new THREE.BoxGeometry(0.1, 0.012, CW - 0.5), ym, ex + 0.22, ey - 0.6, 0); }
  // zachte vullamp boven de lessenaar (alleen bij cabineverlichting of nacht)
  const pool = new THREE.SpotLight(0xffd7a0, 0, 2.2, 0.9, 0.7, 2); pool.position.set(ex + 0.4, ey + 0.7, ez); pool.target.position.set(ex + 0.5, ey - 0.6, ez); g.add(pool); g.add(pool.target); cab.pool98 = pool;
  return { lit: lit.length };
}
// nachtstand: dark 0..1, dim 0..1 (cabinedimmer), cabLight aan/uit
export function nightCab98(cab, dark, dim, cabLight) {
  if (!cab.night98) return; for (const L of cab.night98) L.m.emissiveIntensity = (L.base ?? 0) + dark * L.k * (0.3 + 0.7 * dim);
  if (cab.panelShared98) { const P = cab.panelShared98; cab.panelShared98 = null; cab.group?.traverse(m => { if (m.isMesh && m.material === P) m.material = cab.panel98; }); } // eenmalig, na de volledige opbouw
  if (cab.panel98) cab.panel98.emissiveIntensity = dark * 0.5 * (0.3 + 0.7 * dim); // zwakke gloed van schermen en knoppen op de lessenaar
  if (cab.pool98) cab.pool98.intensity = (cabLight ? 1.6 : 0) * (0.4 + 0.6 * dark);
}

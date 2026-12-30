// 10.2 Memory Engine 4.0: geheugeninventaris van de scène per subsysteem (geometrie, texturen, materialen) en opsporing van
// duplicaten. Geen schatting van de hele browser: alleen wat three.js aan de GPU geeft (en de CPU-kopieën die het vasthoudt).
// - subsysteem = naam van het bovenste object onder de scène (wereldblok, trein, station, stad, cabine, …), samengevat via SYS
// - geometrie: bytes van alle attributen + index, per unieke BufferGeometry (gedeelde geometrie telt één keer)
// - textuur: per unieke bron (texture.source): breedte × hoogte × bytes per pixel × 4/3 (mipmaps); gecomprimeerd: grootte van de data
// - duplicaten: geometrieën met identieke inhoud (vingerafdruk) en texturen met dezelfde afbeelding/URL in verschillende objecten
// Puur JS (geen DOM nodig): testbaar in Node met nep-objecten.

const SYS = [
  [/^(chunk|world|terrain|track|wc_|w_)/i, 'wereld'], [/city|osm|bld|building/i, 'stad/gebouwen'], [/station|platform|hall/i, 'stations'],
  [/train|car_|loco|view|consist|cut/i, 'treinen'], [/cab/i, 'cabine'], [/tree|veg|grass|forest|crop/i, 'begroeiing'], [/sky|cloud|sun|moon|star/i, 'lucht'],
  [/rain|snow|precip|weather/i, 'weer'], [/npc|crowd|people|passenger|avatar/i, 'personen'], [/road|car|traffic|tram|bus/i, 'wegverkeer'],
  [/rwStableLights|light/i, 'lichten'], [/water|sea|river/i, 'water'],
];
export function sysOf(name) { const n = String(name || ''); for (const [re, s] of SYS) if (re.test(n)) return s; return n ? 'overig:' + n.slice(0, 24) : 'overig'; }

const BPP = { 1009: 4, 1016: 4, 1015: 16, 1023: 4, 1022: 3, 1024: 1, 1025: 2, 1026: 4, 1027: 2, 1028: 1, 1029: 1, 1030: 2 }; // three-formaten (bij benadering)
export function geoBytes(g) { if (!g) return 0; let b = 0; const seen = new Set(); const add = (a) => { const arr = a?.array || a?.data?.array; if (!arr || seen.has(arr)) return; seen.add(arr); b += arr.byteLength || 0; };
  for (const k in g.attributes || {}) add(g.attributes[k]); if (g.index) add(g.index); for (const k in g.morphAttributes || {}) for (const a of g.morphAttributes[k] || []) add(a); return b; }
export function texBytes(t) {
  if (!t) return 0; const img = t.image || t.source?.data;
  if (t.isCompressedTexture || t.mipmaps?.length && t.mipmaps[0]?.data) { let s = 0; for (const m of t.mipmaps || []) s += m.data?.byteLength || 0; return s || 0; }
  const w = img?.width || img?.videoWidth || 0, h = img?.height || img?.videoHeight || 0, d = img?.depth || 1; if (!w || !h) return 0;
  const bpp = t.type === 1015 ? 16 : t.type === 1016 ? 8 : (BPP[t.format] || 4); return Math.round(w * h * d * bpp * (t.generateMipmaps !== false && t.minFilter !== 1006 && t.minFilter !== 1003 ? 4 / 3 : 1));
}
function fp(g) { // vingerafdruk van de inhoud (snel: lengtes + steekproef van waarden)
  const parts = []; for (const k of Object.keys(g.attributes || {}).sort()) { const a = g.attributes[k], arr = a.array; if (!arr) continue; const n = arr.length, st = Math.max(1, Math.floor(n / 64)); let h = 0; for (let i = 0; i < n; i += st) h = (h * 31 + Math.round(arr[i] * 1000)) | 0; parts.push(k + n + ':' + h); }
  if (g.index?.array) { const arr = g.index.array, n = arr.length, st = Math.max(1, Math.floor(n / 64)); let h = 0; for (let i = 0; i < n; i += st) h = (h * 31 + arr[i]) | 0; parts.push('i' + n + ':' + h); } return parts.join('|');
}
const texKey = (t) => { const img = t.image || t.source?.data; return img?.currentSrc || img?.src || (t.name ? 'name:' + t.name : null); };

// wat er na het uploaden nog op de CPU (in het rendererproces, buiten de JS-heap) blijft staan
export function cpuBytes(t) { const img = t.image || t.source?.data; let s = 0;
  for (const m of t.mipmaps || []) s += m?.data?.byteLength || 0; if (img?.data?.byteLength) s += img.data.byteLength;
  if (!s && img && (img.width || 0) * (img.height || 0)) s = img.width * img.height * 4; /* afbeelding, canvas of ImageBitmap: gedecodeerde pixels */ return s; }
const kindOf = (t) => { const img = t.image || t.source?.data; return t.isCompressedTexture ? 'ktx2/gecomprimeerd' : t.isDataTexture || img?.data ? 'data' : t.isCanvasTexture || img?.getContext ? 'canvas' : typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap ? 'imagebitmap' : img?.src ? 'afbeelding' : 'overig'; };
export function memScan(scene, { top = 12 } = {}) {
  const geos = new Map(), texs = new Map(), mats = new Set(), sys = {}, byFp = new Map(), byKey = new Map(); let meshes = 0, hiddenGeoB = 0;
  const S = (k) => (sys[k] ||= { geoMB: 0, texMB: 0, meshes: 0, geos: 0, texs: 0 });
  for (const child of scene?.children || []) {
    const s = sysOf(child.name || child.type); const vis0 = child.visible !== false;
    const walk = (o, vis) => { vis = vis && o.visible !== false;
      if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.geometry) { meshes++; S(s).meshes++;
        const g = o.geometry; if (!geos.has(g)) { const b = geoBytes(g); geos.set(g, { b, s }); S(s).geoMB += b; S(s).geos++; if (!vis) hiddenGeoB += b; const f = fp(g); if (b > 4096) { const L = byFp.get(f) || []; L.push(b); byFp.set(f, L); } }
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m) continue; mats.add(m); for (const k in m) { const t = m[k]; if (!t?.isTexture) continue; const src = t.source || t;
          if (!texs.has(src)) { const b = texBytes(t); texs.set(src, { b, s, t, cpu: cpuBytes(t) }); S(s).texMB += b; S(s).texs++; const key = texKey(t); if (key && b > 0) { const L = byKey.get(key) || []; L.push(b); byKey.set(key, L); } } } } }
      for (const c of o.children || []) walk(c, vis); };
    walk(child, vis0);
  }
  const mb = (x) => Math.round(x / 1048576 * 10) / 10; let geoT = 0, texT = 0; for (const v of geos.values()) geoT += v.b; for (const v of texs.values()) texT += v.b;
  const dupGeo = [...byFp.values()].filter(L => L.length > 1).reduce((a, L) => a + L.slice(1).reduce((x, y) => x + y, 0), 0);
  const dupTex = [...byKey.entries()].filter(([, L]) => L.length > 1); const dupTexB = dupTex.reduce((a, [, L]) => a + L.slice(1).reduce((x, y) => x + y, 0), 0);
  const bySys = Object.entries(sys).map(([k, v]) => ({ sys: k, geoMB: mb(v.geoMB), texMB: mb(v.texMB), meshes: v.meshes, geos: v.geos, texs: v.texs })).sort((a, b) => (b.geoMB + b.texMB) - (a.geoMB + a.texMB));
  const kinds = {}; let cpuT = 0; for (const v of texs.values()) { const k = kindOf(v.t); const K = (kinds[k] ||= { n: 0, gpuMB: 0, cpuMB: 0 }); K.n++; K.gpuMB += v.b; K.cpuMB += v.cpu; cpuT += v.cpu; }
  for (const k in kinds) { kinds[k].gpuMB = mb(kinds[k].gpuMB); kinds[k].cpuMB = mb(kinds[k].cpuMB); }
  const texTop = [...texs.values()].sort((a, b) => b.b - a.b).slice(0, top).map(v => { const img = v.t.image || v.t.source?.data; return { name: (v.t.name || texKey(v.t) || '').slice(-40), kind: kindOf(v.t), w: img?.width, h: img?.height, gpuMB: mb(v.b), cpuMB: mb(v.cpu), sys: v.s }; });
  return { meshes, geometries: geos.size, textures: texs.size, materials: mats.size, geoMB: mb(geoT), texMB: mb(texT), hiddenGeoMB: mb(hiddenGeoB),
    duplicates: { geoMB: mb(dupGeo), geoGroups: [...byFp.values()].filter(L => L.length > 1).length, texMB: mb(dupTexB), texGroups: dupTex.length, texExamples: dupTex.slice(0, 6).map(([k, L]) => ({ src: String(k).slice(-60), n: L.length, mb: mb(L[0]) })) },
    texCpuMB: mb(cpuT), texKinds: kinds, texTop, bySys: bySys.slice(0, top) };
}

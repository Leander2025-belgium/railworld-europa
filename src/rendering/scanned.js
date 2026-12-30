// 9.0 fase 3: gescande PBR-materialen (CC0, Poly Haven; zie assets/pbr/manifest.json en LICENSES.md).
// Triplanaire projectie in wereldruimte met de echte tegelmaat van de scan (bijv. 2 × 2 m grind), zodat texturen nooit
// uitgerekt worden, ook niet op boxen met UV 0..1 per vlak. Albedo (sRGB), normal (OpenGL) en ARM (AO/ruwheid/metaal).
// Profielen: Low/Battery = procedureel (geen download), Medium = 1k, High/Ultra = 2k, Cinematic/Extreme/Foto = 4k (indien geïnstalleerd, anders 2k).
import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { freeTexAfterUpload } from './gpuOnly.js';
import { settings } from '../core/settings.js';

const state = { res: 0, sets: new Map(), manifest: null, ready: false, gen: 0 };
export const scanState = state;
// echte afmeting (m) per materiaal; uit het manifest (Poly Haven "dimensions"), met redelijke terugval
const DIM_FALLBACK = { ballast: 2, concrete: 2, paving: 2, asphalt: 3, brick: 1, plaster: 2, roofTiles: 2.5, roofSlate: 3, metal: 1.12, wood: 1, grass: 2, meadow: 2, forest: 3.15, rock: 2.38, snow: 2, sand: 15, farmland: 2, rust: 2.2, cobble: 1, platform: 2.5 };
export function scanDim(name) { const d = state.manifest?.materials?.[name]?.dimensionsMM; return d ? d[0] / 1000 : (DIM_FALLBACK[name] || 2); }

const loader = new THREE.TextureLoader();
// 9.0 KTX2 (UASTC, zie tools/assets/build_ktx2.mjs): de transcoder kiest per GPU BC7, ASTC of ETC2 → ~4× minder videogeheugen dan JPG.
// Geen renderer, geen ondersteuning of een fout → JPG. settings.ktx2 === false zet het uit.
let ktx = null; export const KTX_STATE = { on: false, used: 0, fallback: 0, format: null, error: null };
function ktxLoader(renderer) {
  if (ktx || !renderer) return ktx;
  try { ktx = new KTX2Loader().setTranscoderPath(new URL('../../vendor/three/addons/libs/basis/', import.meta.url).href).setWorkerLimit(2).detectSupport(renderer); KTX_STATE.on = true; }
  catch (e) { KTX_STATE.error = e.message; ktx = null; } return ktx;
}
// lagen die terrainDetail.js op de CPU uitleest (moet overeenkomen met LAYERS daar)
export const CPU_LAYERS = new Set(['grass', 'meadow', 'forest', 'farmland', 'rock', 'platform', 'sand', 'snow', 'ballast']);
// 10.2 Instant Loading: lagen die alleen op de CPU gebruikt worden (terreindetail leest hun pixels) en nergens als GPU-materiaal.
// Daarvan worden geen GPU-texturen (KTX2/JPG-diff/nor/arm) meer geladen, alleen de twee JPG-beelden voor terrainDetail:
// gemeten 15 KTX2-bestanden (1k: ~15 MB, 2k: ~70 MB) die gedownload en getranscodeerd werden zonder ooit getekend te worden.
// scannedMaterial() geeft voor deze sets null (procedurele terugval) mocht ooit een module ze toch als materiaal vragen.
export const CPU_ONLY = new Set(['meadow', 'farmland', 'rock', 'platform', 'snow']);
export function disposeKtx() { ktx?.dispose(); ktx = null; KTX_STATE.on = false; }
export const SCAN_FAIL = []; // 9.0 diagnose: fototexturen die niet geladen konden worden
export function scanInfo() { return { ktx2: { ...KTX_STATE }, res: state.res, loaded: [...state.sets.keys()], failed: [...SCAN_FAIL], available: Object.keys(state.manifest?.materials || {}) }; }
function load(url, srgb) { return new Promise((res, rej) => loader.load(url, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, rej)); }
async function loadKtx(url, srgb) { const t = await ktx.loadAsync(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  KTX_STATE.used++; KTX_STATE.format ??= t.format; return freeTexAfterUpload(t); } // 10.1: CPU-kopie weg na upload (per spel opnieuw geladen)
// KTX2 als het manifest er een heeft en de loader werkt; anders (of bij fout) de JPG
async function loadMap(rel, f, srgb, base) { if (ktx && f?.ktx2) { try { return await loadKtx(new URL(f.ktx2.path, base).href, srgb); } catch (e) { KTX_STATE.fallback++; KTX_STATE.error ??= e.message; } } return load(new URL(rel, base).href, srgb); }

// Laadt de gescande sets voor de gevraagde resolutie. Fouten (offline, pakket niet geïnstalleerd) → procedurele terugval.
export async function loadScanned(res, names, base = new URL('../../', import.meta.url), renderer = null) {
  state.res = res || 0; state.gen++; if (!res) return false; if (renderer && settings.ktx2 !== false) ktxLoader(renderer);
  try { state.manifest = await (await fetch(new URL('assets/pbr/manifest.json', base))).json(); } catch (e) { state.res = 0; return false; }
  const want = names || Object.keys(state.manifest.materials).filter(n => state.manifest.materials[n].use !== 'interior'); // 9.6: interieurtexturen laadt interiorPBR.js zelf
  const pick = (n) => { const f = state.manifest.materials[n]?.files || {}; for (const r of [res, '2k', '1k']) if (f[r + '/diff'] && f[r + '/nor'] && f[r + '/arm']) return r; return null; };
  await Promise.all(want.map(async n => { const r = pick(n); if (!r) return; const F = state.manifest.materials[n].files, p = (k) => loadMap(`assets/pbr/${r}/${n}_${k}.jpg`, F[r + '/' + k], k === 'diff', base);
    try { if (CPU_ONLY.has(n)) { const src = await Promise.all(['diff', 'nor'].map(k => load(new URL(`assets/pbr/${r}/${n}_${k}.jpg`, base).href, false).then(t => t.image))); state.sets.set(n, { cpuOnly: true, src, res: r, dim: scanDim(n) }); return; }
      if (LAZY_ON()) { // 10.2: GPU-texturen pas bij het eerste materiaal dat erom vraagt (ensureSet); terreindetail krijgt nu al zijn JPG-beelden
        const set = { lazy: true, n, F, base, res: r, dim: scanDim(n), diff: placeholder('diff'), nor: placeholder('nor'), arm: placeholder('arm') };
        if (CPU_LAYERS.has(n)) set.src = await Promise.all(['diff', 'nor'].map(k => load(new URL(`assets/pbr/${r}/${n}_${k}.jpg`, base).href, false).then(t => t.image)));
        state.sets.set(n, set); return; }
      const [diff, nor, arm] = await Promise.all([p('diff'), p('nor'), p('arm')]); const set = { diff, nor, arm, res: r, dim: scanDim(n) };
      // terrainDetail leest pixels op de CPU; een KTX2-textuur is GPU-gecomprimeerd en niet tekenbaar → daarvoor tijdelijk de JPG (vrijgegeven na het bouwen)
      if (CPU_LAYERS.has(n) && (diff.isCompressedTexture || nor.isCompressedTexture)) set.src = await Promise.all(['diff', 'nor'].map(k => load(new URL(`assets/pbr/${r}/${n}_${k}.jpg`, base).href, false).then(t => t.image)));
      state.sets.set(n, set); } catch (e) { SCAN_FAIL.push(n + ' (' + r + ')'); /* 4k-pakket niet geïnstalleerd of offline */ } }));
  state.ready = state.sets.size > 0; rebindTriplanar(); return state.ready;
}
// 10.2 Memory Engine 4.0 + Instant Loading 2.0: fotoscansets op aanvraag. Gemeten (Keulen–Frankfurt, High, heap-snapshot): 9 van
// de 19 GPU-sets werden bij elke start gedownload en getranscodeerd zonder dat één materiaal ze gebruikte – nooit geüpload, dus
// bleef hun CPU-kopie (35 MB) staan. Nu krijgt een materiaal eerst neutrale 1×1-texturen; ensureSet laadt de set en wisselt de
// texturen in (WebGL: uniformwaarde, WebGPU: TextureNode.value – three ververst dan zelf de binding, geen nieuwe pijplijn).
// Het spel wacht vóór het eerste beeld op alles wat de startwereld vroeg (scanPending), dus bij de start is er geen wissel
// zichtbaar; sets die pas tijdens de rit nodig zijn, komen ver vooruit (zichtafstand) in beeld. settings.lazyScans === false: oud gedrag.
const LAZY_ON = () => settings.lazyScans !== false;
const PH = {};
export function placeholder(kind) {
  if (PH[kind]) return PH[kind]; const c = kind === 'diff' ? [140, 140, 136, 255] : kind === 'nor' ? [128, 128, 255, 255] : [255, 210, 0, 255];
  const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter;
  t.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.userData.placeholder = true; t.needsUpdate = true; return (PH[kind] = t);
}
const PENDING = new Set();
export function ensureSet(name) {
  const s = state.sets.get(name); if (!s || !s.lazy) return null; if (s.loadP) return s.loadP; const gen = state.gen;
  const p = (k) => loadMap(`assets/pbr/${s.res}/${name}_${k}.jpg`, s.F[s.res + '/' + k], k === 'diff', s.base);
  const P = s.loadP = Promise.all([p('diff'), p('nor'), p('arm')]).then(([diff, nor, arm]) => {
    if (state.gen !== gen || state.sets.get(name) !== s) { for (const t of [diff, nor, arm]) t?.dispose?.(); return; } // ondertussen nieuw spel
    Object.assign(s, { diff, nor, arm, lazy: false }); bindSet(name);
  }).catch((e) => { SCAN_FAIL.push(name + ' (' + s.res + ', ' + (e?.message || e) + ')'); s.failed = true; }).finally(() => PENDING.delete(P));
  PENDING.add(P); return P;
}
// alle wachtende sets (het spel wacht hierop vóór het eerste beeld)
export function scanPending() { return Promise.all([...PENDING]); }
export function scanLazyInfo() { let lazy = 0, loaded = 0; for (const s of state.sets.values()) { if (s.cpuOnly) continue; if (s.lazy) lazy++; else loaded++; } return { lazy, loaded, pending: PENDING.size }; }
// texturen van een (net geladen) set in alle materialen die hem gebruiken zetten, zonder het materiaal opnieuw op te bouwen
export function bindSet(name) {
  const s = state.sets.get(name); if (!s) return;
  for (const ref of TRI) { const m = ref.deref(); if (!m) { TRI.delete(ref); continue; } if (m.userData.scanned !== name) continue; const u = m.userData.tri; if (!u) continue;
    u.triDiff.value = s.diff; u.triNor.value = s.nor; u.triArm.value = s.arm; m.uniformsNeedUpdate = true;
    if (u._tn) for (const k of ['triDiff', 'triNor', 'triArm']) for (const node of u._tn[k] || []) node.value = u[k].value; }
}
// 10.1-fix: modules cachen hun scanmaterialen over spellen heen (materials.js, osmFeatures, cityAssets). Een nieuw spel laadt de
// texturen opnieuw (nieuwe renderer, KTX2-formaat per GPU) en geeft de CPU-kopie na upload vrij; zonder dit bleven de gecachte
// materialen naar de texturen van het vorige spel wijzen (al vrijgegeven → lege upload in de nieuwe renderer) en bleven de
// nieuw geladen texturen ongebruikt in het geheugen (gemeten: +60 MB per herstart, heap-snapshots WebGL2).
const TRI = new Set(); // WeakRef's naar triplanaire materialen met hun setnaam
export function rebindTriplanar() {
  for (const ref of TRI) { const m = ref.deref(); if (!m) { TRI.delete(ref); continue; } const s = state.sets.get(m.userData.scanned), u = m.userData.tri; if (!s || !u) continue;
    if (s.lazy) ensureSet(m.userData.scanned); /* 10.2: gecachte materialen van een vorig spel vragen hun set ook op */
    if (u.triDiff.value !== s.diff) { u.triDiff.value = s.diff; u.triNor.value = s.nor; u.triArm.value = s.arm; m.needsUpdate = true; } }
}
export function hasScan(name) { return state.sets.has(name); }

// Triplanair materiaal. opts: tint (kleur), scale (vermenigvuldiger op de tegelmaat), normalScale, metal (gebruik ARM.b), roughMul
export function scannedMaterial(name, opts = {}) {
  const s = state.sets.get(name); if (!s || s.cpuOnly || s.failed) return null; if (s.lazy) ensureSet(name);
  const m = new THREE.MeshStandardMaterial({ color: opts.tint ?? 0xffffff, roughness: opts.roughMul ?? 1, metalness: opts.metal ? 1 : 0, side: opts.side ?? THREE.FrontSide, transparent: false });
  if (opts.rgb) m.color.setRGB(...opts.rgb); // 9.8: lineaire kleurfactor per kanaal (mag > 1), bv. bruine scan naar grijze steenslag
  applyTriplanar(m, s, opts); m.userData.scanned = name; TRI.add(new WeakRef(m)); return m;
}
export function applyTriplanar(m, s, opts = {}) {
  const u = { triDiff: { value: s.diff }, triNor: { value: s.nor }, triArm: { value: s.arm }, triScale: { value: 1 / (s.dim * (opts.scale || 1)) }, triNormalScale: { value: opts.normalScale ?? 1 }, triMetal: { value: opts.metal ? 1 : 0 } };
  m.userData.tri = u; m.customProgramCacheKey = () => 'tri3';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriPos; varying vec3 vTriN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 tp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    tp = instanceMatrix * tp; vTriN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  #else
    vTriN = normalize(mat3(modelMatrix) * objectNormal);
  #endif
    vTriPos = (modelMatrix * tp).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTriPos; varying vec3 vTriN; uniform sampler2D triDiff, triNor, triArm; uniform float triScale, triNormalScale, triMetal;
vec3 triW(vec3 n) { vec3 w = pow(abs(n), vec3(6.0)); return w / (w.x + w.y + w.z + 1e-5); }
vec4 triSample(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
// whiteout-blend van drie tangent-normalen naar een wereldnormaal
vec3 triNormal(vec3 p, vec3 n, vec3 w) {
  vec3 tx = texture2D(triNor, p.zy).xyz * 2.0 - 1.0, ty = texture2D(triNor, p.xz).xyz * 2.0 - 1.0, tz = texture2D(triNor, p.xy).xyz * 2.0 - 1.0;
  tx.xy *= triNormalScale; ty.xy *= triNormalScale; tz.xy *= triNormalScale;
  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x); ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y); tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 triP = vTriPos * triScale; vec3 triNw = normalize(vTriN); vec3 triWt = triW(triNw);
  vec4 triA = triSample(triDiff, triP, triWt); diffuseColor.rgb *= triA.rgb;
  vec3 triARM = triSample(triArm, triP, triWt).rgb;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= triARM.g;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= mix(1.0, triARM.b, triMetal);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 wn = triNormal(triP, triNw, triWt); vec3 vn = normalize((viewMatrix * vec4(wn, 0.0)).xyz); normal = vn * faceDirection; }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= triARM.r; reflectedLight.indirectSpecular *= mix(1.0, triARM.r, 0.5);');
  };
  m.needsUpdate = true; return m;
}

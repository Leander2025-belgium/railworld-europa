// Mensen-renderer: één InstancedMesh per lichaamsdeel voor alle personen (stations + treinen), met loop-/zitanimatie.
import * as THREE from 'three';
import { mulberry } from '../core/util.js';
import { makeGLTFLoader } from '../rendering/gltf.js';
import { gfx, settings } from '../core/settings.js';
import { csmOn } from '../rendering/taa.js';

// 10.0 Train Experience 5.0: lichaamsdelen uit Blender (tools/blender/people100.py, eigen werk CC0) met dezelfde draaipunten als
// de procedurele delen hieronder; die blijven de terugval (tests zonder browser, laadfout). Handen zijn een apart instanced deel
// (2 per persoon, huidskleur) zodat mouwen de kleding volgen.
export const PEOPLE_GLB = 'assets/models/people/people100.glb';
export const GLB_PARTS = { torso: 'torso', head: 'head', hair: 'hair', legL: 'leg', legR: 'leg', shinL: 'leg', shinR: 'leg', armL: 'arm', armR: 'arm', shoeL: 'shoe', shoeR: 'shoe', bag: 'bag', suitcase: 'suitcase', backpack: 'backpack' };

const SKIN = [0xf1c9a5, 0xe0ac86, 0xc68a62, 0x8d5a3c, 0x5c3a24, 0xf6d7bc];
const SHIRT = [0x2b4a7a, 0x8a2b2b, 0x3c6b3c, 0x444444, 0xd9a03a, 0x6a3d7a, 0xe0e0e0, 0x1f6f8b, 0xb5523a, 0x222831, 0x7d8b99, 0x9b7b5a, 0x203a2a, 0xc9c2b2];
const PANTS = [0x23262e, 0x2f3d57, 0x4a4036, 0x1c1c1c, 0x5a5f66, 0x6b5a45, 0x283648];
const HAIR = [0x1c140e, 0x3b2a1c, 0x6b4a2a, 0xb89a5a, 0x8a8a8a, 0xd8c8a8, 0x2a1a10];
const ACC = [0x1d1d1d, 0x7a1f1f, 0x2a4b7a, 0x5a5a5a, 0x8a6a3a, 0x2f5a3a];
// 10.2: verre LOD (vanaf ~45 m: een persoon is dan enkele tientallen pixels hoog, handen/schoenen kleiner dan een pixel).
// Zelfde draaipunten en maten als de procedurele delen, veel minder segmenten; geen handen, schoenen, onderbenen of bagage.
// Vroeger tekende elke reiziger op elke afstand de volledige Blender-delen (~2 600 driehoeken, ook in de schaduwkaart).
export const LO_PARTS = ['torso', 'head', 'hair', 'legL', 'legR', 'armL', 'armR'];
function loGeos() {
  const torso = new THREE.CylinderGeometry(0.17, 0.2, 0.62, 6, 1); torso.translate(0, 0.31, 0);
  const head = new THREE.SphereGeometry(0.115, 6, 4); head.scale(1, 1.12, 1);
  const hair = new THREE.SphereGeometry(0.122, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.55); hair.translate(0, 0.02, -0.01);
  const leg = new THREE.CylinderGeometry(0.075, 0.06, 0.86, 4, 1, true); leg.translate(0, -0.43, 0);
  const arm = new THREE.CylinderGeometry(0.055, 0.045, 0.62, 4, 1, true); arm.translate(0, -0.31, 0);
  return { torso, head, hair, legL: leg, legR: leg, armL: arm, armR: arm };
}
// deel-definities (lokaal t.o.v. de voeten, hoogte ~1,75 m)
function partGeos() {
  const torso = new THREE.CylinderGeometry(0.17, 0.2, 0.62, 10); torso.translate(0, 0.31, 0);
  const head = new THREE.SphereGeometry(0.115, 14, 10); head.scale(1, 1.12, 1);
  const hair = new THREE.SphereGeometry(0.122, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55); hair.translate(0, 0.02, -0.01);
  const leg = new THREE.CylinderGeometry(0.075, 0.06, 0.86, 8); leg.translate(0, -0.43, 0);
  const arm = new THREE.CylinderGeometry(0.055, 0.045, 0.62, 7); arm.translate(0, -0.31, 0);
  const shoe = new THREE.BoxGeometry(0.11, 0.07, 0.24); shoe.translate(0, -0.86, 0.04);
  const bag = new THREE.BoxGeometry(0.34, 0.42, 0.14);
  const suitcase = new THREE.BoxGeometry(0.4, 0.55, 0.22); suitcase.translate(0, 0.3, 0);
  const backpack = new THREE.BoxGeometry(0.3, 0.42, 0.16);
  const hand = new THREE.SphereGeometry(0.045, 8, 6); hand.scale(0.8, 1.6, 0.55); hand.translate(0, -0.69, 0.012);
  return { torso, head, hair, legL: leg, legR: leg, shinL: leg, shinR: leg, armL: arm, armR: arm, shoeL: shoe, shoeR: shoe, bag, suitcase, backpack, hand };
}
export class Crowd {
  static SMALL = new Set(['hand', 'shoeL', 'shoeR', 'hair', 'bag', 'suitcase', 'backpack']);
  constructor(scene, cap = 900) {
    this.cap = cap; this.people = []; this.free = []; const G = partGeos(); this.G = G;
    const mat = (rough = 0.85) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: 0 });
    this.meshes = {};
    for (const k of Object.keys(G)) { const im = new THREE.InstancedMesh(G[k], mat(k === 'head' || k === 'hand' ? 0.6 : 0.9), k === 'hand' ? cap * 2 : cap); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); this.meshes[k] = im; }
    this.lo = {}; const LG = loGeos(); for (const k of LO_PARTS) { const im = new THREE.InstancedMesh(LG[k], mat(k === 'head' ? 0.6 : 0.9), cap); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = false; im.name = 'crowdLo'; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); this.lo[k] = im; }
    this._m = new THREE.Matrix4(); this._p = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
    this.glb = false; if (typeof window !== 'undefined' && typeof fetch !== 'undefined') this.loadGLB();
    this.rnd = mulberry(77); this.visible = 0; this.frame = 0; this.lod = { near: 35, mid: 90, midEvery: 2, farEvery: 4, lo: 45 }; this.stats = { full: 0, reused: 0, colors: 0 };
  }
  // 10.0: Blender-delen inladen en de geometrie van de bestaande InstancedMeshes vervangen (matrices/kleuren blijven geldig)
  loadGLB(url = PEOPLE_GLB) {
    return new Promise((res) => makeGLTFLoader().load(url, (gl) => {
      const by = {}; gl.scene.traverse(o => { if (o.isMesh) by[o.name] = o.geometry; });
      if (by.hair) by.hair = by.hair.clone().translate(0, -0.04, 0); // GLB-haar is t.o.v. het hoofdmidden gemodelleerd; het spel zet het haar 4 cm hoger
      const want = { ...GLB_PARTS, hand: 'hand' }; if (!Object.values(want).every(n => by[n])) { res(false); return; }
      for (const [k, n] of Object.entries(want)) { const im = this.meshes[k]; if (!im) continue; im.geometry = by[n]; if (by[n].attributes.color) { im.material.vertexColors = true; im.material.needsUpdate = true; } if (k === 'hair') im.material.side = THREE.DoubleSide; }
      this.glb = true; res(true);
    }, undefined, () => res(false)));
  }
  // nieuwe persoon (wereldcoördinaten)
  spawn(o = {}) {
    const r = o.seed != null ? mulberry(o.seed) : this.rnd; const child = o.child ?? r() < 0.07; // 9.7: seed = vast uiterlijk van een reiziger (station ↔ trein)
    const p = { id: Math.floor(r() * 1e9), x: 0, y: 0, z: 0, yaw: 0, phase: r() * 6, speed: 0, pose: 'stand', h: child ? 0.62 + r() * 0.12 : 0.92 + r() * 0.14, w: 0.92 + r() * 0.2,
      skin: SKIN[Math.floor(r() * SKIN.length)], shirt: SHIRT[Math.floor(r() * SHIRT.length)], pants: PANTS[Math.floor(r() * PANTS.length)], hair: HAIR[Math.floor(r() * HAIR.length)], hairOn: r() < 0.9,
      acc: child ? null : (r() < 0.25 ? 'suitcase' : r() < 0.45 ? 'bag' : r() < 0.6 ? 'backpack' : null), accCol: ACC[Math.floor(r() * ACC.length)], visible: true, ...o };
    this.people.push(p); return p;
  }
  remove(p) { const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1); }
  clear(filter) { this.people = filter ? this.people.filter(p => !filter(p)) : []; }
  // per frame: matrices opbouwen (alleen dichtbij de camera)
  // 10.2: kleine delen (handen, schoenen, haar, tassen) zijn zonder CSM kleiner dan een schaduwkaartpixel (High: 240 m / 2048 =
  // 11,7 cm) en dragen niets zichtbaars bij aan de schaduw, maar kostten per persoon honderden driehoeken in de schaduwpass.
  // Met CSM (Ultra/Cinematic/Foto/Extreme: scherpe nabije cascade) blijft elk deel schaduw werpen.
  shadowDetail(full) { if (this._shFull === full) return; this._shFull = full; for (const k of Object.keys(this.meshes)) this.meshes[k].castShadow = full || !Crowd.SMALL.has(k); for (const k of LO_PARTS) this.lo[k].castShadow = full || k !== 'hair'; }
  update(dt, cam, range = 220) {
    if ((this.frame & 63) === 0) { let full = true; try { full = csmOn(gfx(), settings); } catch (e) { /* standaard: alles */ } this.shadowDetail(full); }
    const M = this.meshes, LO = this.lo, mm = this._m, pm = this._p, q = this._q, e = this._e, v = this._v, s = this._s, c = this._c;
    let n = 0, nLo = 0; const r2 = range * range; this.frame++; const L = this.lod, n2 = L.near * L.near, m2 = L.mid * L.mid, loIn = (L.lo * 0.92) ** 2, loOut = (L.lo * 1.08) ** 2;
    // 9.8 Performance 4.0: kleur alleen schrijven wanneer een persoon een ander instance-slot krijgt (of zijn kleur wijzigt)
    let col = true, T = M, I = 0; const set = (k, i, mat, cl) => { const im = T[k]; if (!im) return; im.setMatrixAt(I, mat); if (col) im.setColorAt(I, c.set(cl)); }; // i = I (huidige laag en slot)
    let nAcc = { bag: 0, suitcase: 0, backpack: 0 }, nShin = 0, anyCol = false, prevAcc = this._accSig || '', accSig = '';
    for (const p of this.people) {
      if (!p.visible) continue; if (p.carRef) { this._worldFromCar(p); }
      const dx = p.rx - cam.x, dz = p.rz - cam.z, d2 = dx * dx + dz * dz; if (d2 > r2) continue;
      const lo = p._tier === 1 ? d2 > loIn : d2 > loOut; /* hysterese ±8 % */ if (lo ? nLo >= this.cap : n >= this.cap) continue; const tier = lo ? 1 : 0; T = lo ? LO : M; I = lo ? nLo : n;
      if (p.speed > 0.05) p.phase += dt * p.speed * 4.2;
      // 9.8: animatie-LOD – dichtbij elk frame, middenafstand om de 2, veraf om de 4 frames opnieuw opbouwen; de matrices
      // van vorige frames blijven in de instance-buffer staan zolang de persoon hetzelfde slot houdt (zelfde pose)
      const every = d2 < n2 ? 1 : d2 < m2 ? L.midEvery : L.farEvery, sameSlot = p._tier === tier && p._slot === I && p._pose === p.pose && (lo || (!p.acc && (p.pose !== 'sit' || p._shin === nShin)));
      if (every > 1 && sameSlot && (this.frame + (p.id & 7)) % every) { if (lo) nLo++; else { n++; if (p.pose === 'sit') nShin++; } this.stats.reused++; continue; }
      col = p._slot !== I || p._tier !== tier || p._shirt !== p.shirt; if (col) { p._slot = I; p._tier = tier; p._shirt = p.shirt; anyCol = true; this.stats.colors++; } p._pose = p.pose; this.stats.full++;
      const walk = p.pose === 'walk' ? Math.sin(p.phase) : 0, sit = p.pose === 'sit';
      pm.compose(v.set(p.rx, p.ry + (p.pose === 'walk' ? Math.abs(Math.cos(p.phase)) * 0.035 : 0), p.rz), q.setFromEuler(e.set(0, p.yaw, 0)), s.set(p.w * p.h, p.h, p.w * p.h));
      const part = (k, x, y, z, rx = 0, rz = 0, col) => { mm.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, 0, rz)), s.set(1, 1, 1)); mm.premultiply(pm); set(k, n, mm, col); };
      const hip = sit ? 0.5 : 0.92;
      part('torso', 0, hip, sit ? -0.05 : 0, sit ? -0.08 : 0, 0, p.shirt);
      part('head', 0, hip + 0.76, sit ? -0.08 : 0, 0, 0, p.skin);
      part('hair', 0, hip + 0.8, sit ? -0.08 : 0, 0, 0, p.hairOn ? p.hair : p.skin);
      if (sit) { // 9.7: gebogen knieën (dij + onderbeen) – gestrekte benen van 1 m staken door de rugleuning vóór de reiziger en door de wand
        const thigh = (k, x) => { mm.compose(v.set(x, hip, 0), q.setFromEuler(e.set(-1.45, 0, 0)), s.set(1, 0.5, 1)); mm.premultiply(pm); set(k, n, mm, p.pants); };
        const shin = (k, x) => { mm.compose(v.set(x, hip, 0.42), q.identity(), s.set(1, 0.5, 1)); mm.premultiply(pm); M[k].setMatrixAt(nShin, mm); if (col || p._shin !== nShin) M[k].setColorAt(nShin, c.set(p.pants)); };
        thigh('legL', 0.09); thigh('legR', -0.09); if (!lo) { shin('shinL', 0.09); shin('shinR', -0.09); if (p._shin !== nShin) anyCol = true; p._shin = nShin; nShin++; }
        part('shoeL', 0.09, hip + 0.43, 0.42, 0, 0, 0x1a1a1a); part('shoeR', -0.09, hip + 0.43, 0.42, 0, 0, 0x1a1a1a);
      } else {
        part('legL', 0.09, hip, 0, walk * 0.5, 0, p.pants); part('legR', -0.09, hip, 0, -walk * 0.5, 0, p.pants);
        // staand: geen apart onderbeen (10.2: onderbenen hebben een eigen teller, alleen voor zittenden – vroeger 2 lege instanties per staande persoon)
        part('shoeL', 0.09, hip, 0, walk * 0.5, 0, 0x1a1a1a); part('shoeR', -0.09, hip, 0, -walk * 0.5, 0, 0x1a1a1a);
      }
      part('armL', 0.22, hip + 0.58, 0, sit ? -0.6 : -walk * 0.45, 0.08, p.shirt); part('armR', -0.22, hip + 0.58, 0, sit ? -0.6 : walk * 0.45, -0.08, p.shirt);
      if (!lo) { const hm = M.hand; for (const [k, x, rx, rz, j] of [['armL', 0.22, sit ? -0.6 : -walk * 0.45, 0.08, 0], ['armR', -0.22, sit ? -0.6 : walk * 0.45, -0.08, 1]]) { mm.compose(v.set(x, hip + 0.58, 0), q.setFromEuler(e.set(rx, 0, rz)), s.set(1, 1, 1)); mm.premultiply(pm); hm.setMatrixAt(2 * n + j, mm); if (col) hm.setColorAt(2 * n + j, c.set(p.skin)); } }
      if (p.acc && !sit && !lo) { const k = p.acc; const i = nAcc[k]++; accSig += k[0]; if (k === 'suitcase') mm.compose(v.set(-0.38, 0, p.pose === 'walk' ? -0.35 : 0.1), q.identity(), s.set(1, 1, 1)); else if (k === 'bag') mm.compose(v.set(0.26, hip + 0.1, 0.05), q.identity(), s.set(1, 1, 1)); else mm.compose(v.set(0, hip + 0.38, -0.2), q.identity(), s.set(1, 1, 1)); mm.premultiply(pm); M[k].setMatrixAt(i, mm); M[k].setColorAt(i, c.set(p.accCol)); }
      if (lo) nLo++; else n++;
    }
    for (const k of LO_PARTS) { const im = LO[k]; im.count = nLo; im.instanceMatrix.needsUpdate = true; if (im.instanceColor && anyCol) im.instanceColor.needsUpdate = true; }
    for (const k of ['shinL', 'shinR']) { M[k].count = nShin; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor && anyCol) M[k].instanceColor.needsUpdate = true; }
    for (const k of ['torso', 'head', 'hair', 'legL', 'legR', 'armL', 'armR', 'shoeL', 'shoeR']) { M[k].count = n; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor && anyCol) M[k].instanceColor.needsUpdate = true; }
    M.hand.count = 2 * n; M.hand.instanceMatrix.needsUpdate = true; if (M.hand.instanceColor && anyCol) M.hand.instanceColor.needsUpdate = true;
    this._accSig = accSig;
    for (const k of ['bag', 'suitcase', 'backpack']) { M[k].count = nAcc[k]; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true; }
    this.visible = n + nLo; this.visibleLo = nLo;
  }
  _worldFromCar(p) { const car = p.carRef; const v = this._v.set(p.lx, p.ly, p.lz).applyMatrix4(car.matrixWorld); p.rx = v.x; p.ry = v.y; p.rz = v.z; const m = car.matrixWorld.elements; p.yaw = p.lyaw + Math.atan2(-m[2], m[0]); } // 9.7: wereldrichting van de wagen (rotation.y is lokaal t.o.v. de ouder → zittende reizigers stonden dwars, benen door de wand)
}

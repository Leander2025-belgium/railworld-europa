// AssetManager (5.0): laadt de geoptimaliseerde GLB-assets uit assets/manifest.json (zie tools/assets/fetch_assets.mjs).
// - laden op aanvraag met cache (één fetch per bestand, gedeeld door alle stations/chunks)
// - normalisatie: elk model wordt geschaald naar zijn echte hoogte (manifest 'h' in meter), op de grond gezet en gecentreerd
// - statische assets: InstancedMesh per onderdeel, met LOD0/LOD1 (THREE.LOD, wisselt automatisch op afstand)
// - geanimeerde assets (skelet): SkeletonUtils.clone + AnimationMixer, alleen bijgewerkt binnen bereik
import { _t } from '../core/i18n.js';
import * as THREE from 'three';
import { makeGLTFLoader } from '../rendering/gltf.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export class AssetManager {
  constructor(base = 'assets/') { this.base = base; this.loader = makeGLTFLoader(); this.byId = new Map(); this.cache = new Map(); this.mixers = new Set(); this.stats = { loaded: 0, failed: 0, instances: 0, animated: 0, bytes: 0, errors: [] }; this.ready = false; }
  async init() {
    const r = await fetch(this.base + 'manifest.json'); if (!r.ok) throw new Error(_t('assets/manifest.json ontbreekt') + ' (' + r.status + ')');
    const man = await r.json(); for (const a of man.assets) this.byId.set(a.id, a); this.manifest = man; this.ready = true; return this;
  }
  has(id) { return this.byId.has(id); }
  list(cat) { return [...this.byId.values()].filter(a => !cat || a.cat === cat); }
  // één GLB laden -> { scene, animations }
  _gltf(file) {
    if (!this.cache.has(file)) this.cache.set(file, new Promise((res, rej) => this.loader.load(this.base + 'models/' + file, (g) => { this.stats.loaded++; res(g); }, undefined, (e) => { this.stats.failed++; this.stats.errors.push(file + ': ' + (e.message || e)); rej(e); })));
    return this.cache.get(file);
  }
  // genormaliseerde onderdelen van een statische asset: [{ geo, mat }], geometrie al in assetruimte (meter, y=0 onderaan, xz gecentreerd)
  async parts(id, lod = 0) {
    const key = id + '#' + lod; if (this.cache.has(key)) return this.cache.get(key);
    const p = (async () => {
      const a = this.byId.get(id); if (!a) throw new Error(_t('onbekende asset') + ' ' + id);
      const g = await this._gltf(lod && a.lod1 ? a.lod1 : a.file); const root = g.scene; root.updateMatrixWorld(true);
      const norm = await this.norm(id); const out = [];
      root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.applyMatrix4(norm); geo.userData.shared = true; geo.computeBoundingSphere();
        const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) { m.userData.shared = true; if (m.map) m.map.anisotropy = 4;
          for (const k in m) { const t = m[k]; if (t && t.isTexture && t.channel > 0 && !geo.attributes['uv' + t.channel]) { if (geo.attributes.uv) geo.setAttribute('uv' + t.channel, geo.attributes.uv); else t.channel = 0; } } } // ontbrekende 2e UV-set (bv. AO op TEXCOORD_1) -> shaderfout voorkomen
        out.push({ geo, mat: Array.isArray(o.material) ? o.material : o.material }); });
      return out;
    })();
    this.cache.set(key, p); return p;
  }
  // normalisatiematrix uit de LOD0-bounding box (zodat LOD1 exact dezelfde maat krijgt)
  norm(id) {
    const key = id + '#norm'; if (this.cache.has(key)) return this.cache.get(key);
    const p = this._gltf(this.byId.get(id).file).then(g => { g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); } }); /* geskinde modellen: botmatrices eerst bijwerken, anders klopt de maat niet */ const b = new THREE.Box3().setFromObject(g.scene); const size = b.getSize(new THREE.Vector3()); const a = this.byId.get(id);
      const k = a.h / Math.max(1e-3, size.y); const c = b.getCenter(new THREE.Vector3()); return new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -b.min.y, -c.z)); });
    this.cache.set(key, p); return p;
  }
  // geïnstancieerde plaatsing: items = [{ x, y, z, yaw, s }] in de ruimte van 'parent'. Geeft een THREE.LOD (of Group) terug.
  async instanced(id, items, { lodDist = 90, shadow = false, parent = null } = {}) {
    if (!items.length) return null; const a = this.byId.get(id); if (!a) throw new Error(_t('onbekende asset') + ' ' + id);
    let cx = 0, cy = 0, cz = 0; for (const it of items) { cx += it.x; cy += it.y; cz += it.z; } cx /= items.length; cy /= items.length; cz /= items.length;
    const build = (parts) => { const grp = new THREE.Group(); for (const { geo, mat } of parts) { const im = new THREE.InstancedMesh(geo, mat, items.length); items.forEach((it, i) => { _e.set(0, it.yaw || 0, 0); _q.setFromEuler(_e); const s = it.s || 1; _s.set(s, s, s); _v.set(it.x - cx, it.y - cy, it.z - cz); im.setMatrixAt(i, _m.compose(_v, _q, _s)); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = shadow; im.receiveShadow = true; im.userData.asset = id; grp.add(im); } return grp; };
    const p0 = await this.parts(id, 0); const lod = new THREE.LOD(); lod.position.set(cx, cy, cz); lod.addLevel(build(p0), 0);
    if (a.lod1) { const p1 = await this.parts(id, 1); lod.addLevel(build(p1), lodDist); }
    lod.userData.asset = id; lod.userData.count = items.length; this.stats.instances += items.length; if (parent) parent.add(lod); return lod;
  }
  // geanimeerde instantie (skelet): { object, mixer, play(name) }
  async animated(id, clip = null) {
    const a = this.byId.get(id); const g = await this._gltf(a.file); const norm = await this.norm(id);
    const inner = SkeletonUtils.clone(g.scene); const obj = new THREE.Group(); const wrap = new THREE.Group(); wrap.matrixAutoUpdate = false; wrap.matrix.copy(norm); wrap.add(inner); obj.add(wrap);
    inner.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const mixer = new THREE.AnimationMixer(inner); const clips = g.animations; const pick = (n) => clips.find(c => c.name === n) || clips[0];
    const inst = { object: obj, mixer, clips: clips.map(c => c.name), action: null, play(n, speed = 1) { const c = pick(n); if (!c) return; if (this.action) this.action.stop(); this.action = mixer.clipAction(c); this.action.timeScale = speed; this.action.play(); } };
    if (clips.length) inst.play(clip); this.mixers.add(inst); this.stats.animated++; obj.userData.assetInst = inst; return inst;
  }
  // 9.5 §24: ook het skelet vrijgeven. SkeletonUtils.clone maakt per instantie een nieuw Skeleton; de WebGL-renderer maakt daarvoor
  // een bone-textuur (DataTexture) die alleen via skeleton.dispose() verdwijnt. Geometrie en materialen zijn gedeeld en blijven.
  release(inst) {
    if (!this.mixers.delete(inst)) return; inst.mixer.stopAllAction(); inst.mixer.uncacheRoot(inst.mixer.getRoot());
    inst.object.traverse(o => { if (o.isSkinnedMesh) o.skeleton?.dispose(); });
  }
  // per frame: mixers binnen bereik bijwerken
  update(dt, camWorld, range = 250) {
    for (const inst of this.mixers) { const o = inst.object; if (!o.parent) continue; if (camWorld) { o.getWorldPosition(_v); if (_v.distanceToSquared(camWorld) > range * range) continue; } inst.mixer.update(dt); if (inst.tick) inst.tick(dt); }
  }
  summary() { return { assets: this.byId.size, files: this.stats.loaded, failed: this.stats.failed, instances: this.stats.instances, animated: this.mixers.size, errors: this.stats.errors.slice(0, 5) }; }
}

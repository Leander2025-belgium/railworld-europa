// Wereldbeheer: chunk-streaming langs de route, ver-terrein, floating origin, tijdgebudgetteerd opbouwen.
import * as THREE from 'three';
import { ORIGIN, anchor, unanchor, maybeShift } from './origin.js';
import { TerrainCore, chunkCols } from './terrainCore.js';
import { buildTrackChunk, prepareStatic, updateSignalVisual } from '../railway/trackMesh.js';
import { buildScenery, overpassList, buildRivers, updateCrossing } from './scenery.js';
import { buildVegetation, WIND } from './vegetation.js';
import { buildBuildings } from './buildings.js';
import { gfx } from '../core/settings.js';
import { getSet } from '../rendering/textures.js';
import { clamp, lowerBound } from '../core/util.js';

export const CH = 500, STEP = 10;
export class World {
  constructor(W, renderer) {
    this.W = W; this.r = renderer; this.scene = renderer.scene; this.chunks = new Map(); this.queue = []; this.pending = new Map();
    this.season = W.season || 'summer'; this.snow = 0; this.wet = 0; this.stats = { built: 0, disposed: 0 };
    W.terrain = new TerrainCore(W.route, this.terrainStations());
    W.overpasses = overpassList(W); prepareStatic(W);
    const grass = getSet('grass');
    this.terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grass.map, normalMap: grass.normalMap, roughness: 0.95, metalness: 0 });
    this.terrainMat.normalScale.set(0.6, 0.6);
    this.farMat = this.terrainMat.clone(); this.farMat.polygonOffset = true; this.farMat.polygonOffsetFactor = 2; this.farMat.polygonOffsetUnits = 8;
    this.worker = new Worker(new URL('./terrainWorker.js', import.meta.url), { type: 'module' });
    this.ready = new Promise(res => { this._res = res; });
    this.worker.onmessage = (e) => this.onMsg(e.data);
    this.worker.onerror = (e) => { console.error('terreinworker', e); };
    this.worker.postMessage({ type: 'init', route: W.route.data, stations: this.terrainStations() });
    this.rivers = buildRivers(W, this.scene, anchor);
    this.far = null; this.farCenter = null; this.farPending = false;
    this.camS = 0; this.dirHint = 1; this.dynAll = [];
  }
  terrainStations() {
    return this.W.infra.stations.map(st => {
      const maxLat = Math.max(...st.tracks.map(t => Math.abs(t.lat))), plats = st.platforms.map(p => Math.max(Math.abs(p.lat0), Math.abs(p.lat1)));
      const half = Math.max(maxLat + 4.5, ...(plats.length ? plats.map(x => x + 3) : [0]), st.layout === 'hbf' ? 48 : 0) + (st.passenger ? 14 : 0);
      const y = this.W.route.yards.find(y => y.id === st.id || (st.id === 'maschen' && y.id === 'maschen'));
      return { s: st.s, half, len: st.platLen + 2 * st.maxTrans, layout: st.layout, yard: null };
    }).concat(this.W.route.yards.map(y => ({ s: y.s, half: 6.9, len: y.length, layout: 'yard', yard: { side: y.side, lat0: 20, lat1: 24 + y.tracks * 5 + 6, len: y.length } })));
  }
  onMsg(m) {
    if (m.type === 'ready') { this._res(); return; }
    if (m.type === 'error') { console.error('worker', m.msg); const p = this.pending.get(m.id); if (p) this.pending.delete(m.id); return; }
    if (m.type === 'chunk') { const ch = this.pending.get(m.id); this.pending.delete(m.id); if (!ch || ch.dead) return; Object.assign(ch, { rows: m.rows, ncols: m.cols, pos: m.pos, col: m.col, bx: m.bx, bz: m.bz, covL: m.covL, covR: m.covR, cols: chunkCols(m.covL, m.covR) }); ch.stage = 0; this.queue.push(ch); return; }
    if (m.type === 'far') { this.farPending = false; this.setFar(m); }
  }
  // ---- chunk-hoogtebemonstering in (s, lat) ----
  makeSampler(ch) {
    const R = this.W.route; const F = {};
    ch.sample = (s, lat) => {
      if (s < ch.s0 || s > ch.s1) return null; const fr = (s - ch.s0) / STEP, r0 = Math.min(ch.rows - 2, Math.floor(fr)), tr = fr - r0;
      const cols = ch.cols; if (lat < cols[0] || lat > cols[cols.length - 1]) return null; let c0 = lowerBound(cols, lat) - 1; c0 = clamp(c0, 0, cols.length - 2); const tc = (lat - cols[c0]) / (cols[c0 + 1] - cols[c0]);
      const H = (r, c) => ch.pos[(r * ch.ncols + c) * 3 + 1];
      const y = (H(r0, c0) * (1 - tc) + H(r0, c0 + 1) * tc) * (1 - tr) + (H(r0 + 1, c0) * (1 - tc) + H(r0 + 1, c0 + 1) * tc) * tr;
      R.frame(s, F); const wx = F.x - F.tz * lat, wz = F.z + F.tx * lat;
      return { x: wx - ch.bx, y, z: wz - ch.bz, wx, wz, yaw: Math.atan2(-F.tz, F.tx) };
    };
  }
  blocked(wx, wz, s, lat, grass) {
    const W = this.W, al = Math.abs(lat);
    if (al < W.terrain.corridorHalf(s, Math.sign(lat) || 1) + (grass ? 1.5 : 10)) return true;
    for (const st of W.infra.stations) { const d = Math.abs(s - st.s); if (d < st.platLen / 2 + st.maxTrans + 60 && al < (st.layout === 'hbf' ? 110 : st.passenger ? 70 : 30) && (!grass || al < 45)) return true; }
    const rv = W.terrain.river(wx, wz); if (rv && rv.d < rv.rv.width / 2 + 18) return true;
    for (const o of W.overpasses) if (Math.abs(o.s - s) < 14) return true;
    for (const c of W.route.levelCrossings) if (Math.abs(c.s - s) < 14) return true;
    for (const y of W.route.yards) if (Math.abs(y.s - s) < y.length / 2 + 40 && Math.sign(lat) === y.side && al < 24 + y.tracks * 5 + 60) return true;
    return false;
  }
  // ---- opbouwstappen (tijdgebudgetteerd) ----
  buildStep(ch) {
    const g = gfx(), W = this.W;
    switch (ch.stage) {
      case 0: {
        ch.group = new THREE.Group(); ch.group.name = 'chunk' + ch.i; this.scene.add(ch.group); anchor(ch.group, ch.bx, ch.bz);
        this.makeSampler(ch);
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(ch.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(ch.col, 3));
        const uv = new Float32Array(ch.rows * ch.ncols * 2); for (let i = 0; i < ch.rows * ch.ncols; i++) { uv[i * 2] = (ch.pos[i * 3] + ch.bx) / 6; uv[i * 2 + 1] = (ch.pos[i * 3 + 2] + ch.bz) / 6; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        const idx = []; const nc = ch.ncols; for (let r = 0; r < ch.rows - 1; r++) for (let c = 0; c < nc - 1; c++) { const a = r * nc + c, b = a + nc; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        geo.setIndex(idx); geo.computeVertexNormals(); const n = geo.attributes.normal; if (n.getY(0) < 0) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } geo.computeVertexNormals(); }
        const m = new THREE.Mesh(geo, this.terrainMat); m.receiveShadow = true; ch.group.add(m); ch.terrain = m; break;
      }
      case 1: ch.dyn = { signals: [], crossings: [], turbines: [], yardTracks: [], disposables: [] }; buildTrackChunk(W, ch, ch.group, ch.dyn); break;
      case 2: buildScenery(W, ch, ch.group, ch.dyn); break;
      case 3: buildVegetation(W, ch, ch.group, { season: this.season, snow: this.snow, density: g.trees, grass: ch.lod === 0 ? g.grass : 0, blocked: (x, z, s, l, gr) => this.blocked(x, z, s, l, gr) }); break;
      case 4: buildBuildings(W, ch, ch.group, { density: g.buildings, snow: this.snow, blocked: (x, z, s, l) => this.blocked(x, z, s, l) }); break;
      case 5: ch.ready = true; this.stats.built++; if (this.onChunkReady) this.onChunkReady(ch); ch.pos = ch.pos; return true;
    }
    ch.stage++; return false;
  }
  requestChunk(i) {
    const R = this.W.route, s0 = i * CH, s1 = Math.min(R.L, s0 + CH); if (s1 - s0 < 20) return;
    const ch = { i, s0, s1, stage: -1, lod: 0 }; this.chunks.set(i, ch); const id = 'c' + i + '_' + Math.random().toString(36).slice(2, 7); this.pending.set(id, ch);
    this.worker.postMessage({ type: 'chunk', id, s0, s1, step: STEP, W: gfx().lateral, season: this.season, snow: this.snow });
  }
  disposeChunk(ch) {
    ch.dead = true; if (ch.group) { unanchor(ch.group); this.scene.remove(ch.group); ch.group.traverse(o => { if (o.isMesh || o.isInstancedMesh) { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && o.material.userData && o.material.userData.chunkOwned) o.material.dispose(); } }); }
    if (ch.dyn) for (const d of ch.dyn.disposables) d.dispose?.();
    this.chunks.delete(ch.i); this.stats.disposed++; if (this.onChunkDispose) this.onChunkDispose(ch);
  }
  setFar(m) {
    const N = m.n + 1, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
    const uv = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { uv[i * 2] = (m.pos[i * 3] + m.cx) / 6; uv[i * 2 + 1] = (m.pos[i * 3 + 2] + m.cz) / 6; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const idx = []; for (let j = 0; j < m.n; j++) for (let i = 0; i < m.n; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); } geo.setIndex(idx); geo.computeVertexNormals();
    if (this.far) { unanchor(this.far); this.scene.remove(this.far); this.far.geometry.dispose(); }
    this.far = new THREE.Mesh(geo, this.farMat); this.far.receiveShadow = false; this.scene.add(this.far); anchor(this.far, m.cx, m.cz); this.farCenter = [m.cx, m.cz];
  }
  // ---- per frame ----
  update(dt, camWorld, camDir, t) {
    if (maybeShift(camWorld.x, camWorld.z, 2000)) this.r.camera.position.set(camWorld.x - ORIGIN.x, this.r.camera.position.y, camWorld.z - ORIGIN.z);
    const g = gfx(), R = this.W.route;
    const near = R.nearest(camWorld.x, camWorld.z, 20); if (near) this.camS = near.s;
    const f = R.frame(this.camS, {}); const dot = camDir.x * f.tx + camDir.z * f.tz; this.dirHint = dot >= 0 ? 1 : -1;
    const ahead = g.ahead, behind = g.behind;
    const lo = this.dirHint > 0 ? this.camS - behind : this.camS - ahead, hi = this.dirHint > 0 ? this.camS + ahead : this.camS + behind;
    const i0 = Math.max(0, Math.floor(lo / CH)), i1 = Math.min(Math.floor(R.L / CH), Math.floor(hi / CH));
    // aanvragen, dichtstbijzijnde eerst; max 3 tegelijk in de worker
    if (this.pending.size < 3) { const want = []; for (let i = i0; i <= i1; i++) if (!this.chunks.has(i)) want.push(i); want.sort((a, b) => Math.abs(a * CH + CH / 2 - this.camS) - Math.abs(b * CH + CH / 2 - this.camS)); for (const i of want.slice(0, 3 - this.pending.size)) this.requestChunk(i); }
    // opruimen
    for (const ch of [...this.chunks.values()]) if (ch.i < i0 - 1 || ch.i > i1 + 1) { if (ch.stage === -1) { ch.dead = true; this.chunks.delete(ch.i); } else this.disposeChunk(ch); }
    // opbouwen binnen tijdsbudget
    const t0 = performance.now(), budget = this.initialLoad ? 60 : 7;
    this.queue = this.queue.filter(c => !c.dead); this.queue.sort((a, b) => Math.abs(a.s0 - this.camS) - Math.abs(b.s0 - this.camS));
    while (this.queue.length && performance.now() - t0 < budget) { const ch = this.queue[0]; if (this.buildStep(ch)) this.queue.shift(); }
    // ver-terrein
    if (!this.farPending && (!this.farCenter || Math.hypot(camWorld.x - this.farCenter[0], camWorld.z - this.farCenter[1]) > 3000)) {
      this.farPending = true; const size = Math.max(14000, g.view * 2.6); this.worker.postMessage({ type: 'far', id: 'far', cx: Math.round(camWorld.x / 100) * 100, cz: Math.round(camWorld.z / 100) * 100, size, n: g.view > 6000 ? 160 : 112, season: this.season, snow: this.snow, cover: g.lateral * 0.5 });
    }
    // dynamische elementen
    WIND.time.value = t;
    for (const ch of this.chunks.values()) { if (!ch.ready || !ch.dyn) continue; const near2 = Math.abs((ch.s0 + ch.s1) / 2 - this.camS) < 3500;
      if (near2) for (const e of ch.dyn.signals) updateSignalVisual(e, t);
      for (const tb of ch.dyn.turbines) tb.rot.rotation.x += tb.sp * dt; }
  }
  updateCrossings(trains, dt, t) { for (const ch of this.chunks.values()) if (ch.ready && ch.dyn) for (const c of ch.dyn.crossings) updateCrossing(c, trains, dt, this.W.route, t); }
  readyAround(s, range = 1500) { for (let i = Math.max(0, Math.floor((s - range) / CH)); i <= Math.floor((s + range) / CH); i++) { if (i * CH >= this.W.route.L) break; const c = this.chunks.get(i); if (!c || !c.ready) return false; } return true; }
  loadedRange() { const r = [...this.chunks.values()].filter(c => c.ready); return { n: r.length, total: this.chunks.size, queue: this.queue.length + this.pending.size }; }
  rebuildAll() { for (const ch of [...this.chunks.values()]) this.disposeChunk(ch); this.farCenter = null; }
  setSeason(season, snow) { if (season === this.season && Math.abs(snow - this.snow) < 0.15) return false; this.season = season; this.snow = snow; this.rebuildAll(); return true; }
  groundAt(wx, wz) { // hoogte uit geladen chunks (of terraincore)
    return this.W.terrain.height(wx, wz);
  }
}

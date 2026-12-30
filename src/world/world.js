// Wereldbeheer: chunk-streaming langs de route, ver-terrein, floating origin, tijdgebudgetteerd opbouwen.
import { HALL100, hall6Of } from '../stations/hall100.js';
import * as THREE from 'three';
import { buildTerrainDetail, applyTerrainDetail } from '../rendering/terrainDetail.js';
import { ORIGIN, anchor, unanchor, maybeShift } from './origin.js';
import { TerrainCore, chunkCols, computeChunk, computeFar } from './terrainCore.js';
import { buildTrackChunk, prepareStatic, updateSignalVisual } from '../railway/trackMesh.js';
import { buildScenery, overpassList, buildRivers, updateCrossing } from './scenery.js';
import { updatePoints } from '../railway/points.js';
import { updateShip } from './ships.js';
import { updateRoadTraffic, roadTrafficVisible } from './roadTraffic.js';
import { buildCrops } from './crops.js';
import { buildVegetation, WIND, treeLodSwitch } from './vegetation.js';
import { buildBuildings } from './buildings.js';
import { loadLandCover, LandCover } from './landcover.js';
import { CompositeLandCover, compositeFeatures } from './continental.js';
import { buildOsmChunk, landTexture, landMaterial } from './osmFeatures.js';
import { gfx, settings } from '../core/settings.js';
import { scatterChunkAssets } from '../assets/scatter.js';
import { getSet } from '../rendering/textures.js';
import { clamp, lowerBound } from '../core/util.js';
import { landmarkFor } from '../stations/landmarks.js';
import { citiesForRoute } from '../city/cityData.js';
import { releaseRender } from '../rendering/release.js';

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
    if (buildTerrainDetail()) applyTerrainDetail(this.terrainMat); // 9.0: gescande bodemlagen (CC0)
    this.farMat = this.terrainMat.clone(); delete this.farMat.userData.td; if (this.terrainMat.userData.td) applyTerrainDetail(this.farMat); this.farMat.polygonOffset = true; this.farMat.polygonOffsetFactor = 2; this.farMat.polygonOffsetUnits = 8;
    this.ready = new Promise(res => { this._res = res; });
    this.health = { timeouts: 0, retries: 0, fallbacks: 0, restarts: 0, errors: 0 };
    // echt landgebruik (OSM) laden vóór de terreinworker start; zonder data blijft het procedurele terrein werken
    this.lcInfo = null;
    const tI = performance.now(); this.initT = {}; const tm = (k) => { this.initT[k] = Math.round(performance.now() - tI); }; // 10.2 laadtijddiagnose (deelstappen)
    (async () => { let L = null; const base = new URL('../../', import.meta.url);
      if (W.route.data.composite) { // 6.0: reis over meerdere routes -> landgebruik en OSM-objecten van elk segment, geprojecteerd naar één stelsel
        const parts = await Promise.all(W.route.data.dem.parts.map(async p => { let l = null; try { l = await loadLandCover(p.id, base); } catch (e) { } return { id: p.id, refLat: p.refLat, refLon: p.refLon, buf: l ? l.buf : null, lc: l ? l.lc : null, feat: l ? l.feat : null }; }));
        if (parts.some(p => p.buf)) { const lc = new CompositeLandCover({ composite: true, parts: parts.map(p => ({ ...p, buf: p.lc })) }, W.route); L = { lc, feat: compositeFeatures(parts, W.route), desc: { composite: true, parts: parts.map(p => ({ id: p.id, refLat: p.refLat, refLon: p.refLon, buf: p.buf })) } }; }
      } else { try { L = await loadLandCover(W.route.id, base); } catch (e) { } }
      tm('lc'); if (L) { this.lcBuf = L.desc || L.buf; W.terrain.lc = L.lc; W.lc = L.lc; W.feat = L.feat; this.lcInfo = { tiles: L.lc.head.tiles.length, source: L.lc.source }; }
      // 9.3: showcasestad (Oostende, …) vóór de eerste chunks laden, zodat corridor-OSM daar niet dubbel gebouwd wordt
      try { const ids = settings.cityLayer === false ? [] : citiesForRoute(W.route.data); if (ids.length) { const { CityLayer } = await import('../city/cityLayer.js'); const cl = new CityLayer(this, ids); if (await cl.load(base, W.startXZ || null)) { this.city = cl; W.terrain.cityRects = cl.allRects(); } } } catch (e) { console.warn('stadslaag niet beschikbaar', e); }
      tm('city'); if (this.city?.loadT) this.initT.cityParts = this.city.loadT; this.startWorker(); })();
    this.rivers = buildRivers(W, this.scene, anchor);
    this.far = null; this.farCenter = null; this.farPending = false;
    this.camS = 0; this.dirHint = 1; this.dynAll = [];
  }
  // ---- worker met herstel: time-outs, retries met backoff, herstart, fallback in de hoofdthread ----
  startWorker() {
    try { this.worker?.terminate(); } catch (e) { }
    try {
      this.worker = new Worker(new URL('./terrainWorker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this.onMsg(e.data);
      this.worker.onerror = (e) => { console.error('terreinworker', e.message || e); this.health.errors++; this.workerDead = true; };
      this.worker.postMessage({ type: 'init', route: this.W.route.data, stations: this.terrainStations(), cityRects: this.W.terrain.cityRects || null, lc: this.lcBuf ? (this.lcBuf.composite ? { composite: true, parts: this.lcBuf.parts.map(p => ({ ...p, buf: p.buf ? p.buf.slice(0) : null })) } : this.lcBuf.slice(0)) : null });
      this.workerDead = false; this.workerStart = performance.now(); this.workerReady = false;
    } catch (e) { console.error('worker niet beschikbaar, terrein in hoofdthread', e); this.workerDead = true; this.noWorker = true; this._res(); }
  }
  post(msg) {
    if (this.noWorker || this.workerDead) return false;
    try { this.worker.postMessage(msg); return true; } catch (e) { this.workerDead = true; return false; }
  }
  // chunk op de hoofdthread berekenen (laatste redmiddel; blokkeert kort maar laat de game nooit vastlopen)
  computeLocal(msg) {
    this.health.fallbacks++;
    try { const r = msg.type === 'far' ? computeFar(this.W.route, this.W.terrain, { ...msg, cover: msg.cover || 0 }) : computeChunk(this.W.route, this.W.terrain, msg); this.onMsg(r); }
    catch (e) { console.error('terrein-fallback mislukt', e); if (msg.type === 'far') this.farPending = false; else { const p = this.pending.get(msg.id); this.pending.delete(msg.id); if (p) { p.ch.dead = true; this.chunks.delete(p.ch.i); } } }
  }
  failPending(id, why) {
    const p = this.pending.get(id); if (!p) return; this.pending.delete(id);
    if (p.ch.dead) return; p.tries++; this.health.retries++;
    if (p.tries >= 3 || this.noWorker) { const nid = id + 'L'; this.pending.set(nid, { ...p, id: nid }); this.computeLocal({ ...p.msg, id: nid }); return; }
    // opnieuw aanvragen met backoff
    p.retryAt = performance.now() + 400 * p.tries * p.tries; this.retryList = (this.retryList || []).concat([p]);
  }
  watchdog() {
    const now = performance.now();
    if (!this.workerReady && !this.noWorker && now - this.workerStart > 15000) { console.warn('terreinworker reageert niet; herstart'); this.health.restarts++; if (this.health.restarts > 2) { this.noWorker = true; this._res(); } else this.startWorker(); }
    if (this.workerDead && !this.noWorker) { this.health.restarts++; if (this.health.restarts > 2) { this.noWorker = true; this._res(); } else { this.startWorker(); for (const [id] of [...this.pending]) this.failPending(id, 'crash'); this.farPending = false; } }
    for (const [id, p] of [...this.pending]) if (now - p.t0 > (this.initialLoad ? 20000 : 10000)) { this.health.timeouts++; this.failPending(id, 'timeout'); }
    if (this.farPending && now - this.farT0 > 20000) { this.health.timeouts++; this.farPending = false; this.farFails = (this.farFails || 0) + 1; }
    if (this.retryList && this.retryList.length) {
      const due = this.retryList.filter(p => p.retryAt <= now); this.retryList = this.retryList.filter(p => p.retryAt > now);
      for (const p of due) { if (p.ch.dead) continue; const id = 'c' + p.ch.i + '_r' + p.tries + '_' + Math.random().toString(36).slice(2, 6); const np = { ...p, id, t0: performance.now(), msg: { ...p.msg, id } }; this.pending.set(id, np); if (!this.post(np.msg)) this.failPending(id, 'post'); }
    }
  }
  // 9.0: zijsporen per kant samenvoegen tot vlakke stroken (gat < 80 m), zodat het terrein eronder vlak ligt
  terrainStations() {
    return this.W.infra.stations.map(st => {
      const maxLat = Math.max(...st.tracks.map(t => Math.abs(t.lat))), plats = st.platforms.map(p => Math.max(Math.abs(p.lat0), Math.abs(p.lat1)));
      const half = Math.max(maxLat + 4.5, ...(plats.length ? plats.map(x => x + 3) : [0]), st.layout === 'hbf' ? 48 : 0) + (st.passenger ? 14 : 0);
      const y = this.W.route.yards.find(y => y.id === st.id || (st.id === 'maschen' && y.id === 'maschen'));
      const sideMax = (sg) => Math.max(0, ...st.tracks.filter(t => t.lat * sg > 0).map(t => Math.abs(t.lat) + 3.2), ...st.platforms.filter(p => (p.lat0 + p.lat1) * sg > 0).map(p => Math.max(Math.abs(p.lat0), Math.abs(p.lat1)) + 0.5));
      const hb = HALL100[String(st.id).split(':').pop()], sd = st.buildingSide || 1; // 10.0: vlak terrein onder het betreedbare stationsgebouw en het plein (alleen gebouwzijde)
      const hall = hb && !hb.pads ? { side: sd, lat1: sideMax(sd) + 6 + 8 + hb.dep + (hb.plaza ?? 34), len: hb.len + 60 } : null, halls = hb?.pads ? hb.pads.map(p => ({ ...p })) : hb?.cover ? [-1, 1].map(k => ({ side: k, lat1: sideMax(k) + hb.cover, len: hb.coverLen })) : null; /* RC2+ cover: vlak en verhard onder een overkapping aan beide zijden (Liège-Guillemins) */
      return { s: st.s, half, len: st.platLen + 2 * st.maxTrans, layout: st.layout, yard: null, hall, halls, bal: [sideMax(-1), sideMax(1)] }; // bal: werkelijke spoor-/perronbreedte per kant (grind)
    }).concat(this.W.route.yards.map(y => ({ s: y.s, half: 6.9, len: y.length, layout: 'yard', yard: { side: y.side, lat0: 20, lat1: 24 + y.tracks * 5 + 6, len: y.length } })).concat(sidingFootprints(this.W.route)));
  }
  onMsg(m) {
    if (m.type === 'ready') { this.workerReady = true; if (this.initT && this.initT.worker == null) this.initT.worker = Math.round(performance.now() - this.workerStart); this._res(); return; }
    if (m.type === 'error') { console.error('worker', m.msg); this.health.errors++; if (m.id === 'far') { this.farPending = false; this.farFails = (this.farFails || 0) + 1; } else this.failPending(m.id, 'error'); return; }
    if (m.type === 'chunk') { const pp = this.pending.get(m.id); const ch = pp && pp.ch; this.pending.delete(m.id); if (!ch || ch.dead) return; Object.assign(ch, { rows: m.rows, ncols: m.cols, pos: m.pos, col: m.col, bx: m.bx, bz: m.bz, covL: m.covL, covR: m.covR, cols: chunkCols(m.covL, m.covR) }); ch.stage = 0; this.queue.push(ch); return; }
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
    if (this.city && W.terrain.cityDip(wx, wz) > 0.2) return true; // 9.3: stadslaag plaatst zelf bomen en objecten
    if (al < W.terrain.corridorHalf(s, Math.sign(lat) || 1) + (grass ? 1.5 : 10)) return true;
    const R = W.route; if (al < 40 && (R.tunnelAt?.(s) || R.bridgeAt?.(s, 15))) return true; // geen bomen/huizen in tunnels of op bruggen
    if (R.tunnelAt?.(s - 40) && R.tunnelAt?.(s + 40) && al < 120) return true;
    for (const st of W.infra.stations) { const d = Math.abs(s - st.s); if (d < st.platLen / 2 + st.maxTrans + 60 && al < (st.layout === 'hbf' ? Math.max(110, (st.halfW || 0) + 60) : st.passenger ? 70 : 30) && (!grass || al < 45)) return true; }
    const rv = W.terrain.river(wx, wz); if (rv && rv.d < rv.rv.width / 2 + 18) return true;
    for (const o of W.overpasses) if (Math.abs(o.s - s) < 14) return true;
    for (const c of W.route.levelCrossings) if (Math.abs(c.s - s) < 14) return true;
    for (const y of W.route.yards) if (Math.abs(y.s - s) < y.length / 2 + 40 && Math.sign(lat) === y.side && al < 24 + y.tracks * 5 + 60) return true;
    return false;
  }
  coversTrack(P, c) {
    const R = this.W.route; let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of P) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    const span = Math.hypot(maxX - minX, maxZ - minZ); if (Math.abs(c.lat) > span) return false; const q = {};
    for (let d = -span; d <= span; d += 4) { const s = c.s + d; if (s < 0 || s > R.L) continue; R.pos(s, 0, 0, q); if (q.x < minX || q.x > maxX || q.z < minZ || q.z > maxZ) continue; if (pointInPoly(q.x, q.z, P)) return true; }
    return false;
  }
  osmBlocked(P, c, cls) { // echte gebouwen niet op het spoor/perron of in stationszones waar het station zelf gebouwd wordt
    const W = this.W, R = W.route; if (c.d > 650) return true;
    if (this.coversTrack(P, c)) return true;
    for (const st of W.infra.stations) { const lm = landmarkFor(st); if (!lm || Math.abs(c.s - st.s) >= st.platLen / 2 + lm.reach) continue;
      /* RC2+: bij stations met een doorgaande Hal 6.0 wordt aan de overkant van het gebouw alleen de spoorbundel + 30 m vrijgehouden
         (was aan beide kanten 95 m: Utrecht Centraal verloor zo Hoog Catharijne/Jaarbeurs-zijde, 'verdwenen gebouwen') */
      const h6 = hall6Of(st.id), opp = h6 && !h6.term && Math.sign(c.lat) === -(st.buildingSide || 1); const lim = opp ? (st.halfW || 0) + 30 : Math.max(lm.lat, (st.halfW || 0) + 30);
      if (Math.abs(c.lat) < lim) return true; } // eigen herbouwd megastation (6.0) // voetafdruk die het spoor zelf omsluit (bv. hal Paris-Nord): nooit als massief blok over de trein (v4-fout)
    if (cls === 'train_station') { for (const p of P) { const n = R.nearest(p[0], p[1], 8); if (n && Math.abs(n.lat) < W.terrain.corridorHalf(n.s, Math.sign(n.lat) || 1) + 2) return true; } return false; } // echt stationsgebouw (OSM-voetafdruk)
    for (const st of W.infra.stations) if (Math.abs(c.s - st.s) < st.platLen / 2 + 30 && Math.abs(c.lat) < (st.layout === 'hbf' ? Math.max(75, (st.halfW || 0) + 20) : st.passenger ? 40 : 22)) return true;
    for (const p of P) { const n = R.nearest(p[0], p[1], 8); if (n && Math.abs(n.lat) < W.terrain.corridorHalf(n.s, Math.sign(n.lat) || 1) + 4) return true; }
    if (Math.abs(c.lat) < 40 && (R.tunnelAt?.(c.s) || R.bridgeAt?.(c.s, 15))) return true;
    return false;
  }
  // ---- opbouwstappen (tijdgebudgetteerd) ----
  buildStep(ch) { // 10.2 laadtijddiagnose: rekentijd per opbouwstap (stats.stageMs)
    const t0 = performance.now(), st = ch.stage, done = this._buildStep(ch); const sm = this.stats.stageMs || (this.stats.stageMs = [0, 0, 0, 0, 0, 0]); if (st >= 0 && st < 6) sm[st] += performance.now() - t0; return done;
  }
  _buildStep(ch) {
    const g = gfx(), W = this.W;
    switch (ch.stage) {
      case 0: {
        ch.group = new THREE.Group(); ch.group.name = 'chunk' + ch.i; this.scene.add(ch.group); anchor(ch.group, ch.bx, ch.bz);
        this.makeSampler(ch);
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(ch.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(ch.col, 3));
        const uv = new Float32Array(ch.rows * ch.ncols * 2); for (let i = 0; i < ch.rows * ch.ncols; i++) { uv[i * 2] = (ch.pos[i * 3] + ch.bx) / 6; uv[i * 2 + 1] = (ch.pos[i * 3 + 2] + ch.bz) / 6; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        const idx = []; const nc = ch.ncols; for (let r = 0; r < ch.rows - 1; r++) for (let c = 0; c < nc - 1; c++) { const a = r * nc + c, b = a + nc; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        geo.setIndex(idx); geo.computeVertexNormals(); const n = geo.attributes.normal; if (n.getY(0) < 0) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } geo.computeVertexNormals(); }
        let tm = this.terrainMat; if (W.lc && ch.lod === 0) { const lt = landTexture(W, ch, this.season); if (lt) { tm = landMaterial(this.terrainMat, lt); ch.dyn0 = lt; } }
        const m = new THREE.Mesh(geo, tm); m.receiveShadow = true; ch.group.add(m); ch.terrain = m; break;
      }
      case 1: ch.dyn = { signals: [], crossings: [], turbines: [], yardTracks: [], disposables: [], points: [] }; buildTrackChunk(W, ch, ch.group, ch.dyn); break;
      case 2: buildScenery(W, ch, ch.group, ch.dyn); break;
      case 3: buildVegetation(W, ch, ch.group, { renderer: this.r.renderer, season: this.season, snow: this.snow, density: g.trees, grass: ch.lod === 0 ? g.grass : 0, blocked: (x, z, s, l, gr) => this.blocked(x, z, s, l, gr) }); if (ch.lod === 0 && g.grass > 0 && !(this.snow > 0.3)) buildCrops(W, ch, ch.group, { season: this.season, density: g.grass, blocked: (x, z, s, l, gr) => this.blocked(x, z, s, l, gr) }); /* 9.7: gewassen */ scatterChunkAssets(W, ch, (x, z, s, l, gr) => this.blocked(x, z, s, l, gr), this.assetDensity ?? 1); break;
      case 4: if (W.feat) { ch.osm = buildOsmChunk(W, ch, ch.group, ch.dyn, { sampleAt: (s, lat) => { const c = this.chunks.get(Math.floor(s / CH)); return c && c.sample && c.pos ? c.sample(s, lat) : null; }, /* 9.6: hoogte uit het buur-chunkmesh */ density: Math.min(1, g.buildings * 1.6 + 0.2), lamps: g.buildings >= 0.7, traffic: settings.roadTraffic === false ? 0 : Math.min(1, g.buildings * 1.4), /* 9.0 wegverkeer */ /* 9.0: straatverlichting vanaf medium */ blocked: (P, c, cls) => this.osmBlocked(P, c, cls), skip: this.city ? (x, z) => this.city.covers(x, z) : null }); if (!ch.osm.buildings && !ch.osm.skipped && !W.lc.has(ch.group ? ch.bx : 0, ch.bz)) buildBuildings(W, ch, ch.group, { density: g.buildings, snow: this.snow, blocked: (x, z, s, l) => this.blocked(x, z, s, l) }); }
        else buildBuildings(W, ch, ch.group, { density: g.buildings, snow: this.snow, blocked: (x, z, s, l) => this.blocked(x, z, s, l) }); break;
      case 5: ch.ready = true; this.stats.built++; if (this.onChunkReady) this.onChunkReady(ch); ch.pos = ch.pos; return true;
    }
    ch.stage++; return false;
  }
  requestChunk(i) {
    const R = this.W.route, s0 = i * CH, s1 = Math.min(R.L, s0 + CH); if (s1 - s0 < 20) return;
    const ch = { i, s0, s1, stage: -1, lod: 0 }; this.chunks.set(i, ch); const id = 'c' + i + '_' + Math.random().toString(36).slice(2, 7);
    const msg = { type: 'chunk', id, s0, s1, step: STEP, W: gfx().lateral, season: this.season, snow: this.snow };
    this.pending.set(id, { ch, id, msg, t0: performance.now(), tries: 0 });
    if (!this.post(msg)) this.failPending(id, 'post');
  }
  disposeChunk(ch) {
    ch.dead = true; if (ch.anim) for (const i of ch.anim) this.W.assets?.release(i); if (ch.group) { unanchor(ch.group); this.scene.remove(ch.group); ch.group.traverse(o => { if (o.isInstancedMesh && o.userData.asset) { o.dispose(); return; } if (o.isMesh || o.isInstancedMesh || o.isLine) { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && o.material.userData && o.material.userData.chunkOwned) { o.material.userData.lt?.tex.dispose(); o.material.dispose(); } } }); releaseRender(ch.group); }
    if (ch.dyn) for (const d of ch.dyn.disposables) d.dispose?.();
    this.chunks.delete(ch.i); this.stats.disposed++; if (this.onChunkDispose) this.onChunkDispose(ch);
  }
  setFar(m) {
    const N = m.n + 1, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
    const uv = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { uv[i * 2] = (m.pos[i * 3] + m.cx) / 6; uv[i * 2 + 1] = (m.pos[i * 3 + 2] + m.cz) / 6; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const idx = []; for (let j = 0; j < m.n; j++) for (let i = 0; i < m.n; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); } geo.setIndex(idx); geo.computeVertexNormals();
    if (this.far) { unanchor(this.far); this.scene.remove(this.far); this.far.geometry.dispose(); releaseRender(this.far); }
    this.far = new THREE.Mesh(geo, this.farMat); this.far.receiveShadow = false; this.scene.add(this.far); anchor(this.far, m.cx, m.cz); this.farCenter = [m.cx, m.cz];
  }
  // ---- per frame ----
  update(dt, camWorld, camDir, t) {
    this.watchdog();
    if (maybeShift(camWorld.x, camWorld.z, 2000)) this.r.camera.position.set(camWorld.x - ORIGIN.x, this.r.camera.position.y, camWorld.z - ORIGIN.z);
    const g = gfx(), R = this.W.route;
    const near = R.nearest(camWorld.x, camWorld.z, 20); if (near) this.camS = near.s; this.camLat = near ? near.dist : Infinity; this.camY = camWorld.y; /* RC2+: voor de tunnelverduistering (alleen in de tunnelbuis) */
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
      this.farPending = true; const size = Math.max(14000, g.view * 2.6); const fm = { type: 'far', id: 'far', cx: Math.round(camWorld.x / 100) * 100, cz: Math.round(camWorld.z / 100) * 100, size, n: g.view > 6000 ? 160 : 112, season: this.season, snow: this.snow, cover: g.lateral * 0.5 }; this.farT0 = performance.now(); if ((this.farFails || 0) >= 3 || !this.post(fm)) this.computeLocal(fm);
    }
    // 9.3 stadslaag
    if (this.city) this.city.update(dt, camWorld, t);
    // dynamische elementen
    WIND.time.value = t;
    for (const ch of this.chunks.values()) { if (!ch.ready || !ch.dyn) continue; const near2 = Math.abs((ch.s0 + ch.s1) / 2 - this.camS) < 3500;
      if (ch.treeLod) treeLodSwitch(ch.treeLod, Math.abs((ch.s0 + ch.s1) / 2 - this.camS) - CH / 2, g.treeLodDist ?? 700); // 10.0
      if (near2) for (const e of ch.dyn.signals) updateSignalVisual(e, t);
      for (const tb of ch.dyn.turbines) tb.rot.rotation.x += tb.sp * dt;
      if (ch.dyn.ships) for (const sh of ch.dyn.ships) updateShip(sh, dt);
      if (ch.dyn.road) { const dc = Math.abs((ch.s0 + ch.s1) / 2 - this.camS); roadTrafficVisible(ch.dyn.road, dc - CH / 2); if (dc < 2500) updateRoadTraffic(ch.dyn.road, dt); } }
  }
  // 9.0 omlopende wissels: stationswissel ligt afbuigend als een trein op/naar dat stationsspoor is toegewezen of de beveiliging er een rijweg naar heeft ingesteld
  updatePoints(trains, ilk, dt) { for (const ch of this.chunks.values()) if (ch.ready && ch.dyn?.points?.length && Math.abs((ch.s0 + ch.s1) / 2 - this.camS) < 3000) for (const P of ch.dyn.points) updatePoints(P, trains, ilk, dt); }
  updateCrossings(trains, dt, t) { for (const ch of this.chunks.values()) if (ch.ready && ch.dyn) for (const c of ch.dyn.crossings) updateCrossing(c, trains, dt, this.W.route, t); }
  readyAround(s, range = 1500) { for (let i = Math.max(0, Math.floor((s - range) / CH)); i <= Math.floor((s + range) / CH); i++) { if (i * CH >= this.W.route.L) break; const c = this.chunks.get(i); if (!c || !c.ready) return false; } return true; }
  loadedRange() { const r = [...this.chunks.values()].filter(c => c.ready); return { n: r.length, total: this.chunks.size, queue: this.queue.length + this.pending.size }; }
  rebuildAll() { for (const ch of [...this.chunks.values()]) this.disposeChunk(ch); this.farCenter = null; }
  setSeason(season, snow) { if (season === this.season && Math.abs(snow - this.snow) < 0.15) return false; this.season = season; this.snow = snow; this.rebuildAll(); return true; }
  groundAt(wx, wz) { // hoogte uit geladen chunks (of terraincore)
    return this.W.terrain.height(wx, wz);
  }
}
function pointInPoly(x, z, P) { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }
export function sidingFootprints(R) {
  const out = [];
  for (const side of [1, -1]) { let c = null;
    for (const sd of (R.sidings || []).filter(x => x.side === side)) { const m = Math.max(...sd.Lt.map(Math.abs));
      if (c && sd.s0 < c.b + 80) { c.b = Math.max(c.b, sd.s1); c.m = Math.max(c.m, m); } else { if (c) out.push(c); c = { a: sd.s0, b: sd.s1, m, side }; } }
    if (c) out.push(c); }
  return out.map(c => ({ s: (c.a + c.b) / 2, half: 6.9, len: c.b - c.a, layout: 'siding', sid: { side: c.side, lat1: c.m + 3.5, len: c.b - c.a } }));
}

// 9.3 Reality World Engine 3.0 – stadslaag: streamt de showcasestad in cellen van 160 m rond de camera.
//   LOD0 (dichtbij): gedetailleerde gebouwen (gevels met echte ramen/interieurs, puien, balkons, daken), straten met
//                    voetpaden/boordstenen/markeringen/zebra's, tramsporen, straatmeubilair, bomen
//   LOD1 (verder):   gebouwmassa's met geschilderde gevels (nachtverlichting), rijbanen, vlakken, zee
// Opbouw per frame binnen een tijdsbudget; cellen buiten bereik worden vrijgegeven (gedeelde geometrie blijft).
import { _t } from '../core/i18n.js';
import * as THREE from 'three';
import { CELL, loadCity, pointInPoly, distToSeg, CAR_ROADS, dropCity, deferredCities } from './cityData.js';
import { memProfile } from '../core/memory.js';
import { freeAfterUpload, compactNormals } from '../rendering/gpuOnly.js';
import { buildShadowProxies } from '../rendering/shadowProxy.js';
import { Acc, buildDetailed, buildSimple, profile, CITY_STYLE, setLod1Night, l1Remap, setSubVisible } from './architecture.js';
import { buildStreets, buildGround, buildSea, nearestRoadIn, SEA_T } from './streets.js';
import { buildFurniture, cityTrees, setSignals } from './furniture.js';
import { cityAssets, setCityNight } from './cityAssets.js';
import { treeLibrary, buildTreeInstances } from '../world/trees.js';
import { anchor, unanchor } from '../world/origin.js';
import { gfx } from '../core/settings.js';
import { releaseRender } from '../rendering/release.js';

export class CityLayer {
  constructor(world, ids) { this.world = world; this.W = world.W; this.ids = ids; this.cities = []; this.cells = new Map(); this.queue = []; this.stats = { built: 0, disposed: 0, ms: 0, cells0: 0, cells1: 0, buildings: 0 }; this.enabled = true; }
  async load(base, start = null) {
    this.base = base; this.ver = 0; this.sleeping = new Map(); this._chk = 0; this.stats.slept = 0; this.stats.woken = 0; this.stats.deferred = 0;
    // 10.2 Instant Loading: steden ver van het startpunt slapen meteen (zelfde toestand als RC2 Memory Engine 2.0 ze later zou geven),
    // met vooraf berekende grenzen (tools/world/cityRects.mjs, exact dezelfde berekening). Zo hoeft de start hun stadsdata (10–28 MB
    // JSON per stad) niet te laden en te verwerken: Oostende–Brussel laadde bij de start vier steden (gemeten 2,6 s), nu alleen Oostende.
    // Ontbreekt of klopt het bestand niet (andere projectiereferentie), dan laadt alles zoals vroeger.
    let pre = null; if (start && Number.isFinite(start.x) && this.ids.length > 1) { try { const j = await (await fetch(new URL('data/world/city/rects.json', base))).json(); const e = j?.routes?.[this.W.route.id], d = this.W.route.data; if (e && e.ref && e.ref[0] === d.refLat && e.ref[1] === d.refLon) pre = e; } catch (e) { pre = null; } }
    const later = new Set(deferredCities(this.ids, pre, start, Math.max(memProfile().cityWake || 0, 3500)));
    this.loadT = {}; for (const id of this.ids) {
      if (later.has(id)) { const q = pre[id]; this.sleeping.set(id, { b: q.b.slice(), rect: q.r.slice(), loading: false, pre: true }); this.stats.deferred++; continue; } try { const c = await loadCity(id, this.W.route, base); const t = performance.now(); this.prepare(c); this.cities.push(c); this.loadT[id] = { ...c.loadT, prepare: Math.round(performance.now() - t) }; } catch (e) { console.warn('stad niet geladen', id, e.message || e); } }
    const tT = performance.now(); this.trams = []; for (const c of this.cities) await this.attachTram(c); this.loadT.trams = Math.round(performance.now() - tT); // 10.2 laadtijddiagnose
    return this.cities.length + this.sleeping.size;
  }
  allRects() { return [...this.cities.map(c => c.groundRect()), ...[...this.sleeping.values()].map(z => z.rect)]; } // bodemrechthoeken van alle steden (ook slapende)
  // 9.3 Kusttram (echte sporen en haltes; frequentie benaderd, zie kusttram.js) en 9.7 Public Transport 3.0: tram-/metronetten van
  // Gent, Antwerpen, Brussel en Luik (echte OSM-lijnen; frequentie benaderd). Trams van andere steden worden niet als lijnen verzonnen.
  async attachTram(c) {
    const base = this.base;
    if (c.id === 'oostende' && c.roads.some(r => r.t === 'rail' && r.cls === 'tram')) { try { const { Kusttram } = await import('./kusttram.js'); const k = new Kusttram(c, this.world.scene, this.world.season); if (k.lines.length) { c.tram = k; this.trams.push(k); } else k.dispose(); } catch (e) { console.warn('Kusttram niet geladen', e.message || e); } }
    if (c.tram) return; { try { const net = await loadTransit(c, base); if (!net) return; const { Kusttram } = await import('./kusttram.js'); const k = new Kusttram(c, this.world.scene, this.world.season, net); if (k.lines.length) { c.tram = k; this.trams.push(k); } else k.dispose(); } catch (e) { console.warn('stadsnet niet geladen', c.id, e.message || e); } }
  }
  // RC2 Memory Engine 2.0: steden ver van de camera "slapen" (cellen, zee, tram en stadsdata vrijgegeven) en worden opnieuw
  // geladen bij nadering. De bodemrechthoek (terrein) en de dekking tegen dubbele OSM-gebouwen blijven gelden tijdens de slaap.
  manage(cam) {
    const M = memProfile(); if (!M.citySleep) { for (const id of [...this.sleeping.keys()]) this.wake(id); return; }
    const d = (b) => Math.hypot(Math.max(b[0] - cam.x, 0, cam.x - b[2]), Math.max(b[1] - cam.z, 0, cam.z - b[3]));
    for (const c of [...this.cities]) if (d(c.groundRect()) > M.citySleep) this.sleep(c);
    for (const [id, z] of this.sleeping) if (!z.loading && d(z.rect) < M.cityWake) this.wake(id);
  }
  sleep(c) {
    const i = this.cities.indexOf(c); if (i < 0) return;
    for (const [key, u] of this.cells) if (u.city === c) this.dispose(key); this.queue = this.queue.filter(k => this.cells.has(k));
    if (c.tram) { const j = this.trams.indexOf(c.tram); if (j >= 0) this.trams.splice(j, 1); try { c.tram.dispose(); } catch (e) { } c.tram = null; }
    if (c.seaGroup) { this.release({ group: c.seaGroup }); c.seaGroup = null; }
    this.cities.splice(i, 1); this.sleeping.set(c.id, { b: c.bounds.slice(), rect: c.groundRect(), loading: false }); dropCity(c.id, this.W.route.id); this.ver++; this.stats.slept++;
  }
  async wake(id) {
    const z = this.sleeping.get(id); if (!z || z.loading || this._waking) return; z.loading = true; this._waking = true; // 10.2: één stad tegelijk (geen opeenstapeling van lange taken)
    try { const c = await loadCity(id, this.W.route, this.base); if (this.dead || !this.sleeping.has(id)) return; await new Promise(f => setTimeout(f, 0)); if (this.dead || !this.sleeping.has(id)) return;
      if (z.pre) { const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.01); if (!same(c.bounds, z.b) || !same(c.groundRect(), z.rect)) { this.stats.rectMismatch = (this.stats.rectMismatch || 0) + 1; console.warn('stadsgrenzen wijken af van rects.json', id); } }
      this.prepare(c); await this.attachTram(c); this.cities.push(c); this.sleeping.delete(id); this.ver++; this.stats.woken++; }
    catch (e) { console.warn('stad niet opnieuw geladen', id, e.message || e); z.loading = false; }
    finally { this._waking = false; }
  }
  // per stad: kustlijn-raster, bbox per gebouw, centrum, zeeniveau, geblokkeerde gebouwen (spoor/station)
  prepare(city) {
    const R = this.W.route, T = this.W.terrain, S = CITY_STYLE[city.id] || CITY_STYLE.oostende; city.center = R.project(S.center[0], S.center[1]);
    city.coast = new Map(); let seaH = [];
    for (const p of city.polys) if (p.kind === 'sea') { const P = p.P; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const k = Math.floor((a[0] + b[0]) / 2 / CELL) + ',' + Math.floor((a[1] + b[1]) / 2 / CELL); (city.coast.get(k) || city.coast.set(k, []).get(k)).push([a[0], a[1], b[0], b[1]]); }
      for (let k = 0; k < 9; k++) { const x = p.bb[0] + (p.bb[2] - p.bb[0]) * (k % 3 + 0.5) / 3, z = p.bb[1] + (p.bb[3] - p.bb[1]) * (Math.floor(k / 3) + 0.5) / 3; if (pointInPoly(x, z, P)) seaH.push(T.height(x, z)); } }
    seaH.sort((a, b) => a - b); city.seaY = seaH.length ? Math.min(0.5, seaH[Math.floor(seaH.length / 2)]) - 0.2 : -1;
    for (const b of city.buildings) { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of b.P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } b.bb = [x0, z0, x1, z1]; }
    city.ctx = this.makeCtx(city);
    // zee als één mesh (eenmalig, ±40 m-driehoeken met golven); zandstrand en dokken per cel
    const sb = city.groundRect(), acc = new Acc(sb[0], sb[1]), g = new THREE.Group(); g.name = 'city:' + city.id + ':zee'; buildSea(acc, city, city.ctx.H); acc.build(g); for (const m of g.children) { m.castShadow = false; m.frustumCulled = true; }
    this.world.scene.add(g); anchor(g, sb[0], sb[1]); city.seaGroup = g;
  }
  makeCtx(city) {
    const W = this.W, R = W.route, T = W.terrain, world = this.world; const hCache = new Map();
    // 9.3: hoogte op een 1 m-raster gecachet, daartussen bilineair (vroeger: per afgeronde meter → traptreden op hellingen)
    const hMax = memProfile().hCache; /* RC2: grootte volgt het geheugenprofiel (was vast 600 000 per stad) */ const Hg = (i, j) => { const k = i * 1048576 + j; let h = hCache.get(k); if (h === undefined) { h = T.height(i, j); if (hCache.size > hMax) hCache.clear(); hCache.set(k, h); } return h; };
    const H = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; return (Hg(i, j) * (1 - u) + Hg(i + 1, j) * u) * (1 - v) + (Hg(i, j + 1) * (1 - u) + Hg(i + 1, j + 1) * u) * v; };
    // snelle uitsluiting per 160 m-cel: ver van het spoor (> 220 m) hoeft niets per punt berekend te worden
    const railC = new Map(); const nearRail = (x, z, r = 0) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let d = railC.get(k); if (d === undefined) { const n = R.nearest((Math.floor(x / CELL) + 0.5) * CELL, (Math.floor(z / CELL) + 0.5) * CELL, 6); d = n ? n.dist : 1e9; railC.set(k, d); } return d < 220 + r + 600; };
    const corr = (x, z, pad) => { if (!nearRail(x, z)) return false; const n = R.nearest(x, z, 2); if (!n) return false; return Math.abs(n.lat) < T.corridorHalf(n.s, Math.sign(n.lat) || 1) + pad; };
    const near = (x, z, r = 1) => city.cellsAround(x, z, r);
    const ctx = {
      H, seaY: city.seaY, coastal: city.polys.some(p => p.kind === 'sea'), nearRail,
      inCorridor: corr,
      inBuilding: (x, z) => { for (const c of near(x, z)) for (const b of c.b) { if (b.blocked || x < b.bb[0] || x > b.bb[2] || z < b.bb[1] || z > b.bb[3]) continue; if (pointInPoly(x, z, b.P)) return true; } return false; },
      oldTown: (x, z) => Math.hypot(x - city.center[0], z - city.center[1]) < 900,
      nearestRoad: (x, z, d) => nearestRoadIn(city, x, z, d),
      centerDist: (b) => Math.hypot(b.cx - city.center[0], b.cz - city.center[1]),
      seaDist: (b) => { if (b._sd !== undefined) return b._sd; let d = 9999; const gx = Math.floor(b.cx / CELL), gz = Math.floor(b.cz / CELL); for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const L = city.coast.get((gx + i) + ',' + (gz + j)); if (L) for (const s of L) d = Math.min(d, distToSeg(b.cx, b.cz, s[0], s[1], s[2], s[3]).d); } return b._sd = d; },
      baseY: (b) => { if (b._y !== undefined) return b._y; let m = Infinity; for (const [x, z] of b.P) m = Math.min(m, H(x, z)); return b._y = Math.max(m, city.seaY + 0.5) + 0.25; },
      rect: (b) => { const o = ctx.obb(b); return !!o && b.P.length <= 10 && b.area / (4 * o.hu * o.hv) > 0.82; },
      obb: (b) => {
        if (b._obb !== undefined) return b._obb; let best = null;
        for (let i = 0; i < b.P.length; i++) { const a = b.P[i], c = b.P[(i + 1) % b.P.length]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1) continue; const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
          for (const [x, z] of b.P) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const ar = (u1 - u0) * (v1 - v0); if (!best || ar < best.ar) best = { ar, ux, uz, u0, u1, v0, v1 }; }
        if (!best) return null; let { ux, uz, u0, u1, v0, v1 } = best; const um = (u0 + u1) / 2, vm = (v0 + v1) / 2; let o = { cx: ux * um - uz * vm, cz: uz * um + ux * vm, ux, uz, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2 };
        // nok: evenwijdig aan de straatgevel als die er is (rijhuizen), anders langs de lange as
        const fac = b.fac || []; const st = fac.find(f => f.street) || fac.find(f => f.sea); let along = o.hu >= o.hv;
        if (st) along = Math.abs(st.tx * o.ux + st.tz * o.uz) > 0.7; if (!along) o = { cx: o.cx, cz: o.cz, ux: -o.uz, uz: o.ux, hu: o.hv, hv: o.hu };
        if (st) { const vx = -o.uz, vz = o.ux; o.streetSide = Math.sign(st.nx * vx + st.nz * vz) || 1; }
        if (b.fac) b._obb = o; return o; },
      sharedEdge: (b, F) => { for (const c of near(F.mx, F.mz)) for (const o of c.b) { if (o === b || F.mx < o.bb[0] - 1 || F.mx > o.bb[2] + 1 || F.mz < o.bb[1] - 1 || F.mz > o.bb[3] + 1) continue;
          for (let i = 0; i < o.P.length; i++) { const a = o.P[i], e = o.P[(i + 1) % o.P.length]; const L = Math.hypot(e[0] - a[0], e[1] - a[1]); if (L < 0.5) continue; if (Math.abs(((e[0] - a[0]) * F.tx + (e[1] - a[1]) * F.tz) / L) < 0.94) continue; if (distToSeg(F.mx, F.mz, a[0], a[1], e[0], e[1]).d < 0.8) return true; } } return false; },
      streetFacing: (F) => { for (const c of near(F.mx, F.mz)) for (const r of c.r) { if (r.t !== 'road' || !(CAR_ROADS.has(r.cls) || r.cls === 'pedestrian' || r.cls === 'living_street')) continue;
          for (let i = 0; i + 1 < r.P.length; i++) { const q = distToSeg(F.mx, F.mz, r.P[i][0], r.P[i][1], r.P[i + 1][0], r.P[i + 1][1]); if (q.d > r.w / 2 + 9 || q.d < 1) continue; if ((q.x - F.mx) * F.nx + (q.z - F.mz) * F.nz > 0.7 * q.d) return true; } } return false; },
      seaFacing: (F) => { const gx = Math.floor(F.mx / CELL), gz = Math.floor(F.mz / CELL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const L = city.coast.get((gx + i) + ',' + (gz + j)); if (L) for (const s of L) { const q = distToSeg(F.mx, F.mz, s[0], s[1], s[2], s[3]); if (q.d < 160 && (q.x - F.mx) * F.nx + (q.z - F.mz) * F.nz > 0.6 * q.d) return true; } } return false; },
    };
    // gebouwen op het spoor, perrons of in de zone van het eigen station (Stations 4.0 / landmark) niet bouwen
    for (const b of city.buildings) { const n = R.nearest(b.cx, b.cz, 4); if (!n || n.dist > 700) continue; if (world.osmBlocked(b.P, { s: n.s, lat: n.lat, d: 0 }, b.cls === 'train_station' ? 'train_station' : b.cls)) b.blocked = true; }
    return ctx;
  }
  covers(x, z) { for (const c of this.cities) if (c.contains(x, z, -40)) return true; if (this.sleeping) for (const z0 of this.sleeping.values()) { const b = z0.b; if (x >= b[0] + 40 && x <= b[2] - 40 && z >= b[1] + 40 && z <= b[3] - 40) return true; } return false; }
  radii() { const g = gfx(), q = Math.max(0.3, Math.min(1.2, g.buildings ?? 0.7)); return [150 + 190 * q, 500 + 900 * q]; }
  // eenheden: LOD0 = cel van 160 m, LOD1 = blok van 2×2 cellen (320 m) met per deelcel verbergbare draw-bereiken
  update(dt, cam, t) {
    if (this.sleeping && (this._chk -= dt) <= 0) { this._chk = 1.5; this.manage(cam); }
    if (!this.cities.length) return; SEA_T.value = t; setSignals(t);
    const [r0, r1] = this.radii(); const want = new Map();
    for (const city of this.cities) { if (!city.contains(cam.x, cam.z, r1)) continue; const gx0 = Math.floor((cam.x - r1) / CELL), gx1 = Math.floor((cam.x + r1) / CELL), gz0 = Math.floor((cam.z - r1) / CELL), gz1 = Math.floor((cam.z + r1) / CELL);
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) { const c = city.grid.get(gx + ',' + gz); if (!c) continue; const d = Math.hypot((gx + 0.5) * CELL - cam.x, (gz + 0.5) * CELL - cam.z); if (d > r1) continue;
        const k0 = '0:' + city.id + ':' + c.k, cur = this.cells.get(k0); if (d < r0 || (cur && d < r0 + 60)) want.set(k0, { city, lod: 0, cells: [c], d });
        const sgx = Math.floor(gx / 2), sgz = Math.floor(gz / 2), k1 = '1:' + city.id + ':' + sgx + ',' + sgz; if (!want.has(k1)) { const cells = []; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const cc = city.grid.get((sgx * 2 + i) + ',' + (sgz * 2 + j)); if (cc) cells.push(cc); } want.set(k1, { city, lod: 1, cells, d: Math.hypot((sgx + 0.5) * 2 * CELL - cam.x, (sgz + 0.5) * 2 * CELL - cam.z), sgx, sgz }); } } }
    for (const [key, u] of this.cells) { if (!want.has(key)) { if (u.far++ > 20) { this.dispose(key); this.dirty = true; } continue; } u.far = 0; want.delete(key); }
    for (const [key, w] of want) { this.cells.set(key, { ...w, key, far: 0, built: false }); this.queue.push(key); }
    const t0 = performance.now(), budget = this.world.initialLoad ? 80 : 6; this.queue = this.queue.filter(k => { const u = this.cells.get(k); return u && !u.built; });
    this.queue.sort((a, b) => { const A = this.cells.get(a), B = this.cells.get(b); if (!!A.gen !== !!B.gen) return A.gen ? -1 : 1; return (A.lod - B.lod) * 150 + dist(A, cam) - dist(B, cam); });
    while (this.queue.length && performance.now() - t0 < budget) { const key = this.queue[0]; const u = this.cells.get(key); if (!u || u.built) { this.queue.shift(); continue; }
      u.gen ||= this.buildGen(u); let done = false; try { while (performance.now() - t0 < budget) { const ts = performance.now(); const r = u.gen.next(); const dt1 = performance.now() - ts; if (dt1 > (this.stats.maxStep || 0)) { this.stats.maxStep = dt1; this.stats.maxStepAt = u.key; } if (r.done) { done = true; break; } } } catch (e) { console.error('stadscel', key, e); u.err = String(e); done = true; }
      if (done) { this.queue.shift(); u.gen = null; u.built = true; this.dirty = true; } }
    if (this.dirty) { this.dirty = false; this.applyHidden(); }
    this.stats.ms = performance.now() - t0;
  }
  // deelcellen van LOD1-blokken verbergen waar een LOD0-cel gebouwd is
  applyHidden() {
    for (const u of this.cells.values()) { if (u.lod !== 1 || !u.group) continue; const hid = new Set(); for (const c of u.cells) { const l0 = this.cells.get('0:' + u.city.id + ':' + c.k); if (l0 && l0.built && l0.group) hid.add(subOf(c)); }
      const sig = [...hid].sort().join(); if (sig === u.hidSig) continue; u.hidSig = sig; u.group.traverse(o => { if (o.isMesh && !o.isInstancedMesh) setSubVisible(o, hid); else if (o.isInstancedMesh && o.userData.sub) hideInstances(o, hid); }); }
  }
  // opbouw als generator: na elk gebouw kan de frame-lus stoppen (tijdsbudget), zodat een cel nooit een hapering geeft
  *buildGen(u) {
    const t0 = performance.now(), { city, lod } = u, ctx = city.ctx; const c0 = u.cells[0]; const bx = lod ? u.sgx * 2 * CELL : c0.gx * CELL, bz = lod ? u.sgz * 2 * CELL : c0.gz * CELL;
    const acc = new Acc(bx, bz, lod ? l1Remap() : null), group = new THREE.Group(); group.name = 'city:' + u.key; let nb = 0, nr = 0, nf = 0; const trees = [];
    for (const c of u.cells) { acc.sub(subOf(c));
      for (const b of c.b) { if (b.blocked) continue; try { if (lod === 0 ? buildDetailed(acc, b, city, ctx) : buildSimple(acc, b, city, ctx)) nb++; } catch (e) { b.blocked = true; console.warn('gebouw', b.id, e.message); } yield; }
      const T = this.stats.stage ||= {}; const tm = (k, t) => { const d = performance.now() - t; if (d > (T[k] || 0)) T[k] = Math.round(d); };
      let ts = performance.now(); buildGround(acc, city, c, ctx, lod, this.W.lc, this.W.terrain); tm('ground' + lod, ts); yield; ts = performance.now(); nr += buildStreets(acc, city, c, ctx, lod).roads; tm('streets' + lod, ts); yield; ts = performance.now(); nf += buildFurniture(acc, city, c, ctx, lod); tm('furn' + lod, ts); yield;
      if (gfx().trees > 0.1) for (const t of cityTrees(c, ctx)) trees.push({ ...t, x: t.x - bx, z: t.z - bz, sub: subOf(c) }); }
    { const ts = performance.now(); acc.build(group); buildShadowProxies(group); /* 10.1: één schaduw-draw-call per zijde i.p.v. één per materiaal */ for (const o of group.children) if (o.isMesh && !o.isInstancedMesh && o.geometry?.userData.owned) freeAfterUpload(compactNormals(o.geometry)); /* 10.1: stadsgeometrie wordt nooit geraycast → CPU-kopie weg na upload */ const d = performance.now() - ts, T = this.stats.stage ||= {}; if (d > (T['acc' + lod] || 0)) T['acc' + lod] = Math.round(d); } yield; const disp = [];
    if (trees.length) { const ims = buildTreeInstances(treeLibrary(this.world.r.renderer, this.world.season), trees, lod ? 2 : 0, group, disp); if (lod) for (const im of ims) { const sub = new Uint8Array(im.count), M0 = im.instanceMatrix.array.slice(); const e = new THREE.Matrix4(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, e); sub[i] = subAt(e.elements[12], e.elements[14]); } im.userData.sub = sub; im.userData.M0 = M0; } }
    if (u.dead) { u.group = group; this.release(u); return; }
    this.world.scene.add(group); anchor(group, bx, bz);
    u.group = group; u.disp = disp; u.n = { buildings: nb, roads: nr, furniture: nf, trees: trees.length }; this.stats.built++; u.ms = performance.now() - t0;
  }
  release(u) { const g = u.group; if (!g) return; unanchor(g); this.world.scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.geometry?.userData.owned) o.geometry.dispose(); }); releaseRender(g); for (const d of u.disp || []) d.dispose?.(); u.group = null; }
  dispose(key) { const u = this.cells.get(key); if (!u) return; u.dead = true; if (u.gen) { try { u.gen.return(); } catch (e) { } u.gen = null; } this.release(u); this.cells.delete(key); this.stats.disposed++; }
  disposeAll() { this.dead = true; for (const k of [...this.cells.keys()]) this.dispose(k); }
  info() { let n0 = 0, n1 = 0, b = 0, ms0 = 0, ms1 = 0; for (const c of this.cells.values()) { if (!c.built) continue; if (c.lod === 0) { n0++; ms0 = Math.max(ms0, c.ms || 0); } else { n1++; ms1 = Math.max(ms1, c.ms || 0); } b += c.lod === 0 ? c.n?.buildings || 0 : 0; } return { cities: this.cities.map(c => c.id), cells0: n0, cells1: n1, buildings0: b, buildings: b, queue: this.queue.length, built: this.stats.built, ms: +this.stats.ms.toFixed(1), maxMs0: Math.round(ms0), maxMs1: Math.round(ms1), maxStep: Math.round(this.stats.maxStep || 0), maxStepAt: this.stats.maxStepAt, stage: this.stats.stage }; }
  // gebouwprofiel op een punt (voor interactie in F2: deur, winkel, hotel)
  buildingAt(x, z) { for (const city of this.cities) { if (!city.contains(x, z)) continue; for (const c of city.cellsAround(x, z, 1)) for (const b of c.b) { if (b.blocked || x < b.bb[0] || x > b.bb[2] || z < b.bb[1] || z > b.bb[3]) continue; if (pointInPoly(x, z, b.P)) return { city, b, prof: profile(b, city, city.ctx) }; } } return null; }
}
const dist = (u, cam) => { if (!u) return 1e9; if (u.lod) return Math.hypot((u.sgx + 0.5) * 2 * CELL - cam.x, (u.sgz + 0.5) * 2 * CELL - cam.z); const c = u.cells[0]; return Math.hypot((c.gx + 0.5) * CELL - cam.x, (c.gz + 0.5) * CELL - cam.z); };
const subOf = (c) => (c.gx & 1) + 2 * (c.gz & 1); // positie binnen het 2×2-blok (gx, gz kunnen negatief zijn: & 1 werkt ook dan)
const subAt = (lx, lz) => (lx >= CELL ? 1 : 0) + (lz >= CELL ? 2 : 0);
function hideInstances(im, hid) { const a = im.instanceMatrix.array, M0 = im.userData.M0, sub = im.userData.sub; for (let i = 0; i < sub.length; i++) { const o = i * 16; if (hid.has(sub[i])) { for (let k = 0; k < 16; k++) a[o + k] = 0; } else for (let k = 0; k < 16; k++) a[o + k] = M0[o + k]; } im.instanceMatrix.needsUpdate = true; }
export function setCityLights(f) { setCityNight(f); setLod1Night(f); }
export { cityAssets };

// 9.7: data/world/transit/<stad>.json (tools/transit/osm-lines.mjs) → lijnen in lokale coördinaten; korte depot-/keervarianten
// (< 1,5 km of < 3 haltes) en dubbele varianten vallen weg
// Alleen steden waarvoor tools/transit/osm-lines.mjs een bestand maakte (getest tegen data/world/transit/ in tests/p2_97);
// andere steden (bv. Brugge) vragen niets op, dus geen 404 bij elke stadslading.
export const TRANSIT_CITIES = ['antwerpen', 'brussel', 'gent', 'luik'];
export async function loadTransit(city, base = '') {
  if (!TRANSIT_CITIES.includes(city?.id)) return null;
  let d; try { const r = await fetch(new URL(`data/world/transit/${city.id}.json`, base || location.href)); if (!r.ok) return null; d = await r.json(); } catch (e) { return null; }
  return transitFromData(city, d);
}
export function transitFromData(city, d) {
  const seen = new Set(), lines = [];
  for (const l of d.lines || []) {
    const P = l.path.map(([lon, lat]) => city.proj(lat, lon)); let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (L < 1500 || l.stops.length < 3) continue; const key = l.mode + l.ref + '|' + l.to + '|' + l.stops.map(s => s.name).join(','); if (seen.has(key)) continue; seen.add(key);
    lines.push({ ref: l.ref, mode: l.mode, name: l.name, dest: l.to || l.stops[l.stops.length - 1].name, colour: l.colour, tu: l.tu, P, stops: l.stops.map(s => { const [x, z] = city.proj(s.lat, s.lon); return { name: s.name, x, z }; }) });
  }
  const label = { gent: 'Tram Gent', antwerpen: 'Tram Antwerpen', brussel: 'MIVB tram/metro', luik: _t('Tram Luik') }[city.id] || 'Tram';
  return lines.length ? { label, lines, source: d.source, license: d.license } : null;
}

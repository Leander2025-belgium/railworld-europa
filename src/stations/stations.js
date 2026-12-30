// Stations: perrons, overkappingen, toegang (onderdoorgang of Wandelhalle), stationsgebouwen, winkels, automaten,
// vertrekborden, liften — met loopruimte (vloeren/botsingen) en een navigatienetwerk voor AI-reizigers.
// Lokaal stelsel: x langs het spoor (+s), z = zijrichting (lat), y = hoogte t.o.v. spoorstaaf.
import { buildShadowProxies } from '../rendering/shadowProxy.js';
import { platformDetails } from './details50.js';
import * as THREE from 'three';
import { Batch, boxByMat } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat, scanMat } from '../rendering/materials.js';
import { textTexture, canvasTexture, pbr } from '../rendering/textures.js';
import { anchor, unanchor } from '../world/origin.js';
import { mulberry } from '../core/util.js';
import { stationFootprints } from '../world/osmFeatures.js';
import { landmarkFor, terminusSide, headSide } from './landmarks.js';
import { finalizeWalk } from './walk.js';
import { Vertical } from './vertical.js';
import { boardLabels } from '../gameplay/announce.js';
import { drawHallBoard, drawPlatformBoard } from './boards.js';
import { buildConcourse } from './concourse.js';
import { furnishPlatform } from './furnish98.js';
import { releaseRender } from '../rendering/release.js';
import { releaseLights } from './light100.js';
// loketten en winkels per land (5.0): geen DB-branding meer in België, Nederland, Frankrijk, ...
const BRAND = { DE: ['DB Reisezentrum', '#ec0016', ['Bäckerei', 'Kiosk']], AT: ['ÖBB Reisezentrum', '#e2002a', ['Bäckerei', 'Trafik']], CH: ['SBB Reisezentrum', '#eb0000', ['Bäckerei', 'Kiosk']], BE: ['NMBS Tickets & Info', '#0069b4', ['Bakkerij', 'Dagbladhandel']], NL: ['NS Service', '#ffc917', ['Bakkerij', 'Kiosk']], FR: ['SNCF Boutique', '#82be00', ['Boulangerie', 'Presse']], LU: ['CFL Guichet', '#0099d8', ['Boulangerie', 'Presse']], DK: ['DSB Billetsalg', '#b41730', ['Bageri', 'Kiosk']] };

const PH = 0.76, UND = -3.2; // perronhoogte, onderdoorgang-vloer
const STYLE = {
  hamburg: { canopy: 'hall', access: 'over', building: 'hamburg' }, hannover: { canopy: 'big', access: 'under', building: 'hannover' },
  harburg: { canopy: 'historic', access: 'under', building: 'brick' }, lueneburg: { canopy: 'historic', access: 'under', building: 'lueneburg' },
  uelzen: { canopy: 'hundertwasser', access: 'under', building: 'uelzen' }, celle: { canopy: 'modern', access: 'under', building: 'celle' },
  winsen: { canopy: 'modern', access: 'under', building: 'small' },
  city: { canopy: 'big', access: 'under', building: 'station' }, town: { canopy: 'modern', access: 'under', building: 'small' }, halt: { canopy: 'shelter', access: 'under', building: 'none' }
};
// 9.4: overkapping zoals StationView ze bouwt (landmark gaat voor de stijl); trackMesh gebruikt dit om alleen onder een echte hal masten weg te laten
export function canopyOf(st) { const lm = landmarkFor(st); return lm ? lm.canopy : (STYLE[st.style] || STYLE.halt).canopy; }

export class StationView {
  constructor(W, st, scene) {
    this.W = W; this.st = st; this.scene = scene; const R = W.route;
    const p = R.pos(st.s, 0, 0, {}); this.yaw = R.heading(st.s); this.oy = p.y; this.ox = p.x; this.oz = p.z;
    this.group = new THREE.Group(); this.group.rotation.y = this.yaw; this.group.position.y = p.y; scene.add(this.group); anchor(this.group, p.x, p.z);
    this.style = STYLE[st.style] || STYLE.halt; this.landmark = landmarkFor(st); if (this.landmark) this.style = { ...this.style, canopy: this.landmark.canopy, building: this.landmark.noBuilding || (this.landmark.terminus && headSide(st, R)) ? 'none' : this.style.building }; this.side = st.buildingSide || 1; this.cc = st.cc || R.countryAt?.(st.s) || 'DE';
    // echt OSM-stationsgebouw naast het spoor? Dan dat gebruiken en GEEN generiek gebouw erbij (v4: dubbele stations)
    this.osmHall = null; if (W.feat && this.style.building !== 'none' && !this.landmark) { for (const f of stationFootprints(W, p.x, p.z, 260)) { const n = R.nearest(f.cx, f.cz, 8); if (!n || Math.abs(n.s - st.s) > st.platLen / 2 + 120) continue; const side = Math.sign(n.lat) || 1; let far = 0, near = Infinity; const q = {}; for (const [x, z] of f.P) { this.toLocal(x, 0, z, q); far = Math.max(far, side * q.z); near = Math.min(near, side * q.z); } if (near > 2) { this.osmHall = { side, near, far, cx: 0 }; this.side = side; break; } } }
    this.floors = []; this.blocks = []; this.nodes = {}; this.inter = []; this.displays = []; this.textures = [];
    this.B = new Batch(); this.vert = new Vertical(this); this.A = W.assets || null; this.slots = new Map(); this.walkers = []; this.animInst = [];
    this.buildPlatforms(); this.buildAccess(); this.buildBuilding(); this.buildFurniture(); if (this.landmark) buildConcourse(this); // 8.0: Grand Station-hal met galerij
    if (this.landmark) { try { this.landmarkGroup = this.landmark.build(this); } catch (e) { console.warn('landmark ' + st.id, e); } }
    buildShadowProxies(this.group, { meshes: this.B.build(this.group, { compact: true }) }); // 10.1: statische stationsbatch → schaduwproxy's
    this.group.traverse(o => { if (o.isMesh) { o.receiveShadow = true; } });
    if (this.A) { this.buildSquare(); this.assetsReady = this.placeAssets(); }
    finalizeWalk(this); // 8.1: centrale toegankelijkheid (maaiveld, trapgaten, ruimtelijke index)
  }
  slot(id, x, y, z, yaw = 0, s = 1) { if (!this.slots.has(id)) this.slots.set(id, []); this.slots.get(id).push({ x, y, z, yaw, s }); }
  // stationsplein en hal (5.0): interieur (wachtzaal, winkel, lounge) en plein (fietsen, bus, fontein, auto's) - alleen met assets
  buildSquare() {
    const st = this.st, kind = this.style.building; if (!this.bz || kind === 'none') return; const sd = this.side;
    if (this.osmHall) return this.buildSquareAt(sd * (this.osmHall.far + 3), -0.7);
    const depth = kind === 'hamburg' || kind === 'hannover' ? 34 : kind === 'small' ? 12 : 18, len = kind === 'hamburg' ? 120 : kind === 'hannover' ? 140 : kind === 'small' ? 22 : 54, cx = kind === 'hamburg' ? 150 : -14, gy = kind === 'hamburg' ? 7.5 : -0.7;
    const zIn = this.bz, zOut = this.bz + sd * depth, rnd = mulberry((st.s | 0) + 7);
    // hal: wachtzaal (stoelen + planten), winkel (koelkasten + kiosk), bij grote stations een lounge
    const zw = zIn + sd * 2.2; for (let i = 0; i < Math.min(6, Math.floor(len / 8)); i++) this.slot('sheen_chair', cx - len / 2 + 4 + i * 1.3, gy, zw, sd > 0 ? 0 : Math.PI);
    this.slot('plant', cx - len / 2 + 2, gy, zIn + sd * 1.4, 0); this.slot('plant', cx + len / 2 - 2, gy, zIn + sd * 1.4, 0);
    if (kind !== 'small') { for (let i = 0; i < 3; i++) this.slot('fridge', cx + len / 2 - 3 - i * 1.6, gy, zOut - sd * 1.2, sd > 0 ? Math.PI : 0); this.slot('kiosk', cx + len / 2 - 10, gy, (zIn + zOut) / 2, 0); }
    if (st.cat >= 3) { this.slot('velvet_sofa', cx - len / 2 + 12, gy, (zIn + zOut) / 2, Math.PI / 2); this.slot('velvet_sofa', cx - len / 2 + 15, gy, (zIn + zOut) / 2, -Math.PI / 2); this.slot('table_chairs', cx + 4, gy, (zIn + zOut) / 2 - sd * 3, 0); }
    this.buildSquareAt(zOut, gy, cx, len);
  }
  buildSquareAt(zOut, gy, cx = -14, len = 54) {
    const st = this.st, sd = this.side, rnd = mulberry((st.s | 0) + 11);
    // plein voor het gebouw (hoogte uit het terrein, zodat niets zweeft of wegzakt)
    const T = this.W.terrain, q = {}; const ground = (x, z) => { if (!T) return gy; this.toWorld(x, 0, z, q); const h = T.height(q.x, q.z) - this.oy; return Number.isFinite(h) && Math.abs(h - gy) < 1.5 ? h : gy; }; // stationsplein is afgevlakt; alleen kleine terreinverschillen volgen
    const zq = zOut + sd * 6, put = (id, x, z, yaw = 0) => { if (T) { this.toWorld(x, 0, z, q); const h = T.height(q.x, q.z) - this.oy; if (Number.isFinite(h) && h < gy - 1.5) return; if (T.waterDepth?.(q.x, q.z) > 0.2) return; } this.slot(id, x, ground(x, z), z, yaw); }; // geen objecten boven water of een talud
    for (let i = 0; i < 4; i++) put('bike_rack', cx - len / 2 + 3 + i * 2.2, zq, 0);
    put('bus_shelter', cx + len / 2 - 6, zOut + sd * 14, sd > 0 ? Math.PI : 0); put('street_lamp', cx - 6, zq + sd * 4); put('street_lamp', cx + 12, zq + sd * 4); put('bin', cx + 3, zq); put('hydrant', cx - len / 2 - 2, zq);
    if (st.cat >= 2) { put('fountain', cx, zOut + sd * 16, 0); put('market_stall', cx - 18, zOut + sd * 18, rnd() * 6); }
    // parking: echte auto's en bestelwagens, kop naar het gebouw
    const nCars = st.cat >= 3 ? 8 : st.cat >= 2 ? 5 : 2; for (let i = 0; i < nCars; i++) { const x = cx + len / 2 + 6 + i * 3.0, z = zOut + sd * 8; put(rnd() < 0.75 ? 'car_concept' : ['truck_red', 'truck_green', 'truck_yellow', 'truck_purple'][i % 4], x, z, sd > 0 ? Math.PI : 0); }
    if (rnd() < 0.5) put('milk_truck', cx + len / 2 + 6 + nCars * 3 + 3, zOut + sd * 8, sd > 0 ? Math.PI : 0);
    if (st.cat >= 2) put('dog', cx + 2, zq + sd * 2, rnd() * 6);
  }
  async placeAssets() {
    const A = this.A, jobs = [];
    for (const [id, items] of this.slots) if (A.has(id)) jobs.push(A.instanced(id, items, { parent: this.group, shadow: /car|truck|kiosk|shelter|lantern|fridge/.test(id) }).then(l => { if (this.disposed && l) this.group.remove(l); }));
    // geanimeerde reizigers (skelet + loopanimatie) heen en weer over het perron
    const nW = Math.min(this.walkers.length * 2, this.st.cat >= 3 ? 6 : 3);
    for (let i = 0; i < nW && A.has('passenger_walk'); i++) { const w = this.walkers[i % this.walkers.length]; jobs.push(A.animated('passenger_walk').then(inst => { if (this.disposed) { A.release(inst); return; }
      const o = inst.object; let x = w.x0 + (w.x1 - w.x0) * ((i * 0.37) % 1), dir = i % 2 ? 1 : -1; const sp = 1.15 + (i % 3) * 0.12; o.position.set(x, w.y, w.z + (i % 3 - 1) * 0.6); this.group.add(o); this.animInst.push(inst);
      inst.tick = (dt) => { x += dir * sp * dt; if (x > w.x1) dir = -1; if (x < w.x0) dir = 1; o.position.x = x; o.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }; inst.mixer.timeScale = sp / 1.2; })); }
    const r = await Promise.allSettled(jobs); this.assetErrors = r.filter(x => x.status === 'rejected').map(x => String(x.reason?.message || x.reason)); return r.length;
  }
  // ---- hulpfuncties ----
  floor(x0, x1, z0, z1, y, extra = {}) { this.floors.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y, ...extra }); }
  ramp(x0, x1, z0, z1, ya, yb, axis = 'x') { this.floors.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y: Math.min(ya, yb), ramp: { axis, a: axis === 'x' ? x0 : z0, b: axis === 'x' ? x1 : z1, ya, yb } }); }
  block(x0, x1, z0, z1, y0, y1, tag) { this.blocks.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, tag }); }
  box(m, x0, x1, y0, y1, z0, z1, solid = false) { this.B.box(m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); if (solid) this.block(x0, x1, z0, z1, y0, y1); }
  sign(text, x, y, z, rotY, w, h, o = {}) { const t = textTexture(text, { w: Math.round(1024 * Math.min(1, w / h / 4) * 1) || 512, h: Math.round(1024 * Math.min(1, w / h / 4) * h / w) || 128, bg: '#0a3d91', fg: '#fff', border: '#fff', bw: 8, ...o }); this.textures.push(t); const mm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 })); mm.position.set(x, y, z); mm.rotation.y = rotY; this.group.add(mm); return mm; }
  node(id, x, y, z) { this.nodes[id] = { x, y, z }; return this.nodes[id]; }
  // ---- perrons ----
  buildPlatforms() {
    const st = this.st, B = this.B, L = st.platLen; this.platforms = [];
    const paving = mat('paving'), edge = colorMat(0xd8d6cf, 0.6), white = colorMat(0xf4f4f4, 0.5), tact = mat('tactile');
    for (const pl of st.platforms) {
      const z0 = pl.lat0, z1 = pl.lat1, x0 = -L / 2, x1 = L / 2; const stairX = this.style.access === 'over' ? null : -24;
      // 8.0: brede perrons krijgen naast de trap een roltrap omhoog (trap 2.6 m + scheiding + roltrap 1.2 m)
      const esc = stairX != null && this.style.access === 'under' && z1 - z0 >= 7.5; const sw = esc ? 3.9 : 2.6;
      const zc = (z0 + z1) / 2; if (stairX != null) (this._stairGaps ||= []).push([zc - sw / 2, zc + sw / 2]); /* 8.0: opening in de onderdoorgangswand */ const segs = stairX == null ? [[x0, x1]] : [[x0, stairX - 6], [stairX + 6, x1]];
      for (const [a, b] of segs) { B.box(mat('concrete'), (a + b) / 2, (PH - 1.4) / 2 + 0.0, zc, b - a, PH + 0.7, z1 - z0); B.box(paving, (a + b) / 2, PH - 0.01, zc, b - a, 0.04, z1 - z0 - 0.6); }
      if (stairX != null) { // trapgat: twee stroken naast de trap
        for (const [za, zb] of [[z0, zc - sw / 2], [zc + sw / 2, z1]]) { B.box(mat('concrete'), stairX, (PH - 1.4) / 2, (za + zb) / 2, 12, PH + 0.7, zb - za); B.box(paving, stairX, PH - 0.01, (za + zb) / 2, 12, 0.04, zb - za - 0.3); this.floor(stairX - 6, stairX + 6, za, zb, PH); }
        for (const sd of [1, -1]) { B.box(colorMat(0x8d959c, 0.4, 0.7), stairX, PH + 0.55, zc + sd * (sw / 2 + 0.05), 12, 1.1, 0.06); this.block(stairX - 6, stairX + 6, zc + sd * (sw / 2) - 0.05, zc + sd * (sw / 2) + 0.15, PH, PH + 1.2, 'rail'); }
        B.box(colorMat(0x8d959c, 0.4, 0.7), stairX - 6, PH + 0.55, zc, 0.06, 1.1, sw); this.block(stairX - 6.1, stairX - 5.95, zc - sw / 2, zc + sw / 2, PH, PH + 1.2, 'rail'); /* 8.1: leuning aan de gat-kant (x = -30), niet over de uitgang van de trap */
        // trap omlaag (richting -x)
        const sz0 = zc - sw / 2, sz1 = esc ? zc + sw / 2 - 1.3 : zc + sw / 2, szc = (sz0 + sz1) / 2;
        const n = 20; for (let k = 0; k < n; k++) { const x = stairX + 6 - (k + 0.5) * 12 / n; const y = PH + (UND - PH) * (k + 1) / n; B.box(mat('concrete'), x, y - 0.1, szc, 12 / n, 0.2, sz1 - sz0); }
        this.ramp(stairX + 6, stairX - 6, sz0, sz1, PH, UND);
        // 9.0: trapwangen in de onderdoorgang (laatste 2 m van de trap): niet zijdelings op de schuine trap stappen
        for (const zw of [sz0 - 0.12, zc + sw / 2]) { B.box(colorMat(0xb8b2a6, 0.8), stairX - 5, UND + 0.6, zw + 0.06, 2, 1.2, 0.12); this.block(stairX - 6, stairX - 4, zw, zw + 0.12, UND, UND + 1.2, 'wall'); }
        if (esc) { B.box(colorMat(0x8d959c, 0.4, 0.7), stairX, (PH + UND) / 2 + 0.6, sz1 + 0.05, 12.4, 0.08, 0.08); this.block(stairX - 6, stairX + 6, sz1, sz1 + 0.1, UND, PH + 1.2, 'rail');
          this.vert.addEscalator({ x0: stairX - 6, x1: stairX + 6, z0: sz1 + 0.1, z1: zc + sw / 2, ya: UND, yb: PH, dir: 1, group: this.group }); }
        // 8.0: echte lift (rijdende kooi) boven de onderdoorgang; botst hij met de winkel, dan de oude lift (overgang)
        const lz = zc + (z1 - zc) * 0.5, lx0 = -24 - 12.6, lx1 = lx0 + 1.8;
        const oldLift = () => { B.box(mat('glass'), stairX + 9, PH + 1.3, zc + (z1 - zc) * 0.55, 2.0, 2.6, 2.0); B.box(colorMat(0x55606a, 0.4, 0.6), stairX + 9, PH + 2.65, zc + (z1 - zc) * 0.55, 2.1, 0.1, 2.1);
          this.block(stairX + 8, stairX + 10, zc + (z1 - zc) * 0.55 - 1, zc + (z1 - zc) * 0.55 + 1, PH, PH + 2.7, 'lift');
          this.inter.push({ kind: 'lift', x: stairX + 9, z: zc + (z1 - zc) * 0.55 - 1.3, y: PH, to: UND, tx: stairX - 8, tz: zc, label: 'lift' }); };
        if (this.style.access === 'under' && z1 - lz > 1.4) (this._liftCand = this._liftCand || []).push({ lz, lx0, lx1, oldLift }); else oldLift();
      }
      for (const [a, b] of segs) this.floor(a, b, z0 + 0.05, z1 - 0.05, PH);
      // randen + veiligheidslijn + geleidestrook
      for (const tr of pl.tracks) {
        const ez = Math.abs(tr.lat - z0) < Math.abs(tr.lat - z1) ? z0 : z1, sg = ez === z0 ? 1 : -1;
        B.box(edge, 0, PH - 0.02, ez + sg * 0.15, L, 0.05, 0.3); B.box(white, 0, PH + 0.005, ez + sg * 0.85, L, 0.012, 0.1); B.box(tact, 0, PH + 0.006, ez + sg * 1.05, L, 0.012, 0.3);
        this.platforms.push({ pl, tr, edgeZ: ez, inward: sg });
        // perron-nummerborden + DSA-displays
        for (let x = -L / 2 + 40; x < L / 2 - 30; x += 90) { this.trackSign(tr.no, x, (ez + zc) / 2 + sg * 0.6, sg); }
        this.dsa(tr, 0, (ez + zc) / 2 + sg * 1.0, sg);
      }
      this.node('plat:' + pl.id, stairX == null ? 150 : stairX + 9, PH, zc);
      for (const tr of pl.tracks) { const ez = Math.abs(tr.lat - z0) < Math.abs(tr.lat - z1) ? z0 : z1; const sg = ez === z0 ? 1 : -1; this.node('wait:' + tr.id, 0, PH, ez + sg * 2.4); }
      // perronrand tegen vallen: blokkade aan de spoorzijde (wordt bij open deuren tijdelijk genegeerd)
      for (const tr of pl.tracks) { const ez = Math.abs(tr.lat - z0) < Math.abs(tr.lat - z1) ? z0 : z1, sg = ez === z0 ? 1 : -1; this.block(-L / 2, L / 2, ez - sg * 0.5, ez + sg * 0.05, PH - 0.3, 4, 'edge:' + tr.id); /* 8.1: niet meer tot -2 m (sloot de voetgangerstunnel af) */ }
      const tSide = this.landmark?.terminus ? (headSide(st, this.W.route) || 0) : 0; // 9.0: kopstation: perron loopt door naar de kophal
      for (const xe of [-L / 2, L / 2]) if (!tSide || Math.sign(xe) !== tSide) this.block(xe - 0.5, xe + 0.02, z0, z1, -2, 4, 'end');
    }
  }
  trackSign(no, x, z, sg) {
    this.B.cyl(mat('galv'), x, PH + 1.5, z, 0.06, 0.06, 3.0, 8); // 10.0: mast in de stationsbatch (geen eigen draw call)
    const TM = this._trackMats ||= new Map(); /* 10.1: één textuur/materiaal per spoornummer (was: per bord) */
    if (!TM.has(String(no))) { const t = textTexture(String(no), { w: 256, h: 256, bg: '#0a3d91', fg: '#fff', size: 170 }); this.textures.push(t); TM.set(String(no), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 })); }
    const fm = TM.get(String(no)); /* 10.1: zijkanten in de stationsbatch, twee gezichten één draw call */
    this.B.boxSides([mat('dark'), mat('dark'), mat('dark'), mat('dark'), fm, fm], x, PH + 3.2, z, 0.06, 0.7, 0.7, Math.PI / 2);
  }
  dsa(tr, x, z, sg) { // dynamische perronaanwijzer (vertrekinformatie per spoor)
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 200; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; this.textures.push(tex);
    const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const gs = []; for (const xx of [x - 60, x + 60]) { const g = new THREE.Group(); g.position.set(xx, PH, z); this.group.add(g); gs.push(g); for (const zz of [-0.35, 0.35]) this.B.cyl(mat('galv'), xx + zz * 4, PH + 1.45, z, 0.05, 0.05, 2.9, 8); this.B.box(mat('dark'), xx, PH + 3.0, z, 3.2, 0.72, 0.16); /* 10.0: masten + behuizing in de stationsbatch */ for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 0.6), m); p.position.set(0, 3.0, s * 0.085); if (s < 0) p.rotation.y = Math.PI; g.add(p); } g.rotation.y = 0; }
    this.displays.push({ kind: 'dsa', tr, cv, ctx: cv.getContext('2d'), tex, mesh: gs[0], mat: m });
  }
  // ---- toegang ----
  buildAccess() {
    const st = this.st, B = this.B, sd = this.side; const allLat = st.platforms.flatMap(p => [p.lat0, p.lat1]).concat(st.tracks.map(t => t.lat));
    const minZ = Math.min(...allLat) - 3, maxZ = Math.max(...allLat) + 3; this.extent = { minZ, maxZ };
    this.bz = sd > 0 ? maxZ + 6 : minZ - 6; // binnenrand van het stationsgebouw
    if (this.style.access === 'under') {
      const x0 = -24 - 13, x1 = -24 - 4, zA = sd > 0 ? minZ - 2 : this.bz - 2, zB = sd > 0 ? this.bz + 2 : maxZ + 2;
      const tile = colorMat(0xd9d4c8, 0.7); const wall = this.style.building === 'uelzen' ? colorMat(0x3a7ab8, 0.6) : colorMat(0xe8e2d6, 0.8);
      B.box(tile, (x0 + x1) / 2, UND - 0.05, (zA + zB) / 2, x1 - x0, 0.1, zB - zA); B.box(colorMat(0x9a9a96, 0.8), (x0 + x1) / 2, -0.75, (zA + zB) / 2, x1 - x0, 0.2, zB - zA);
      // 7.1: betreedbare winkel in de westwand van de onderdoorgang (oostkant heeft de perrontrappen)
      const shopZ = zB - zA >= 16 && st.cat >= 1 ? zA + (zB - zA) * 0.3 : null, sW = 7.5;
      const wallSeg = (xw, za, zb) => { if (zb - za < 0.05) return; B.box(wall, xw, (UND - 0.65) / 2 - 0.3, (za + zb) / 2, 0.2, -0.6 - UND, zb - za); this.block(xw - 0.1, xw + 0.1, za, zb, UND, -0.6); };
      { let za = zA; for (const [ga, gb] of (this._stairGaps || []).slice().sort((a, b) => a[0] - b[0])) { if (gb <= zA || ga >= zB) continue; wallSeg(x1, za, Math.max(za, ga)); za = Math.max(za, gb); } wallSeg(x1, za, zB); } // 8.0: trap- en roltrapopeningen vrij
      if (shopZ == null) wallSeg(x0, zA, zB); else { wallSeg(x0, zA, shopZ - sW / 2); wallSeg(x0, shopZ + sW / 2, zB); }
      this.floor(x0, x1, zA, zB, UND); this.underpass = { x0, x1, zA, zB };
      for (const c of this._liftCand || []) { if (shopZ != null && Math.abs(c.lz - shopZ) < sW / 2 + 1.5) { c.oldLift(); continue; }
        this.vert.addLift({ x0: c.lx0, x1: c.lx1, z0: c.lz - 0.9, z1: c.lz + 0.9, levels: [UND, PH], door: 'x+', group: this.group }); }
      if (shopZ != null) { const names = (BRAND[this.cc] || BRAND.DE)[2]; this.shop(names[(st.s | 0) % names.length] || 'Kiosk', x0, UND, shopZ, Math.PI / 2, { H: 2.55, D: 4.6 }); }
      for (let z = zA + 4; z < zB - 2; z += 6) B.box(emissiveMat(0xfff4dc, 1.2), (x0 + x1) / 2, -0.86, z, 1.2, 0.02, 0.3);
      if (this.style.building === 'uelzen') for (let z = zA; z < zB; z += 1.4) B.box(colorMat([0xd9483b, 0xf0c419, 0x3c9a5f, 0xe58fb3][Math.floor(Math.abs(z)) % 4], 0.5), x0 + 0.12, UND + 1.2, z, 0.04, 0.5, 1.2);
      this.node('under', (x0 + x1) / 2, UND, (zA + zB) / 2);
      for (const pl of st.platforms) this.node('under:' + pl.id, (x0 + x1) / 2, UND, (pl.lat0 + pl.lat1) / 2);
      // trap naar stationsgebouw
      const zs = sd > 0 ? this.bz - 1 : this.bz + 1; const n = 14;
      for (let k = 0; k < n; k++) { const z = zs - sd * (k + 0.5) * 7 / n * -1; const y = UND + (-0.7 - UND) * (k + 1) / n; B.box(mat('concrete'), (x0 + x1) / 2 + 3, y - 0.1, zs + sd * (k + 0.5) * 7 / n, 3, 0.2, 7 / n); }
      this.ramp((x0 + x1) / 2 + 1.5, (x0 + x1) / 2 + 4.5, zs, zs + sd * 7, UND, -0.7, 'z');
      this.node('underStair', (x0 + x1) / 2 + 3, UND, zs - sd * 1); this.node('hallStair', (x0 + x1) / 2 + 3, -0.7, zs + sd * 8);
      this.underpassReachesBuilding = true;
    } else { // Hamburg: Wandelhalle over de sporen (noordkant)
      const xb = 150, y = 7.5, zA = sd > 0 ? minZ - 4 : maxZ + 4, zB = this.bz + 4 * sd; /* 8.1: brug overspant alle sporen, ook als het gebouw aan de -z-kant staat */ const za = Math.min(zA, zB), zb = Math.max(zA, zB), wid = 22;
      B.box(mat('paving'), xb, y - 0.05, (za + zb) / 2, wid, 0.1, zb - za); B.box(mat('concreteDark'), xb, y - 0.7, (za + zb) / 2, wid, 1.2, zb - za);
      B.box(mat('glass'), xb, y + 5.5, (za + zb) / 2, wid, 0.08, zb - za); for (let z = za; z <= zb; z += 8) B.box(mat('steel'), xb, y + 2.75, z, wid, 5.5, 0.25);
      for (const sx of [-1, 1]) { B.box(mat('glass'), xb + sx * wid / 2, y + 2.7, (za + zb) / 2, 0.06, 5.4, zb - za);
        // 8.1: openingen in de westwand naar de perrontrappen (vroeger één gesloten wand)
        const gaps = sx < 0 ? st.platforms.map(p => [(p.lat0 + p.lat1) / 2 - 1.6, (p.lat0 + p.lat1) / 2 + 1.6]).sort((a, b) => a[0] - b[0]) : []; let z0w = za;
        for (const [ga, gb] of gaps) { if (ga > z0w) this.block(xb + sx * wid / 2 - 0.1, xb + sx * wid / 2 + 0.1, z0w, ga, y, y + 5, 'wall'); z0w = Math.max(z0w, gb); }
        if (zb > z0w) this.block(xb + sx * wid / 2 - 0.1, xb + sx * wid / 2 + 0.1, z0w, zb, y, y + 5, 'wall'); }
      this.floor(xb - wid / 2, xb + wid / 2, za, zb, y); this.overpass = { xb, y, za, zb, wid };
      // winkels langs de westrand van de Wandelhalle
      const shops = ['Bäckerei', 'Kaffee', 'Presse', 'Apotheke', 'Blumen', 'Imbiss', 'Reisebedarf', 'Buchhandlung'];
      let i = 0; for (let z = za + 6; z < zb - 8; z += 9) { if (st.platforms.some(p => z > p.lat0 - 3 && z < p.lat1 + 3)) continue; this.shop(shops[i++ % shops.length], xb + wid / 2 - 5.6, y, z, -Math.PI / 2); }
      this.node('over', xb, y, (za + zb) / 2);
      for (const pl of st.platforms) { const zc = (pl.lat0 + pl.lat1) / 2; const n = 30; for (let k = 0; k < n; k++) { const x = xb - wid / 2 - (k + 0.5) * 14 / n; const yy = y + (PH - y) * (k + 1) / n; B.box(mat('concrete'), x, yy - 0.1, zc, 14 / n, 0.2, 3); } this.ramp(xb - wid / 2, xb - wid / 2 - 14, zc - 1.5, zc + 1.5, y, PH); for (const sz of [-1, 1]) { B.box(mat('steel'), xb - wid / 2 - 7, (y + PH) / 2 + 0.9, zc + sz * 1.55, 14.4, 0.06, 0.06); this.block(xb - wid / 2 - 14, xb - wid / 2, zc + sz * 1.5 - (sz > 0 ? 0 : 0.1), zc + sz * 1.5 + (sz > 0 ? 0.1 : 0), PH + 0.3, y + 1.1, 'rail'); } /* 9.0: leuningen langs de perrontrap */ this.node('over:' + pl.id, xb, y, zc); this.node('plat:' + pl.id, xb - wid / 2 - 16, PH, zc); }
      // 8.1: brede trap in het gebouw van de hal (maaiveld) naar de Wandelhalle; vroeger ontbrak elke verbinding
      { const g0 = -0.7, xa = xb + wid / 2 + 1, xe = xa + 14, zc = this.bz + sd * 10, n = 28; for (let k = 0; k < n; k++) { const x = xa + (k + 0.5) * 14 / n; const yy = y + (g0 - y) * (k + 1) / n; B.box(mat('concrete'), x, yy - 0.1, zc, 14 / n, 0.2, 4); }
        for (const sz of [-1, 1]) { B.box(mat('steel'), (xa + xe) / 2, (y + g0) / 2 + 0.9, zc + sz * 2.05, 14.4, 0.06, 0.06); this.block(xa, xe, zc + sz * 2.02, zc + sz * 2.12, g0, y + 1.1, 'rail'); }
        this.ramp(xa, xe, zc - 2, zc + 2, y, g0); this.node('hallUp', xe + 1.5, g0, zc); }
      this.node('underStair', xb, y, this.bz - sd * 3); this.node('hallStair', xb, y, this.bz + sd * 6);
    }
  }
  shop(name, x, y, z, rot, o = {}) {
    // 7.1: betreedbare winkel - glazen pui met deuropening, vloer, wanden, plafondlicht, schappen en toonbank (lokaal: z+ = hal, z- = winkel)
    const B = this.B; const c = [0xc9a24a, 0x8a1f2b, 0x2a6fb5, 0x3c7a3c, 0x7a4a9a][name.length % 5];
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; this.group.add(g);
    const W = o.W || 7.5, D = o.D || 5.2, H = o.H || 3.6, door = 1.8, low = H < 3, tr = low ? 0.45 : 0.6;
    const add = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); g.add(o); return o; };
    const pw = (W - door) / 2; for (const sd of [-1, 1]) add(new THREE.BoxGeometry(pw, H, 0.12), mat('glass'), sd * (door / 2 + pw / 2), H / 2, 0);
    add(new THREE.BoxGeometry(door, tr, 0.12), mat('glass'), 0, H - tr / 2, 0);
    const wall = colorMat(0xe9e4da, 0.9); add(new THREE.BoxGeometry(W, H, 0.15), wall, 0, H / 2, -D);
    for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.15, H, D), wall, sd * W / 2, H / 2, -D / 2);
    add(new THREE.BoxGeometry(W, 0.1, D), colorMat(0xf2f0ea, 0.8), 0, H + 0.05, -D / 2);
    add(new THREE.BoxGeometry(W - 0.2, 0.04, D - 0.1), colorMat(0xb9b1a3, 0.55), 0, 0.02, -D / 2);
    const shopLight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2dc, emissiveIntensity: 1.2 }); add(new THREE.BoxGeometry(W - 1.5, 0.05, 0.5), shopLight, 0, H - 0.03, -D / 2);
    add(new THREE.BoxGeometry(2.6, 1.0, 0.7), colorMat(c, 0.5), -W / 2 + 1.6, 0.5, -1.2);
    const shelfM = colorMat(0x6d5a45, 0.8), goods = [0xd23b2b, 0xf2c14e, 0x3d7bd9, 0x4caf50, 0xffffff, 0x8e44ad];
    const shelf = (cx, cz, w, d, rotY) => { const sg = new THREE.Group(); sg.position.set(cx, 0, cz); sg.rotation.y = rotY; g.add(sg); const sh = Math.min(1.9, H - 0.4); const b = new THREE.Mesh(new THREE.BoxGeometry(w, sh, d), shelfM); b.position.y = sh / 2; sg.add(b);
      for (let k = 0; k < (sh > 1.8 ? 4 : 3); k++) for (let j = 0; j < Math.floor(w / 0.35); j++) { const it = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.28, 0.12), colorMat(goods[(j + k * 3 + name.length) % goods.length], 0.6)); it.position.set(-w / 2 + 0.2 + j * 0.35, 0.35 + k * 0.45, d / 2 + 0.06); sg.add(it); } };
    shelf(0, -D + 0.35, W - 1.0, 0.5, 0); shelf(W / 2 - 0.35, -2.6, 2.6, 0.5, -Math.PI / 2);
    const t = textTexture(name, { w: 512, h: 96, bg: '#' + c.toString(16).padStart(6, '0'), fg: '#fff' }); this.textures.push(t);
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.85), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4 })); this.lastShopMats = [shopLight, sgn.material]; /* 10.0: openingsuren (light100) */ if (low) { sgn.scale.set(Math.min(1, (door + 1.4) / 4.5), tr / 0.85 * 0.9, 1); sgn.position.set(0, H - tr / 2, 0.08); } else sgn.position.set(0, H + 0.45, 0.1); g.add(sgn);
    // loopbare vloer + botsvlakken in stationscoordinaten (rot is een veelvoud van 90 graden)
    const ax = new THREE.Vector3(0, 1, 0), org = new THREE.Vector3(x, y, z);
    const W2 = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyAxisAngle(ax, rot).add(org);
    const rect = (lx0, lx1, lz0, lz1) => { const a = W2(lx0, lz0), b = W2(lx1, lz1); return [a.x, b.x, a.z, b.z]; };
    const fl = rect(-W / 2 + 0.1, W / 2 - 0.1, 0.3, -D + 0.1); this.floor(fl[0], fl[1], fl[2], fl[3], y);
    const blk = (lx0, lx1, lz0, lz1, tag) => { const r = rect(lx0, lx1, lz0, lz1); this.block(r[0], r[1], r[2], r[3], y, y + H, tag); };
    for (const sd of [-1, 1]) blk(sd * door / 2, sd * W / 2, -0.08, 0.08, 'shopfront');
    blk(-W / 2, W / 2, -D - 0.1, -D + 0.6, 'shelf'); for (const sd of [-1, 1]) blk(sd * W / 2 - 0.1, sd * W / 2 + 0.1, -D, 0, 'shopwall');
    blk(W / 2 - 0.6, W / 2, -3.9, -1.3, 'shelf'); blk(-W / 2 + 0.3, -W / 2 + 2.9, -1.55, -0.85, 'counter');
    const wp = W2(-W / 2 + 1.6, -0.5);
    const dp = W2(0, 1.5), ip = W2(0, -1.0); this.inter.push({ kind: 'shop', name, x: wp.x, y, z: wp.z, door: { x: dp.x, z: dp.z }, inside: { x: ip.x, z: ip.z } }); this.node('shop:' + name, wp.x, y, wp.z);
  }
  // ---- stationsgebouwen ----
  buildBuilding() {
    const st = this.st, B = this.B, sd = this.side, kind = this.style.building; if (kind === 'none') { this.buildHaltAccess(); return; }
    if (this.osmHall) { this.node('entrance', -14, -0.7, sd * (this.osmHall.far + 4)); this.node('plaza', -14, -0.7, sd * (this.osmHall.far + 14)); return; } // het echte gebouw staat al in de wereld (OSM-voetafdruk)
    const bz = this.bz; const depth = kind === 'hamburg' || kind === 'hannover' ? 34 : kind === 'small' ? 12 : 18; const len = kind === 'hamburg' ? 120 : kind === 'hannover' ? 140 : kind === 'small' ? 22 : 54;
    let cx = kind === 'hamburg' ? 150 : -14; const gy = -0.7;
    if (kind !== 'hamburg') { const fx = this.portalShift(cx, len); if (fx == null) { this.tunnelNoBuilding = true; this.buildHaltAccess(); return; } cx = fx; } /* 9.7.1 nooit aan een tunnelmond */ const zIn = bz, zOut = bz + sd * depth; const za = Math.min(zIn, zOut), zb = Math.max(zIn, zOut);
    const hallY = kind === 'hamburg' ? 7.5 : gy; const H = kind === 'hamburg' ? 14 : kind === 'hannover' ? 18 : kind === 'small' ? 7 : 11;
    const facadeMat = kind === 'uelzen' ? colorMat(0xf4e2b8, 0.9) : kind === 'hannover' ? colorMat(0xc8b48a, 0.85) : kind === 'celle' ? colorMat(0xe6d2a0, 0.85) : mat('brick');
    // vloer + dak + wanden met deuropeningen
    B.box(mat('paving'), cx, gy - 0.05, (za + zb) / 2, len, 0.1, zb - za); this.floor(cx - len / 2, cx + len / 2, za, zb, gy);
    if (kind === 'hamburg') { B.box(mat('paving'), cx, hallY - 0.05, (za + zb) / 2, len * 0.6, 0.1, zb - za); this.floor(cx - len * 0.3, cx + len * 0.3, za, zb, hallY); }
    B.box(facadeMat, cx, gy + H + 0.2, (za + zb) / 2, len + 1, 0.4, zb - za + 1);
    const wallT = 0.5, door = 6;
    for (const [z, outer] of [[zIn, false], [zOut, true]]) {
      for (const sgn of [-1, 1]) { const a = cx + sgn * door / 2, b = cx + sgn * len / 2; this.box(facadeMat, Math.min(a, b), Math.max(a, b), gy, gy + H, z - wallT / 2, z + wallT / 2, true); }
      this.box(facadeMat, cx - door / 2, cx + door / 2, gy + 4, gy + H, z - wallT / 2, z + wallT / 2, false);
      if (outer) { B.box(mat('glassDark'), cx, gy + 2, z + sd * 0.3, door, 4, 0.05); }
    }
    for (const sgn of [-1, 1]) this.box(facadeMat, cx + sgn * len / 2 - 0.25, cx + sgn * len / 2 + 0.25, gy, gy + H, za, zb, true);
    // ramen in de gevel
    for (let x = cx - len / 2 + 4; x < cx + len / 2 - 3; x += 5) { if (Math.abs(x - cx) < door) continue; for (const z of [zIn, zOut]) B.box(mat('glassDark'), x, gy + H * 0.55, z + (z === zOut ? sd : -sd) * 0.27, 2.0, H * 0.45, 0.05); }
    // interieur: automaten, Reisezentrum, vertrekbord, banken, wc, kluisjes
    const iz = (za + zb) / 2; const inner = zIn + sd * 3.5, outerZ = zOut - sd * 3.5;
    for (let k = 0; k < 3; k++) this.ticketMachine(cx + 8 + k * 2.2, gy, inner + sd * 0.4, sd > 0 ? 0 : Math.PI);
    this.board(cx, gy + Math.min(H - 2.5, 5.5), outerZ - sd * 0.3, sd > 0 ? Math.PI : 0, kind === 'small' ? 4 : 8);
    if (kind !== 'small') { const rz = cx - len / 2 + 9; B.box(colorMat(parseInt((BRAND[this.cc]?.[1] || '#ec0016').slice(1), 16), 0.5), rz, gy + 0.55, iz, 6, 1.1, 0.8); this.block(rz - 3, rz + 3, iz - 0.4, iz + 0.4, gy, gy + 1.2); this.sign(BRAND[this.cc]?.[0] || BRAND.DE[0], rz, gy + 3.2, iz, sd > 0 ? Math.PI / 2 * 0 : 0, 4.5, 0.6, { bg: BRAND[this.cc]?.[1] || '#ec0016' }); this.inter.push({ kind: 'travelcenter', x: rz, y: gy, z: iz + sd * 1.2 }); }
    const wcx = cx + len / 2 - 6; this.box(colorMat(0xdedad2, 0.8), wcx - 3, wcx + 3, gy, gy + 3, outerZ - sd * 0.1, outerZ - sd * 0.3, true); this.sign('WC', wcx, gy + 3.4, outerZ - sd * 0.4, sd > 0 ? Math.PI : 0, 0.8, 0.5); this.inter.push({ kind: 'wc', x: wcx, y: gy, z: outerZ - sd * 1.2 });
    for (let x = cx - 10; x <= cx + 10; x += 5) { B.box(mat('wood'), x, gy + 0.45, iz - sd * 2, 2.2, 0.08, 0.5); B.box(colorMat(0x444444, 0.5, 0.6), x, gy + 0.22, iz - sd * 2, 0.1, 0.44, 0.4); this.block(x - 1.1, x + 1.1, iz - sd * 2 - 0.25, iz - sd * 2 + 0.25, gy, gy + 0.5); }
    if (kind !== 'small') { const sh = (BRAND[this.cc] || BRAND.DE)[2]; const shz = zOut - sd * 5.6; this.shop(sh[0], cx - len / 2 + 18, gy, shz, sd > 0 ? Math.PI : 0); this.shop(sh[1], cx + len / 2 - 18, gy, shz, sd > 0 ? Math.PI : 0); }
    for (const [x, y, z] of [[cx - 12, gy + H - 0.3, iz], [cx + 12, gy + H - 0.3, iz], [cx, gy + H - 0.3, iz]]) B.box(emissiveMat(0xfff4dc, 1.5), x, y, z, 6, 0.08, 1.2);
    this.node('hall', cx, gy, iz); this.node('entrance', cx, gy, zOut + sd * 4); this.node('machines', cx + 10, gy, inner + sd * 1.4); this.node('boardSpot', cx, gy, outerZ - sd * 5);
    this.node('plaza', cx, gy, zOut + sd * 16);
    // voorplein
    B.box(mat('paving'), cx, gy - 0.06, zOut + sd * 22, len + 40, 0.1, 40); this.floor(cx - len / 2 - 20, cx + len / 2 + 20, zOut, zOut + sd * 42, gy, { plaza: true });
    B.box(mat('asphalt'), cx, gy - 0.04, zOut + sd * 48, len + 120, 0.1, 12);
    this.block(cx - len / 2 - 22, cx + len / 2 + 22, zOut + sd * 42, zOut + sd * 43, gy, gy + 3, 'boundary');
    for (const sgn of [-1, 1]) this.block(cx + sgn * (len / 2 + 20), cx + sgn * (len / 2 + 21), zOut, zOut + sd * 43, gy, gy + 3, 'boundary');
    const rnd = mulberry(Math.floor(st.s));
    for (let i = 0; i < 12; i++) { const x = cx - len / 2 - 10 + rnd() * (len + 20), z = zOut + sd * (34 + rnd() * 6); B.box(colorMat([0x1d1d1d, 0xe8e8e8, 0x8a1a1a, 0x24467a, 0xf2c200][i % 5], 0.3, 0.6), x, gy + 0.6, z, 4.3, 0.75, 1.8); B.box(mat('glassDark'), x - 0.2, gy + 1.2, z, 2.2, 0.55, 1.6); }
    // fietsenrekken + taxistandplaats
    for (let k = 0; k < 10; k++) B.box(mat('galv'), cx + len / 2 + 6 + k * 0.8, gy + 0.45, zOut + sd * 8, 0.05, 0.9, 1.6);
    this.sign('TAXI', cx - len / 2 - 6, gy + 2.6, zOut + sd * 30, 0, 1.4, 0.5, { bg: '#f2c200', fg: '#111', border: '#111' });
    // unieke gevels
    this.facade(kind, cx, gy, zOut, len, H, sd, facadeMat);
  }
  buildHaltAccess() { // halte: kleine trap naar het maaiveld + abri
    const sd = this.side, x = -24 - 8.5; this.node('hall', x, -0.7, this.bz + sd * 3); this.node('entrance', x, -0.7, this.bz + sd * 12); this.node('plaza', x, -0.7, this.bz + sd * 18); this.node('machines', x + 3, -0.7, this.bz + sd * 2); this.node('boardSpot', x, -0.7, this.bz + sd * 4);
    this.B.box(mat('paving'), x, -0.75, this.bz + sd * 10, 30, 0.1, 22); this.floor(x - 15, x + 15, this.bz - sd * 1, this.bz + sd * 21, -0.7, { plaza: true });
    this.ticketMachine(x + 3, -0.7, this.bz + sd * 1.5, sd > 0 ? 0 : Math.PI);
    this.block(x - 16, x + 16, this.bz + sd * 21, this.bz + sd * 22, -1, 3, 'boundary');
  }
  facade(kind, cx, gy, z, len, H, sd, fm) {
    const B = this.B, rot = sd > 0 ? 0 : Math.PI, fz = z + sd * 0.3;
    const name = this.st.name;
    if (kind === 'hamburg') {
      for (const x of [cx - len / 2 + 8, cx + len / 2 - 8]) { B.box(mat('brick'), x, gy + 22, z - sd * 6, 12, 44, 12); B.box(colorMat(0x4e7a6b, 0.6, 0.3), x, gy + 46, z - sd * 6, 13, 3, 13); this.clock(x, gy + 34, z + sd * 0.2 - sd * 0, rot); }
      this.sign('Hamburg Hauptbahnhof', cx, gy + H - 2, fz + sd * 0.05, rot, 26, 2.6, { bg: '#ffffff', fg: '#0a3d91', border: '#0a3d91', bw: 14 });
      // grote stationshal (boog) over de sporen
      const hallW = Math.max(-this.extent.minZ, this.extent.maxZ) + 6, Hh = 30; const arch = new THREE.Shape(); const r0 = hallW;
      arch.absarc(0, 0, r0, 0, Math.PI, false); arch.lineTo(-r0 + 0.4, 0); arch.absarc(0, 0, r0 - 0.4, Math.PI, 0, true); arch.lineTo(r0, 0);
      const eg = new THREE.ExtrudeGeometry(arch, { depth: 160, bevelEnabled: false, curveSegments: 40 }); eg.rotateY(Math.PI / 2); eg.scale(1, Hh / r0, 1); eg.translate(-80, 8, 0);
      const hall = new THREE.Mesh(eg, mat('glass')); hall.renderOrder = 2; this.group.add(hall);
      const rib = new THREE.TorusGeometry(r0, 0.35, 6, 48, Math.PI); rib.scale(1, Hh / r0, 1); rib.rotateY(Math.PI / 2);
      for (let x = -80; x <= 80; x += 10) { const m = new THREE.Mesh(rib, mat('steel')); m.position.set(x, 8, 0); this.group.add(m); }
      for (const zz of [-r0, r0]) for (let x = -80; x <= 80; x += 10) B.box(mat('steel'), x, 4, zz, 0.6, 8, 0.6);
      B.box(mat('steel'), 0, 8, -r0, 160, 0.8, 0.8); B.box(mat('steel'), 0, 8, r0, 160, 0.8, 0.8);
    } else if (kind === 'hannover') {
      B.box(fm, cx, gy + H / 2, z - sd * 0.5, 34, H + 6, 2); B.box(mat('glassDark'), cx, gy + 7, fz + sd * 0.6, 12, 12, 0.1);
      const t = textTexture('HAUPTBAHNHOF', { w: 1024, h: 128, bg: '#c8b48a', fg: '#3a2a1a', size: 96 }); this.textures.push(t); const p = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.8), new THREE.MeshStandardMaterial({ map: t })); p.position.set(cx, gy + H + 1.2, fz + sd * 0.7); p.rotation.y = rot; this.group.add(p);
      this.clock(cx, gy + H - 4, fz + sd * 0.7, rot);
      for (const x of [cx - len / 2 + 6, cx + len / 2 - 6]) B.box(fm, x, gy + (H + 8) / 2, z - sd * 3, 10, H + 8, 10);
      // Ernst-August-monument
      const mx = cx, mz = z + sd * 24; B.box(mat('concrete'), mx, gy + 1.5, mz, 4, 3, 7); B.box(colorMat(0x3a4a3a, 0.4, 0.8), mx, gy + 4.2, mz, 1.0, 2.4, 3.2); B.box(colorMat(0x3a4a3a, 0.4, 0.8), mx, gy + 5.4, mz + 0.8 * sd, 0.6, 1.8, 0.6); this.block(mx - 2, mx + 2, mz - 3.5, mz + 3.5, gy, gy + 3);
      this.sign('U', cx + len / 2 - 2, gy + 2.5, z + sd * 14, rot, 1.2, 1.2, { bg: '#0a3d91', fg: '#fff', size: 100 });
      this.sign('Hannover Hbf', cx - 30, gy + H - 3, fz + sd * 0.05, rot, 10, 1.4);
    } else if (kind === 'uelzen') {
      const cols = [0xd9483b, 0x2f6fb5, 0xf0c419, 0x3c9a5f, 0xe58fb3, 0xffffff, 0x7b4fa3];
      for (let i = 0; i < 9; i++) { const x = cx - len / 2 + 3 + i * (len - 6) / 8; for (let k = 0; k < 7; k++) B.cyl(colorMat(cols[(i + k) % cols.length], 0.5), x, gy + 0.3 + k * 0.6, fz + sd * 1.2, 0.42, 0.42, 0.6, 14); }
      for (const [x, h] of [[cx - 16, H + 8], [cx + 16, H + 6]]) { B.box(colorMat(0xf4e2b8, 0.9), x, gy + h / 2, z - sd * 4, 7, h, 7); B.cyl(colorMat(0xd9a520, 0.2, 0.9), x, gy + h + 3, z - sd * 4, 0.1, 0.1, 0.1); const ball = new THREE.Mesh(new THREE.SphereGeometry(3.2, 28, 18), colorMat(0xd9a520, 0.18, 1.0)); ball.position.set(x, gy + h + 3, z - sd * 4); this.group.add(ball); }
      for (let i = 0; i < 18; i++) { const x = cx - len / 2 + 2 + i * 3; B.box(colorMat(cols[i % cols.length], 0.6), x, gy + H * 0.55 + (i % 3) * 0.5, fz + sd * 0.4, 1.4, 1.6 + (i % 2) * 0.6, 0.05); }
      B.box(colorMat(0x4f8a3a, 0.9), cx, gy + H + 0.7, z - sd * 9, len, 0.6, 18);
      this.sign('Uelzen', cx, gy + H - 1.4, fz + sd * 0.6, rot, 8, 1.3); this.sign('Hundertwasser-Bahnhof', cx, gy + 5.0, fz + sd * 1.3, rot, 7, 0.7, { bg: '#2f6fb5' });
    } else if (kind === 'lueneburg' || kind === 'brick' || kind === 'celle') {
      B.box(fm, cx, gy + (H + 10) / 2, z - sd * 4, 10, H + 10, 10); B.box(colorMat(kind === 'celle' ? 0x4b5257 : 0x7a3424, 0.7), cx, gy + H + 11.5, z - sd * 4, 11, 3, 11); this.clock(cx, gy + H + 5, z + sd * 0.8, rot);
      B.box(colorMat(kind === 'celle' ? 0x4b5257 : 0x7a3424, 0.7), cx, gy + H + 1.5, (z + this.bz) / 2, len + 1, 3, Math.abs(z - this.bz) + 1);
      this.sign(name, cx, gy + H - 1.8, fz + sd * 0.05, rot, Math.min(16, name.length * 0.9 + 2), 1.4);
    } else if (kind === 'small') { this.sign(name, cx, gy + H - 1.2, fz + sd * 0.05, rot, Math.min(12, name.length * 0.8 + 2), 1.1); B.box(colorMat(0x7a3424, 0.7), cx, gy + H + 1.2, (z + this.bz) / 2, len + 1, 2.4, Math.abs(z - this.bz) + 1); }
  }
  clock(x, y, z, rot) { const t = canvasTexture(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 6; g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillStyle = '#111'; g.fillRect(64 + Math.cos(a) * 48 - 3, 64 + Math.sin(a) * 48 - 3, 6, 6); } }); this.textures.push(t); const c = new THREE.Mesh(new THREE.CircleGeometry(1.6, 28), new THREE.MeshStandardMaterial({ map: t })); c.position.set(x, y, z); c.rotation.y = rot; this.group.add(c); const hands = new THREE.Group(); hands.position.copy(c.position); hands.rotation.y = rot; this.group.add(hands); const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.02), mat('black')); h1.geometry.translate(0, 0.45, 0.03); const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.02), mat('black')); h2.geometry.translate(0, 0.65, 0.04); hands.add(h1, h2); (this.clocks = this.clocks || []).push({ h1, h2 }); }
  ticketMachine(x, y, z, rot) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; this.group.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 0.6), colorMat(0xc8102e, 0.4, 0.3)); body.position.y = 0.9; g.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.42), emissiveMat(0x5aa0e0, 0.8)); scr.position.set(0, 1.25, 0.31); g.add(scr);
    this.block(x - 0.55, x + 0.55, z - 0.35, z + 0.35, y, y + 1.8, 'machine');
    const fz = new THREE.Vector3(0, 0, 1.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    this.inter.push({ kind: 'ticket', x: x + fz.x, y, z: z + fz.z });
  }
  board(x, y, z, rot, w, kind = 'board', inter = true) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; this.textures.push(tex);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(x, y, z); p.rotation.y = rot; this.group.add(p);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, w / 2 + 0.3, 0.2), mat('dark')); fr.position.set(x, y, z); fr.rotation.y = rot; fr.translateZ(-0.12); this.group.add(fr);
    this.displays.push({ kind, cv, ctx: cv.getContext('2d'), tex, mesh: p, mat: p.material }); if (!inter) return p;
    const fz = new THREE.Vector3(0, 0, 4).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot); this.inter.push({ kind: 'board', x: x + fz.x, y: y - 4, z: z + fz.z });
  }
  buildFurniture() {
    const st = this.st, B = this.B, L = st.platLen, style = this.style.canopy;
    for (const pl of st.platforms) {
      const z0 = pl.lat0, z1 = pl.lat1, zc = (z0 + z1) / 2, w = z1 - z0;
      if (style === 'hall') { }
      else if (style === 'big' || style === 'historic' || style === 'modern' || style === 'hundertwasser') {
        const cl = style === 'big' ? L * 0.9 : L * 0.55; const roofY = PH + (style === 'historic' ? 4.4 : 4.2);
        const roofM = style === 'hundertwasser' ? colorMat(0x4f8a3a, 0.9) : style === 'historic' ? (scanMat('wood', { tint: 0x8a6a50 }) || colorMat(0x5d4a3a, 0.8)) : (scanMat('metal', { tint: 0x9aa2ac }) || colorMat(0x6b7480, 0.5, 0.4)); // 9.0: gescand golfplaat/hout (CC0)
        B.box(roofM, 0, roofY, zc, cl, 0.25, w - 0.6); if (style === 'modern' || style === 'big') B.box(mat('glass'), 0, roofY + 0.2, zc, cl, 0.05, w * 0.35);
        for (let x = -cl / 2 + 6; x <= cl / 2 - 6; x += 12) { const col = style === 'hundertwasser' ? colorMat([0xd9483b, 0xf0c419, 0x3c9a5f, 0x2f6fb5][Math.floor((x + 300) / 12) % 4], 0.5) : style === 'historic' ? colorMat(0x3d5b52, 0.5, 0.5) : mat('galv'); B.cyl(col, x, (PH + roofY) / 2, zc, 0.14, 0.17, roofY - PH, 10); this.block(x - 0.2, x + 0.2, zc - 0.2, zc + 0.2, PH, roofY, 'col'); if (style === 'historic') { B.beam(col, [x, roofY - 0.1, zc], [x, roofY - 1.4, zc - w * 0.35], 0.12); B.beam(col, [x, roofY - 0.1, zc], [x, roofY - 1.4, zc + w * 0.35], 0.12); } }
        for (let x = -cl / 2 + 10; x < cl / 2; x += 20) B.box(emissiveMat(0xfff4dc, 1.4), x, roofY - 0.14, zc, 4, 0.05, 0.25);
      } else if (style === 'shelter') { B.box(mat('glass'), 10, PH + 1.3, zc, 6, 2.6, 0.05); B.box(colorMat(0x6b7480, 0.5, 0.4), 10, PH + 2.65, zc, 6.4, 0.1, 2.2); this.block(7, 13, zc - 0.05, zc + 0.05, PH, PH + 2.6); }
      // banken, lampen, naamborden, afvalbakken, klokken, infozuil
      for (let x = -L / 2 + 25; x < L / 2 - 20; x += 32) { if (Math.abs(x + 24) < 9 && this.style.access === 'under') continue; if (this.A) this.slot('bench', x, PH, zc, Math.PI / 2); else { B.box(mat('wood'), x, PH + 0.45, zc, 2.0, 0.08, 0.5); B.box(mat('galv'), x, PH + 0.22, zc, 0.1, 0.44, 0.4); } this.block(x - 1, x + 1, zc - 0.3, zc + 0.3, PH, PH + 0.5, 'bench'); }
      for (let x = -L / 2 + 12; x < L / 2 - 8; x += 28) { if (style === 'hall') break; B.cyl(mat('galv'), x, PH + 2.5, zc + w * 0.3, 0.06, 0.08, 5, 8); B.box(emissiveMat(0xfff0d0, 2.5), x, PH + 5.0, zc + w * 0.3, 0.6, 0.12, 0.3); }
      for (let x = -L / 2 + 18; x < L / 2 - 15; x += 55) { /* 10.1: één naamtextuur en -materiaal per station (was: nieuwe textuur + materiaal per bord) en de borden in de stationsbatch */
        if (!this._nameMat) { const nameT = textTexture(st.name, { w: 1024, h: 180, bg: '#0a3d91', fg: '#fff', size: 100, border: '#fff', bw: 8 }); this.textures.push(nameT); this._nameMat = new THREE.MeshStandardMaterial({ map: nameT }); }
        for (const zz of [zc - w * 0.32, zc + w * 0.32]) { const nm = this._nameMat; B.boxSides([mat('dark'), mat('dark'), mat('dark'), mat('dark'), nm, nm], x + 6, PH + 2.9, zz, 3.2, 0.56, 0.06); B.cyl(mat('galv'), x + 4.6, PH + 1.5, zz, 0.05, 0.05, 3, 6); B.cyl(mat('galv'), x + 7.4, PH + 1.5, zz, 0.05, 0.05, 3, 6); } }
      for (let x = -L / 2 + 40; x < L / 2; x += 70) { if (this.A) this.slot('bin_sorting', x + 3, PH, zc - 0.9, Math.PI / 2); else B.cyl(colorMat(0x5a5a5a, 0.5, 0.6), x + 3, PH + 0.45, zc - 0.9, 0.22, 0.22, 0.9, 10); }
      if (this.A) { // 5.0: echte assets op het perron (instanced + LOD)
        for (const x of [-L / 2 + 6, L / 2 - 6]) this.slot('planter', x, PH, zc, 0);
        if (style === 'historic') for (let x = -L / 2 + 30; x < L / 2 - 20; x += 40) this.slot('lantern', x, PH, zc - w * 0.3, 0);
        if (st.cat >= 2 && w > 6) { this.slot('kiosk', 48, PH, zc, Math.PI / 2); this.slot('drinking_fountain', 60, PH, zc + w * 0.25, 0); }
        if (st.cat >= 2) this.walkers.push({ z: zc + (this.walkers.length % 2 ? 0.8 : -0.8), x0: -L / 2 + 15, x1: L / 2 - 15, y: PH });
      }
      this.clock(30, PH + 3.6, zc, Math.PI / 2);
      { const stairX = this.style.access === 'over' ? null : -24, cl = style === 'big' ? L * 0.9 : (style === 'historic' || style === 'modern' || style === 'hundertwasser') ? L * 0.55 : 0; (this.details50 ||= []).push(platformDetails(this, pl, PH, { canopyLen: cl, stairX, lift: this.style.access === 'under', esc: this.style.access === 'under' && w >= 7.5 })); } // 9.7 Stations 5.0
      { const stairX = this.style.access === 'over' ? null : -24, cl = style === 'big' ? L * 0.9 : (style === 'historic' || style === 'modern' || style === 'hundertwasser') ? L * 0.55 : 0; (this.furnish98 ||= []).push(furnishPlatform(this, pl, PH, { canopyLen: cl, stairX, style, cc: this.cc || 'BE' })); } // 9.8: dichtere perroninrichting
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.4, 12), colorMat(0x0a3d91, 0.5)); pil.position.set(-60, PH + 1.2, zc); this.group.add(pil); this.inter.push({ kind: 'info', x: -60, y: PH, z: zc + 0.6 }); this.block(-60.3, -59.7, zc - 0.3, zc + 0.3, PH, PH + 2.4);
    }
  }
  // ---- displays bijwerken ----
  // 10.2 Memory Engine 4.0: borden van stations op afstand slapen. Een bord (1024×200 of 1024×512 canvas, ~1–2,7 MB GPU + ~0,8–2 MB
  // canvas) werd voor elk station binnen 2,2–3,2 km elke seconde opnieuw getekend en geüpload. Op > 900 m is de tekst kleiner dan
  // een pixel: het bord toont dan één pixel in zijn gemiddelde kleur (zelfde indruk op afstand), canvas en GPU-textuur worden
  // vrijgegeven. Onder 700 m (hysterese) wordt het meteen weer getekend – ruim voordat iets leesbaar is.
  sleepDisplays(sleep) {
    if (!!this._dispSleep === !!sleep || typeof document === 'undefined') return false; this._dispSleep = !!sleep;
    for (const d of this.displays) { if (!d.mat) continue;
      if (sleep) { const c = document.createElement('canvas'); c.width = c.height = 1; try { c.getContext('2d').drawImage(d.cv, 0, 0, 1, 1); } catch (e) { /* leeg canvas */ }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; d.W = d.cv.width; d.H = d.cv.height; d.mat.map = t; d.tex.dispose(); d.sleepTex = t; d.cv.width = d.cv.height = 1; }
      else { d.cv.width = d.W || 1024; d.cv.height = d.H || 200; d.ctx = d.cv.getContext('2d'); const t = new THREE.CanvasTexture(d.cv); t.colorSpace = THREE.SRGBColorSpace; d.tex = t; d.mat.map = t; d.sleepTex?.dispose(); d.sleepTex = null; } }
    return true;
  }
  updateDisplays(deps, now, lang, tReal = 0, arrs = null) { // 9.6.2: borden per land (boards.js), gelokaliseerd, met binnenrijdende/afgeschafte treinen en spoorwijzigingen
    for (const d of this.displays) { if (this._dispSleep && d.mat) continue; /* 10.2: slapend bord niet tekenen */
      const c = d.ctx, W = d.cv.width, H = d.cv.height; c.save();
      if (d.kind === 'board') drawHallBoard(c, W, H, deps, this.st, now, deps.live, tReal);
      else if (d.kind === 'arrivals') drawHallBoard(c, W, H, arrs || [], this.st, now, null, tReal, 'arr');
      else if (d.kind === 'dsa') drawPlatformBoard(c, W, H, deps.filter(x => x.trackId === d.tr.id), this.st, d.tr.no, now, tReal);
      else if (d.draw) d.draw(c, W, H, now, deps, tReal); // 10.0: eigen borden (bv. overstapbord Oostende)
      c.restore(); d.tex.needsUpdate = true;
    }
    if (this.clocks) { const h = (now / 3600) % 12, m = (now / 60) % 60; for (const k of this.clocks) { k.h1.rotation.z = -h / 12 * Math.PI * 2; k.h2.rotation.z = -m / 60 * Math.PI * 2; } }
  }
  // wereld <-> lokaal
  toLocal(wx, wy, wz, out = {}) { const dx = wx - this.ox, dz = wz - this.oz, c = Math.cos(this.yaw), s = Math.sin(this.yaw); out.x = dx * c - dz * s; out.z = dx * s + dz * c; out.y = wy - this.oy; return out; }
  // 9.7.1 Tunnels 4.0: een stationsgebouw mag niet over een tunnelmond (portaal ± 25 m) staan. Verschuif het langs het perron
  // naar de dichtstbijzijnde vrije plek; lukt dat niet, dan geen gebouw (toegang zoals bij een stopplaats). Ondergrondse stations
  // (gebouw volledig in de tunnel) blijven zoals ze waren: daar staat het echte gebouw bovengronds.
  portalShift(cx, len) { const R = this.W.route, st = this.st; if (!R?.tunnels?.length) return cx;
    const a = this.toWorld(0, 0, 0, {}), b = this.toWorld(10, 0, 0, {}), p0 = R.pos(st.s, 0, 0, {}), p1 = R.pos(st.s + 10, 0, 0, {});
    const sg = ((b.x - a.x) * (p1.x - p0.x) + (b.z - a.z) * (p1.z - p0.z)) >= 0 ? 1 : -1;
    return portalFreeX(R.tunnels, st.s, sg, cx, len, (st.platLen || st.platformLen || 200) / 2); }
  toWorld(x, y, z, out = {}) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); out.x = this.ox + x * c + z * s; out.z = this.oz - x * s + z * c; out.y = this.oy + y; return out; }
  dispose() { this.disposed = true; for (const d of this.displays) { try { d.tex?.dispose(); d.sleepTex?.dispose(); } catch (e) { /* al vrij */ } } releaseLights(this); this.updaters = null; for (const i of this.animInst) this.A?.release(i); unanchor(this.group); this.scene.remove(this.group); this.group.traverse(o => { if (o.isInstancedMesh && o.userData.asset) { o.dispose(); return; } if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); releaseRender(this.group); for (const t of this.textures) t.dispose(); }
}
const fmtHM = (t) => { t = Math.floor(((t % 86400) + 86400) % 86400); return String(Math.floor(t / 3600)).padStart(2, '0') + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0'); };
// 9.7.1: zuivere functie (getest): lokale x van het gebouwmidden zodat geen portaal binnen 25 m van het gebouw ligt; null = geen plek
export function portalFreeX(tunnels, s0, sg, cx, len, half, margin = 25) {
  const clash = (x) => { const lo = s0 + sg * (x - len / 2), hi = s0 + sg * (x + len / 2), A = Math.min(lo, hi) - margin, B = Math.max(lo, hi) + margin;
    return tunnels.some(t => (t.s0 >= A && t.s0 <= B) || (t.s1 >= A && t.s1 <= B)); };
  const inside = (x) => { const lo = Math.min(s0 + sg * (x - len / 2), s0 + sg * (x + len / 2)), hi = Math.max(s0 + sg * (x - len / 2), s0 + sg * (x + len / 2)); return tunnels.some(t => t.s0 <= lo && t.s1 >= hi); };
  if (inside(cx)) return cx; if (!clash(cx)) return cx;
  const lim = Math.max(0, half + 20 - len / 2); let best = null;
  for (let x = -lim; x <= lim; x += 2) if (!clash(x) && !inside(x) && (best == null || Math.abs(x - cx) < Math.abs(best - cx))) best = x;
  return best;
}

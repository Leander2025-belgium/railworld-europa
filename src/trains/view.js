// 3D-weergave van een trein (uit gecachte rijtuigsjablonen) + animatie.
import { cantAt } from '../core/motion.js';
import * as THREE from 'three';
import { carTemplate, makePantograph, setPantograph, wheelsetGeo, WHEEL_MAT, LAMP, TRAIN_GLASS } from './builder.js';
import { ORIGIN } from '../world/origin.js';
import { clamp } from '../core/util.js';
import { canvasTexture } from '../rendering/textures.js';
import { doorProfile, doorStagger, doorAtPlatform } from './doors.js';
import { styleFor, displayContent, drawDisplay, displayLang, displayBrightness } from './displays.js';
import { releaseRender } from '../rendering/release.js';
export const GAP = 0.9;
const lampGeo = new THREE.SphereGeometry(0.1, 10, 8); lampGeo.userData.shared = true;
const doorGeoCache = {}; const doorMat = {};
const steamWheelGeo = new THREE.CylinderGeometry(1, 1, 0.14, 26).rotateX(Math.PI / 2); steamWheelGeo.userData.shared = true;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const P1 = {}, P2 = {};
// 9.7.1 contactschaduw: zachte donkere vlek onder elk rijtuig op de ballast (ook zonder schaduwkaarten, bv. profiel 'laag' of WebGPU-mobiel),
// zodat treinen niet lijken te zweven. Eén gedeelde textuur/materiaal; per rijtuig één vlak.
let _csMat = null;
function contactShadowMat() { if (_csMat) return _csMat; let map = null;
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); const im = g.createImageData(128, 32);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) { const ex = Math.min(x, 127 - x) / 14, ey = Math.min(y, 31 - y) / 9; const a = Math.min(1, ex) * Math.min(1, ey); const k = (y * 128 + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 0; im.data[k + 3] = Math.round(255 * a * a * (3 - 2 * a) * 0.62); }
    g.putImageData(im, 0, 0); map = new THREE.CanvasTexture(c); }
  return (_csMat = new THREE.MeshBasicMaterial({ color: 0x000000, map, transparent: true, opacity: map ? 1 : 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: false })); }
const _csGeo = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.userData.shared = true; return g; })();
export class TrainView {
  constructor(sim, catalog, scene) {
    this.sim = sim; this.scene = scene; const spec = { ...sim.spec, carLengths: catalog.carLengths };
    this.cars = []; this.root = new THREE.Group(); this.root.name = 'train:' + sim.id; scene.add(this.root);
    // 9.6.2 Dynamic Train Displays: kop (voor/achter), zijkant en binnen; inhoud uit de rit en de treinstatus
    this.doorProf = doorProfile(sim.spec); this.btnMat = new THREE.MeshBasicMaterial({ color: 0x1d2a22, toneMapped: false }); this.holeMat = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.9, emissive: 0xffe6c0, emissiveIntensity: 0 }); this.headMat = LAMP.head.clone(); this.tailMat = LAMP.tail.clone(); /* 9.6.2: per trein (grootlicht/dimlicht, nacht) */ this.style = styleFor(sim.spec.id, sim.spec.country || sim.run?.cc); this.disp = { front: this.mkDisp(512, 64), side: this.mkDisp(512, 80), inside: this.mkDisp(768, 128) }; this.dispT = 0; this.dispTex = this.disp.side.tex; this.dispMat = this.disp.side.mat;
    spec.formation.forEach((code, i) => {
      const T = carTemplate(code, spec); const g = new THREE.Group(); const body = new THREE.Group(); if (T.flip) body.rotation.y = Math.PI; g.add(body);
      const glass = [], paint = []; /* 9.6: ruiten (LOD0/1) voor de doorkijk naar het interieur */ if (T.lodParts) { const lod = new THREE.LOD(); T.lodParts.forEach((parts, i) => { const lg = new THREE.Group(); for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat === LAMP.head || p.mat === LAMP.tail ? LAMP.off : p.mat); /* 9.6.2: lampglazen van het model uit; de rijrichtingsafhankelijke lampen (T.lights) branden */ m.castShadow = i < 2; m.receiveShadow = true; lg.add(m); if (p.mat === TRAIN_GLASS && i < 2) glass.push(m); if (p.mat?.name === 'paint' && i < 2 && T.glb?.windows?.length) { m.userData.basePaint = p.mat; paint.push(m); } /* 9.7: doorkijk-lak */ } lod.addLevel(lg, [0, 70, 220][i]); }); lod.name = 'glb'; body.add(lod); }
      else for (const p of T.parts) { const m = new THREE.Mesh(p.geo, T.glb && (p.mat === LAMP.head || p.mat === LAMP.tail) ? LAMP.off : p.mat); m.castShadow = true; m.receiveShadow = true; body.add(m); }
      const doors = T.doors.map(d => { const k = d.h.toFixed(2); if (!doorGeoCache[k]) { doorGeoCache[k] = new THREE.BoxGeometry(d.w, d.h, 0.04); doorGeoCache[k].userData.shared = true; } if (!doorMat[d.color]) doorMat[d.color] = new THREE.MeshPhysicalMaterial({ color: d.color, roughness: 0.35, clearcoat: 0.5 }); if (T.doorParts) { const m = new THREE.Group(); for (const p of T.doorParts) { const dm = new THREE.Mesh(p.geo, p.mat); m.add(dm); if (p.mat === TRAIN_GLASS) glass.push(dm); } if (d.side < 0) m.rotation.y = Math.PI; m.position.set(d.x, d.y + d.h / 2, d.z); body.add(m); return { m, d }; }
        const m = new THREE.Mesh(doorGeoCache[k], doorMat[d.color]); m.position.set(d.x, d.y + d.h / 2, d.z); body.add(m); const wnd = new THREE.Mesh(new THREE.PlaneGeometry(0.5, d.h * 0.4), TRAIN_GLASS); wnd.position.set(0, d.h * 0.12, d.side * 0.025); if (d.side < 0) wnd.rotation.y = Math.PI; m.add(wnd); return { m, d }; });
      // 9.6.2: verlichte deurknop naast elke deur (groen = vrijgegeven, knippert oranje bij de sluitwaarschuwing)
      // 9.6.2: donkere deuropening die vrijkomt als het deurblad wegschuift (het model heeft geen uitsparing in de wand)
      for (const dd of doors) { const d = dd.d; const hm = new THREE.Mesh(this._holeGeo || (this._holeGeo = new THREE.PlaneGeometry(1, 1)), this.holeMat); hm.scale.set(0.01, d.h * 0.96, 1); hm.position.set(d.x, d.y + d.h / 2, d.z + d.side * 0.012); if (d.side < 0) hm.rotation.y = Math.PI; hm.visible = false; body.add(hm); dd.hole = hm; }
      if (this.doorProf.type === 'plug' || this.doorProf.type === 'slide') for (const dd of doors) { const d = dd.d; const bm = new THREE.Mesh(this._btnGeo || (this._btnGeo = new THREE.CircleGeometry(0.045, 12)), this.btnMat); const dx = (d.w || 1.3) / 2 + 0.13; bm.position.set(d.x + (d.x >= 0 ? -dx : dx), d.y + 1.15, d.z + d.side * 0.035); if (d.side < 0) bm.rotation.y = Math.PI; body.add(bm); }
      const wheels = T.wheels.map(w => { if (T.wheelParts) { const m = new THREE.Group(); for (const p of T.wheelParts) m.add(new THREE.Mesh(p.geo, p.mat)); m.position.set(w.x, w.r, 0); body.add(m); return { m, r: w.r }; } const m = new THREE.Mesh(wheelsetGeo(w.r, spec.narrow ? 0.52 : 0.75), WHEEL_MAT); m.position.set(w.x, w.r, 0); body.add(m); return { m, r: w.r }; });
      if (T.steamWheels) for (const [x, r] of T.steamWheels) for (const sd of [1, -1]) { const m = new THREE.Mesh(steamWheelGeo, new THREE.MeshStandardMaterial({ color: 0xa8151a, roughness: 0.55 })); m.scale.set(r, r, 1); m.position.set(x, r, sd * 1.15); body.add(m); const sp = new THREE.Mesh(new THREE.BoxGeometry(1.9 * r, 0.12, 0.17), new THREE.MeshStandardMaterial({ color: 0x111111 })); m.add(sp); const sp2 = sp.clone(); sp2.rotation.z = Math.PI / 2; m.add(sp2); wheels.push({ m, r, steam: true }); }
      /* 10.1 Train Experience 7.0: stroomafnemers per rijtuigpositie uit de treindata (pantoCars[index] = [fractie van de lengte]), voor
         treinstellen waarvan alle rijtuigen dezelfde code delen (bv. ICE 3: alleen de transformatorrijtuigen 2 en 7 hebben stroomafnemers) */
      const pList = [...T.pantos, ...((spec.pantoCars || {})[i] || []).map(f => ({ x: f * T.L * (T.flip ? -1 : 1), y: T.by + T.H }))];
      const pantos = pList.map(p => { const pg = makePantograph(); pg.position.set(p.x, p.y, 0); body.add(pg); return { g: pg, y: p.y, up: 0.15 }; });
      const lamps = {}; for (const e of ['f', 'r']) { lamps[e] = { w: [], r: [] }; for (const t of ['w', 'r']) for (const p of T.lights[e][t]) { const m = new THREE.Mesh(lampGeo, t === 'w' ? this.headMat : this.tailMat); m.position.set(...p); m.visible = false; m.userData.lamp = true; body.add(m); lamps[e][t].push(m); } }
      // kopschermen: bij elke cabinekant (witte koplampen), boven de bovenste koplamp, naar buiten gericht
      for (const e of ['f', 'r']) { const W0 = T.lights[e].w; if (!W0.length || T.kind === 'wagon') continue; const top = W0.reduce((a, b) => b[1] > a[1] ? b : a); const fd = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.16), this.disp.front.mat); fd.position.set(top[0] + (e === 'f' ? 0.02 : -0.02), top[1] + 0.3, 0); fd.rotation.y = e === 'f' ? Math.PI / 2 : -Math.PI / 2; fd.userData.frontDisp = true; body.add(fd); }
      if (T.kind === 'coach' && T.doors.length) for (const sd of [1, -1]) { const dsp = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.18), this.dispMat); const dx = T.doors[0].x + (T.doors[0].x > 0 ? -1.2 : 1.2); dsp.position.set(dx, T.by + (T.deck2 ? 3.4 : 2.25), sd * (T.W / 2 + 0.025)); if (sd < 0) dsp.rotation.y = Math.PI; body.add(dsp); }
      { const cs = new THREE.Mesh(_csGeo, contactShadowMat()); cs.scale.set(T.L + 0.4, 1, (T.W || 2.9) + 0.9); cs.position.y = -0.16; cs.renderOrder = -1; cs.name = 'contactShadow'; cs.castShadow = cs.receiveShadow = false; g.add(cs); }
      this.root.add(g); this.cars.push({ g, body, T, doors, wheels, pantos, lamps, L: T.L, flip: T.flip, glass, paint });
    });
    this.len = this.cars.reduce((a, c) => a + c.L, 0) + GAP * (this.cars.length - 1);
    this.setLights(); this.pantoT = 0;
  }
  mkDisp(w, h) { const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (!cv) return { cv: null, ctx: null, tex: new THREE.Texture(), mat: new THREE.MeshBasicMaterial() }; cv.width = w; cv.height = h; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); return { cv, ctx: cv.getContext('2d'), tex, mat }; }
  // schermen bijwerken: 4×/s, alleen dicht bij de camera (dist in m); binnenschermen alleen als het interieur bestaat
  updateDisplays(dt, now, night, dist, infra, tReal) { this.infra = infra;
    this.dispT -= dt; if (this.dispT > 0 && !this.dispForce) return; this.dispForce = false; this.dispT = dist < 120 ? 0.25 : dist < 400 ? 0.5 : 2.5;
    if (dist > 600 && this.dispDrawn) return; this.dispDrawn = true;
    const sim = this.sim, run = sim.run || {}, nx = run.stops ? run.stops[sim.stopIdx] : null; const st = nx && infra ? infra.stationById[nx.station] : null;
    const lang = displayLang(this.style, st); const status = { stopIdx: sim.stopIdx ?? 0, state: sim.state, delay: sim.delay || 0 }; const t = tReal ?? now;
    this.lastContent = {};
    for (const k of ['front', 'side', 'inside']) { const D = this.disp[k]; if (!D.ctx) continue; if (k === 'inside' && !this.cars.some(c => c.I)) continue; const c = displayContent(run, status, k, now, lang); this.lastContent[k] = c; drawDisplay(D.ctx, D.cv.width, D.cv.height, c, this.style, t); D.tex.needsUpdate = true; D.mat.color.setScalar(displayBrightness(night)); }
    for (const c of this.cars) if (c.I?.screen && this.disp.inside.ctx) { const S = c.I.screen; if (S.ctx !== this.disp.inside.ctx) { S.ctx.drawImage(this.disp.inside.cv, 0, 0, S.cv.width, S.cv.height); S.tex.needsUpdate = true; } }
  }
  // 9.6.2 Train Lighting 3.0: koplampen aan de kop in rijrichting (ook na kopmaken: cabEnd 'rear'), sluitseinen aan de staart;
  // lichtsterkte volgt nacht/tunnel en dim-/grootlicht (machinist: D.lights 0 uit · 1 dimlicht · 2 grootlicht; AI: automatisch)
  platformRange() { // 9.6.2: perronbereik (s) van de halte waar de trein staat, voor selectieve deurvrijgave
    const sim = this.sim; if (sim.state !== 'dwell' || !this.infra) return null; const stop = sim.run?.stops?.[sim.stopIdx]; const st = stop && this.infra.stationById?.[stop.station]; if (!st || !(st.platLen > 0)) return null;
    return [st.s - st.platLen / 2, st.s + st.platLen / 2]; }
  leadInfo() { const rev = this.sim.cabEnd === 'rear', n = this.cars.length, lead = rev ? this.cars[n - 1] : this.cars[0], trail = rev ? this.cars[0] : this.cars[n - 1];
    return { rev, lead, trail, leadEnd: rev ? (lead.flip ? 'f' : 'r') : (lead.flip ? 'r' : 'f'), trailEnd: rev ? (trail.flip ? 'r' : 'f') : (trail.flip ? 'f' : 'r'), sign: rev ? -1 : 1 }; }
  setLights(night = 0, beam = 1, tunnel = 0) {
    const L = this.leadInfo(), key = L.rev + '|' + (beam > 0) + '|' + this.cars.length;
    if (key !== this._lightKey) { this._lightKey = key;
      for (const c of this.cars) for (const e of ['f', 'r']) for (const t of ['w', 'r']) c.lamps[e][t].forEach(m => m.visible = false);
      if (beam > 0) L.lead.lamps[L.leadEnd].w.forEach(m => m.visible = true); L.trail.lamps[L.trailEnd].r.forEach(m => m.visible = true); }
    const dark = Math.max(night, tunnel); this.headMat.emissiveIntensity = 2.2 + dark * (beam >= 2 ? 6.5 : 3.2); this.tailMat.emissiveIntensity = 1.5 + dark * 1.8; if (this.holeMat) this.holeMat.emissiveIntensity = dark * 0.12; // verlichte instap 's nachts
  }
  place(route, infra) {
    const sim = this.sim; let off = 0; const d = sim.dir;
    for (const c of this.cars) {
      const Lc = c.L, sc = sim.sFront - d * (off + Lc / 2);
      const sa = sc + d * Lc * 0.36, sb = sc - d * Lc * 0.36;
      const LA = (x) => (infra.net && (sim.siding || sim.lane) ? infra.net.latFor(sim, x) : null) ?? infra.latAt(x, d, sim.assign); // 9.2: ook overloopwissels/tegenspoor // 9.2: zijsporen volgen de echte geometrie
      route.pos(sa, LA(sa), 0, P1); route.pos(sb, LA(sb), 0, P2);
      _a.set(P1.x - ORIGIN.x, P1.y, P1.z - ORIGIN.z); _b.set(P2.x - ORIGIN.x, P2.y, P2.z - ORIGIN.z);
      c.g.position.copy(_a).add(_b).multiplyScalar(0.5);
      _f.subVectors(_a, _b).normalize(); _u.set(0, 1, 0); _z.crossVectors(_f, _u).normalize(); _u.crossVectors(_z, _f).normalize();
      _m.makeBasis(_f, _u, _z); c.g.quaternion.setFromRotationMatrix(_m);
      const roll = cantAt(route, sc) * d * (sim.spec.tilting ? 1.8 : 1); if (roll) c.g.rotateX(roll); // 7.0: continue kromming (geen sprong bij bucketgrenzen)
      c.sCenter = sc; off += Lc + GAP;
    }
  }
  animate(dt, dist, t) {
    const sim = this.sim;
    for (const c of this.cars) { const sgn = c.flip ? -1 : 1; for (const w of c.wheels) w.m.rotation.z -= sgn * dist / w.r * (sim.phys.wheelOmegaFactor || 1); }
    // deuren: openen aan perronzijde (sim.doorSide: +1 = rechts in rijrichting)
    // 9.6.2 Door System 6.0: elke deur apart (kleine tijdsverschillen), looptijd/schuifweg per deurtype, selectieve vrijgave (alleen langs het perron)
    const side = sim.doorSide || 1, DP = this.doorProf, range = this.platformRange();
    this.cars.forEach((c, ci) => c.doors.forEach((dr, di) => { const s = dr.d.side * (c.flip ? -1 : 1); const st = doorStagger(ci, di) * 0.25;
      const ok = s === side && (dr.atPf = doorAtPlatform(c.sCenter + sim.dir * (c.flip ? -dr.d.x : dr.d.x), range, -2));
      const o = ok ? clamp((sim.doors - st) / (1 - st) * 1.3 - 0.15, 0, 1) : 0; dr.open = o;
      dr.m.position.x = dr.d.x + o * (DP.travel || 0.72) * Math.sign(dr.d.x || 1); if (dr.hole) { const tv = DP.travel || 0.72, w = Math.min(dr.d.w || 1.3, o * tv), sg = Math.sign(dr.d.x || 1); dr.hole.visible = w > 0.02; if (dr.hole.visible) { dr.hole.scale.x = w; dr.hole.position.x = dr.d.x - sg * ((dr.d.w || 1.3) / 2 - w / 2); } } dr.m.position.z = dr.d.z + dr.d.side * Math.min(o * 4, 1) * (DP.plug ?? 0.07); }));
    // deurknoppen: groen bij vrijgave, oranje knipperend tijdens de sluitwaarschuwing
    if (this.btnMat) { const warn = sim.doorWarnUntil != null && sim.doorTarget === 0 && sim.doors > 0; const col = warn ? (Math.floor(t * 4) % 2 ? 0xff8a1a : 0x3a2208) : sim.doors > 0.5 ? 0x2bd45a : 0x1d2a22; if (col !== this._btnCol) { this._btnCol = col; this.btnMat.color.setHex(col); } }
    // pantografen: achterste in rijrichting omhoog
    const up = sim.pantoUp !== false && sim.spec.traction === 'electric';
    let chosen = null; for (const c of this.cars) for (const p of c.pantos) chosen = p; // laatste = achterste
    for (const c of this.cars) for (const p of c.pantos) { const target = (up && p === chosen) ? 5.55 - p.y : 0.15; p.up += clamp(target - p.up, -1.5 * dt, 0.9 * dt); setPantograph(p.g, p.up); }
  }
  setVisible(v) { this.root.visible = v; }
  dispose() { this.btnMat?.dispose(); this.holeMat?.dispose(); this.headMat?.dispose(); this.tailMat?.dispose(); this.scene.remove(this.root); releaseRender(this.root); this.root.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared && !this.cars.some(c => c.T.parts.some(p => p.geo === o.geometry)) && !Object.values(doorGeoCache).includes(o.geometry)) o.geometry.dispose(); }); for (const k in this.disp) { this.disp[k].tex.dispose(); this.disp[k].mat.dispose(); } }
  carAt(i) { return this.cars[i]; }
  frontCar() { return this.cars[0]; }
}

// Weer en seizoenen: toestandsmachine met overgangen, deeltjes (regen/sneeuw), bliksem, natheid, sneeuwlaag,
// zonnestand op basis van datum/tijd (≈53° N) en effecten op adhesie en zicht.
import * as THREE from 'three';
import { clamp, lerp, mulberry } from '../core/util.js';
import { showerFactor, fogBank, STORM_LEAD, STORMY } from './weather5.js';
import { wmoToType } from '../live/wmo.js'; import { live } from '../live/liveClient.js';

import { windMsFromLevel } from '../physics/wind100.js';
export const WEATHER_TYPES = {
  clear: { cloud: 0.3, rain: 0, snow: 0, fog: 0, wind: 0.25, vis: 25000, dark: 0 },
  cloudy: { cloud: 0.7, rain: 0, snow: 0, fog: 0.1, wind: 0.4, vis: 18000, dark: 0.15 },
  lightRain: { cloud: 0.85, rain: 0.35, snow: 0, fog: 0.25, wind: 0.5, vis: 9000, dark: 0.3 },
  heavyRain: { cloud: 0.95, rain: 1, snow: 0, fog: 0.45, wind: 0.7, vis: 3500, dark: 0.5 },
  thunder: { cloud: 1, rain: 0.9, snow: 0, fog: 0.4, wind: 0.9, vis: 3000, dark: 0.65, lightning: true },
  fog: { cloud: 0.6, rain: 0, snow: 0, fog: 1, wind: 0.05, vis: 450, dark: 0.2 },
  snow: { cloud: 0.9, rain: 0, snow: 0.8, fog: 0.4, wind: 0.45, vis: 2500, dark: 0.3, cold: true },
  freezingRain: { cloud: 0.95, rain: 0.5, snow: 0, fog: 0.3, wind: 0.4, vis: 5000, dark: 0.4, cold: true, ice: true },
  storm: { cloud: 1, rain: 0.7, snow: 0, fog: 0.3, wind: 1.3, vis: 4500, dark: 0.55 },
  // 9.0: motregen, hagel, rijp/vorst
  drizzle: { cloud: 0.9, rain: 0.14, snow: 0, fog: 0.35, wind: 0.3, vis: 6000, dark: 0.3 },
  hail: { cloud: 1, rain: 0.45, snow: 0, hail: 0.7, fog: 0.3, wind: 0.95, vis: 3000, dark: 0.6, lightning: true },
  frost: { cloud: 0.2, rain: 0, snow: 0, fog: 0.15, wind: 0.1, vis: 15000, dark: 0, cold: true, rime: true }
};
const SEASON_WEATHER = {
  spring: { clear: 3, cloudy: 3, lightRain: 3, heavyRain: 1, thunder: 0.5, fog: 1 },
  summer: { clear: 5, cloudy: 2, lightRain: 1.5, heavyRain: 1, thunder: 1.5, fog: 0.3, storm: 0.3, hail: 0.3 },
  autumn: { clear: 2, cloudy: 3, lightRain: 3, heavyRain: 2, fog: 2.5, storm: 1, drizzle: 2.5 },
  winter: { clear: 2, cloudy: 3, snow: 3, fog: 2, freezingRain: 0.8, lightRain: 1, drizzle: 1, frost: 1.5 }
};
export const SEASON_DAY = { spring: 110, summer: 190, autumn: 285, winter: 15 };

// 7.1: onbekende/korte namen (bv. 'rain') niet meer als NaN-toestand laten doorlopen (gaf zwart beeld)
const ALIAS = { motregen: 'drizzle', hagel: 'hail', rijp: 'frost', vorst: 'frost', rain: 'lightRain', regen: 'lightRain', sun: 'clear', thunderstorm: 'thunder', sneeuw: 'snow', mist: 'fog' };
export const weatherType = (t) => WEATHER_TYPES[t] ? t : WEATHER_TYPES[ALIAS[t]] ? ALIAS[t] : 'clear';
export class Weather {
  constructor(o = {}) {
    this.season = o.season || 'summer'; this.type = weatherType(o.type || 'clear'); this.dynamic = o.dynamic ?? true;
    this.s = { ...WEATHER_TYPES[this.type] }; this.target = { ...this.s }; this.wet = this.s.rain > 0 ? 0.6 : 0; this.snowCover = o.season === 'winter' && this.s.snow ? 0.6 : (o.season === 'winter' ? 0.15 : 0);
    this.next = 600 + Math.random() * 900; this.rng = mulberry(o.seed || 3); this.flash = 0; this.flashT = 4; this.listeners = [];
  }
  set(type, instant) { type = weatherType(type); this.type = type; this.target = { ...WEATHER_TYPES[type] }; if (instant) this.s = { ...this.target }; this.emit(); }
  on(f) { this.listeners.push(f); } emit() { for (const f of this.listeners) f(this); }
  pickNext() { const w = SEASON_WEATHER[this.season]; const tot = Object.values(w).reduce((a, b) => a + b, 0); let r = this.rng() * tot; for (const [k, v] of Object.entries(w)) { r -= v; if (r <= 0) return k; } return 'cloudy'; }
  // pos (9.7 Weather 5.0, optioneel): { s: positie langs de route (m), hour } -> lokale buien en mistbanken
  update(dt, pos = null) {
    this.t = (this.t || 0) + dt;
    if (this.dynamic) { this.next -= dt;
      if (this.next <= STORM_LEAD && !this.pending) { this.pending = this.pickNext(); if (STORMY.has(this.pending) && !STORMY.has(this.type)) { this.incoming = this.pending; this.onIncoming && this.onIncoming(this.pending, this.next); } } // naderend onweer: vooraf melden
      if (this.next <= 0) { this.next = 900 + this.rng() * 1800; const nx = this.pending || this.pickNext(); this.pending = null; this.incoming = null; this.set(nx); } }
    const T = this.target, inc = this.incoming ? 1 - Math.max(0, this.next) / STORM_LEAD : 0; // 0..1: de lucht betrekt al voor het onweer er is
    const sh = pos ? showerFactor(this.type, pos.s, this.t, this.s.wind, 1) : 1, fb = pos ? fogBank(this.type, this.season, pos.hour ?? 12, pos.s, 1) : 0; this.local = { shower: sh, fogBank: fb };
    const tgt = { cloud: Math.max(T.cloud, inc * 0.9), rain: T.rain * sh, snow: T.snow, fog: Math.min(1, T.fog + fb * 0.7), wind: T.wind * (1 + inc * 0.6), dark: Math.max(T.dark, inc * 0.35) };
    const k = Math.min(1, dt / 90), kr = Math.min(1, dt / 20); for (const key of ['cloud', 'snow', 'fog', 'wind', 'dark']) this.s[key] = lerp(this.s[key], tgt[key], k); this.s.rain = lerp(this.s.rain, tgt.rain, kr); this.s.hail = lerp(this.s.hail || 0, (T.hail || 0) * sh, k);
    this.rime = clamp((this.rime || 0) + (this.target.rime ? dt / 1200 : -dt / 900), 0, 1); /* 9.0: rijp bouwt traag op en smelt weg */
    this.s.vis = lerp(this.s.vis, T.vis * (1 - fb * 0.85), k); this.s.lightning = this.target.lightning; this.s.ice = this.target.ice;
    this.wet = clamp(this.wet + (this.s.rain > 0.05 ? this.s.rain * dt / 300 : this.melting ? 0 : -dt / 2400), 0, 1); // smeltwater: niet opdrogen zolang er sneeuw smelt
    if (this.target.cold) this.snowCover = clamp(this.snowCover + this.s.snow * dt / 900, 0, 1);
    else { const melt = this.season !== 'winter' ? dt / 1800 : (this.s.rain > 0.1 ? this.s.rain * dt / 2400 : 0); const m = Math.min(this.snowCover, melt); this.snowCover -= m; this.wet = clamp(this.wet + m * 0.9, 0, 1); this.melting = m > 0; } // 9.7: smeltende sneeuw maakt alles nat
    this.railStep(dt);
    if (this.s.lightning) { this.flashT -= dt; if (this.flashT <= 0) { this.flash = 1; this.flashT = 4 + this.rng() * 14; this.thunderIn = 0.8 + this.rng() * 3; } }
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.thunderIn != null) { this.thunderIn -= dt; if (this.thunderIn <= 0) { this.thunderIn = null; this.onThunder && this.onThunder(); } }
  }
  // 9.8 Weather 3.0: toestand van het spoorstaafkopvlak. In droge perioden bouwt zich een film op (bandenstof, olie, roest,
  // blad); een lichte bui maakt daar een smerende pasta van (laagste adhesie: 'eerste regen na droogte'), zware regen spoelt
  // de film weg. Zware natte sneeuw/ijzel en vorst op natte staven geven ijs. Waarden: model, orde van grootte uit de literatuur.
  railStep(dt) { const r = this.s.rain || 0, dry = r < 0.05 && this.wet < 0.15;
    this.film = clamp((this.film ?? 0.5) + (dry ? dt / 28800 : 0) - r * dt / 900, 0, 1);
    const light = 1 - clamp((r - 0.3) / 0.5, 0, 1); this.greasy = clamp(this.film * clamp(this.wet * 4, 0, 1) * light, 0, 1);
    this.frozen = (this.tempC != null && this.tempC <= 0 && this.wet > 0.2) || !!this.s.ice; return this.greasy; }
  // 9.8: echte waarnemingen (Wheaterflow of Open-Meteo via de Live Hub) toepassen: temperatuur, neerslagintensiteit, zicht, sneeuwhoogte
  applyLive(v) { if (!v) return; this.live = v; if (v.temp != null) this.tempC = v.temp;
    if (v.wind != null && Number.isFinite(+v.wind)) this.windMsLive = +v.wind / 3.6; if (v.windDir != null && Number.isFinite(+v.windDir)) this.windDir = +v.windDir; // 10.0: gemeten wind (km/h → m/s, richting in graden)
    if (v.precipRate != null && this.s.rain > 0) this.target.rain = this.s.rain = clamp(v.precipRate / 8, 0.05, 1); // mm/h → 0..1 (8 mm/h = zware regen)
    if (v.visibility != null && v.visibility > 0) { this.target.vis = this.s.vis = Math.min(this.s.vis, v.visibility); if (v.visibility < 1000) this.target.fog = this.s.fog = Math.max(this.s.fog, clamp(1 - v.visibility / 1000, 0, 1)); }
    if (v.snowDepth != null) this.snowCover = clamp(v.snowDepth / 15, 0, 1); // 15 cm = volledig wit
    this.emit(); }
  // 10.0: buitentemperatuur (°C): gemeten (live) of gesimuleerd uit seizoen, uur en weertype (Belgische klimaatnormalen, afgerond)
  temperature(hour = 12) { if (this.tempC != null) return this.tempC; const base = { winter: 3, spring: 11, summer: 19, autumn: 11 }[this.season] ?? 11;
    const day = 4 * Math.cos((hour - 15) / 24 * 2 * Math.PI), wx = (this.s.cold ? -4 : 0) - (this.s.rain || 0) * 2 - (this.s.snow || 0) * 3; return +(base + day * (1 - (this.s.cloud || 0) * 0.5) + wx).toFixed(1); }
  // 10.0: wind voor de fysica. Live: gemeten snelheid/richting (windMsLive/windDir); anders afgeleid van de weertoestand met een
  // traag draaiende richting (gesimuleerd, geen echte meting). Vlagen: ±25 % (zelfde vorm als de vegetatie).
  windState(t = this.t || 0) { if (this.windDir == null) this.windDir = this.windDir0 ?? (this.windDir0 = 200 + 60 * Math.sin((this.seed || 1) * 7.1)); // overheersend ZW in West-Europa
    const base = this.windMsLive != null ? this.windMsLive : windMsFromLevel(this.s.wind), gust = 1 + 0.25 * Math.max(0, Math.sin(t * 0.21) * Math.sin(t * 0.53 + 1.3)) * Math.min(1, (this.s.wind || 0) * 1.5);
    const dir = this.windMsLive != null || this.live?.windDir != null ? this.windDir : (this.windDir + 25 * Math.sin(t / 1800)) % 360;
    return { ms: base * gust, dir, live: this.windMsLive != null }; }
  // adhesiefactor voor de fysica
  adhesion() { let a = (1 - this.wet * 0.25) * (1 - 0.3 * (this.greasy || 0)); if (this.frozen) a = Math.min(a, 0.5); if (this.season === 'autumn' && this.wet > 0.3) a -= 0.18; if (this.snowCover > 0.3) a -= 0.12; if (this.s.ice) a = Math.min(a, 0.45); if (this.rime > 0.2) a = Math.min(a, 1 - this.rime * 0.3); if ((this.s.hail || 0) > 0.2) a -= 0.05; return clamp(a, 0.35, 1); }
  atmosphere() { return { cloud: this.s.cloud, fog: this.s.fog, visibility: this.s.vis, darkness: this.s.dark - this.flash * 0.6, wind: this.s.wind ?? 0.3, rain: this.s.rain ?? 0, wet: this.wet ?? 0 }; }
  snapshot() { return { season: this.season, type: this.type, dynamic: this.dynamic, wet: this.wet, snowCover: this.snowCover, rime: this.rime || 0, film: this.film ?? 0.5 }; }
}
// zonnestand (vereenvoudigd) voor dag-van-het-jaar en lokale tijd (s)
export function sunDirection(dayOfYear, tSec, lat = 53) {
  const decl = -23.44 * Math.cos(2 * Math.PI / 365 * (dayOfYear + 10)) * Math.PI / 180, phi = lat * Math.PI / 180;
  const solar = ((tSec / 3600) - 12.6) * 15 * Math.PI / 180; // ≈ zomertijd/zonnetijd
  const el = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(solar));
  const az = Math.atan2(-Math.sin(solar), Math.tan(decl) * Math.cos(phi) - Math.sin(phi) * Math.cos(solar));
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
// deeltjes rond de camera. 9.0: camera-gerichte billboards met echte afmetingen (regen = smalle strepen in de valrichting,
// sneeuw/hagel = zachte ronde vlokken), in beide renderers dezelfde vormule: wereldpos = offs + uR*corner.x + uA*(corner.y + uYo).
// Voorheen lijnen en punten: in WebGPU zijn punten altijd 1 pixel groot, waardoor sneeuw daar bijna onzichtbaar was.
export const PRECIP_GLSL = {
  vertexShader: `attribute vec2 corner; attribute vec3 offs; uniform vec3 uR, uA; uniform float uYo; varying vec2 vC;
    void main() { vC = corner; vec3 w = offs + uR * corner.x + uA * (corner.y + uYo); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `uniform vec3 uCol; uniform float uOp, uRound, uRing, uSoft; varying vec2 vC;
    void main() { float rain = (1.0 - smoothstep(0.15, 0.5, abs(vC.x))) * sin(3.14159 * clamp(vC.y, 0.0, 1.0));
      float fr = length(vec2(vC.x, vC.y - 0.5)), fs = 1.0 - smoothstep(0.0, 0.5, fr); float flake = mix(1.0 - smoothstep(0.18, 0.5, fr), fs * fs, uSoft); // 10.0 uSoft: zachte nevelvlok zonder harde kern
      float ring = (1.0 - smoothstep(0.04, 0.12, abs(length(vec2(vC.x, vC.y - 0.5)) - 0.36))) * step(length(vec2(vC.x, vC.y - 0.5)), 0.5);
      float a = mix(mix(rain, flake, uRound), ring, uRing) * uOp; if (a < 0.01) discard; gl_FragColor = vec4(uCol, a); }`
};
function precipUniforms(col, op, round, ring = 0) { return { uR: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uYo: { value: 0 }, uCol: { value: new THREE.Color(col) }, uOp: { value: op }, uRound: { value: round }, uRing: { value: ring }, uSoft: { value: 0 } }; }
function precipMesh(scene, max, U, makeMat) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); // alleen voor bounding/telling
  g.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const offs = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); offs.setUsage(THREE.DynamicDrawUsage); g.setAttribute('offs', offs); g.instanceCount = 0;
  const mat = makeMat ? makeMat(U) : new THREE.ShaderMaterial({ uniforms: U, ...PRECIP_GLSL, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return { m, offs, a: offs.array };
}
// 10.0: sterkte van het opspattende water (0..1): pas vanaf een nat spoor (wet > 0,25) en ca. 30 km/h, vol vanaf ~140 km/h
export function sprayLevel(wet, v) { const w = Math.min(1, Math.max(0, ((wet || 0) - 0.25) / 0.5)), s = Math.min(1, Math.max(0, (Math.abs(v || 0) - 8) / 30)); return w * s; }
export class Precip {
  // makeMat: optionele fabriek voor het materiaal (WebGPU: TSL-versie uit nodeMats.precipMaterial met dezelfde uniforms)
  constructor(scene, maxDrops, makeMat = null) {
    this.max = maxDrops; this.freeze = false; this.hidden = false; this.t = 0;
    this.rU = precipUniforms(0xaabbcc, 0.5, 0); this.sU = precipUniforms(0xffffff, 0.95, 1);
    const r = precipMesh(scene, maxDrops, this.rU, makeMat), sn = precipMesh(scene, maxDrops, this.sU, makeMat);
    this.rain = r.m; this.pos = r.a; this._ro = r.offs; this.snow = sn.m; this.spos = sn.a; this._so = sn.offs;
    // 9.0 regenspatten: kleine kringen op de grond rond de camera, elk 0,18 s zichtbaar, telkens op een nieuwe plek (hoogte uit het terrein)
    this.nSpl = Math.min(600, Math.floor(maxDrops / 8)); this.spU = precipUniforms(0xd8e2ea, 0.55, 1, 1); const sp = precipMesh(scene, this.nSpl, this.spU, makeMat);
    this.splash = sp.m; this.sppos = sp.a; this._spo = sp.offs; this.spSlot = new Float32Array(this.nSpl).fill(-1);
    // 10.0 opspattend water: nevel die de eigen trein op nat spoor opwerpt (zachte ronde vlokken langs de draaistellen)
    this.nSpr = Math.min(480, Math.max(64, Math.floor(maxDrops / 6))); this.prU = precipUniforms(0xdfe6ec, 0.2, 1); this.prU.uSoft.value = 1; const pr = precipMesh(scene, this.nSpr, this.prU, makeMat);
    this.spray = pr.m; this.prpos = pr.a; this._pro = pr.offs; this.sprayK = 0;
    this.seed = new Float32Array(Math.max(maxDrops, this.nSpr) * 3); for (let i = 0; i < this.seed.length; i++) this.seed[i] = Math.random();
    this._q = new THREE.Vector3(); this._u = new THREE.Vector3();
  }
  // cam: camera-object (positie + oriëntatie) of alleen een positie; light: 0..1 helderheid (nacht/bewolking), standaard 1
  // opt: { shelter 0..1 (tunnel: geen neerslag), clear (m: geen deeltjes binnen deze straal rond de camera, cabine), ground(x, z) → hoogte }
  update(dt, cam, w, vel, light = 1, opt = {}) {
    if (!this.freeze) this.t = performance.now() / 1000; const t = this.t, R = 28, H = 22, cp = cam.position || cam;
    const open = this.hidden ? 0 : 1 - Math.min(1, opt.shelter || 0), hail = (w.s.hail || 0) > (w.s.snow || 0), nr = Math.floor(this.max * w.s.rain * open), ns = Math.floor(this.max * Math.max(w.s.snow, (w.s.hail || 0) * 0.5) * open), clr = opt.clear || 0; /* 9.0: hagel = snelle, grotere korrels */
    const wind = w.s.wind * 6, vx = vel?.x || 0, vz = vel?.z || 0;
    for (let i = 0; i < nr; i++) { const sx = this.seed[i * 3], sy = this.seed[i * 3 + 1], sz = this.seed[i * 3 + 2], fall = 9 + sy * 4, y = H - ((t * fall + sy * H) % H), k = i * 3;
      this.pos[k] = cp.x + (sx - 0.5) * 2 * R + wind * 0.4 - vx * 0.05; this.pos[k + 1] = cp.y - 6 + y; this.pos[k + 2] = cp.z + (sz - 0.5) * 2 * R - vz * 0.05; }
    for (let i = 0; i < ns; i++) { const sx = this.seed[i * 3], sy = this.seed[i * 3 + 1], sz = this.seed[i * 3 + 2], fall = hail ? 14 + sy * 5 : 1.2 + sy * 0.6, y = H - ((t * fall + sy * H) % H), k = i * 3;
      this.spos[k] = cp.x + ((sx - 0.5) * 2 * R + Math.sin(t + i) * 0.6 + wind * 0.5 * t % (2 * R)) % R; this.spos[k + 1] = cp.y - 6 + y; this.spos[k + 2] = cp.z + (sz - 0.5) * 2 * R + Math.cos(t * 0.7 + i) * 0.6; }
    if (clr > 0) for (const [P, n] of [[this.pos, nr], [this.spos, ns]]) for (let i = 0; i < n; i++) { const k = i * 3, dx = P[k] - cp.x, dz = P[k + 2] - cp.z, d = Math.hypot(dx, dz);
      if (d < clr) { const f = d > 1e-3 ? clr / d : 0; if (f) { P[k] = cp.x + dx * f; P[k + 2] = cp.z + dz * f; } else P[k + 1] = -9999; } } // geen regen/sneeuw binnen in de cabine
    // spatten: alleen bij regen; elke plek leeft 0,18 s en springt dan naar een nieuwe (pseudo-willekeurig, vast per tijdsvak)
    const nsp = opt.ground ? Math.floor(this.nSpl * Math.min(1, w.s.rain * 1.2) * open) : 0;
    for (let i = 0; i < nsp; i++) { const slot = Math.floor(t / 0.18 + this.seed[i * 3] * 7); if (slot === this.spSlot[i]) continue; this.spSlot[i] = slot;
      const h = (a) => { const x = Math.sin(slot * 12.9898 + i * 78.233 + a * 37.719) * 43758.5453; return x - Math.floor(x); };
      const ang = h(1) * 6.2832, rr = Math.max(clr, 1.5) + h(2) * 12, x = cp.x + Math.cos(ang) * rr, z = cp.z + Math.sin(ang) * rr, k = i * 3;
      this.sppos[k] = x; this.sppos[k + 1] = opt.ground(x, z) + 0.02; this.sppos[k + 2] = z; }
    this.splash.geometry.instanceCount = nsp; this.splash.visible = nsp > 0; if (nsp) { this._spo.addUpdateRange(0, nsp * 3); this._spo.needsUpdate = true; }
    // opspattend water: opt.spray = { pts (5 punten langs de trein, 2 m boven het spoor), v (m/s), wet 0..1 }
    const S = opt.spray, k = S ? sprayLevel(S.wet, S.v) * open : 0; this.sprayK = k; const npr = Math.floor(this.nSpr * k);
    if (npr) { const P = S.pts, dx = P[0] - P[12], dz = P[2] - P[14], dl = Math.hypot(dx, dz) || 1, fx = dx / dl, fz = dz / dl;
      for (let i = 0; i < npr; i++) { const a = this.seed[i * 3], b = this.seed[i * 3 + 1], c = this.seed[i * 3 + 2], f = (t / 0.75 + a) % 1, j = (i % 5) * 3, side = c < 0.5 ? -1 : 1;
        const back = f * S.v * 0.45 + (b - 0.5) * 22, lat = side * (1.3 + f * 1.8 + c * 0.4), m = i * 3; // langs de hele trein, waaiert uit en stijgt op
        this.prpos[m] = P[j] - fx * back - fz * lat; this.prpos[m + 1] = P[j + 1] - 2.3 + f * 1.6 + b * 0.25; this.prpos[m + 2] = P[j + 2] - fz * back + fx * lat; }
      this._pro.addUpdateRange(0, npr * 3); this._pro.needsUpdate = true; }
    this.spray.geometry.instanceCount = npr; this.spray.visible = npr > 0;
    this.rain.geometry.instanceCount = nr; this.snow.geometry.instanceCount = ns;
    if (nr) { this._ro.addUpdateRange(0, nr * 3); this._ro.needsUpdate = true; } if (ns) { this._so.addUpdateRange(0, ns * 3); this._so.needsUpdate = true; }
    this.rain.visible = nr > 0; this.snow.visible = ns > 0;
    // oriëntatie: rechts-vector van de camera; regenstreep = valrichting (wind, eigen snelheid), lengte 0,45 m, breedte 1,4 cm
    const right = this._q.set(1, 0, 0), up = this._u.set(0, 1, 0); if (cam.quaternion) { right.applyQuaternion(cam.quaternion); up.applyQuaternion(cam.quaternion); }
    const L = Math.max(0.15, Math.min(1, light));
    this.rU.uR.value.copy(right).multiplyScalar(0.009); this.rU.uA.value.set(wind * 0.04 - vx * 0.012, -0.45, -vz * 0.012); this.rU.uYo.value = 0; this.rU.uCol.value.setRGB(0.67 * L, 0.73 * L, 0.8 * L);
    const fs = hail ? 0.05 : 0.09; this.sU.uR.value.copy(right).multiplyScalar(fs); this.sU.uA.value.copy(up).multiplyScalar(fs); this.sU.uYo.value = -0.5; this.sU.uCol.value.setRGB(L, L, L);
    this.prU.uR.value.copy(right).multiplyScalar(3.2); this.prU.uA.value.copy(up).multiplyScalar(2.0); this.prU.uYo.value = -0.5; this.prU.uOp.value = 0.025 + 0.055 * k; /* grote, zeer lichte vlokken: overlappend = nevel */ this.prU.uCol.value.setRGB(0.86 * L, 0.89 * L, 0.92 * L);
    this.spU.uR.value.copy(right).multiplyScalar(0.09); this.spU.uA.value.set(0, 0.035, 0); this.spU.uYo.value = -0.5; this.spU.uCol.value.setRGB(0.85 * L, 0.89 * L, 0.92 * L);
  }
}

// Optioneel echt weer (Open-Meteo, geen sleutel nodig). Cache 1 uur in localStorage; offline → null (gekozen weer blijft).
// WMO-weercode → speltype (gedeeld met de API Hub).
export { wmoToType };
// 9.8 Weather 3.0: velden uit de Live Hub (Open-Meteo of Wheaterflow, zie server/hub/providers/ownProjects.mjs). Ontbrekende velden blijven null.
export function liveFields(h = {}, type) { const n = x => x == null || !Number.isFinite(+x) ? null : +x; const src = h.meta?.source || h.meta?.provider || h.source;
  return { type, temp: n(h.temp), wind: n(h.wind), windDir: n(h.windDir), code: h.code ?? null, precipRate: n(h.precipRate ?? h.precipitation), visibility: n(h.visibility), snowDepth: n(h.snowDepth), cloud: n(h.cloud), source: src === 'wheaterflow' ? 'Wheaterflow via Live Hub' : 'Open-Meteo via Live Hub' }; }
export async function liveWeather(lat, lon) {
  const key = 'rw.wx.' + lat.toFixed(1) + ',' + lon.toFixed(1);
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < 3600e3) return c.v; } catch { }
  // 9.1: eerst via de RailWorld Live Hub (cache, commerciële sleutel mogelijk); geen hub → rechtstreeks naar Open-Meteo
  try { if (await live.probe()) { const h = await live.weather(lat, lon); const ht = h?.type || (h?.code != null ? wmoToType(h.code, h.wind, h.temp) : null); if (ht) { const v = liveFields(h, ht); /* 9.8: Wheaterflow-velden (neerslag, zicht, sneeuwhoogte) doorgeven */ try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch { } return v; } } } catch { }
  const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 6000);
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=weather_code,temperature_2m,wind_speed_10m,wind_direction_10m,precipitation`, { signal: ac.signal });
    if (!r.ok) return null; const j = await r.json(); const c = j.current || {};
    const v = { type: wmoToType(c.weather_code, c.wind_speed_10m, c.temperature_2m), temp: c.temperature_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m ?? null, code: c.weather_code, source: 'Open-Meteo' };
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch { } return v;
  } catch { return null; } finally { clearTimeout(to); }
}

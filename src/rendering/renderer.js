// Renderer: WebGL2 + HDR-pijplijn (MSAA-rendertarget, GTAO, bloom, SMAA, kleurcorrectie), lucht, zon, omgevingsbelichting.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { gfx, settings } from '../core/settings.js';
import { EyeAdapt } from './eyeAdapt.js';
import { clamp, lerp } from '../core/util.js';

const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`;
const SKY_FS = `
uniform vec3 sunDir, sunColor, zenith, horizon, groundCol, cloudCol; uniform float cloudCover, time, night, moonPhase, sunSize, haze;
varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  float t = clamp(y,0.0,1.0);
  vec3 col = mix(horizon, zenith, pow(t, 0.45));
  col = mix(col, horizon*1.05, haze*(1.0-t)*0.6);
  if (y < 0.0) col = mix(horizon, groundCol, clamp(-y*6.0,0.0,1.0));
  float sd = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(sd, 8.0)*0.18 + pow(sd, 64.0)*0.25) * (1.0 - cloudCover*0.7);
  float disk = smoothstep(1.0 - sunSize, 1.0 - sunSize*0.6, sd);
  col += sunColor * disk * 12.0 * (1.0 - cloudCover*0.95);
  // sterren
  if (night > 0.01 && y > 0.0) { vec2 g = floor(d.xz/(y+0.15)*240.0); float s = h(g); float star = step(0.9965, s) * (0.5 + 0.5*sin(time*2.0 + s*90.0)); col += vec3(star) * night * (1.0-cloudCover); }
  // maan
  vec3 md = normalize(vec3(-sunDir.x, max(0.25, -sunDir.y), -sunDir.z)); float mdot = dot(d, md);
  col += vec3(0.9,0.92,1.0) * smoothstep(0.9993, 0.9996, mdot) * night * 1.5 * (1.0-cloudCover*0.9);
  // wolken: twee lagen (cumulus + hoge cirrus), domein-vervorming, zelfschaduw richting zon, lichtrand tegen de zon in
  if (y > 0.0) {
    vec2 uv = d.xz / (y + 0.06) * 1.1; vec2 w = vec2(time*0.006, time*0.0025);
    vec2 q = vec2(fbm(uv*0.5 + w*0.5), fbm(uv*0.5 + vec2(5.2,1.3)));
    float c = fbm(uv*0.75 + q*1.3 + w) * 0.7 + fbm(uv*2.6 + q + w*1.6) * 0.3;
    float th = 1.0 - cloudCover*0.92 - 0.08;
    float cov = smoothstep(th, th + 0.22 + cloudCover*0.15, c);
    vec2 sl = normalize(sunDir.xz + 1e-4) * 0.12;
    float c2 = fbm((uv + sl)*0.75 + q*1.3 + w) * 0.7 + fbm((uv + sl)*2.6 + q + w*1.6) * 0.3;
    float shade = smoothstep(th, th + 0.45, c2);
    float sunUp = clamp(sunDir.y*2.0, 0.0, 1.0);
    vec3 base = cloudCol * (0.62 + 0.38*sunUp);
    vec3 cc = mix(base * 1.12, base * mix(0.62, 0.42, cloudCover), shade);
    cc += sunColor * pow(sd, 5.0) * (1.0 - cov) * 0.9 + sunColor * pow(sd, 12.0) * 0.4; // zilverrand
    cc = mix(cc, horizon, (1.0 - smoothstep(0.0, 0.25, y)) * 0.55); // luchtperspectief naar de horizon
    float ci = smoothstep(0.55, 0.85, fbm(vec2(uv.x*0.25, uv.y*1.6) + w*2.0)) * (1.0 - cloudCover) * 0.35; // cirrus
    col = mix(col, cloudCol * (0.9 + 0.1*sunUp), ci * smoothstep(0.05, 0.3, y));
    col = mix(col, cc, cov * smoothstep(0.0, 0.1, y));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const GRADE = { uniforms: { tDiffuse: { value: null }, sat: { value: 1.05 }, contrast: { value: 1.04 }, vignette: { value: 0.25 }, lift: { value: new THREE.Vector3(0, 0, 0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float sat, contrast, vignette; uniform vec3 lift; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722)); c.rgb=mix(vec3(l),c.rgb,sat); c.rgb=(c.rgb-0.18)*contrast+0.18+lift; float v=1.0-vignette*pow(length(vUv-0.5)*1.25,2.2); c.rgb*=v; gl_FragColor=c; }' };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const g = gfx();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.06, 12000);
    this.scene.add(this.camera);
    // licht
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5d6b3c, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.04;
    // lucht
    this.skyU = { sunDir: { value: new THREE.Vector3(0.3, 0.6, 0.2) }, sunColor: { value: new THREE.Color(1, 0.95, 0.85) }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, groundCol: { value: new THREE.Color(0x404535) }, cloudCol: { value: new THREE.Color(1, 1, 1) }, cloudCover: { value: 0.35 }, time: { value: 0 }, night: { value: 0 }, moonPhase: { value: 0.5 }, sunSize: { value: 0.00025 }, haze: { value: 0.3 } };
    this.skyMat = new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.skyMat); this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(r); this.envTime = -999;
    this.scene.fog = new THREE.Fog(0xcfe2f3, 400, 6000);
    this.applyProfile();
    addEventListener('resize', () => this.resize());
  }
  applyProfile() {
    const g = gfx(), r = this.renderer; this.g = g;
    this.resScale = this.resScale || 1; r.setPixelRatio(Math.min(devicePixelRatio || 1, g.pixelRatio) * this.resScale); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = g.shadows > 0; this.sun.castShadow = g.shadows > 0;
    if (g.shadows) { this.sun.shadow.mapSize.set(g.shadows, g.shadows); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } const ext = g.shadows >= 4096 ? 160 : g.shadows >= 2048 ? 120 : 80; Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 1500 }); this.sun.shadow.camera.updateProjectionMatrix(); }
    this.camera.far = g.view + 3000; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.composer = null; }
    if (g.pixelRatio >= 1 || g.smaa) {
      const size = r.getDrawingBufferSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: r.capabilities.isWebGL2 ? 4 : 0 });
      const c = new EffectComposer(r, rt); c.setPixelRatio(1); c.setSize(size.x, size.y);
      c.addPass(new RenderPass(this.scene, this.camera));
      if (g.gtao) { try { this.gtao = new GTAOPass(this.scene, this.camera, size.x, size.y); this.gtao.output = GTAOPass.OUTPUT.Default; this.gtao.blendIntensity = 0.85; this.gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.5, thickness: 1.0, scale: 1.0 }); c.addPass(this.gtao); } catch (e) { console.warn('GTAO niet beschikbaar', e); } }
      if (g.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.45, 0.93); c.addPass(this.bloom); } else this.bloom = null;
      c.addPass(new OutputPass());
      if (g.grade) { this.gradePass = new ShaderPass(GRADE); c.addPass(this.gradePass); }
      if (g.smaa && !r.capabilities.isWebGL2) c.addPass(new SMAAPass(size.x, size.y));
      this.composer = c;
    }
  }
  // 7.0: dynamische resolutie: schaal 0,5–1 op de pixelverhouding van het profiel (zonder de postprocessing opnieuw op te bouwen)
  setResScale(f) { f = Math.max(0.5, Math.min(1, f)); if (Math.abs(f - (this.resScale || 1)) < 0.02) return; this.resScale = f; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.g.pixelRatio) * f); this.resize(); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight, false); if (this.composer) { const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.composer.setSize(s.x, s.y); if (this.gtao) this.gtao.setSize(s.x, s.y); } }
  // atmosfeer bijwerken vanuit zonnestand + weer
  setAtmosphere(sunDir, w, gameTime) {
    const el = sunDir.y; const day = clamp(el * 4 + 0.25, 0, 1), sunset = clamp(1 - Math.abs(el - 0.05) * 6, 0, 1), night = clamp(-el * 6, 0, 1);
    const ov = w.cloud ?? 0.3, dark = w.darkness ?? 0;
    const zen = new THREE.Color(0.16, 0.34, 0.72).lerp(new THREE.Color(0.02, 0.035, 0.08), night).lerp(new THREE.Color(0.42, 0.45, 0.5), ov * 0.75 * (1 - night));
    const hor = new THREE.Color(0.66, 0.77, 0.9).lerp(new THREE.Color(0.98, 0.58, 0.32), sunset * (1 - ov * 0.6)).lerp(new THREE.Color(0.06, 0.08, 0.14), night).lerp(new THREE.Color(0.62, 0.64, 0.67), ov * 0.7 * (1 - night));
    zen.multiplyScalar(1 - dark * 0.6); hor.multiplyScalar(1 - dark * 0.55);
    const sunCol = new THREE.Color(1, 0.96, 0.88).lerp(new THREE.Color(1, 0.55, 0.25), sunset);
    const U = this.skyU; U.sunDir.value.copy(sunDir); U.zenith.value.copy(zen); U.horizon.value.copy(hor); U.sunColor.value.copy(sunCol).multiplyScalar(night > 0.5 ? 0 : 1);
    U.cloudCover.value = ov; U.night.value = night; U.time.value = gameTime; U.haze.value = (w.fog ?? 0) * 0.8 + 0.2;
    U.cloudCol.value.setRGB(1, 1, 1).lerp(new THREE.Color(0.45, 0.47, 0.5), ov * 0.6 + dark * 0.3).lerp(new THREE.Color(0.08, 0.09, 0.12), night).lerp(new THREE.Color(1, 0.7, 0.55), sunset * 0.5);
    U.groundCol.value.copy(hor).multiplyScalar(0.45);
    // licht
    const sunI = Math.max(0, el) > 0 ? (2.2 + 1.4 * day) * (1 - ov * 0.75) * (1 - dark * 0.6) : 0;
    this.sun.color.copy(sunCol); this.sun.intensity = sunI * clamp(el * 8, 0, 1);
    const moon = night * 0.35 * (1 - ov * 0.7);
    if (el < 0.02) { this.sun.color.setRGB(0.6, 0.68, 0.95); this.sun.intensity = Math.max(this.sun.intensity, moon); }
    this.hemi.color.copy(zen).lerp(new THREE.Color(1, 1, 1), 0.35); this.hemi.groundColor.setRGB(0.32, 0.3, 0.24).multiplyScalar(0.3 + day * 0.7);
    this.hemi.intensity = (0.35 + day * 0.75) * (1 - dark * 0.4) + night * 0.12;
    this.renderer.toneMappingExposure = 0.95 + night * 0.45 + ov * 0.1;
    // mist
    const fogCol = hor.clone().lerp(zen, 0.15);
    this.scene.fog.color.copy(fogCol);
    const vis = w.visibility ?? 20000; const view = this.g.view;
    this.scene.fog.near = Math.min(view * 0.15, vis * 0.08); this.scene.fog.far = Math.min(view * this.g.fog, vis);
    this.sunDirV = sunDir; this.nightF = night; this.dayF = day;
  }
  updateEnv(force) {
    const sig = (this.nightF || 0) * 4 + (this.dayF || 0) * 2 + (this.skyU.cloudCover.value || 0); // licht-'handtekening'
    if (!force && performance.now() - this.envTime < 8000 && Math.abs(sig - (this.envSig ?? -9)) < 0.12) return;
    this.envTime = performance.now(); this.envSig = sig;
    const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 1; if (old) old.dispose();
  }
  followSun(target) { const d = this.skyU.sunDir.value; const p = d.y > 0.02 ? d : new THREE.Vector3(-d.x, 0.6, -d.z).normalize(); this.sun.position.copy(target).addScaledVector(p, 600); this.sun.target.position.copy(target); this.sun.target.updateMatrixWorld(); }
  // 8.0 (P3): scherptediepte voor de fotomodus. Eigen composer (RenderPass + Bokeh + Output), los van het grafische profiel.
  setDof(o) { this.dof = o && o.on ? o : null; }
  dofComposer() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this._dofC && this._dofC.w === s.x && this._dofC.h === s.y) return this._dofC;
    if (this._dofC) { this._dofC.c.renderTarget1.dispose(); this._dofC.c.renderTarget2.dispose(); this._dofC.bokeh.renderTargetDepth?.dispose(); }
    const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType });
    const c = new EffectComposer(this.renderer, rt); c.setPixelRatio(1); c.setSize(s.x, s.y); c.addPass(new RenderPass(this.scene, this.camera));
    const bokeh = new BokehPass(this.scene, this.camera, { focus: 30, aperture: 0.0004, maxblur: 0.012 }); c.addPass(bokeh); c.addPass(new OutputPass());
    if (this.gradePass) c.addPass(new ShaderPass(GRADE));
    this._dofC = { c, bokeh, w: s.x, h: s.y }; return this._dofC;
  }
  render() {
    this.sky.position.copy(this.camera.position);
    if (this.dof) { const D = this.dofComposer(), u = D.bokeh.uniforms; u.focus.value = this.dof.focus; u.aperture.value = this.dof.aperture; u.maxblur.value = this.dof.maxblur; D.c.render(); return; }
    // 9.0: automatische oogaanpassing (gemeten op het echte beeld, centrumgewogen); vermenigvuldigt de belichting van de scène
    const ea = this.eye || (this.eye = new EyeAdapt()), base = this.renderer.toneMappingExposure, on = settings.autoExposure !== false && !this.photoLock;
    if (on) this.renderer.toneMappingExposure = base * ea.k;
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    if (on) ea.meter(this.renderer); this.renderer.toneMappingExposure = base;
  }
  info() { return this.renderer.info; }
}

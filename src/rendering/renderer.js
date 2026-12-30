// Renderer: WebGL2 + HDR-pijplijn (MSAA-rendertarget, GTAO, bloom, SMAA, kleurcorrectie), lucht, zon, omgevingsbelichting.
import * as THREE from 'three';
import { createStableLights } from './stableLights.js';
import { DIST_CULL } from './distCull.js';
import { enableShadowLayer } from './shadowProxy.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { gfx, settings } from '../core/settings.js';
import { EyeAdapt } from './eyeAdapt.js';
import { POST100_GLSL, postParams, postAfter } from './post100.js';
import { TAAPass, taaBegin, taaEnd, taaOn } from './taa.js';
import { clamp, lerp } from '../core/util.js';
import { GODRAY_GLSL, godrayParams, bloomCap } from './godrays.js';
import { NIGHT_GLSL, nightSky, moonLight } from './nightSky.js';
import { shadowCenter } from './shadows.js';
import { SKYPASS_FS, ATMO_GLSL, OVB, atmosphereJS, sunTransmitJS, FOGH, installHeightFog, fogVariation } from './atmosphere.js';

const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`;
const SKY_FS = `
uniform vec3 sunDir, sunColor, zenith, horizon, groundCol, cloudCol; uniform float cloudCover, time, night, moonPhase, sunSize, haze;
varying vec3 vDir;
${NIGHT_GLSL}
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
  // 10.0: sterren (vast aan de hemel, draaien met de sterrentijd), Melkweg en maan met echte positie en fase (nightSky.js)
  col += nightSkyCol(d, time, night, 1.0 - cloudCover * 0.92);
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

// 9.0 fase 3: hemelkoepel voor de fysieke lucht: neemt de lage-resolutiepass (atmosfeer + volumetrische wolken) over en tekent
// zon, maan en sterren op volle resolutie, gedempt met de wolkentransmissie (alfa). DIRECT: zelf rekenen (voor de omgevingskaart).
const SKY2_FS = `
uniform sampler2D tSky; uniform vec2 uRes; uniform vec3 sunDir, sunColor; uniform float night, time, sunSize, camH, skyExp, turb, overcast; uniform vec3 cloudTint;
varying vec3 vDir;
${NIGHT_GLSL}
#ifdef DIRECT
${ATMO_GLSL}
#endif
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 d = normalize(vDir); vec3 col; float T;
#ifdef DIRECT
  vec3 sd = normalize(sunDir); vec3 rdA = normalize(vec3(d.x, max(d.y, 0.0005), d.z)); col = atmosphere(rdA, sd, camH, turb) * 22.0 * skyExp * (1.0 - night * 0.97) + vec3(0.002, 0.003, 0.006) * night;
  { vec3 gP = vec3(dot(col, vec3(0.3, 0.59, 0.11))); vec3 gC = vec3(dot(atmosphere(vec3(0.0, 1.0, 0.0), sd, camH, turb), vec3(0.3, 0.59, 0.11)) * 22.0 * skyExp * 1.25 * (1.0 + 1.4 * max(rdA.y, 0.0)) / 2.4 * (1.0 - night * 0.97)); col = mix(col, mix(gP, gC * (1.0 + ${OVB.toFixed(2)} * smoothstep(0.6, 0.95, overcast)), smoothstep(0.4, 0.9, overcast)) * cloudTint * 1.1, min(1.0, overcast * 0.85 + 0.3 * smoothstep(0.6, 0.9, overcast))); } // 9.7: CIE-bewolkt
  vec3 amb = atmosphere(vec3(0.0, 1.0, 0.0), sd, camH, turb) * 22.0 * skyExp * 1.6; amb = mix(amb, vec3(dot(amb, vec3(0.3, 0.59, 0.11))), smoothstep(0.4, 0.9, overcast)) * (1.0 + ${OVB.toFixed(2)} * smoothstep(0.6, 0.95, overcast)); vec4 c = clouds(vec3(0.0, camH, 0.0), d, sd, sunColor * skyExp * (1.0 - night), amb * cloudTint, 0.5);
  col = col * c.a + c.rgb * cloudTint; T = c.a; if (d.y < 0.0) col *= mix(1.0, 0.5, clamp(-d.y * 8.0, 0.0, 1.0));
#else
  vec4 s = texture2D(tSky, gl_FragCoord.xy / uRes); col = s.rgb; T = s.a;
#endif
  float sd2 = max(dot(d, normalize(sunDir)), 0.0);
  float disk = smoothstep(1.0 - sunSize, 1.0 - sunSize * 0.6, sd2) * (1.0 - smoothstep(0.6, 0.9, overcast)); col += sunColor * disk * 40.0 * T * smoothstep(-0.01, 0.01, d.y);
  col += nightSkyCol(d, time, night, T); // 10.0: sterren, Melkweg, maan (nightSky.js)
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// 9.8: kleurcorrectie ook op hoog/ultra/M4-kwaliteit (natuurlijker contrast, mild vignet); zelfde waarden in rendererGPU
const GRADE = { uniforms: { tDiffuse: { value: null }, sat: { value: 1.04 }, contrast: { value: 1.07 }, vignette: { value: 0.18 }, lift: { value: new THREE.Vector3(0, 0, 0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float sat, contrast, vignette; uniform vec3 lift; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722)); c.rgb=mix(vec3(l),c.rgb,sat); c.rgb=(c.rgb-0.18)*contrast+0.18+lift; float v=1.0-vignette*pow(length(vUv-0.5)*1.25,2.2); c.rgb*=v; gl_FragColor=c; }' };

const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// 10.2: piepkleine geometrie met exact dezelfde vertex-indeling (attribuutnamen, itemSize, type, genormaliseerd, interleaving,
// instancing, index, groepen) als het origineel. WebGPU-pipelines hangen alleen van die indeling af, niet van de inhoud:
// zo kost de voorverwarming per shadercombinatie een paar bytes in plaats van een volledige kopie op de GPU.
export function miniGeometry(g, mat) {
  if (!g?.attributes || g.morphAttributes && Object.keys(g.morphAttributes).length) return null;
  const m = new THREE.BufferGeometry(); const ibs = new Map();
  for (const [k, a] of Object.entries(g.attributes)) {
    if (a.isInterleavedBufferAttribute) { const src = a.data; let ib = ibs.get(src);
      if (!ib) { ib = src.isInstancedInterleavedBuffer ? new THREE.InstancedInterleavedBuffer(new src.array.constructor(src.stride), src.stride, 1) : new THREE.InterleavedBuffer(new src.array.constructor(src.stride * 3), src.stride); ibs.set(src, ib); }
      m.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, a.itemSize, a.offset, a.normalized)); }
    else if (a.isInstancedBufferAttribute) m.setAttribute(k, new THREE.InstancedBufferAttribute(new a.array.constructor(a.itemSize), a.itemSize, a.normalized, a.meshPerAttribute));
    else if (a.array) m.setAttribute(k, new THREE.BufferAttribute(new a.array.constructor(a.itemSize * 3), a.itemSize, a.normalized));
    else return null;
  }
  if (g.index) m.setIndex(new THREE.BufferAttribute(new g.index.array.constructor([0, 1, 2]), 1));
  if (Array.isArray(mat)) { const used = new Set(g.groups.map(x => x.materialIndex ?? 0)); for (const i of used) if (i < mat.length && mat[i]) m.addGroup(0, 3, i); }
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); m.userData = { ...g.userData };
  return m;
}

// 10.2: eigenschappen die in WebGPU de shader of de pijplijnstatus veranderen (bij > 0: fysieke uitbreidingen aan/uit)
const PIPE_POS = new Set(['clearcoat', 'sheen', 'iridescence', 'transmission', 'anisotropy', 'dispersion', 'thickness', 'reflectivity', 'specularIntensity']);
const PIPE_FLAGS = ['normalMapType', 'combine', 'toneMapped', 'colorWrite', 'depthTest', 'depthFunc', 'stencilWrite', 'shadowSide', 'polygonOffset', 'alphaHash', 'forceSinglePass', 'blendSrc', 'blendDst', 'blendEquation', 'linewidth', ...PIPE_POS];
export class Renderer {
  // core: een al geïnitialiseerde WebGPURenderer (rendererGPU.js); zonder core: de klassieke WebGL2-renderer
  // 10.0 Seamless 2.0: opt.shared = bestaande WebGL/WebGPU-renderer van een andere wereld hergebruiken (zelfde context, canvas,
  // shaderprogramma's en geüploade texturen); deze wrapper heeft dan eigen scène, camera, lucht en postprocessing.
  constructor(canvas, core = null, opt = {}) {
    this.canvas = canvas; this.backend = opt.backend || (core ? 'webgpu' : 'webgl2'); this.shared = !!opt.shared;
    const g = gfx();
    if (!core) installHeightFog(); // 9.0: hoogtemist met zonnestrooiing voor alle materialen (WebGL: ShaderChunk)
    const g0 = gfx(); /* 10.2 Mobile Graphics: profielen met msaa die rechtstreeks op het canvas tekenen (zonder HDR-composer, pixelratio < 1)
       krijgen 4× MSAA op het canvas zelf; met composer zit MSAA al in de rendertarget (samples: 4). Geldt voor het canvas dat bij deze start
       gemaakt wordt; wie daarna naar zo'n profiel wisselt, krijgt het bij de volgende start. */
    this.renderer = core || new THREE.WebGLRenderer({ canvas, antialias: !!(g0.msaa && !(g0.pixelRatio >= 1 || g0.smaa)), powerPreference: 'high-performance', stencil: false });
    // 10.2 Freeze Prevention: WebGL-contextverlies (GPU-reset, driver, te veel geheugen, mobiel op de achtergrond). three.js
    // herstelt na 'webglcontextrestored' alleen zijn eigen toestand; eigen GPU-bronnen van de game (rendertargets, datatexturen,
    // fotoscans, post-processing) ontbreken dan – gemeten in 10.1: gebouwen, perron, ballast en AA weg. Daarom meldt de renderer
    // het aan het spel, dat de rit vanuit een momentopname op een nieuwe canvas herbouwt (main.js installGpuLoss).
    if (!core && canvas?.addEventListener) {
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = performance.now(); canvas.__rwLost = true; try { globalThis.dispatchEvent?.(new CustomEvent('rw:gpu-lost', { detail: { kind: 'webgl', reason: 'context lost' } })); } catch (x) { /* geen window */ } }, false);
      canvas.addEventListener('webglcontextrestored', () => { const ms = this.contextLost ? Math.round(performance.now() - this.contextLost) : null; this.contextLost = 0; /* __rwLost blijft: de rit wordt op een nieuwe canvas herbouwd */ try { globalThis.dispatchEvent?.(new CustomEvent('rw:gpu-restored', { detail: { kind: 'webgl', ms } })); } catch (x) { /* */ } }, false);
    }
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.type = THREE.PCFShadowMap; // r187: PCFSoftShadowMap is verwijderd (PCF is nu zacht)
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.06, 12000);
    this.scene.add(this.camera);
    // licht
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5d6b3c, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.04; enableShadowLayer(this.sun); /* 10.1 schaduwproxy's */
    // lucht
    this.skyU = { sunDir: { value: new THREE.Vector3(0.3, 0.6, 0.2) }, sunColor: { value: new THREE.Color(1, 0.95, 0.85) }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, groundCol: { value: new THREE.Color(0x404535) }, cloudCol: { value: new THREE.Color(1, 1, 1) }, cloudCover: { value: 0.35 }, time: { value: 0 }, night: { value: 0 }, moonPhase: { value: 0.5 }, sunSize: { value: 0.00025 }, haze: { value: 0.3 } };
    Object.assign(this.skyU, { uSkyR0: { value: new THREE.Vector3(1, 0, 0) }, uSkyR1: { value: new THREE.Vector3(0, 1, 0) }, uSkyR2: { value: new THREE.Vector3(0, 0, 1) }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, moonSun: { value: new THREE.Vector3(0, 1, 0) }, moonIllum: { value: 0 } }); // 10.0 nachthemel
    this.skyMat = this.makeSkyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.skyMat); this.envScene.add(this.envSky);
    this.pmrem = this.makePMREM(r); this.envTime = -999;
    this.scene.fog = new THREE.Fog(0xcfe2f3, 400, 6000);
    this.applyProfile();
    this._onResize = () => this.resize(); addEventListener('resize', this._onResize);
  }
  makeSkyMaterial() { return new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false }); }
  makePMREM(r) { return new THREE.PMREMGenerator(r); }
  applyProfile() {
    const g = gfx(), r = this.renderer; this.g = g;
    this.resScale = this.resScale || 1; r.setPixelRatio(Math.min(devicePixelRatio || 1, g.pixelRatio) * this.resScale); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = g.shadows > 0; this.sun.castShadow = g.shadows > 0;
    if (g.shadows) { this.sun.shadow.mapSize.set(g.shadows, g.shadows); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } const ext = this._shExt = g.shadows >= 4096 ? 160 : g.shadows >= 2048 ? 120 : 80; Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 1500 }); this.sun.shadow.camera.updateProjectionMatrix(); }
    this.camera.far = g.view + 3000; this.camera.updateProjectionMatrix();
    this.setupPhysSky(g);
    if (this.composer) { this.taa?.dispose(); this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.composer = null; } if (this.depthCopy) { this.depthCopy.dispose(); this.depthCopy = null; this._depthQuad?.dispose(); this._depthQuad = null; this.sceneDepth = null; }
    if (g.pixelRatio >= 1 || g.smaa) {
      const size = r.getDrawingBufferSize(new THREE.Vector2());
      const gr = !!(g.godrays ?? g.bloom), p100 = !!(g.ssr || g.motionBlur), taa = taaOn(g, settings); const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: r.capabilities.isWebGL2 ? 4 : 0, ...(gr || p100 || taa ? { depthTexture: new THREE.DepthTexture(size.x, size.y) } : {}) });
      const c = new EffectComposer(r, rt); c.setPixelRatio(1); c.setSize(size.x, size.y);
      /* 10.0: diepte van de scène vastleggen (de buffers wisselen per pass).
         10.1-fix: de diepte meteen na de scènepass kopiëren naar een eigen float-target dat geen enkele latere pass als schrijfbuffer
         gebruikt. Vroeger wezen TAA, natte reflecties/bewegingsonscherpte, GTAO en lichtstralen naar de dieptetextuur van de
         composerbuffer zelf; de volgende schermvullende pass (post100) tekende in diezelfde MSAA-buffer met diepte 0, en bij het
         oplossen van de MSAA kwam die 0 in de dieptetextuur. Gevolg (gemeten, tests/e2e/depth101.cjs): GTAO zonder werking (vlakke
         AO-buffer) en lichtstralen zonder geldige luchtdetectie in elk profiel met post100 (Gemiddeld en hoger). */
      { const rp = new RenderPass(this.scene, this.camera), rr = rp.render.bind(rp);
        const dc = this.depthCopy = rt.depthTexture && r.extensions.has('EXT_color_buffer_float') ? new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }) : null;
        const dq = dc ? new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tD: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D tD; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tD, vUv).r, 0.0, 0.0, 1.0); }', depthTest: false, depthWrite: false })) : null;
        this._depthQuad = dq;
        rp.render = (ren, wb, rb, dt, mask) => { rr(ren, wb, rb, dt, mask);
          if (dc && rb.depthTexture) { const prev = ren.getRenderTarget(); dq.material.uniforms.tD.value = rb.depthTexture; ren.setRenderTarget(dc); dq.render(ren); ren.setRenderTarget(prev); this.sceneDepth = dc.texture; } else this.sceneDepth = rb.depthTexture; };
        c.addPass(rp); }
      if (taa) { this.taa = new TAAPass(() => this.sceneDepth); c.addPass(this.taa); this.taaSt = { pass: this.taa }; } else { this.taa = null; this.taaSt = null; } // 10.0 RC2: temporele AA (taa.js)
      if (p100) { const pp = new ShaderPass(POST100_GLSL), rd = pp.render.bind(pp); pp.render = (ren, wb, rb, dt, mask) => { pp.uniforms.tDepth.value = this.sceneDepth; rd(ren, wb, rb, dt, mask); }; this.p100 = pp; c.addPass(pp); } else this.p100 = null; // 10.0 natte reflecties + bewegingsonscherpte
      if (g.gtao) { try { this.gtao = new GTAOPass(this.scene, this.camera, size.x, size.y); this.gtao.output = GTAOPass.OUTPUT.Default; this.gtao.blendIntensity = 0.85; this.gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.5, thickness: 1.0, scale: 1.0 });
          // 10.1: diepte van de hoofdpass hergebruiken (normalen uit diepte, officiële GTAOPass-modus) i.p.v. de hele scène een tweede
          // keer te tekenen met MeshNormalMaterial (≈ zelfde aantal draw calls als de hoofdpass). Alleen als die diepte bestaat.
          if (rt.depthTexture) { const G = this.gtao, gr0 = G.render.bind(G); let cur = null;
            G.render = (ren, wb, rb, dt, mask) => { const d = this.sceneDepth || rb.depthTexture; if (d && d !== cur) { if (cur === null) { G.setGBuffer(d); G.normalRenderTarget?.dispose(); } else { G.depthTexture = d; G.gtaoMaterial.uniforms.tDepth.value = d; G.pdMaterial.uniforms.tDepth.value = d; G.depthRenderMaterial.uniforms.tDepth.value = d; } cur = d; } gr0(ren, wb, rb, dt, mask); };
            this.gtaoReuseDepth = true; }
          c.addPass(this.gtao); } catch (e) { console.warn('GTAO niet beschikbaar', e); } }
      if (gr) { const gp = new ShaderPass(GODRAY_GLSL); const rd = gp.render.bind(gp); gp.render = (ren, wb, rb, dt, mask) => { gp.uniforms.tDepth.value = this.sceneDepth || rb.depthTexture; rd(ren, wb, rb, dt, mask); }; this.godray = gp; c.addPass(gp); } else this.godray = null; // 9.0 lichtstralen
      if (g.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.45, 0.93); c.addPass(this.bloom);
        const hp = this.bloom.materialHighPassFilter; hp.uniforms.maxLum = { value: 1e4 }; /* 9.6.2: HDR-grens van de bloom-invoer (zie bloomCap) */
        hp.fragmentShader = hp.fragmentShader.replace('uniform float smoothWidth;', 'uniform float smoothWidth; uniform float maxLum;').replace('float v = luminance( texel.xyz );', 'float v = luminance( texel.xyz ); texel.rgb *= min( 1.0, maxLum / max( v, 1e-4 ) ); v = min( v, maxLum );'); hp.needsUpdate = true; } else this.bloom = null;
      c.addPass(new OutputPass());
      if (g.grade) { this.gradePass = new ShaderPass(GRADE); c.addPass(this.gradePass); }
      if (g.smaa && !r.capabilities.isWebGL2) c.addPass(new SMAAPass(size.x, size.y));
      this.composer = c;
    }
  }
  // 9.0 fase 3: fysieke lucht + volumetrische wolken (profielen met clouds > 0); anders blijft de 8.x-lucht (goedkoop) actief
  setupPhysSky(g) {
    const steps = g.clouds ?? 0;
    if (!steps) { if (this.phys) { this.sky.material = this.skyMat; this.envSky.material = this.skyMat; this.phys.rt.dispose(); this.phys.rt2.dispose(); this.phys = null; } return; }
    if (!this.phys) {
      const U = { moonDir: this.skyU.moonDir, moonIllum: this.skyU.moonIllum, sunDir: this.skyU.sunDir, sunColor: { value: new THREE.Color(1, 0.95, 0.85) }, night: this.skyU.night, time: this.skyU.time, overcast: { value: 0 }, camH: { value: 50 }, skyExp: { value: 1 }, turb: { value: 1 }, cloudTint: { value: new THREE.Color(1, 1, 1) },
        cBase: { value: 1400 }, cTop: { value: 3600 }, cCover: { value: 0.4 }, cDens: { value: 1 }, cSteps: { value: steps }, cTime: { value: 0 }, cWind: { value: new THREE.Vector2(7, 2.5) }, tPrev: { value: null }, uBlend: { value: 1 }, uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, frame: { value: 0 } };
      const passMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: QUAD_VS, fragmentShader: SKYPASS_FS, depthTest: false, depthWrite: false });
      const scene = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), passMat); quad.frustumCulled = false; scene.add(quad);
      const domeU = { ...U, tSky: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, sunSize: this.skyU.sunSize, uSkyR0: this.skyU.uSkyR0, uSkyR1: this.skyU.uSkyR1, uSkyR2: this.skyU.uSkyR2, moonDir: this.skyU.moonDir, moonSun: this.skyU.moonSun, moonIllum: this.skyU.moonIllum };
      const dome = new THREE.ShaderMaterial({ uniforms: domeU, vertexShader: SKY_VS, fragmentShader: SKY2_FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
      const envU = { ...domeU, cSteps: { value: 6 } };
      const env = new THREE.ShaderMaterial({ uniforms: envU, defines: { DIRECT: 1 }, vertexShader: SKY_VS, fragmentShader: SKY2_FS, side: THREE.BackSide, depthWrite: false, fog: false });
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), rt2 = rt.clone();
      this.phys = { U, domeU, envU, passMat, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), dome, env, rt, rt2, frame: 0, prevQ: new THREE.Quaternion(), fresh: true };
    }
    this.phys.U.cSteps.value = steps; this.sky.material = this.phys.dome; this.envSky.material = this.phys.env; this.resizePhys();
  }
  resizePhys() { if (!this.phys) return; const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.phys.domeU.uRes.value.copy(s); const w = Math.max(4, Math.ceil(s.x / 3)), h = Math.max(4, Math.ceil(s.y / 3)); this.phys.rt.setSize(w, h); this.phys.rt2.setSize(w, h); this.phys.fresh = true; }
  renderSkyPass() {
    const P = this.phys, r = this.renderer, cam = this.camera; P.U.uInvProj.value.copy(cam.projectionMatrixInverse); P.U.uCamW.value.copy(cam.matrixWorld); P.U.camH.value = Math.max(2, cam.position.y);
    P.U.frame.value = (P.frame = (P.frame + 1) % 64); FOGH.h.z = cam.position.y - 40;
    // accumulatie alleen als de camera nauwelijks draaide (anders sporen); bij een sprong of resize: vers beeld
    const turn = P.prevQ.angleTo(cam.quaternion); P.prevQ.copy(cam.quaternion); P.U.uBlend.value = P.fresh || turn > 0.02 ? 1 : turn > 0.004 ? 0.6 : 0.3; P.fresh = false;
    const tmp = P.rt; P.rt = P.rt2; P.rt2 = tmp; P.U.tPrev.value = P.rt2.texture;
    const prev = r.getRenderTarget(), tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(P.rt); r.render(P.scene, P.cam); r.setRenderTarget(prev); r.toneMapping = tm; P.domeU.tSky.value = P.rt.texture;
  }
  // 7.0: dynamische resolutie: schaal 0,5–1 op de pixelverhouding van het profiel (zonder de postprocessing opnieuw op te bouwen)
  setResScale(f) { f = Math.max(0.5, Math.min(1, f)); if (Math.abs(f - (this.resScale || 1)) < 0.02) return; this.resScale = f; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.g.pixelRatio) * f); this.resize(); }
  resize() { this.resizePhys(); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight, false); if (this.composer) { const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.composer.setSize(s.x, s.y); this.depthCopy?.setSize(s.x, s.y); if (this.gtao) this.gtao.setSize(s.x, s.y); } }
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
    const moon = night * 0.35 * (0.25 + 0.75 * (this.moonL ?? 0.5)) * (1 - ov * 0.7); // 10.0: fase en hoogte van de echte maan (rest: hemelgloed/lichtvervuiling)
    if (el < 0.02) { this.sun.color.setRGB(0.6, 0.68, 0.95); this.sun.intensity = Math.max(this.sun.intensity, moon); }
    this.hemi.color.copy(zen).lerp(new THREE.Color(1, 1, 1), 0.35); this.hemi.groundColor.setRGB(0.32, 0.3, 0.24).multiplyScalar(0.3 + day * 0.7);
    // 10.0 lichtbalans: bij heldere hemel komt ~80-85 % van de verlichting rechtstreeks van de zon (schaduw/zon ≈ 1:5);
    // bij bewolking blijft het diffuse hemellicht. clr = mate van 'heldere zon' (0 bij bewolking, nacht, lage zon)
    const clr = day * (1 - smooth01((ov - 0.45) / 0.4)) * clamp(el * 5, 0, 1); this.clearSun = clr;
    this.hemi.intensity = ((0.35 + day * 0.75) * (1 - dark * 0.4) + night * 0.12) * (1 - (this.g.lightBal ?? 0.38) * clr);
    this.sun.intensity *= 1 + 0.12 * clr; if (this.scene.environment) this.scene.environmentIntensity = this.envIntensity();
    this.renderer.toneMappingExposure = 0.95 + night * 0.45 + ov * 0.1;
    // mist
    const fogCol = hor.clone().lerp(zen, 0.15);
    this.scene.fog.color.copy(fogCol);
    const vis = w.visibility ?? 20000; const view = this.g.view;
    this.scene.fog.near = Math.min(view * 0.15, vis * 0.08); this.scene.fog.far = Math.min(view * this.g.fog, vis);
    if (this.phys) { // 9.0: kleuren uit hetzelfde atmosfeermodel als de lucht (mist, zon, wolken)
      const P = this.phys, sd = [sunDir.x, sunDir.y, sunDir.z], turb = 1 + (w.fog ?? 0) * 2.5 + ov * 0.5, camH = Math.max(2, this.camera.position.y);
      const tr = sunTransmitJS(sd, camH, turb); const sc = new THREE.Color(tr[0], tr[1], tr[2]); const scN = sc.clone().multiplyScalar(1 / Math.max(1e-3, Math.max(tr[0], tr[1], tr[2])));
      let hz = [0, 0, 0]; for (const a of [0, 1.57, 3.14, 4.71]) { const c = atmosphereJS([Math.cos(a) * 0.9995, 0.03, Math.sin(a) * 0.9995], sd, camH, turb); hz = hz.map((v, k) => v + c[k] * 22 / 4); }
      const up = atmosphereJS([0, 1, 0], sd, camH, turb); const ovb = 1 + OVB * smooth01((ov - 0.6) / 0.35); const gk = Math.min(1, Math.max(0, (ov - 0.4) / 0.5)), gs = gk * gk * (3 - 2 * gk); const grey = (hz[0] * 0.3 + hz[1] * 0.59 + hz[2] * 0.11) * (1 - gs) + (up[0] * 0.3 + up[1] * 0.59 + up[2] * 0.11) * 22 * 1.25 / 2.4 * 1.1 * gs * ovb; const ovm = Math.min(1, ov * 0.85 + 0.3 * smooth01((ov - 0.6) / 0.3)); // 9.7: zelfde CIE-horizon als de hemel bij zware bewolking
      const fc = new THREE.Color(hz[0] * (1 - ovm) + grey * ovm, hz[1] * (1 - ovm) + grey * ovm, hz[2] * (1 - ovm) + grey * ovm).multiplyScalar((1 - night * 0.97) * (1 - dark * 0.5)); fc.r += 0.004 * night; fc.g += 0.006 * night; fc.b += 0.012 * night;
      this.scene.fog.color.copy(fc);
      P.U.sunColor.value.copy(sc).multiplyScalar((night > 0.5 ? 0 : 1) * (1 - 0.9 * smooth01((ov - 0.7) / 0.25))); /* 9.7: zware bewolking: geen zonneschijf/warme gloed door het wolkendek */ P.U.overcast.value = ov; P.U.turb.value = turb; P.U.cCover.value = 0.22 + ov * 0.72; P.U.cDens.value = 1 + ov * 1.6 + dark * 1.5; P.U.cTime.value = gameTime;
      P.U.cloudTint.value.setRGB(1, 1, 1).lerp(new THREE.Color(0.55, 0.57, 0.6), ov * 0.5 + dark * 0.4);
      if (el > 0) this.sun.color.copy(scN).lerp(new THREE.Color(0.97, 0.98, 1), smooth01((ov - 0.5) / 0.4)); /* 9.7: bewolkt: diffuus, neutraal licht i.p.v. oranje lage zon */
      FOGH.h.x = 0.000035 + (w.fog ?? 0) * 0.0035 + ov * 0.00003; FOGH.h.y = 1 / 650; FOGH.sun.x = sd[0]; FOGH.sun.y = sd[1]; FOGH.sun.z = sd[2]; FOGH.sun.w = 0.55 * (1 - ov) * (1 - smooth01((ov - 0.6) / 0.3)) * clamp(el * 6, 0, 1);
      FOGH.sunCol.x = scN.r * 0.6; FOGH.sunCol.y = scN.g * 0.6; FOGH.sunCol.z = scN.b * 0.6;
      { const V = fogVariation(w.fog ?? 0, el, (w.wind ?? 0.3) * 15, 0.55 + 0.35 * Math.max(w.rain ?? 0, w.wet ?? 0)); FOGH.v.x = V.bank; FOGH.g.x = V.ground; // 10.0 mistbanken + grondmist
        const t = (gameTime || 0), ws = 1 + (w.wind ?? 0.3) * 6; FOGH.v.z = t * ws * 0.8; FOGH.v.w = t * ws * 0.3; } /* drift met de wind (m) */
    } else { FOGH.h.x = 0; FOGH.sun.w = 0; FOGH.v.x = 0; FOGH.g.x = 0; }
    this.sunDirV = sunDir; this.nightF = night; this.dayF = day; this.weatherFog = w.fog ?? 0;
  }
  updateEnv(force) {
    const sig = (this.nightF || 0) * 4 + (this.dayF || 0) * 2 + (this.skyU.cloudCover.value || 0); // licht-'handtekening'
    if (!force && performance.now() - this.envTime < 8000 && Math.abs(sig - (this.envSig ?? -9)) < 0.12) return;
    this.envTime = performance.now(); this.envSig = sig;
    const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = this.envIntensity(); if (old) old.dispose();
  }
  // 10.0: alleen wat deze wrapper zelf aanmaakte vrijgeven (render targets, omgevingskaart, schaduwkaart); de renderer zelf
  // blijft bestaan wanneer een andere wereld hem deelt (Seamless 2.0). Zonder delen roept de beller daarna renderer.dispose().
  // RC2: resize-luisteraar loskoppelen bij het einde van een rit (Game.dispose); anders houdt de closure de oude renderer + scène vast
  unlisten() { removeEventListener('resize', this._onResize); this.conv?.release?.(); } // 10.1-fix: ook de materiaalconverter (WebGPU) loslaten
  disposeOwn() { removeEventListener('resize', this._onResize); const T = (x) => { try { x?.dispose?.(); } catch (e) { /* al vrij */ } };
    T(this.envRT); this.envRT = null; T(this.sun?.shadow?.map); if (this.sun?.shadow) this.sun.shadow.map = null; T(this.composer?.renderTarget1); T(this.composer?.renderTarget2); T(this.depthCopy); T(this._depthQuad);
    for (const pass of this.composer?.passes || []) T(pass); T(this.phys?.rt); T(this.phys?.rt2); T(this.pmrem); T(this.offRT); this.offRT = null; T(this.pipe); }
  // 10.0 Seamless 2.0: scène vooraf compileren en texturen uploaden zonder te tekenen (KHR_parallel_shader_compile / async)
  // 10.2: shaders, geometrie en texturen van ALLE geladen objecten voorbereiden – ook die nu verborgen zijn (cabine-interieur,
  // exterieur-LOD's) of buiten het beeld van de startcamera vallen (alles achter de cabine, wat pas de volgcamera, drone of
  // perroncamera ziet). Anders gebeurt het compileren en uploaden synchroon bij de eerste camerawissel (meting 10.1: tot 4,4 s).
  // Werkwijze: zichtbaarheid en frustum culling tijdelijk uit, shaders parallel compileren (compileAsync, waar mogelijk
  // KHR_parallel_shader_compile), daarna één keer renderen in een klein, onzichtbaar beeld (64×64) zodat ook de buffers en
  // texturen op de GPU staan. Alles wordt exact hersteld. Alleen onder het laadscherm aangeroepen, begrensd in tijd.
  _warmTarget() { return new THREE.WebGLRenderTarget(64, 64); }
  _warmPrep() { /* WebGPU: materialen eerst omzetten (rendererGPU) */ }
  // 10.2 Freeze Prevention + Instant Loading: niet-blokkerende voorverwarming. compileAsync doorloopt de scène synchroon
  // bij de aanroep (WebGL én WebGPU in three r187: prepareAsync is leeg), dus verborgen en weggeknipte objecten worden
  // alleen tijdens die aanroep zichtbaar gezet en meteen hersteld: er wordt nooit een beeld met verborgen objecten getekend.
  // De shaders compileren daarna op de achtergrond (KHR_parallel_shader_compile / WebGPU-pijplijnen) terwijl de rit al loopt.
  // Geen volledige uploadrender meer (10.2 eerste versie): die laadde ook texturen/geometrie van alles wat (nog) niet zichtbaar
  // is (meting: +60 % GPU-texturen, +2 s laadtijd). Alleen texturen binnen `radius` m worden in tijdsblokjes van 6 ms geüpload.
  prewarmAll(maxMs = 8000, { radius = 400, sliceMs = 6 } = {}) {
    // 10.2 (geheugen): de wereld blijft onaangeroerd. WebGL2 compileert in compile() al élk object (ook verborgen). WebGPU
    // compileert alleen zichtbare objecten in beeld en maakt per object GPU-buffers en bindings aan: daarom per unieke
    // shadercombinatie (materiaal + instancing/skinning + attribuutindeling) één vervanger in een tijdelijke scène met dezelfde
    // lichten, mist en omgeving. Vroeger werden alle verborgen objecten zichtbaar gemaakt: +94 % geometrieën onder WebGPU (gemeten).
    const r = this.renderer; if (!r?.compileAsync && !r?.compile) return Promise.resolve({ n: 0 }); const near = []; const t0 = performance.now(); const out = {};
    this.camera.updateMatrixWorld(); const cp = this.camera.getWorldPosition(new THREE.Vector3()), wp = new THREE.Vector3(), R2 = radius * radius;
    let job = Promise.resolve(); const gl = !!r.isWebGLRenderer; let hidden = 0, culled = 0, reps = 0;
    try {
      this._stableL?.rescan(); this.stableLights(); /* alle lichten zichtbaar: hoogste telling vastleggen vóór het compileren */
      this._warmPrep();
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
      const effVis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      // shadersleutel: materialen met hetzelfde type, dezelfde aanwezige texturen en dezelfde vlaggen geven dezelfde shader (pijplijn);
      // eigen node-grafen, onBeforeCompile of eigen programmasleutels blijven per materiaal (uuid). Vroeger één vervanger per
      // materiaal: 450 vervangers op Keulen–Frankfurt, +330 MB piekgeheugen onder WebGPU (gemeten).
      const mkey = (m) => { if (!m) return '-'; let custom = m.onBeforeCompile && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile; const tx = [];
        for (const k in m) { const v = m[k]; if (v == null) continue; if (v.isTexture) tx.push(k + (v.isCubeTexture ? 'C' : v.isDataArrayTexture ? 'A' : v.isCompressedTexture ? 'K' : '') + (v.channel || '')); else if (v.isNode && k !== 'shadowPositionNode') custom = true; }
        if (custom || m.isShaderMaterial || m.isRawShaderMaterial || (m.customProgramCacheKey && m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey)) return m.uuid;
        return [m.type, tx.sort().join(','), m.transparent ? 't' : '', m.side, m.vertexColors ? 'v' : '', m.flatShading ? 'f' : '', m.alphaTest > 0 ? 'a' : '', m.alphaToCoverage ? 'c' : '', m.fog === false ? 'F' : '', m.wireframe ? 'w' : '', m.blending, m.depthWrite ? '' : 'd', m.dithering ? 'D' : '', m.premultipliedAlpha ? 'p' : '', m.sizeAttenuation === false ? 's' : '', m.defines ? JSON.stringify(m.defines) : '', ...PIPE_FLAGS.map((k) => { const v = m[k]; return v === undefined ? '' : typeof v === 'number' && PIPE_POS.has(k) ? (v > 0 ? 1 : 0) : String(v); })].join(':'); };
      const sig = (o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; const g = o.geometry; const at = g?.attributes ? Object.keys(g.attributes).sort().join(',') : '';
        return ms.map(mkey).join('+') + '|' + o.type + (o.isInstancedMesh ? 'I' : '') + (o.isSkinnedMesh ? 'S' : '') + (o.isBatchedMesh ? 'B' : '') + (o.morphTargetInfluences ? 'M' : '') + (o.receiveShadow ? 'r' : '') + (o.castShadow ? 'c' : '') + '|' + at + (g?.index ? 'x' : ''); };
      const covered = new Set(), todo = [], minis = [];
      this.scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.material || !o.geometry) return;
        const vis = effVis(o); const inView = vis && (!o.frustumCulled || (() => { try { return fr.intersectsObject(o); } catch (e) { return true; } })());
        if (!vis) hidden++; else if (!inView) culled++;
        if (!gl) todo.push(o); if (!inView) { if (r.initTexture) { o.getWorldPosition(wp); if (wp.distanceToSquared(cp) < R2) near.push(o); } } });
      // WebGL2: compile() van de echte scène (neemt alle objecten mee, laadt geen geometrie). WebGPU: alleen vervangers – ook voor wat
      // nu in beeld is –, want compileAsync op de echte scène maakt render-objecten met volledige GPU-buffers voor alles in de
      // laadcamera (gemeten Keulen–Frankfurt: 1443 i.p.v. 973 geometrieën); die krijgen hun buffers bij het eerste echte beeld.
      if (gl) job = r.compileAsync ? r.compileAsync(this.scene, this.camera) : Promise.resolve(r.compile(this.scene, this.camera));
      if (!gl) { const tmp = new THREE.Scene(); for (const k of ['fog', 'environment', 'environmentNode', 'fogNode', 'environmentIntensity', 'environmentRotation']) if (this.scene[k] !== undefined) tmp[k] = this.scene[k];
        const fwd = new THREE.Vector3(0, 0, -20).applyQuaternion(this.camera.quaternion).add(cp);
        for (const o of todo) { const k = sig(o); if (covered.has(k) || o.isSkinnedMesh || o.isBatchedMesh) continue; covered.add(k);
          const G = miniGeometry(o.geometry, o.material) || o.geometry;
          const P = o.isInstancedMesh ? new THREE.InstancedMesh(G, o.material, 1) : o.isPoints ? new THREE.Points(G, o.material) : o.isLineSegments ? new THREE.LineSegments(G, o.material) : o.isLine ? new THREE.Line(G, o.material) : new THREE.Mesh(G, o.material); if (G !== o.geometry) minis.push(G);
          P.position.copy(fwd); P.frustumCulled = false; P.castShadow = o.castShadow; P.receiveShadow = o.receiveShadow; if (o.morphTargetInfluences) { P.morphTargetInfluences = o.morphTargetInfluences.slice(); P.morphTargetDictionary = o.morphTargetDictionary; }
          tmp.add(P); reps++; }
        if (reps) { tmp.updateMatrixWorld(true); /* één aanroep (compileAsync van WebGPU is niet herintreedbaar: _precompilationState) */ job = Promise.resolve(r.compileAsync(tmp, this.camera, this.scene)).finally(() => { tmp.clear(); for (const g of minis) g.dispose(); }); } }
    } catch (e) { console.warn('prewarmAll', e?.message || e); out.err = String(e?.message || e).slice(0, 120); }
    out.syncMs = Math.round(performance.now() - t0); out.objects = culled; out.hidden = hidden; out.reps = reps; out.near = near.length;
    const texs = []; { const seen = new Set(); for (const o of near) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.isRenderTargetTexture && !seen.has(v)) { seen.add(v); texs.push(v); } } }
    const upload = () => new Promise((done) => { let i = 0; const step = () => { if (this._disposed) return done(); const t1 = performance.now(); try { while (i < texs.length && performance.now() - t1 < sliceMs) r.initTexture(texs[i++]); } catch (e) { out.texErr = String(e?.message || e).slice(0, 80); return done(); } if (i < texs.length && performance.now() - t0 < maxMs) setTimeout(step, 0); else done(); }; step(); });
    return Promise.all([Promise.race([job.then(() => { out.compileMs = Math.round(performance.now() - t0); }), new Promise((f) => setTimeout(f, maxMs))]), upload()]).then(() => {
      out.textures = texs.length; out.ms = Math.round(performance.now() - t0); out.programs = r.info?.programs?.length ?? null; out.geometries = r.info?.memory?.geometries ?? null; out.gpuTextures = r.info?.memory?.textures ?? null; return out;
    }).catch((e) => { out.err = String(e?.message || e).slice(0, 120); return out; });
  }
  async prewarm() { const r = this.renderer; this.camera.updateMatrixWorld(); if (r.compileAsync) await r.compileAsync(this.scene, this.camera); else r.compile?.(this.scene, this.camera);
    if (r.initTexture) { const seen = new Set(); let n = 0; this.scene.traverse((o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) for (const k in m) { const v = m[k]; if (v && v.isTexture && !seen.has(v)) { seen.add(v); try { r.initTexture(v); n++; } catch (e) { /* */ } } } }); if (n && (n & 31) === 0) await new Promise(f => setTimeout(f, 0)); } }
  envIntensity() { return 1 - 0.3 * (this.clearSun || 0); } // 10.0: minder hemel-IBL bij volle zon (zie lichtbalans)
  // 10.0: nachthemel bijwerken (maan, sterren) uit nightSky(); ook gebruikt door rendererGPU (zelfde uniforms)
  setNightSky(ns) { const U = this.skyU; U.uSkyR0.value.fromArray(ns.rows[0]); U.uSkyR1.value.fromArray(ns.rows[1]); U.uSkyR2.value.fromArray(ns.rows[2]); U.moonDir.value.fromArray(ns.moon); U.moonSun.value.fromArray(ns.sun); U.moonIllum.value = ns.illum; this.moonL = moonLight(ns); this.night = ns; }
  followSun(target) { const d = this.skyU.sunDir.value, m = this.skyU.moonDir.value; const p = d.y > 0.02 ? d : m.y > 0.08 ? m : new THREE.Vector3(-d.x, 0.6, -d.z).normalize(); /* 's nachts: schaduwen van de maan */ const g = this.g || {}, ext = this._shExt || 120, D = this._camDir || (this._camDir = new THREE.Vector3()); this.camera.getWorldDirection(D);
    const c = g.shadows ? shadowCenter(target, D, p, ext, g.shadows) : target; /* 10.0: vooruit geschoven + texel-stabiel (shadows.js) */
    this.sun.target.position.set(c.x, c.y, c.z); this.sun.position.copy(this.sun.target.position).addScaledVector(p, 600); this.sun.target.updateMatrixWorld(); }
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
  // 10.2: constant aantal lichten per type (stableLights.js) – geen hercompilatie van materialen bij een camerawissel
  _lightMake(T) { return T === 'Group' ? new THREE.Group() : new THREE[T](0xffffff, 0); }
  // 10.2: afstandsgrens voor fijne details (distCull.js); factor volgt de zichtafstand van het profiel (High = 1)
  distCull() { const v = gfx().view || 6500; this.camera.updateMatrixWorld(); const c = this.camera.getWorldPosition(this._dcP || (this._dcP = new THREE.Vector3())); this.distHidden = DIST_CULL.update(c, Math.min(1.4, Math.max(0.55, v / 6500))); }
  stableLights() { const S = this._stableL || (this._stableL = createStableLights(this.scene, (T) => this._lightMake(T))); S.update(); return S; }
  render() {
    this.stableLights(); this.distCull();
    { const I = this.renderer.info; I.autoReset = false; I.reset(); } // 9.0: draw calls/driehoeken over het hele frame (alle passes), niet alleen de laatste
    this.sky.position.copy(this.camera.position);
    if (this.phys) { this.camera.updateMatrixWorld(); this.renderSkyPass(); }
    if (this.dof) { const D = this.dofComposer(), u = D.bokeh.uniforms; u.focus.value = this.dof.focus; u.aperture.value = this.dof.aperture; u.maxblur.value = this.dof.maxblur; D.c.render(); return; }
    // 9.0: automatische oogaanpassing (gemeten op het echte beeld, centrumgewogen); vermenigvuldigt de belichting van de scène
    const ea = this.eye || (this.eye = new EyeAdapt()), base = this.renderer.toneMappingExposure, on = settings.autoExposure !== false && !this.photoLock;
    if (on) this.renderer.toneMappingExposure = base * ea.k;
    if (this.godray && this.composer) { const P = this._gp = godrayParams(this, this._gp); const u = this.godray.uniforms; u.sunUV.value.copy(P.uv); u.vis.value = P.vis * (settings.godrays === false ? 0 : 1); u.aspect.value = P.aspect; u.sunCol.value.copy(P.col); }
    if (this.bloom?.materialHighPassFilter?.uniforms.maxLum) this.bloom.materialHighPassFilter.uniforms.maxLum.value = bloomCap(this.nightF);
    if (this.p100) { const P = this._pp = postParams(this, settings, this._pp), u = this.p100.uniforms; u.invVP.value.copy(P.invVP); u.curVP.value.copy(P.curVP); u.prevVP.value.copy(P.prevVP); u.camPos.value.copy(this.camera.position); for (let i = 0; i < P.tp.length; i++) u.tp.value[i].copy(P.tp[i]);
      u.wet.value = this.g.ssr ? P.wet : 0; u.mb.value = P.mbNow; u.shutter.value = P.shutter; const s = this.renderer.getDrawingBufferSize(this._dbs || (this._dbs = new THREE.Vector2())); u.texel.value.set(1 / s.x, 1 / s.y); }
    if (this.taaSt && this.composer) { const s = this.renderer.getDrawingBufferSize(this._dbs || (this._dbs = new THREE.Vector2())); taaBegin(this.taaSt, this.camera, s.x, s.y); }
    try { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); } finally { if (this.taaSt && this.composer) taaEnd(this.taaSt, this.camera); }
    if (this._pp) postAfter(this._pp);
    if (on) ea.meter(this.renderer); this.renderer.toneMappingExposure = base; this.drawN = (this.drawN || 0) + 1;
  }
  exposureLive() { return settings.autoExposure !== false && !this.photoLock; } // 10.1: zie Game.awaitFirstExposure
  info() { return this.renderer.info; }
  // 9.0: rendererneutrale tellers (WebGL: render.calls, WebGPU: render.drawCalls)
  stats() { const i = this.renderer.info, R = i.render || {}; return { calls: R.calls ?? R.drawCalls ?? 0, triangles: R.triangles ?? 0, geometries: i.memory?.geometries ?? 0, textures: i.memory?.textures ?? 0 }; }
  gpuName() { try { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { return '?'; } }
  maxTextureSize() { return this.renderer.capabilities?.maxTextureSize || 4096; }
}

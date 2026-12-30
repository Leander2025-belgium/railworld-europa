// 9.0: WebGPU-renderer (three.js WebGPURenderer + TSL). Zelfde scène, camera, licht, mist en atmosfeerlogica als de
// WebGL2-renderer (subklasse van Renderer); alleen wat aan WebGL gebonden is, is vervangen:
//  - lucht: TSL-versie van de 8.x-lucht (atmosfeerkleur, zon, maan, sterren, twee wolkenlagen) – zie nodeMats.skyMaterial
//  - eigen shaders (fotoscan-triplanair, landgebruik + bodemdetail, plassen/sneeuw, wind, gevel-UV's, water) → node materials
//  - post-processing: RenderPipeline (scene-pass → GTAO → bloom → kleurcorrectie/vignet → tonemapping + sRGB)
//  - omgevingsbelichting: PMREM van de WebGPU-bundel
// Niet (nog) in WebGPU: de volumetrische wolkenpass van de fysieke lucht, scherptediepte in de fotomodus, automatische
// oogaanpassing en de hoogtemist met zonnestrooiing (WebGPU gebruikt de gewone afstandsmist). Zie LIMITATIONS.md.
import { uploadHookWebGPU, hardenDisposeWebGPU } from './gpuOnly.js';
import { _t } from '../core/i18n.js';
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Renderer } from './renderer.js';
import { gfx, settings } from '../core/settings.js';
import { EyeAdapt } from './eyeAdapt.js';
import { GODRAY_STEPS, GR, godrayParams, bloomCap } from './godrays.js';
import { skyMaterial, MatConverter, precipMaterial } from './nodeMats.js';
import { createPhysGPU, heightFogNode } from './physSkyGPU.js';
import { FOGH } from './atmosphere.js';
import { postParams, postAfter, post100TSL } from './post100.js';
import { taaOn, csmOn } from './taa.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';

export class RendererGPU extends Renderer {
  // 10.2 prewarmAll (renderer.js): WebGPU-rendertarget en eerst de materialen omzetten naar node materials (zoals elk beeld)
  _warmTarget() { return new THREE.RenderTarget(64, 64); }
  _lightMake(T) { return T === 'Group' ? new THREE.Group() : new THREE[T](0xffffff, 0); } // WebGPU-bouw van three (node-lichtbibliotheek kijkt naar de klasse)
  _warmPrep() { try { this.conv.sweep(this.scene); this.conv.update(); } catch (e) { /* omzetten gebeurt dan in het eerste beeld */ } }
  static async create(canvas) {
    const core = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    await core.init();
    uploadHookWebGPU(core); // 10.1: onUpload-callbacks ook onder WebGPU (schaduwproxy's geven hun CPU-kopie vrij)
    hardenDisposeWebGPU(core); // 10.1-fix: dispose() ruimt alles op, ook als één attribuut nooit een GPU-buffer kreeg
    if (!core.backend?.isWebGPUBackend) throw new Error(_t('WebGPURenderer koos de WebGL-backend (geen echte WebGPU)'));
    return new RendererGPU(canvas, core);
  }
  constructor(canvas, core, opt = {}) {
    super(canvas, core, { ...opt, backend: 'webgpu' }); this.conv = new MatConverter(this); this.frameN = 0;
    this.scene.fogNode = heightFogNode(this.scene.fog); // hoogtemist met zonnestrooiing (zelfde formule als WebGL2)
    this.adapterInfo = core.backend.device?.adapterInfo || null;
    // ?gpuOffscreen: niet naar het canvas presenteren maar naar een render target (headless tests: SwiftShader breekt bij canvaspresentatie)
    try { if (new URLSearchParams(location.search).has('gpuOffscreen')) this.setOffscreen(true); } catch (e) { /* geen location */ }
  }
  setOffscreen(on) {
    const r = this.renderer; if (this.offRT) { this.offRT.dispose(); this.offRT = null; }
    if (on) { const s = r.getDrawingBufferSize(new THREE.Vector2()); this.offRT = new THREE.RenderTarget(Math.max(1, s.x), Math.max(1, s.y)); r.setOutputRenderTarget(this.offRT); } else r.setOutputRenderTarget(null);
  }
  renderFrame() {
    const r = this.renderer, base = r.toneMappingExposure, sp = this.post?.scenePass, on = !!sp && settings.autoExposure !== false && !this.photoLock;
    const ea = this.eye || (this.eye = new EyeAdapt());
    if (this.godU) { const P = this._gp = godrayParams(this, this._gp), u = this.godU; u.uv.value.copy(P.uv); u.vis.value = P.vis * (settings.godrays === false ? 0 : 1); u.aspect.value = P.aspect; u.col.value.copy(P.col); }
    if (on) r.toneMappingExposure = base * ea.k; // automatische oogaanpassing (meting op de HDR-scènepass, asynchroon)
    if (this.bloomCapU) this.bloomCapU.value = bloomCap(this.nightF);
    if (this.p100) { const P = this._pp = postParams(this, settings, this._pp), u = this.p100; u.invVP.value.copy(P.invVP); u.curVP.value.copy(P.curVP); u.prevVP.value.copy(P.prevVP); u.camPos.value.copy(this.camera.position); for (let i = 0; i < P.tp.length; i++) u.tp[i].value.copy(P.tp[i]);
      u.wet.value = this.g.ssr ? P.wet : 0; u.mb.value = P.mbNow; u.shutter.value = P.shutter; const s = r.getDrawingBufferSize(this._dbs || (this._dbs = new THREE.Vector2())); u.texel.value.set(1 / s.x, 1 / s.y); }
    if (this.pipe) this.pipe.render(); else r.render(this.scene, this.camera);
    if (this._pp) postAfter(this._pp);
    if (on) ea.meterGPU(r, sp.renderTarget, r.toneMappingExposure, THREE.DataUtils); r.toneMappingExposure = base;
  }
  // 10.1: draait de automatische oogaanpassing (alleen met de nabewerkingsketen; zie Game.awaitFirstExposure)
  exposureLive() { return !!this.post?.scenePass && settings.autoExposure !== false && !this.photoLock; }
  // beeld teruglezen (fotomodus, tests): rendert één frame in een render target en geeft een 2D-canvas terug
  async capture() {
    const r = this.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()); let rt = this.offRT, temp = false;
    if (rt) { // offscreen: altijd een vers frame met de huidige camera (het laatst gerenderde frame kan ouder zijn)
      for (let i = 0; this._busy && i < 200; i++) await new Promise(f => setTimeout(f, 25));
      this.sky.position.copy(this.camera.position); if (this.phys) { this.camera.updateMatrixWorld(); this.renderSkyPass(); } this.conv.sweep(this.scene); this.conv.update(); r.setRenderTarget(rt); this.renderFrame(); r.setRenderTarget(null);
    }
    if (!rt) { rt = new THREE.RenderTarget(s.x, s.y); temp = true; r.setOutputRenderTarget(rt); r.setRenderTarget(rt); this.renderFrame(); r.setRenderTarget(null); r.setOutputRenderTarget(null); }
    const w = rt.width, h = rt.height; const px = await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h); if (temp) rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); const id = ctx.createImageData(w, h);
    const rowIn = px.length / h; for (let y = 0; y < h; y++) id.data.set(px.subarray(y * rowIn, y * rowIn + w * 4), y * w * 4); // rijen kunnen opgevuld zijn (256-byte uitlijning)
    for (let i = 3; i < id.data.length; i += 4) id.data[i] = 255; ctx.putImageData(id, 0, 0); return c;
  }
  makeSkyMaterial() { return skyMaterial(this.skyU); }
  makePMREM(r) { return new THREE.PMREMGenerator(r); }
  /* 10.1 Stability Engine 7.0: de omgevingskaart wordt in hetzelfde render target bijgewerkt (vaste textuur). Oorzaak van de bijna zwarte
     WebGPU-tunnelstarts (RC2: Bologna–Firenze, Praha–České Budějovice): een node-materiaal houdt de omgevingstextuur vast die bestond toen het
     gebouwd werd (EnvironmentNode → TextureNode.value). updateEnv() maakte elke 8 s een nieuw PMREM-target en gaf het oude vrij; materialen die
     niet opnieuw gebouwd werden, bemonsterden daarna een vrijgegeven (lege) textuur en verloren hun omgevingslicht. Met één vast target kan
     dat niet meer gebeuren. */
  updateEnv(force) {
    const sig = (this.nightF || 0) * 4 + (this.dayF || 0) * 2 + (this.skyU.cloudCover.value || 0);
    if (!force && performance.now() - this.envTime < 8000 && Math.abs(sig - (this.envSig ?? -9)) < 0.12) return;
    this.envTime = performance.now(); this.envSig = sig;
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, this.envRT ? { renderTarget: this.envRT } : {});
    if (this.scene.environment !== this.envRT.texture) this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = this.envIntensity();
  }
  // fysieke lucht + volumetrische wolken (WGSL-port, physSkyGPU.js); profielen zonder wolken houden de goedkope 8.x-lucht
  setupPhysSky(g) {
    const steps = g.clouds ?? 0;
    if (!steps) { if (this.phys) { this.sky.material = this.skyMat; this.envSky.material = this.skyMat; this.phys.rt.dispose(); this.phys.rt2.dispose(); this.phys = null; } return; }
    if (!this.phys) this.phys = createPhysGPU(this.renderer, this.skyU, steps);
    this.phys.U.cSteps.value = steps; this.sky.material = this.phys.dome; this.envSky.material = this.phys.env; this.envTime = -1e9; this.resizePhys();
  }
  resizePhys() { const P = this.phys; if (!P) return; const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); const w = Math.max(4, Math.ceil(s.x / 3)), h = Math.max(4, Math.ceil(s.y / 3)); P.rt.setSize(w, h); P.rt2.setSize(w, h); P.fresh = true; }
  renderSkyPass() {
    const P = this.phys, r = this.renderer, cam = this.camera; P.U.uInvProj.value.copy(cam.projectionMatrixInverse); P.U.uCamW.value.copy(cam.matrixWorld); P.U.camH.value = Math.max(2, cam.position.y);
    P.U.frame.value = (P.frame = (P.frame + 1) % 64); FOGH.h.z = cam.position.y - 40;
    const turn = P.prevQ.angleTo(cam.quaternion); P.prevQ.copy(cam.quaternion); P.U.uBlend.value = P.fresh || turn > 0.02 ? 1 : turn > 0.004 ? 0.6 : 0.3; P.fresh = false;
    const tmp = P.rt; P.rt = P.rt2; P.rt2 = tmp; P.prevNode.value = P.rt2.texture;
    const prev = r.getRenderTarget(); r.setRenderTarget(P.rt); P.quad.render(r); r.setRenderTarget(prev); P.domeNode.value = P.rt.texture;
  }
  applyProfile() {
    const g = gfx(), r = this.renderer; this.g = g;
    this.resScale = this.resScale || 1; r.setPixelRatio(Math.min(devicePixelRatio || 1, g.pixelRatio) * this.resScale); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = g.shadows > 0; this.sun.castShadow = g.shadows > 0;
    if (g.shadows) { this.sun.shadow.mapSize.set(g.shadows, g.shadows); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } const ext = this._shExt = g.shadows >= 4096 ? 160 : g.shadows >= 2048 ? 120 : 80; Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 1500 }); this.sun.shadow.camera.updateProjectionMatrix(); }
    this.camera.far = g.view + 3000; this.camera.updateProjectionMatrix();
    /* RC2+: cascaded shadow maps (3 cascades tot 900 m) in de profielen Ultra/Cinematic/Foto/Extreem: scherpe schaduwen dichtbij én schaduwen
       van gebouwen, bomen en treinen tot op grote afstand. Zonder CSM eindigt de schaduw na ±160 m (één schaduwkaart rond de camera). */
    const wantCsm = csmOn(g, settings); if (wantCsm && !this._csm) { try { this._csm = new CSMShadowNode(this.sun, { cascades: 3, maxFar: 900, mode: 'practical', lightMargin: 150 }); this.sun.shadow.shadowNode = this._csm; } catch (e) { console.warn('CSM', e.message); this._csm = null; } }
    else if (!wantCsm && this._csm) { this.sun.shadow.shadowNode = null; this._csm.dispose?.(); this._csm = null; }
    else if (this._csm && this._csm.camera) this._csm.updateFrustums();
    this.csmActive = !!this._csm;
    this.setupPhysSky(g); this.buildPipeline(g);
  }
  buildPipeline(g) {
    if (this.pipe) { this.post?.traa?.dispose?.(); this.pipe.dispose?.(); this.pipe = null; }
    const { pass, mrt, output, normalView, uniform, vec3, vec4, float, dot, mix, pow, length, screenUV, clamp } = TSL;
    /* 10.1: ook in Laag/Zeer laag een (goedkope) scènepass: de automatische oogaanpassing meet op die pass. Vroeger renderden die profielen
       rechtstreeks, bleef de belichtingsfactor op 1 en was elke tunnel in WebGPU ±30 % donkerder dan in WebGL2 (dat op het canvas meet). */
    // 10.0 RC2: één MRT voor GTAO (normalen) en TAA (snelheid per object); TRAANode (three.js-addon) doet jitter, terugprojectie en clipping
    const wantAO = !!(g.gtao && this.addons?.ao), wantTAA = !!(taaOn(g, settings) && this.addons?.traa);
    /* 10.2 Mobile Graphics: tot nu toe had de WebGPU-pijplijn zonder TAA géén anti-aliasing (iPhone met Safari/WebGPU: kartelige bovenleiding,
       sporen en gevels). Profielen met msaa krijgen 4× MSAA in de scènepass – alleen zonder TAA/GTAO/dieptenabewerking, die de diepte van de pass lezen. */
    const msaa = !!(g.msaa && !wantTAA && !g.gtao && !g.ssr && !g.motionBlur); this.msaaSamples = msaa ? 4 : 0;
    const scenePass = msaa ? pass(this.scene, this.camera, { samples: 4 }) : pass(this.scene, this.camera);
    let col = scenePass.getTextureNode('output');
    this.post = { gtao: null, bloom: null, scenePass, traa: null }; this.p100 = null;
    /* 10.1-fix: GTAO reconstrueert de normalen uit de diepte (zoals GTAOPass in WebGL2) en krijgt geen MRT-normalen meer. De MRT-normalen
       (normalView) van binnenuit bekeken tunnelwanden wezen van de camera weg; GTAO zag die vlakken als afgekeerd en verdonkerde de hele
       tunnelwand in stralen vanaf het verdwijnpunt (AO-gemiddelde 210/255 tegen 239 met normalen uit diepte, WebGL2 247). Eén
       render-target minder in de scènepass. */
    if (wantTAA) scenePass.setMRT(mrt({ output, velocity: TSL.velocity }));
    let base = scenePass.getTextureNode('output');
    if (wantTAA) { try { const tr = this.addons.traa(base, scenePass.getTextureNode('depth'), scenePass.getTextureNode('velocity'), this.camera); this.post.traa = tr; col = tr; base = tr.getTextureNode(); } catch (e) { console.warn('TAA (WebGPU) niet beschikbaar', e); } }
    if ((g.ssr || g.motionBlur) && this.addons?.post100) { try { const P = this.addons.post100(TSL, base, scenePass.getTextureNode('depth')); this.p100 = P.u; col = P.node; } catch (e) { console.warn('10.0 post (WebGPU) niet beschikbaar', e); } } // natte reflecties + bewegingsonscherpte
    // GTAO (ambient occlusion): normalen uit de diepte (zie hierboven)
    if (g.gtao && this.addons?.ao) {
      try { const aoN = this.addons.ao(scenePass.getTextureNode('depth'), null, this.camera); aoN.radius.value = 0.9; aoN.thickness.value = 1.0; aoN.distanceExponent.value = 1.5;
        this.post.gtao = aoN; col = vec4(col.rgb.mul(mix(float(1), aoN.getTextureNode().r, float(0.85))), col.a); } catch (e) { console.warn('GTAO (WebGPU) niet beschikbaar', e); }
    }
    this.godU = null;
    if (g.godrays ?? g.bloom) { // 9.0 lichtstralen: zelfde algoritme als GODRAY_GLSL (godrays.js)
      const { Fn, Loop, vec2, step, smoothstep, fract, sin, max, screenCoordinate } = TSL; const N = GODRAY_STEPS;
      const depthT = scenePass.getTextureNode('depth'), colT = scenePass.getTextureNode('output');
      const gu = this.godU = { uv: uniform(new THREE.Vector2(0.5, 0.5)), vis: uniform(0), aspect: uniform(1), col: uniform(new THREE.Color(1, 0.9, 0.75)), strength: uniform(0.55) };
      const rays = Fn(() => {
        const sun = vec2(gu.uv.x, gu.uv.y.oneMinus()); // zonpositie met y omhoog (WebGL) → WebGPU-schermcoördinaten
        const delta = screenUV.sub(sun).mul(0.85 / N), j = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453));
        const uv = screenUV.sub(delta.mul(j)).toVar(), illum = float(1).toVar(), acc = float(0).toVar();
        const lumAt = (q) => dot(colT.sample(clamp(q, 0, 1)).level(0).rgb, vec3(0.2126, 0.7152, 0.0722)), o = GR.off;
        const ls = max(max(max(lumAt(sun), lumAt(sun.add(vec2(o, 0)))), max(lumAt(sun.sub(vec2(o, 0))), lumAt(sun.add(vec2(0, o))))), 1e-3);
        Loop(N, () => {
          const inb = step(0, uv.x).mul(step(0, uv.y)).mul(step(uv.x, 1)).mul(step(uv.y, 1)), uc = clamp(uv, 0, 1);
          const sky = step(0.99995, depthT.sample(uc).level(0).r), l = dot(colT.sample(uc).level(0).rgb, vec3(0.2126, 0.7152, 0.0722));
          const dd = uc.sub(sun).mul(vec2(gu.aspect, 1));
          acc.addAssign(inb.mul(sky).mul(smoothstep(ls.mul(GR.t0), ls.mul(GR.t1), l)).mul(smoothstep(0, GR.rad, length(dd)).oneMinus()).mul(illum));
          illum.mulAssign(GR.decay); uv.subAssign(delta);
        });
        return gu.col.mul(acc.div(N)).mul(gu.strength).mul(gu.vis).mul(GR.gain);
      })();
      col = vec4(col.rgb.add(rays), col.a);
    }
    if (g.bloom && this.addons?.bloom) { const cap = this.bloomCapU = uniform(1e4), lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722)); /* 9.6.2: HDR-grens van de bloom-invoer */
      const bin = vec4(col.rgb.mul(TSL.min(float(1), cap.div(TSL.max(lum, float(1e-4))))), col.a); const b = this.addons.bloom(bin, 0.22, 0.45, 0.93); this.post.bloom = b; col = col.add(b); }
    let ownOutput = false;
    if (g.grade) { // zelfde kleurcorrectie als de WebGL-GRADE-pass (verzadiging, contrast, vignet)
      // 10.0: NA tonemapping en sRGB, net als in WebGL2 (OutputPass → GRADE). Vroeger vóór tonemapping in lineaire ruimte: het contrast
      // rond 0,18 duwde alle waarden onder ≈0,012 naar zwart → 's nachts lucht en landschap in WebGPU ongeveer half zo helder.
      const sat = uniform(1.04), con = uniform(1.07), vig = uniform(0.18); /* 9.8: zelfde waarden als WebGL-GRADE */ this.gradeU = { sat, con, vig };
      const o = TSL.renderOutput(col); ownOutput = true;
      const l = dot(o.rgb, vec3(0.2126, 0.7152, 0.0722)); let c = mix(vec3(l), o.rgb, sat); c = c.sub(0.18).mul(con).add(0.18);
      const v = float(1).sub(vig.mul(pow(length(screenUV.sub(0.5)).mul(1.25), 2.2))); col = vec4(clamp(c.mul(v), 0, 1), o.a);
    }
    this.pipe = new THREE.RenderPipeline(this.renderer, col); if (ownOutput) this.pipe.outputColorTransform = false; this.scenePass = scenePass;
  }
  setResScale(f) { f = Math.max(0.5, Math.min(1, f)); if (Math.abs(f - (this.resScale || 1)) < 0.02) return; this.resScale = f; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.g.pixelRatio) * f); this.resize(); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); if (this._csm?.camera) this._csm.updateFrustums(); this.renderer.setSize(innerWidth, innerHeight, false); if (this.offRT) this.setOffscreen(true); }
  precipMaterial(U) { return precipMaterial(U); } // 9.0 neerslag als TSL-billboards (zie weather.js)
  dofComposer() { return null; }
  setDof(o) { this.dof = null; } // scherptediepte: alleen WebGL2
  render() {
    this.stableLights(); this.distCull(); // 10.2 (renderer.js)
    this.sky.position.copy(this.camera.position);
    if ((this.frameN++ & 7) === 0 || this.conv.dirty) this.conv.sweep(this.scene); // eigen shaders → node materials (nieuwe chunks)
    this.conv.update();
    const sky = () => { if (this.phys) { this.camera.updateMatrixWorld(); this.renderSkyPass(); } };
    if (this.offRT) { // offscreen geen presentatie → zelf tempo houden: pas een nieuw frame als de GPU het vorige af heeft
      if (this._busy) { this.skipped = (this.skipped || 0) + 1; return; }
      sky(); this.renderer.setRenderTarget(this.offRT); this.renderFrame(); this.renderer.setRenderTarget(null); this.keepStats(); this.drawN = (this.drawN || 0) + 1;
      const q = this.renderer.backend.device?.queue; if (q) { this._busy = true; q.onSubmittedWorkDone().then(() => { this._busy = false; }, () => { this._busy = false; }); }
      return;
    }
    sky(); this.renderFrame(); this.keepStats(); this.drawN = (this.drawN || 0) + 1;
  }
  // info.render wordt per render()-aanroep gereset (ook door een readback of een overgeslagen offscreen-frame) → laatste volledige frame bewaren
  keepStats() { const R = this.renderer.info.render || {}; this._last = { calls: R.drawCalls ?? R.calls ?? 0, triangles: R.triangles ?? 0 }; }
  stats() { const i = this.renderer.info, R = this._last || i.render || {}; return { calls: R.calls ?? R.drawCalls ?? 0, triangles: R.triangles ?? 0, skipped: this.skipped || 0, geometries: i.memory?.geometries ?? 0, textures: i.memory?.textures ?? 0 }; }
  gpuName() { const a = this.adapterInfo; return a ? [a.vendor, a.architecture, a.description].filter(Boolean).join(' ') || 'WebGPU-adapter' : 'WebGPU-adapter'; }
  maxTextureSize() { return this.renderer.backend.device?.limits?.maxTextureDimension2D || 8192; }
}
// addons (GTAO, bloom) apart laden: falen ze, dan werkt de rest gewoon
RendererGPU.loadAddons = async () => {
  const out = {}; try { out.ao = (await import('three/addons/tsl/display/GTAONode.js')).ao; } catch (e) { console.warn('GTAONode', e.message); }
  try { out.bloom = (await import('three/addons/tsl/display/BloomNode.js')).bloom; } catch (e) { console.warn('BloomNode', e.message); }
  try { out.traa = (await import('three/addons/tsl/display/TRAANode.js')).traa; } catch (e) { console.warn('TRAANode', e.message); }
  out.post100 = post100TSL;
  return out;
};
const _create = RendererGPU.create;
RendererGPU.create = async (canvas) => { const addons = await RendererGPU.loadAddons(); RendererGPU.prototype.addons = addons; return _create(canvas); };

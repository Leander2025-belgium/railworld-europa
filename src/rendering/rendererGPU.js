// 9.0: WebGPU-renderer (three.js WebGPURenderer + TSL). Zelfde scène, camera, licht, mist en atmosfeerlogica als de
// WebGL2-renderer (subklasse van Renderer); alleen wat aan WebGL gebonden is, is vervangen:
//  - lucht: TSL-versie van de 8.x-lucht (atmosfeerkleur, zon, maan, sterren, twee wolkenlagen) – zie nodeMats.skyMaterial
//  - eigen shaders (fotoscan-triplanair, landgebruik + bodemdetail, plassen/sneeuw, wind, gevel-UV's, water) → node materials
//  - post-processing: RenderPipeline (scene-pass → GTAO → bloom → kleurcorrectie/vignet → tonemapping + sRGB)
//  - omgevingsbelichting: PMREM van de WebGPU-bundel
// Niet (nog) in WebGPU: de volumetrische wolkenpass van de fysieke lucht, scherptediepte in de fotomodus, automatische
// oogaanpassing en de hoogtemist met zonnestrooiing (WebGPU gebruikt de gewone afstandsmist). Zie LIMITATIONS.md.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Renderer } from './renderer.js';
import { gfx } from '../core/settings.js';
import { skyMaterial, MatConverter } from './nodeMats.js';

export class RendererGPU extends Renderer {
  static async create(canvas) {
    const core = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    await core.init();
    if (!core.backend?.isWebGPUBackend) throw new Error('WebGPURenderer koos de WebGL-backend (geen echte WebGPU)');
    return new RendererGPU(canvas, core);
  }
  constructor(canvas, core) {
    super(canvas, core); this.conv = new MatConverter(this); this.frameN = 0;
    this.adapterInfo = core.backend.device?.adapterInfo || null;
    // ?gpuOffscreen: niet naar het canvas presenteren maar naar een render target (headless tests: SwiftShader breekt bij canvaspresentatie)
    try { if (new URLSearchParams(location.search).has('gpuOffscreen')) this.setOffscreen(true); } catch (e) { /* geen location */ }
  }
  setOffscreen(on) {
    const r = this.renderer; if (this.offRT) { this.offRT.dispose(); this.offRT = null; }
    if (on) { const s = r.getDrawingBufferSize(new THREE.Vector2()); this.offRT = new THREE.RenderTarget(Math.max(1, s.x), Math.max(1, s.y)); r.setOutputRenderTarget(this.offRT); } else r.setOutputRenderTarget(null);
  }
  renderFrame() { if (this.pipe) this.pipe.render(); else this.renderer.render(this.scene, this.camera); }
  // beeld teruglezen (fotomodus, tests): rendert één frame in een render target en geeft een 2D-canvas terug
  async capture() {
    const r = this.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()); let rt = this.offRT, temp = false;
    if (rt) { // offscreen: altijd een vers frame met de huidige camera (het laatst gerenderde frame kan ouder zijn)
      for (let i = 0; this._busy && i < 200; i++) await new Promise(f => setTimeout(f, 25));
      this.sky.position.copy(this.camera.position); this.conv.sweep(this.scene); this.conv.update(); r.setRenderTarget(rt); this.renderFrame(); r.setRenderTarget(null);
    }
    if (!rt) { rt = new THREE.RenderTarget(s.x, s.y); temp = true; r.setOutputRenderTarget(rt); r.setRenderTarget(rt); this.renderFrame(); r.setRenderTarget(null); r.setOutputRenderTarget(null); }
    const w = rt.width, h = rt.height; const px = await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h); if (temp) rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); const id = ctx.createImageData(w, h);
    const rowIn = px.length / h; for (let y = 0; y < h; y++) id.data.set(px.subarray(y * rowIn, y * rowIn + w * 4), y * w * 4); // rijen kunnen opgevuld zijn (256-byte uitlijning)
    for (let i = 3; i < id.data.length; i += 4) id.data[i] = 255; ctx.putImageData(id, 0, 0); return c;
  }
  makeSkyMaterial() { return skyMaterial(this.skyU); }
  makePMREM(r) { return new THREE.PMREMGenerator(r); }
  setupPhysSky() { this.phys = null; } // volumetrische wolkenpass: alleen WebGL2 (zie LIMITATIONS)
  resizePhys() { }
  applyProfile() {
    const g = gfx(), r = this.renderer; this.g = g;
    this.resScale = this.resScale || 1; r.setPixelRatio(Math.min(devicePixelRatio || 1, g.pixelRatio) * this.resScale); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = g.shadows > 0; this.sun.castShadow = g.shadows > 0;
    if (g.shadows) { this.sun.shadow.mapSize.set(g.shadows, g.shadows); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } const ext = g.shadows >= 4096 ? 160 : g.shadows >= 2048 ? 120 : 80; Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 1500 }); this.sun.shadow.camera.updateProjectionMatrix(); }
    this.camera.far = g.view + 3000; this.camera.updateProjectionMatrix();
    this.buildPipeline(g);
  }
  buildPipeline(g) {
    if (this.pipe) { this.pipe.dispose?.(); this.pipe = null; }
    const { pass, mrt, output, normalView, uniform, vec3, vec4, float, dot, mix, pow, length, screenUV, clamp } = TSL;
    if (!(g.pixelRatio >= 1 || g.smaa || g.bloom || g.gtao || g.grade)) return; // 'zeer laag': rechtstreeks renderen
    const scenePass = pass(this.scene, this.camera);
    let col = scenePass.getTextureNode('output');
    this.post = { gtao: null, bloom: null };
    // GTAO (ambient occlusion) vraagt normalen uit dezelfde pass (MRT)
    if (g.gtao && this.addons?.ao) {
      try { scenePass.setMRT(mrt({ output, normal: normalView })); const aoN = this.addons.ao(scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal'), this.camera); aoN.radius.value = 0.9; aoN.thickness.value = 1.0; aoN.distanceExponent.value = 1.5;
        this.post.gtao = aoN; col = vec4(col.rgb.mul(mix(float(1), aoN.getTextureNode().r, float(0.85))), col.a); } catch (e) { console.warn('GTAO (WebGPU) niet beschikbaar', e); }
    }
    if (g.bloom && this.addons?.bloom) { const b = this.addons.bloom(col, 0.22, 0.45, 0.93); this.post.bloom = b; col = col.add(b); }
    if (g.grade) { // zelfde kleurcorrectie als de WebGL-GRADE-pass (verzadiging, contrast, vignet) – vóór tonemapping toegepast
      const sat = uniform(1.05), con = uniform(1.04), vig = uniform(0.25); this.gradeU = { sat, con, vig };
      const l = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722)); let c = mix(vec3(l), col.rgb, sat); c = c.sub(0.18).mul(con).add(0.18);
      const v = float(1).sub(vig.mul(pow(length(screenUV.sub(0.5)).mul(1.25), 2.2))); col = vec4(clamp(c.mul(v), 0, 65504), col.a);
    }
    this.pipe = new THREE.RenderPipeline(this.renderer, col); this.scenePass = scenePass;
  }
  setResScale(f) { f = Math.max(0.5, Math.min(1, f)); if (Math.abs(f - (this.resScale || 1)) < 0.02) return; this.resScale = f; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.g.pixelRatio) * f); this.resize(); }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.renderer.setSize(innerWidth, innerHeight, false); if (this.offRT) this.setOffscreen(true); }
  dofComposer() { return null; }
  setDof(o) { this.dof = null; } // scherptediepte: alleen WebGL2
  render() {
    this.sky.position.copy(this.camera.position);
    if ((this.frameN++ & 7) === 0 || this.conv.dirty) this.conv.sweep(this.scene); // eigen shaders → node materials (nieuwe chunks)
    this.conv.update();
    if (this.offRT) { // offscreen geen presentatie → zelf tempo houden: pas een nieuw frame als de GPU het vorige af heeft
      if (this._busy) { this.skipped = (this.skipped || 0) + 1; return; }
      this.renderer.setRenderTarget(this.offRT); this.renderFrame(); this.renderer.setRenderTarget(null); this.keepStats();
      const q = this.renderer.backend.device?.queue; if (q) { this._busy = true; q.onSubmittedWorkDone().then(() => { this._busy = false; }, () => { this._busy = false; }); }
      return;
    }
    this.renderFrame(); this.keepStats();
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
  return out;
};
const _create = RendererGPU.create;
RendererGPU.create = async (canvas) => { const addons = await RendererGPU.loadAddons(); RendererGPU.prototype.addons = addons; return _create(canvas); };

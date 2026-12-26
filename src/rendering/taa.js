// 10.0 RC2 Graphics Engine 6.0: temporele anti-aliasing (TAA).
//
// Beide renderers gebruiken hetzelfde principe: per frame wordt de projectie met een sub-pixelverschuiving uit een Halton(2,3)-reeks
// verschoven (jitter); een resolve-stap mengt het huidige beeld met de geschiedenis van de vorige frames, teruggeprojecteerd naar
// de huidige pixel, en begrenst de geschiedenis tot het kleurbereik van de 3×3-buurt (variance clipping) zodat er geen
// spookbeelden achterblijven. Bij een camerawissel of te grote sprong wordt de geschiedenis gewist.
//  * WebGPU: het officiële three.js-addon TRAANode (r187, MIT) met snelheidsbuffer per object (MRT 'velocity') en dieptetest.
//  * WebGL2: eigen resolve-pass hieronder (TAA_GLSL). Verschil: de terugprojectie gebruikt de diepte en de vorige
//    view-projectie (alleen camerabeweging); bewegende objecten (andere treinen, auto's) worden door variance clipping opgevangen,
//    niet door een eigen snelheidsbuffer. Zie LIMITATIONS in docs/GRAPHICS-6.0.md.
// Kosten: 1 extra schermvullende driehoek (resolve) + 1 kopie; geen extra scènetekenaanroepen (draw calls).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
export const TAA_N = 16;
export const TAA_OFFSETS = Array.from({ length: TAA_N }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
// gewicht van het huidige frame: laag bij stilstand (meer gladheid), hoger bij snelle schermbeweging (minder naslepen)
export const TAA_ALPHA = 0.1, TAA_ALPHA_MOVE = 0.35, TAA_GAMMA = 1.25;
// TAA staat aan als het profiel het vraagt (g.taa) en de speler het niet uitzette (settings.taa === 'off')
export const taaOn = (g, s) => !!g?.taa && s?.taa !== 'off';
// sprong groter dan dit (m per frame) = camerawissel → geschiedenis wissen
export const TAA_CUT = 25;

export const TAA_GLSL = {
  uniforms: { tDiffuse: { value: null }, tHistory: { value: null }, tDepth: { value: null }, invVP: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() },
    texel: { value: new THREE.Vector2(1, 1) }, alpha: { value: TAA_ALPHA }, reset: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tHistory, tDepth; uniform mat4 invVP, prevVP; uniform vec2 texel; uniform float alpha, reset; varying vec2 vUv;
    void main() {
      vec4 c0 = texture2D(tDiffuse, vUv); vec3 m1 = vec3(0.0), m2 = vec3(0.0);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec3 c = texture2D(tDiffuse, vUv + vec2(float(x), float(y)) * texel).rgb; m1 += c; m2 += c * c; }
      m1 /= 9.0; m2 /= 9.0; vec3 sg = sqrt(max(m2 - m1 * m1, 0.0)), lo = m1 - ${TAA_GAMMA.toFixed(2)} * sg, hi = m1 + ${TAA_GAMMA.toFixed(2)} * sg;
      float d = texture2D(tDepth, vUv).r; vec4 w = invVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); w /= w.w;
      vec4 pc = prevVP * vec4(w.xyz, 1.0); vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
      float valid = (1.0 - reset) * step(0.0, puv.x) * step(puv.x, 1.0) * step(0.0, puv.y) * step(puv.y, 1.0) * step(0.0, pc.w);
      vec3 h = clamp(texture2D(tHistory, puv).rgb, lo, hi);
      float a = mix(alpha, ${TAA_ALPHA_MOVE.toFixed(2)}, clamp(length((puv - vUv) / texel) / 40.0, 0.0, 1.0));
      gl_FragColor = vec4(mix(c0.rgb, h, valid * (1.0 - a)), c0.a);
    }`,
};

// EffectComposer-pass (WebGL2): resolve naar de geschiedenisbuffer, daarna kopie naar de uitvoer. getDepth(): diepte van de scènepass.
export class TAAPass extends Pass {
  constructor(getDepth) {
    super(); this.getDepth = getDepth; this.mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(TAA_GLSL.uniforms), vertexShader: TAA_GLSL.vertexShader, fragmentShader: TAA_GLSL.fragmentShader, depthTest: false, depthWrite: false });
    this.copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: TAA_GLSL.vertexShader, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }', depthTest: false, depthWrite: false });
    this.q = new FullScreenQuad(this.mat); this.qc = new FullScreenQuad(this.copy); this.hist = [null, null]; this.reset = true; this.prevVP = new THREE.Matrix4(); this.frames = 0;
  }
  setSize(w, h) { for (const r of this.hist) r?.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.hist = [new THREE.WebGLRenderTarget(w, h, o), new THREE.WebGLRenderTarget(w, h, o)]; this.mat.uniforms.texel.value.set(1 / w, 1 / h); this.reset = true; }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.hist[0]) this.setSize(readBuffer.width, readBuffer.height);
    const u = this.mat.uniforms; u.tDiffuse.value = readBuffer.texture; u.tHistory.value = this.hist[0].texture; u.tDepth.value = this.getDepth?.() || null; u.reset.value = this.reset || !u.tDepth.value ? 1 : 0;
    renderer.setRenderTarget(this.hist[1]); this.q.render(renderer);
    this.copy.uniforms.t.value = this.hist[1].texture; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.qc.render(renderer);
    this.hist.reverse(); this.reset = false; this.frames++;
  }
  dispose() { for (const r of this.hist) r?.dispose(); this.mat.dispose(); this.copy.dispose(); this.q.dispose(); this.qc.dispose(); }
}

// per frame vóór het renderen: jitter op de camera; invVP (met jitter, voor de reconstructie uit de diepte) en prevVP (zonder jitter,
// vorige frame) naar de pass. Na het renderen taaEnd() aanroepen (jitter weg, huidige VP bewaren).
const _vp = new THREE.Matrix4(), _pos = new THREE.Vector3();
export function taaBegin(st, cam, w, h) {
  cam.updateMatrixWorld(); const moved = st.lastPos ? _pos.setFromMatrixPosition(cam.matrixWorld).distanceTo(st.lastPos) : 0;
  if (moved > TAA_CUT) st.pass && (st.pass.reset = true);
  st.unjVP = st.unjVP || new THREE.Matrix4(); st.unjVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const [jx, jy] = TAA_OFFSETS[(st.i = ((st.i || 0) + 1) % TAA_N)]; cam.setViewOffset(w, h, jx, jy, w, h);
  if (st.pass) { const u = st.pass.mat.uniforms; _vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.invVP.value.copy(_vp).invert(); u.prevVP.value.copy(st.prev || st.unjVP); }
}
export function taaEnd(st, cam) { cam.clearViewOffset(); st.prev = (st.prev || new THREE.Matrix4()).copy(st.unjVP); st.lastPos = (st.lastPos || new THREE.Vector3()).setFromMatrixPosition(cam.matrixWorld); }
// RC2+: cascaded shadow maps (alleen WebGPU, three.js-addon CSMShadowNode r187): aan als het profiel het vraagt (g.csm) en de speler het niet uitzette
export const csmOn = (g, s) => !!(g && g.csm && g.shadows) && s?.csm !== 'off';

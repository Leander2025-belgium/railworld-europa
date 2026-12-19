// 9.0: lichtstralen (god rays / crepusculaire stralen) in schermruimte, zelfde algoritme voor WebGL2 (GLSL) en WebGPU (TSL):
// vanaf elke pixel 40 stappen richting de zon op het scherm; alleen lucht (diepte = ver vlak) die helder is (HDR-luminantie
// boven de drempel: zon, heldere hemel rond de zon, niet achter wolken) draagt bij, met exponentieel verval. Bomen, gebouwen,
// bovenleiding en treinen blokkeren dus het licht en geven zichtbare stralen. Zichtbaarheid volgt zonnestand, bewolking en mist.
import * as THREE from 'three';

export const GODRAY_STEPS = 40;
// 9.6.2: bovengrens voor de luminantie die de bloom ingaat. 's Nachts kan de koplampspot de grond vlak voor de trein op extreme
// HDR-waarden zetten; zonder grens smeerde de bloom dat over het hele beeld (volledig wit scherm voor een kijker vóór de trein).
// Overdag geen grens (zon en hemel ongewijzigd).
export function bloomCap(night = 0) { const k = Math.min(1, Math.max(0, (night - 0.15) / 0.35)); return k <= 0 ? 1e4 : 1e4 * Math.pow(1.5 / 1e4, k); }
// gedeelde afstemming: alleen de zonnekern (straal GR.rad, HDR-luminantie GR.t0..GR.t1) is bron, zodat blokkerende voorwerpen echte
// stralen geven in plaats van een egale gloed; GR.gain is de versterking, GR.decay het verval per stap
export const GR = { t0: 0.04, t1: 0.12, rad: 0.25, gain: 2.4, decay: 0.965, off: 0.012 }; // t0/t1 relatief t.o.v. de zonhelderheid (renderer-onafhankelijk)
// gedeelde parameters (per frame): zonpositie op het scherm, zichtbaarheid en kleur
export function godrayParams(r, out = { uv: new THREE.Vector2(0.5, 0.5), vis: 0, aspect: 1, col: new THREE.Color(1, 0.9, 0.75) }) {
  const sd = r.sunDirV, cam = r.camera; out.vis = 0; if (!sd || !cam) return out;
  const el = sd.y, ov = r.skyU?.cloudCover?.value ?? 0, night = r.nightF ?? 0, fog = r.weatherFog ?? 0;
  const p = new THREE.Vector3().copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
  const front = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).dot(sd);
  out.uv.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); out.aspect = cam.aspect || 1;
  const off = Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.y)) - 1); // zon net buiten beeld: stralen vervagen
  out.vis = front <= 0.05 ? 0 : Math.min(1, el * 10) * Math.max(0, 1 - off * 1.5) * (1 - Math.min(1, ov * 1.1)) * (1 - night) * (1 + fog * 0.8) * Math.min(1, (front - 0.05) * 4);
  out.vis = Math.max(0, Math.min(1.4, out.vis)); const s = r.sun?.color; if (s) out.col.copy(s).lerp(new THREE.Color(1, 0.95, 0.85), 0.3);
  return out;
}

export const GODRAY_GLSL = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, sunUV: { value: new THREE.Vector2(0.5, 0.5) }, vis: { value: 0 }, aspect: { value: 1 }, sunCol: { value: new THREE.Color(1, 0.9, 0.75) }, strength: { value: 0.55 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec2 sunUV; uniform float vis, aspect, strength; uniform vec3 sunCol; varying vec2 vUv;
  float lumAt(vec2 uv) { return dot(texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb, vec3(0.2126, 0.7152, 0.0722)); }
  float src(vec2 uv, float ls) { if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0; float sky = step(0.99995, texture2D(tDepth, uv).x);
    vec3 c = texture2D(tDiffuse, uv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec2 dd = (uv - sunUV) * vec2(aspect, 1.0);
    return sky * smoothstep(ls * ${GR.t0.toFixed(2)}, ls * ${GR.t1.toFixed(2)}, l) * (1.0 - smoothstep(0.0, ${GR.rad.toFixed(2)}, length(dd))); }
  void main() {
    vec4 base = texture2D(tDiffuse, vUv); if (vis <= 0.001) { gl_FragColor = base; return; }
    vec2 delta = (vUv - sunUV) * (0.85 / ${GODRAY_STEPS}.0); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec2 uv = vUv - delta * j; float o = ${GR.off.toFixed(3)};
    float ls = max(max(max(lumAt(sunUV), lumAt(sunUV + vec2(o, 0.0))), max(lumAt(sunUV - vec2(o, 0.0)), lumAt(sunUV + vec2(0.0, o)))), 1e-3); float illum = 1.0, acc = 0.0;
    for (int i = 0; i < ${GODRAY_STEPS}; i++) { acc += src(uv, ls) * illum; illum *= ${GR.decay.toFixed(3)}; uv -= delta; }
    gl_FragColor = vec4(base.rgb + sunCol * (acc / ${GODRAY_STEPS}.0) * strength * vis * ${GR.gain.toFixed(2)}, base.a); }`
};

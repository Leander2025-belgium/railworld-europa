// 7.x (P2): weer op oppervlakken zonder de wereld te herbouwen.
//  - Plassen: bij natheid vormen zich plassen op verharding (perrons, asfalt, beton) en in lage delen van het terrein:
//    een ruismasker in wereldcoördinaten groeit met `wet`; daar wordt het oppervlak donkerder en bijna spiegelend.
//  - Sneeuwophoping: sneeuw bedekt geleidelijk (0..1) alle naar boven gerichte vlakken; eerst vlekkerig, dan dicht.
// Werkt op MeshStandardMaterial via onBeforeCompile (een bestaande hook blijft behouden). Ruis in wereldcoördinaten
// (incl. floating origin), zodat het patroon niet verspringt bij een oorsprongsverschuiving.
import { ORIGIN } from '../world/origin.js';

export const FX = { uWet: { value: 0 }, uSnow: { value: 0 }, uFxO: { value: [0, 0] }, uCsh: { value: [0, 0, 0, 0] }, uRain: { value: 0 }, uFxT: { value: 0 } }; // 10.0: uRain/uFxT voor regenrimpels // uCsh: wolkenschaduw (drift x, drift z, bedekking, sterkte)
const NOISE = `
float fxH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fxN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fxH(i), fxH(i + vec2(1, 0)), u.x), mix(fxH(i + vec2(0, 1)), fxH(i + vec2(1, 1)), u.x), u.y); }
float fxF(vec2 p){ return fxN(p) * 0.55 + fxN(p * 2.07 + 13.1) * 0.3 + fxN(p * 4.3 + 7.7) * 0.15; }
// 10.0: regendruppels in plassen — per cel (≈0,6 m) een uitdijende kring met eigen fase; geeft de helling (d/dx, d/dz) van het wateroppervlak
vec2 fxRipple(vec2 p, float t){ vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) { vec2 q = p * 1.6 + float(k) * 17.3; vec2 i = floor(q), f = fract(q); float h = fxH(i + float(k) * 3.1);
    vec2 c = vec2(fxH(i + 1.7), fxH(i + 5.3)) * 0.6 + 0.2; float ph = fract(t * 1.1 + h); vec2 d = f - c; float r = length(d); float w = r - ph * 0.55;
    g += (1.0 - ph) * (1.0 - ph) * exp(-w * w * 400.0) * sin(w * 60.0) * d / max(r, 1e-3); }
  return g; }`;

export function applySurfaceFx(m, o = {}) {
  if (!m || m.userData.fx) return m; const puddle = !!o.puddle, snow = o.snow !== false, damp = o.damp !== false; m.userData.fx = { puddle, snow, damp };
  const prev = m.onBeforeCompile; const key = 'fx' + (puddle ? 'p' : '') + (snow ? 's' : '') + (damp ? 'd' : '');
  const prevKey = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + key;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uWet = FX.uWet; sh.uniforms.uSnow = FX.uSnow; sh.uniforms.uFxO = FX.uFxO; sh.uniforms.uCsh = FX.uCsh;
    sh.vertexShader = 'varying vec3 vFxW; varying vec3 vFxN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFxW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFxN = normalize(mat3(modelMatrix) * objectNormal);');
    let code = 'vec2 fxP = vFxW.xz + uFxO; float fxPm = 0.0;\n';
    // 9.7: natte poreuze materialen worden donkerder en gladder (bovenkant sterker dan gevels; regenstrepen via ruis)
    if (damp) code += `{ float up = clamp(vFxN.y, 0.0, 1.0); float dm = uWet * mix(0.55 + 0.45 * fxN(fxP * vec2(0.7, 0.05) + vFxW.y * 0.3), 1.0, up);
      diffuseColor.rgb *= 1.0 - 0.45 * dm; roughnessFactor *= 1.0 - 0.62 * dm; }\n`;
    if (puddle) code += `{ float n = fxF(fxP * 0.23); float lim = 1.0 - uWet * 0.62; float pm = smoothstep(lim, lim + 0.06, n) * step(0.85, vFxN.y) * step(0.25, uWet);
      diffuseColor.rgb *= mix(1.0, 0.45, pm); roughnessFactor = mix(roughnessFactor, 0.06, pm); fxPm = pm; }\n`;
    if (snow) code += `{ float up = smoothstep(0.55, 0.85, vFxN.y); float n = fxF(fxP * 0.11) * 0.7 + fxF(fxP * 0.9) * 0.3; float cov = smoothstep(1.0 - uSnow * 1.25, 1.12 - uSnow * 1.25, n) * up;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), cov); roughnessFactor = mix(roughnessFactor, 0.82, cov); }\n`;
    // 9.7: wolkenschaduw — drijvende vlekken (schaal ~0,5–1 km) dempen het directe zonlicht en een deel van het hemellicht (de wolk dekt ook de heldere hemel rond de zon af); sterkst bij half bewolkt
    const csh = `{ vec2 cp = (vFxW.xz + uFxO + uCsh.xy) * 0.0016; float cn = fxF(cp) * 0.7 + fxF(cp * 3.1 + 5.3) * 0.3; float sh = smoothstep(1.0 - uCsh.z, 1.0 - uCsh.z + 0.12, cn) * uCsh.w;
      reflectedLight.directDiffuse *= 1.0 - sh; reflectedLight.directSpecular *= 1.0 - sh; reflectedLight.indirectDiffuse *= 1.0 - 0.35 * sh; reflectedLight.indirectSpecular *= 1.0 - 0.35 * sh; }\n`;
    // 10.0: regenrimpels in plassen (normaal verstoord → zichtbaar in de spiegeling); vervaagt op afstand tegen aliasing
    const rip = puddle ? `{ float k = 0.35 * uRain * fxPm * smoothstep(32.0, 10.0, length(vFxW - cameraPosition)); if (k > 0.002) { vec2 g = fxRipple(fxP, uFxT) * k;
      vec3 nr = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz); normal = normalize(mix(normal, nr, fxPm)); } }\n` : '';
    sh.uniforms.uRain = FX.uRain; sh.uniforms.uFxT = FX.uFxT;
    sh.fragmentShader = 'uniform float uWet; uniform float uSnow; uniform vec2 uFxO; uniform vec4 uCsh; uniform float uRain; uniform float uFxT; varying vec3 vFxW; varying vec3 vFxN;\n' + NOISE + '\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + code).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + rip).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + csh);
  };
  m.needsUpdate = true; return m;
}
// per frame: weerstoestand -> uniforms (plassen pas vanaf ~25 % natheid; sneeuw alleen in de koude)
export function updateSurfaceFx(weather, time = 0, night = 0) {
  { const ov = weather?.s?.cloud ?? 0.3, wnd = weather?.s?.wind ?? 0.3; const part = smoothstep(0.08, 0.3, ov) * (1 - smoothstep(0.78, 0.95, ov));
    const sp = 4 + wnd * 14; FX.uCsh.value[0] = -(time * sp) % 1e5; FX.uCsh.value[1] = -(time * sp * 0.45) % 1e5; FX.uCsh.value[2] = Math.min(0.95, 0.12 + ov * 0.75); FX.uCsh.value[3] = 0.72 * part * Math.max(0, 1 - night * 1.5); }
  FX.uRain.value = Math.min(1, weather?.s?.rain ?? 0); FX.uFxT.value = (typeof performance !== 'undefined' ? performance.now() / 1000 : time) % 1000; // 10.0 regenrimpels (echte tijd: niet versneld met de tijdschaal)
  FX.uWet.value = weather?.wet ?? 0; FX.uSnow.value = Math.max(weather?.snowCover ?? 0, (weather?.rime ?? 0) * 0.32); /* 9.0: rijp = lichte witte aanslag */ FX.uFxO.value[0] = ORIGIN.x; FX.uFxO.value[1] = ORIGIN.z;
}

function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// 7.x (P2): weer op oppervlakken zonder de wereld te herbouwen.
//  - Plassen: bij natheid vormen zich plassen op verharding (perrons, asfalt, beton) en in lage delen van het terrein:
//    een ruismasker in wereldcoördinaten groeit met `wet`; daar wordt het oppervlak donkerder en bijna spiegelend.
//  - Sneeuwophoping: sneeuw bedekt geleidelijk (0..1) alle naar boven gerichte vlakken; eerst vlekkerig, dan dicht.
// Werkt op MeshStandardMaterial via onBeforeCompile (een bestaande hook blijft behouden). Ruis in wereldcoördinaten
// (incl. floating origin), zodat het patroon niet verspringt bij een oorsprongsverschuiving.
import { ORIGIN } from '../world/origin.js';

export const FX = { uWet: { value: 0 }, uSnow: { value: 0 }, uFxO: { value: [0, 0] } };
const NOISE = `
float fxH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fxN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fxH(i), fxH(i + vec2(1, 0)), u.x), mix(fxH(i + vec2(0, 1)), fxH(i + vec2(1, 1)), u.x), u.y); }
float fxF(vec2 p){ return fxN(p) * 0.55 + fxN(p * 2.07 + 13.1) * 0.3 + fxN(p * 4.3 + 7.7) * 0.15; }`;

export function applySurfaceFx(m, o = {}) {
  if (!m || m.userData.fx) return m; const puddle = !!o.puddle, snow = o.snow !== false; m.userData.fx = { puddle, snow };
  const prev = m.onBeforeCompile; const key = 'fx' + (puddle ? 'p' : '') + (snow ? 's' : '');
  const prevKey = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + key;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uWet = FX.uWet; sh.uniforms.uSnow = FX.uSnow; sh.uniforms.uFxO = FX.uFxO;
    sh.vertexShader = 'varying vec3 vFxW; varying vec3 vFxN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFxW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFxN = normalize(mat3(modelMatrix) * objectNormal);');
    let code = 'vec2 fxP = vFxW.xz + uFxO;\n';
    if (puddle) code += `{ float n = fxF(fxP * 0.23); float lim = 1.0 - uWet * 0.62; float pm = smoothstep(lim, lim + 0.06, n) * step(0.85, vFxN.y) * step(0.25, uWet);
      diffuseColor.rgb *= mix(1.0, 0.45, pm); roughnessFactor = mix(roughnessFactor, 0.06, pm); }\n`;
    if (snow) code += `{ float up = smoothstep(0.55, 0.85, vFxN.y); float n = fxF(fxP * 0.11) * 0.7 + fxF(fxP * 0.9) * 0.3; float cov = smoothstep(1.0 - uSnow * 1.25, 1.12 - uSnow * 1.25, n) * up;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), cov); roughnessFactor = mix(roughnessFactor, 0.82, cov); }\n`;
    sh.fragmentShader = 'uniform float uWet; uniform float uSnow; uniform vec2 uFxO; varying vec3 vFxW; varying vec3 vFxN;\n' + NOISE + '\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + code);
  };
  m.needsUpdate = true; return m;
}
// per frame: weerstoestand -> uniforms (plassen pas vanaf ~25 % natheid; sneeuw alleen in de koude)
export function updateSurfaceFx(weather) {
  FX.uWet.value = weather?.wet ?? 0; FX.uSnow.value = Math.max(weather?.snowCover ?? 0, (weather?.rime ?? 0) * 0.32); /* 9.0: rijp = lichte witte aanslag */ FX.uFxO.value[0] = ORIGIN.x; FX.uFxO.value[1] = ORIGIN.z;
}

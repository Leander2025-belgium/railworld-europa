// 9.7 (P1, Trains 7.0): vervuiling op treinen – remstof/opspattend vuil onderaan de bak, regenstrepen onder ramen en dakrand,
// roetaanslag op het dak; draaistellen en onderbouw krijgen bruine remstof. Werkt in het lokale stelsel van het rijtuig
// (GLB: y = hoogte boven de spoorstaaf, x = lengterichting, z = dwars), dus zonder extra textuur of nieuwe assets.
// Niveau: GRIME.level (0 schoon .. 1 zwaar vervuild), instelling 'trainGrime'. WebGPU: zelfde formule in nodeMats (userData.grime).
export const GRIME = { level: { value: 0.35 } };
const BODY = new Set(['paint', 'paintSkirt', 'roofgrey']), UNDER = new Set(['under', 'bogie', 'frame', 'brake', 'spring']);
export function grimeKind(name) { return BODY.has(name) ? 1 : UNDER.has(name) ? 2 : 0; }
const NOISE = `
float grH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(grH(i), grH(i + vec2(1, 0)), u.x), mix(grH(i + vec2(0, 1)), grH(i + vec2(1, 1)), u.x), u.y); }`;
// gedeelde formule (GLSL); TSL-versie staat in nodeMats.grimeLayer
export const GRIME_GLSL = (kind) => kind === 2
  ? `{ float n = grN(vGrP.xz * 1.7) * 0.6 + grN(vGrP.xz * 7.0) * 0.4; float g = uGrime * (0.55 + 0.45 * n);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.13, 0.08), g * 0.75); roughnessFactor = mix(roughnessFactor, 0.95, g); }`
  : `{ float y = vGrP.y; float n = grN(vGrP.xz * vec2(2.0, 0.9)) * 0.6 + grN(vGrP.xz * 9.0) * 0.4;
      float low = (1.0 - smoothstep(0.55, 1.9, y)) * (0.6 + 0.4 * n);                                   // opspattend vuil en remstof
      float st = pow(grN(vec2(vGrP.x * 2.6 + vGrP.z * 0.7, y * 0.35)), 3.0) * (1.0 - smoothstep(2.2, 3.7, y)) * smoothstep(0.9, 1.6, y); // regenstrepen
      float roof = smoothstep(3.75, 4.3, y) * (0.5 + 0.5 * n);                                  // dak: remstof van de pantograaf, roet
      float g = uGrime * clamp(low * 0.75 + st * 0.55 + roof * 0.6, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.14, 0.11), g); roughnessFactor = mix(roughnessFactor, 0.85, g * 0.8); }`;
export function applyGrime(m) {
  const kind = grimeKind(m?.name); if (!kind || m.userData.grime) return m; m.userData.grime = kind;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + 'gr' + kind;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r); sh.uniforms.uGrime = GRIME.level;
    sh.vertexShader = 'varying vec3 vGrP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGrP = position;');
    sh.fragmentShader = 'uniform float uGrime; varying vec3 vGrP;\n' + NOISE + '\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + GRIME_GLSL(kind));
  };
  m.needsUpdate = true; return m;
}
export function setGrime(v) { GRIME.level.value = Math.min(1, Math.max(0, +v || 0)); }

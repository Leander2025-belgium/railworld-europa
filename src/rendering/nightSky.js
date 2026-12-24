// 10.0 Nachthemel: maan (positie + fase) en een vast sterrenveld dat met de sterrentijd rond de hemelpool draait.
// Laagprecisie-ephemeris (vereenvoudigde reeksen naar Meeus, "Astronomical Algorithms"; nauwkeurigheid maan ~0,5°, ruim voldoende
// voor een spel). De hemel wordt uitgelijnd op de zon van het spel (weather.sunDirection): de lokale sterrentijd volgt uit het
// uurhoek van die zon plus de rechte klimming van de echte zon op die datum, zodat zon, maan en sterren onderling kloppen.
// Lokaal assenstelsel (zoals sunDirection): x = oost, y = omhoog, -z = noord.
const D2R = Math.PI / 180, EPS = 23.439 * D2R;
const norm = (a) => ((a % 360) + 360) % 360;
// dagen sinds J2000.0 (2000-01-01 12:00 UT) voor jaar/dag-van-het-jaar (1 = 1 jan)/UT-uur
export function daysJ2000(year, dayOfYear, utHours) {
  const y = year - 2000, leap = (yy) => (yy % 4 === 0 && yy % 100 !== 0) || yy % 400 === 0; let d = 0;
  if (y >= 0) for (let k = 2000; k < year; k++) d += leap(k) ? 366 : 365; else for (let k = year; k < 2000; k++) d -= leap(k) ? 366 : 365;
  return d + (dayOfYear - 1) + (utHours - 12) / 24;
}
const eclToEq = (lam, bet) => { const cl = Math.cos(lam), sl = Math.sin(lam), cb = Math.cos(bet), sb = Math.sin(bet);
  return [cb * cl, cb * sl * Math.cos(EPS) - sb * Math.sin(EPS), cb * sl * Math.sin(EPS) + sb * Math.cos(EPS)]; }; // eenheidsvector (x naar lentepunt, z naar noordpool)
export function sunEq(d) { const g = norm(357.529 + 0.98560028 * d) * D2R, q = norm(280.459 + 0.98564736 * d), L = norm(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R; return eclToEq(L, 0); }
export function moonEq(d) {
  const L = norm(218.316 + 13.176396 * d), M = norm(134.963 + 13.064993 * d) * D2R, F = norm(93.272 + 13.229350 * d) * D2R, Ms = norm(357.529 + 0.98560028 * d) * D2R, D = norm(297.850 + 12.190749 * d) * D2R;
  const lam = (L + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) - 0.186 * Math.sin(Ms) + 0.214 * Math.sin(2 * M)) * D2R, bet = 5.128 * Math.sin(F) * D2R;
  return eclToEq(lam, bet);
}
// rijen van de rotatie lokaal → equatoriaal (eq = [r0·v, r1·v, r2·v]); lst en lat in radialen
export function skyRows(lst, lat) {
  const M = [0, Math.cos(lat), Math.sin(lat)], W = [-1, 0, 0], P = [0, Math.sin(lat), -Math.cos(lat)], c = Math.cos(lst), s = Math.sin(lst);
  return [M.map((m, i) => c * m + s * W[i]), M.map((m, i) => s * m - c * W[i]), P];
}
const toLocal = (R, e) => [0, 1, 2].map(i => R[0][i] * e[0] + R[1][i] * e[1] + R[2][i] * e[2]); // transponering (orthonormaal)
// Volledige toestand voor een speltijd. solarHour = uurhoek van de spelzon in uren (tSec/3600 - 12,6, zie sunDirection)
export function nightSky(dayOfYear, tSec, lat = 53, year = 2026) {
  const d = daysJ2000(year, dayOfYear, tSec / 3600 - 1.6), se = sunEq(d), me = moonEq(d); // UT ≈ lokale tijd − 1,6 h (zelfde middag als sunDirection)
  const raSun = Math.atan2(se[1], se[0]), H = (tSec / 3600 - 12.6) * 15 * D2R, lst = H + raSun, R = skyRows(lst, lat * D2R);
  const moon = toLocal(R, me), sun = toLocal(R, se), cosE = se[0] * me[0] + se[1] * me[1] + se[2] * me[2];
  const illum = (1 - cosE) / 2; // verlichte fractie (elongatie; parallax verwaarloosd)
  return { rows: R, moon, sun, illum, lst };
}
// helderheid van het maanlicht (0..1, vóór bewolking): fase (niet-lineair: volle maan veel helderder dan halve) × hoogte
export function moonLight(ns) { const alt = ns.moon[1]; return Math.pow(ns.illum, 1.6) * Math.min(1, Math.max(0, (alt + 0.02) / 0.25)); }

// Gedeelde shadercode (GLSL; de WGSL-versie staat in physSkyGPU.js en volgt dezelfde formules)
export const NIGHT_GLSL = `
uniform vec3 uSkyR0, uSkyR1, uSkyR2, moonDir, moonSun; uniform float moonIllum;
float nsH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float nsN3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(nsH(i), nsH(i + vec3(1, 0, 0)), f.x), mix(nsH(i + vec3(0, 1, 0)), nsH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(nsH(i + vec3(0, 0, 1)), nsH(i + vec3(1, 0, 1)), f.x), mix(nsH(i + vec3(0, 1, 1)), nsH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float nsN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nsH(vec3(i, 1.0)), nsH(vec3(i + vec2(1.0, 0.0), 1.0)), f.x), mix(nsH(vec3(i + vec2(0.0, 1.0), 1.0)), nsH(vec3(i + vec2(1.0, 1.0), 1.0)), f.x), f.y); }
vec3 nsStars(vec3 e, float scale, float dens) { // één laag: per 3D-cel hooguit één ster op een willekeurige plek
  vec3 q = e * scale, c = floor(q); float h = nsH(c); if (h > dens) return vec3(0.0);
  vec3 j = vec3(nsH(c + 3.1), nsH(c + 7.7), nsH(c + 1.9)) * 0.6 + 0.2; vec3 sp = normalize(c + j); float dd = length(e - sp) * scale;
  float m = pow(nsH(c + 11.3), 7.0); float b = (0.04 + 2.2 * m) * exp(-dd * dd * 900.0); float tk = nsH(c + 5.5);
  return b * mix(vec3(1.0, 0.78, 0.55), vec3(0.7, 0.82, 1.0), tk); }
vec3 nightSkyCol(vec3 d, float time, float night, float T) {
  vec3 e = vec3(dot(uSkyR0, d), dot(uSkyR1, d), dot(uSkyR2, d)); float up = smoothstep(-0.02, 0.1, d.y), ext = mix(0.35, 1.0, smoothstep(0.0, 0.35, d.y)); // extinctie laag bij de horizon
  vec3 col = (nsStars(e, 220.0, 0.10) + nsStars(e, 90.0, 0.06) * 1.6) * (0.85 + 0.15 * sin(time * 3.0 + dot(e, vec3(97.0, 41.0, 13.0))) * (1.0 - d.y));
  vec3 gnp = vec3(-0.8676, -0.1981, 0.4560), gc = vec3(-0.0549, -0.8734, -0.4838); float gb = dot(e, gnp); // galactische pool en centrum (J2000)
  float mw = exp(-gb * gb * 28.0) * (0.55 + 0.45 * smoothstep(-0.2, 1.0, dot(e, gc))) * (0.35 + 0.65 * (nsN3(e * 9.0) * 0.6 + nsN3(e * 23.0) * 0.4)); // wolkige structuur (stofbanden)
  col += vec3(0.010, 0.011, 0.014) * mw;
  col *= night * T * up * ext;
  // maan: bol belicht door de echte zon (fase volgt vanzelf), aardschijn op de donkere kant, zachte halo
  vec3 md = normalize(moonDir); float cs = dot(d, md); float R = 0.00456; // straal ~0,26°
  if (cs > 0.999 && md.y > -0.05) { vec3 tx = normalize(cross(md, vec3(0.0, 1.0, 0.0) + vec3(0.0001))); vec3 ty = cross(tx, md); vec2 o = vec2(dot(d, tx), dot(d, ty)) / R; float r2 = dot(o, o);
    float disc = 1.0 - smoothstep(0.92, 1.0, r2); vec3 n = normalize(tx * o.x + ty * o.y - md * sqrt(max(0.0, 1.0 - r2)));
    float lit = max(dot(n, normalize(moonSun)), 0.0), mare = 1.0 - 0.32 * smoothstep(0.45, 0.75, nsN(o * 1.7 + 3.0) * 0.65 + nsN(o * 4.3) * 0.35); // maria (donkere zeeën)
    col += vec3(1.0, 0.97, 0.9) * (lit * 1.9 * mare + 0.004 * (1.0 - moonIllum) * (1.0 - moonIllum)) * disc * T * smoothstep(-0.05, 0.02, md.y) * max(night, 0.15); }
  col += vec3(0.6, 0.65, 0.8) * pow(max(cs, 0.0), 1800.0) * 0.05 * pow(moonIllum, 1.5) * night * smoothstep(-0.05, 0.05, md.y) * (0.4 + 0.6 * T);
  return col; }`;

// WGSL-vertaling van NIGHT_GLSL (WebGPU: koepel van de fysieke lucht en de 8.x-lucht in nodeMats), regel voor regel gelijk
export const NIGHT_WGSL_LIB = `
fn ns_h(p0: vec3f) -> f32 { var p = fract(p0 * 0.3183099 + 0.1); p = p * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
fn ns_stars(e: vec3f, scale: f32, dens: f32) -> vec3f {
  let q = e * scale; let c = floor(q); let h = ns_h(c); if (h > dens) { return vec3f(0.0); }
  let j = vec3f(ns_h(c + 3.1), ns_h(c + 7.7), ns_h(c + 1.9)) * 0.6 + 0.2; let sp = normalize(c + j); let dd = length(e - sp) * scale;
  let m = pow(ns_h(c + 11.3), 7.0); let b = (0.04 + 2.2 * m) * exp(-dd * dd * 900.0); let tk = ns_h(c + 5.5);
  return b * mix(vec3f(1.0, 0.78, 0.55), vec3f(0.7, 0.82, 1.0), tk); }
fn ns_n3(p: vec3f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ns_h(i), ns_h(i + vec3f(1.0, 0.0, 0.0)), f.x), mix(ns_h(i + vec3f(0.0, 1.0, 0.0)), ns_h(i + vec3f(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(ns_h(i + vec3f(0.0, 0.0, 1.0)), ns_h(i + vec3f(1.0, 0.0, 1.0)), f.x), mix(ns_h(i + vec3f(0.0, 1.0, 1.0)), ns_h(i + vec3f(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
fn ns_n(p: vec2f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ns_h(vec3f(i, 1.0)), ns_h(vec3f(i + vec2f(1.0, 0.0), 1.0)), f.x), mix(ns_h(vec3f(i + vec2f(0.0, 1.0), 1.0)), ns_h(vec3f(i + vec2f(1.0, 1.0), 1.0)), f.x), f.y); }
fn ns_ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;
export const NIGHT_WGSL_FN = `fn rw_nightSky(d0: vec3f, time: f32, night: f32, Tr: f32, R0: vec3f, R1: vec3f, R2: vec3f, md0: vec3f, ms: vec3f, illum: f32) -> vec3f {
  let d = normalize(d0); let e = vec3f(dot(R0, d), dot(R1, d), dot(R2, d)); let up = ns_ss(-0.02, 0.1, d.y); let ext = mix(0.35, 1.0, ns_ss(0.0, 0.35, d.y));
  var col = (ns_stars(e, 220.0, 0.10) + ns_stars(e, 90.0, 0.06) * 1.6) * (0.85 + 0.15 * sin(time * 3.0 + dot(e, vec3f(97.0, 41.0, 13.0))) * (1.0 - d.y));
  let gnp = vec3f(-0.8676, -0.1981, 0.4560); let gc = vec3f(-0.0549, -0.8734, -0.4838); let gb = dot(e, gnp);
  let mw = exp(-gb * gb * 28.0) * (0.55 + 0.45 * ns_ss(-0.2, 1.0, dot(e, gc))) * (0.35 + 0.65 * (ns_n3(e * 9.0) * 0.6 + ns_n3(e * 23.0) * 0.4));
  col += vec3f(0.010, 0.011, 0.014) * mw;
  col *= night * Tr * up * ext;
  let md = normalize(md0); let cs = dot(d, md); let R = 0.00456;
  if (cs > 0.999 && md.y > -0.05) { let tx = normalize(cross(md, vec3f(0.0001, 1.0001, 0.0001))); let ty = cross(tx, md); let o = vec2f(dot(d, tx), dot(d, ty)) / R; let r2 = dot(o, o);
    let disc = 1.0 - ns_ss(0.92, 1.0, r2); let n = normalize(tx * o.x + ty * o.y - md * sqrt(max(0.0, 1.0 - r2)));
    let lit = max(dot(n, normalize(ms)), 0.0); let mare = 1.0 - 0.32 * ns_ss(0.45, 0.75, ns_n(o * 1.7 + 3.0) * 0.65 + ns_n(o * 4.3) * 0.35);
    col += vec3f(1.0, 0.97, 0.9) * (lit * 1.9 * mare + 0.004 * (1.0 - illum) * (1.0 - illum)) * disc * Tr * ns_ss(-0.05, 0.02, md.y) * max(night, 0.15); }
  col += vec3f(0.6, 0.65, 0.8) * pow(max(cs, 0.0), 1800.0) * 0.05 * pow(illum, 1.5) * night * ns_ss(-0.05, 0.05, md.y) * (0.4 + 0.6 * Tr);
  return col; }`;

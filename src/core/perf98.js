import { _t } from './i18n.js';
// 9.8 Performance 4.0: automatische grafische instellingen en geheugenbeheer.
// autoProfile(): beginprofiel uit wat de browser echt meldt (GPU-naam, geheugen, kernen, scherm, mobiel). Het is een
// startpunt, geen meting: daarna stuurt de bestaande dynamische resolutie/kwaliteitstrappen (main.js dynRes) bij op
// gemeten frametijden. De speler kan altijd zelf een profiel kiezen; dan wordt niets meer automatisch gewijzigd.
// MemoryGuard: houdt JS-heap (performance.memory, alleen Chromium) en GPU-objecten (renderer.info.memory) tegen een
// budget; bij overschrijding eerst niet-gebruikte geluidsopnames vrijgeven, daarna één kwaliteitstrap omlaag.
export function gpuClass(name = '') {
  const g = String(name).toLowerCase();
  if (!g) return 'unknown';
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(g)) return 'software';
  if (/apple m\d|apple gpu/.test(g)) return 'apple';
  if (/adreno|mali|powervr|apple a\d|immortalis|xclipse/.test(g)) return 'mobile';
  if (/rtx|radeon rx|arc a|quadro|rx \d{4}|geforce gtx 1[0-9]{3}|geforce gtx [2-9]|radeon pro|titan/.test(g)) return 'discrete';
  if (/intel|uhd|iris|vega \d|radeon\(tm\) graphics|radeon graphics/.test(g)) return 'integrated';
  if (/geforce|nvidia|radeon/.test(g)) return 'discrete';
  return 'unknown';
}
export function autoProfile(info = {}) {
  const cls = gpuClass(info.gpu), mem = info.memoryGB ?? null, cores = info.cores ?? null, px = (info.w || 1920) * (info.h || 1080) * (info.dpr || 1) ** 2;
  let p, why = [];
  if (cls === 'software') { p = 'verylow'; why.push('software-renderer'); }
  else if (info.mobile || cls === 'mobile') { p = (mem != null && mem >= 6) ? 'mobileQuality' : (mem != null && mem <= 3) ? 'mobileSaver' : 'mobile'; if (info.tablet && p !== 'mobileSaver') p = 'tablet'; why.push(_t('mobiel toestel'));
    /* 10.2 Mobile HD: smartphones met WebGPU zijn recente toestellen (iOS 26+: iPhone 11 en nieuwer; Android: Chrome 121+ met Vulkan).
       iOS meldt geen geheugen; Android pas vanaf 8 GB. Startpunt, geen meting: de kwaliteitstrappen sturen bij, de benchmark toont het resultaat. */
    if (info.webgpu && !info.tablet && p !== 'mobileSaver' && (mem == null ? !!info.ios : mem >= 8)) { p = 'mobileHD'; why.push('WebGPU'); } }
  else if (cls === 'apple') { p = /m[3-9] (pro|max)/i.test(info.gpu) ? 'm4quality' : 'm4balanced'; why.push('Apple Silicon'); }
  else if (cls === 'discrete') { p = (mem == null || mem >= 8) && (cores == null || cores >= 8) ? 'ultra' : 'high'; why.push('losse GPU'); }
  else if (cls === 'integrated') { p = (mem != null && mem < 8) || (cores != null && cores < 4) ? 'low' : 'medium'; why.push(_t('geïntegreerde GPU')); }
  else { p = mem != null && mem <= 4 ? 'low' : 'high'; why.push(_t('GPU onbekend')); }
  // zeer hoge resolutie (4K/retina) kost veel pixels: één stap terug op niet-losse GPU's
  const down = { ultra: 'high', high: 'medium', medium: 'low', m4quality: 'm4balanced' };
  if (px > 7e6 && cls !== 'discrete' && down[p]) { p = down[p]; why.push(_t('hoge resolutie')); }
  if (info.saveData) { p = info.mobile ? 'mobileSaver' : 'battery'; why.push('databesparing'); }
  return { profile: p, gpuClass: cls, why };
}
export function deviceInfo(gl) {
  const ua = globalThis.navigator?.userAgent || '', nav = globalThis.navigator || {};
  const I = { mobile: /Android|iPhone|iPad|Mobile/i.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1), ios: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1), webgpu: !!nav.gpu,
    tablet: /iPad/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) || (/Android/.test(ua) && !/Mobile/.test(ua)),
    memoryGB: nav.deviceMemory ?? null, cores: nav.hardwareConcurrency ?? null, w: globalThis.screen?.width || globalThis.innerWidth, h: globalThis.screen?.height || globalThis.innerHeight, dpr: globalThis.devicePixelRatio || 1, saveData: !!nav.connection?.saveData };
  try { const c = gl || globalThis.document?.createElement('canvas').getContext('webgl2'); if (c) { const e = c.getExtension('WEBGL_debug_renderer_info'); I.gpu = e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER); } } catch (e) { /* geen WebGL2 */ }
  return I;
}
// geheugenbudget: JS-heap max. 60 % van de browserlimiet (of 1/4 van het toestelgeheugen), GPU: textures/geometrieën per profielklasse
export function memoryBudget(info = {}, heapLimit = null) {
  const dev = info.memoryGB ? info.memoryGB * 1024 : null; const heapMB = Math.round(Math.min(heapLimit ? heapLimit / 1048576 * 0.6 : 2048, dev ? dev / 4 : 2048));
  const small = info.mobile || (info.memoryGB != null && info.memoryGB <= 4);
  return { heapMB, textures: small ? 600 : 2500, geometries: small ? 6000 : 30000 };
}
export class MemoryGuard {
  constructor({ budget, every = 5, cooldown = 30, onPressure } = {}) { this.budget = budget; this.every = every; this.cooldown = cooldown; this.onPressure = onPressure; this.t = 0; this.lastAct = -1e9; this.clock = 0; this.stats = { checks: 0, pressure: 0, actions: [] }; this.last = null; }
  sample(m) { // m: { heapMB, textures, geometries, gpuMB? }
    const B = this.budget; const over = []; if (m.heapMB != null && m.heapMB > B.heapMB) over.push('heap'); if (m.gpuMB != null && B.gpuMB && m.gpuMB > B.gpuMB) over.push('gpu'); /* 10.2: ook zonder performance.memory (Safari) */ if (m.textures > B.textures) over.push('textures'); if (m.geometries > B.geometries) over.push('geometries');
    this.last = { ...m, over }; return over;
  }
  update(dt, read) {
    this.clock += dt; this.t += dt; if (this.t < this.every) return null; this.t = 0; this.stats.checks++;
    const over = this.sample(read()); if (!over.length) return null; this.stats.pressure++;
    if (this.clock - this.lastAct < this.cooldown) return null; this.lastAct = this.clock;
    const step = this.stats.actions.length === 0 || (over.includes('heap') || over.includes('gpu')) && this.stats.actions[this.stats.actions.length - 1] !== 'evict' ? 'evict' : 'adapt';
    this.stats.actions.push(step); this.onPressure?.(step, over); return step;
  }
}

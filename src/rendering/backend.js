// 9.0: keuze van de renderer: Automatisch, WebGPU of WebGL2.
// - WebGPU vraagt een beveiligde context (https of localhost) en een browser met navigator.gpu.
// - Lukt de WebGPU-start niet (geen adapter, apparaatfout, fout bij init), dan valt het spel automatisch terug op WebGL2.
// - Een canvas dat al een WebGL-context had, kan geen WebGPU-context meer krijgen (en omgekeerd): dan wordt het canvas
//   vervangen door een kopie en wordt de invoer opnieuw gekoppeld.
// - Verliest WebGPU tijdens het spelen het apparaat, dan start de volgende rit met WebGL2 (sessievlag) en krijgt de speler een melding.
import { _t } from '../core/i18n.js';
import { Renderer } from './renderer.js';
import { settings } from '../core/settings.js';
import { bus } from '../core/util.js';

export const RENDERERS = ['auto', 'webgpu', 'webgl2'];
// Automatisch kiest WebGPU wanneer de browser het aanbiedt (zie LIMITATIONS voor de effecten die per renderer verschillen).
export const AUTO_PREFERS_WEBGPU = true;
export const BACKEND = { requested: 'auto', active: null, reason: '', adapter: null, fallback: null, lost: null, initMs: 0 };
if (typeof window !== 'undefined') window.__backend = BACKEND;
const LOST_KEY = 'rw.webgpuLost';

export async function probeWebGPU() {
  if (typeof navigator === 'undefined' || !navigator.gpu) return { ok: false, reason: typeof isSecureContext !== 'undefined' && !isSecureContext ? _t('geen beveiligde context (WebGPU vraagt https of localhost)') : _t('deze browser biedt geen WebGPU aan') };
  try {
    const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!a) return { ok: false, reason: _t('geen WebGPU-adapter beschikbaar') };
    const i = a.info || {}; return { ok: true, info: { vendor: i.vendor || '', architecture: i.architecture || '', description: i.description || '', fallbackAdapter: !!(a.isFallbackAdapter || i.isFallbackAdapter) } };
  } catch (e) { return { ok: false, reason: 'adapterfout: ' + e.message }; }
}

// welke renderer deze start moet proberen (zonder te starten)
export function plannedBackend(want = settings.renderer || 'auto') {
  let lost = null; try { lost = sessionStorage.getItem(LOST_KEY); } catch (e) { /* geen opslag */ }
  if (want === 'webgl2') return { gpu: false, why: _t('gekozen in de instellingen') };
  if (lost && want === 'auto') return { gpu: false, why: _t('WebGPU verloor eerder in deze sessie het apparaat') };
  if (want === 'webgpu') return { gpu: true, why: _t('gekozen in de instellingen') };
  return AUTO_PREFERS_WEBGPU ? { gpu: true, why: 'automatisch' } : { gpu: false, why: 'automatisch' };
}

function freshCanvas(canvas, kind, input) {
  if (!canvas.__rwLost && (!canvas.__rwCtx || canvas.__rwCtx === kind)) { canvas.__rwCtx = kind; return canvas; } // 10.2: na GPU-/contextverlies altijd een nieuwe canvas (anders dezelfde verloren context)
  const c = canvas.cloneNode(false); canvas.replaceWith(c); c.__rwCtx = kind; input?.attach?.(c); return c;
}

// 10.0 Seamless 2.0: shared = Renderer van de lopende wereld -> nieuwe wrapper op dezelfde context/canvas (geen tweede GPU-context)
export async function createRenderer(canvas, input, shared = null) {
  if (shared?.renderer) { if (shared.backend === 'webgpu') { const { RendererGPU } = await import('./rendererGPU.js'); return new RendererGPU(shared.canvas, shared.renderer, { shared: true }); }
    return new Renderer(shared.canvas, shared.renderer, { backend: 'webgl2', shared: true }); }
  // 10.1 noodmodus (RWBoot.safe): altijd WebGL2, zonder de instelling te wijzigen
  const safe = !!globalThis.RWBoot?.safe; const want = safe ? 'webgl2' : RENDERERS.includes(settings.renderer) ? settings.renderer : 'auto'; const plan = safe ? { gpu: false, why: _t('noodmodus') } : plannedBackend(want);
  Object.assign(BACKEND, { requested: want, active: null, reason: plan.why, adapter: null, fallback: null, lost: null });
  const t0 = performance.now();
  if (plan.gpu) {
    const pr = await probeWebGPU();
    if (!pr.ok) BACKEND.fallback = pr.reason;
    else {
      BACKEND.adapter = pr.info;
      try {
        const c = freshCanvas(canvas, 'webgpu', input); const { RendererGPU } = await import('./rendererGPU.js');
        const r = await RendererGPU.create(c);
        r.renderer.onDeviceLost = (info) => { c.__rwLost = true; BACKEND.lost = info?.message || _t('apparaat verloren'); BACKEND.lostAt = Math.round(performance.now()); window.__lostAt?.(BACKEND.lost + ' @' + BACKEND.lostAt + 'ms'); try { sessionStorage.setItem(LOST_KEY, '1'); } catch (e) { /* */ } bus.emit('toast', { text: _t('WebGPU-apparaat verloren – de rit wordt hersteld met WebGL2.'), kind: 'warn' }); /* 10.2: de lopende rit herstellen (main.js recoverRide) */ try { globalThis.dispatchEvent?.(new CustomEvent('rw:gpu-lost', { detail: { kind: 'webgpu', reason: BACKEND.lost } })); } catch (x) { /* geen window */ } };
        BACKEND.active = 'webgpu'; BACKEND.initMs = Math.round(performance.now() - t0); return r;
      } catch (e) { console.warn('WebGPU kon niet starten, terugval naar WebGL2:', e); BACKEND.fallback = _t('WebGPU-start mislukt:') + ' ' + (e.message || e); }
    }
    if (want === 'webgpu') bus.emit('toast', { text: _t('WebGPU niet beschikbaar (') + BACKEND.fallback + _t(') – WebGL2 wordt gebruikt.'), kind: 'warn' });
  }
  const c = freshCanvas(canvas, 'webgl2', input); const r = new Renderer(c);
  BACKEND.active = 'webgl2'; BACKEND.initMs = Math.round(performance.now() - t0); return r;
}

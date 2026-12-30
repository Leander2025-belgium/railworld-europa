// 10.2 Performance Control Center (F8 in het spel, of via 🩺 Diagnose). Toont uitsluitend gemeten waarden:
// frametijdgrafiek, FPS (gemiddeld, 1%-low, p95/p99), CPU-tijd van het spel, renderer/GPU, profiel en adaptieve trap,
// tekenaanroepen/driehoeken, GPU-geometrieën/-texturen, JS-heap, wereldtegels, netwerk (geladen bestanden), laadtijden van de rit,
// wisseltijden (camera, RailPhone, venster), waakhondlog, herstel en fouten. Alles exporteerbaar als JSON.
// GPU-tijd per frame wordt niet getoond: de browser geeft die niet betrouwbaar (geen schatting).
import { _t, t } from '../core/i18n.js';
import { VERSION } from '../core/version.js';
import { settings, gfx, ADAPT, mainProfileOf } from '../core/settings.js';
import { PERF } from '../core/perfStats.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mb = (b) => b == null ? null : Math.round(b / 1048576);

// momentopname van alle meetwaarden (ook gebruikt voor de export)
export function perfSnapshot(app) {
  const g = app?.game?.running ? app.game : null, r = g?.r, st = r?.stats?.() || {};
  const net = (() => { try { const E = performance.getEntriesByType('resource'); let bytes = 0, cached = 0; for (const e of E) { bytes += e.transferSize || 0; if (e.transferSize === 0 && e.decodedBodySize > 0) cached++; } return { files: E.length, transferMB: Math.round(bytes / 1048576 * 10) / 10, fromCache: cached }; } catch (e) { return null; } })();
  let chunks = null; if (g?.world?.chunks) { chunks = { total: g.world.chunks.size, ready: 0 }; for (const c of g.world.chunks.values()) if (c.ready) chunks.ready++; }
  const W = window.__rwWatchdog;
  return {
    version: VERSION, time: new Date().toISOString(), ua: navigator.userAgent,
    frames: PERF.summary(600), framesAll: PERF.summary(), actions: PERF.actions,
    renderer: r ? { backend: r.backend, gpu: (() => { try { return r.gpuName?.(); } catch (e) { return null; } })(), resScale: r.resScale ?? 1, lost: window.__backend?.lost || null, fallback: window.__backend?.fallback || null } : null,
    settings: { profile: settings.profile, mainProfile: mainProfileOf(settings.profile), adaptLevel: ADAPT.level, fpsLimit: settings.fpsLimit || gfx().fpsCap || 0, view: gfx().view, shadows: gfx().shadows, pixelRatio: gfx().pixelRatio, dynRes: settings.dynRes !== false, adaptive: settings.adaptive !== false },
    render: { calls: st.calls ?? null, triangles: st.triangles ?? null, geometries: st.geometries ?? null, textures: st.textures ?? null, programs: st.programs ?? null, distHidden: r?.distHidden ?? null },
    memory: { heapMB: mb(performance.memory?.usedJSHeapSize), heapLimitMB: mb(performance.memory?.jsHeapSizeLimit) },
    world: g ? { route: g.route?.data?.id, chunks, trainsSim: g.traffic?.trains?.length ?? null, trainsDrawn: g.views?.size ?? null, people: g.crowd?.visible ?? null, peopleFar: g.crowd?.visibleLo ?? null } : null,
    network: net,
    load: g?.loadTimeline || window.__loadTimeline || null, prewarm: g?.prewarmInfo || null,
    watchdog: W ? { hitches: W.hitches, recovers: W.recovers, log: W.log.slice(-20) } : null, recover: window.__rwRecover || null,
    errors: (window.__errors || []).slice(-15),
  };
}

function drawGraph(cv) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, s = PERF.series(300).interval, top = 100;
  c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(255,255,255,.25)'; c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '10px sans-serif';
  for (const [ms, l] of [[16.7, '60 FPS'], [33.3, '30 FPS']]) { const y = h - ms / top * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); c.fillText(l, 4, y - 2); }
  const bw = w / 300; for (let i = 0; i < s.length; i++) { const v = Math.min(top, s[i]); c.fillStyle = v > 50 ? '#e5484d' : v > 33.4 ? '#f5a524' : '#30a46c'; c.fillRect((300 - s.length + i) * bw, h - v / top * h, Math.max(1, bw - 0.5), v / top * h); }
}

export function perfCenterScreen(ui) {
  const app = ui.app; let rep = perfSnapshot(app);
  ui.modal(`<h2>${_t('Performance Control Center')}</h2><canvas id="pcGraph" width="600" height="120" style="width:100%;height:120px;border-radius:6px"></canvas><p class="small muted">${_t('Frametijd van de laatste 300 frames (groen < 33 ms, oranje < 50 ms, rood ≥ 50 ms).')}</p>
    <div class="row"><button id="pcJson">${_t('Exporteren (JSON)')}</button><button id="pcBench">${_t('Standaardbenchmark (±12 min)')}</button><button id="pcClose">${_t('Sluiten')}</button></div><div id="pcBody"></div>`, 'wide');
  const B = document.getElementById('pcBody'), cv = document.getElementById('pcGraph'), row = (k, v) => `<tr><td>${esc(k)}</td><td>${v ?? '—'}</td></tr>`;
  const draw = () => {
    rep = perfSnapshot(app); const F = rep.frames, R = rep.renderer, S = rep.settings, Rn = rep.render, M = rep.memory, Wd = rep.world, N = rep.network; let h = '';
    h += `<h3>${_t('Beeld')}</h3><table class="bench">${row(_t('FPS gemiddeld / 1%-low'), F.frames ? F.avgFps + ' / ' + F.low1Fps : '—')}${row(_t('Frametijd p50 / p95 / p99 / max'), F.frames ? [F.p50, F.p95, F.p99, F.max].join(' / ') + ' ms' : '—')}${row(_t('CPU-tijd spel per frame'), F.cpuAvgMs != null ? F.cpuAvgMs + ' ms' : '—')}${row(_t('GPU-tijd per frame'), _t('niet beschikbaar in de browser (wordt niet geschat)'))}</table>`;
    h += `<h3>${_t('Renderer en instellingen')}</h3><table class="bench">${row('Renderer', R ? esc(R.backend) + (R.fallback ? ' (' + esc(R.fallback) + ')' : '') : '—')}${row('GPU', R ? esc(R.gpu || '?') : '—')}${row(_t('Profiel'), esc(t('prof.' + S.mainProfile)) + (S.mainProfile !== S.profile ? ' · ' + esc(t('prof.' + S.profile)) : ''))}${row(_t('Adaptieve trap / resolutie'), S.adaptLevel + ' / ' + (R ? Math.round(R.resScale * 100) + ' %' : '—'))}${row(_t('FPS-limiet'), S.fpsLimit || _t('geen'))}${row(_t('Zichtafstand / schaduwkaart'), S.view + ' m / ' + (S.shadows || _t('uit')))}</table>`;
    h += `<h3>${_t('Belasting')}</h3><table class="bench">${row(_t('Draw calls / driehoeken'), (Rn.calls ?? '—') + ' / ' + (Rn.triangles != null ? Rn.triangles.toLocaleString() : '—'))}${row(_t('GPU-geometrieën / texturen'), (Rn.geometries ?? '—') + ' / ' + (Rn.textures ?? '—'))}${row('JS-heap', M.heapMB != null ? M.heapMB + ' MB / ' + M.heapLimitMB + ' MB' : _t('niet beschikbaar in deze browser'))}
      ${Wd ? row(_t('Wereldtegels klaar'), Wd.chunks ? Wd.chunks.ready + ' / ' + Wd.chunks.total : '—') + row(_t('Treinen (gesimuleerd / getekend)'), Wd.trainsSim + ' / ' + Wd.trainsDrawn) + row(_t('Reizigers (waarvan ver, eenvoudig)'), (Wd.people ?? '—') + ' (' + (Wd.peopleFar ?? 0) + ')') : ''}${row(_t('Netwerk: bestanden / overgedragen / uit cache'), N ? N.files + ' / ' + N.transferMB + ' MB / ' + N.fromCache : '—')}</table>`;
    if (rep.load?.length) h += `<h3>${_t('Laadtijden van deze rit')}</h3><p class="small">${rep.load.map(x => esc(x.k) + ' ' + (x.ms / 1000).toFixed(1) + ' s').join(' · ')}</p>`;
    const A = rep.actions.slice(-12).reverse(); h += `<h3>${_t('Wisseltijden (traagste frame na de actie)')}</h3>` + (A.length ? `<table class="bench">${A.map(a => row(a.label, a.worstMs + ' ms' + (a.worstMs > 1000 ? ' ⚠' : ''))).join('')}</table>` : `<p class="small muted">${_t('Nog geen acties gemeten.')}</p>`);
    const Wl = rep.watchdog; h += `<h3>${_t('Haperingen en herstel')}</h3><p class="small">${Wl ? _t('Haperingen: {h} · herstel: {r}', { h: Wl.hitches, r: Wl.recovers }) : '—'}</p>` + (Wl?.log?.length ? '<pre class="small">' + esc(Wl.log.slice(-8).map(e => JSON.stringify(e)).join('\n')) + '</pre>' : '');
    h += `<h3>${_t('Laatste fouten (')}${rep.errors.length})</h3>` + (rep.errors.length ? '<pre class="small">' + esc(rep.errors.map(e => e.t + ' ' + e.m).join('\n')) + '</pre>' : '<p class="small">' + _t('Geen fouten opgevangen in deze sessie.') + '</p>');
    B.innerHTML = h; drawGraph(cv);
  };
  draw(); const timer = setInterval(() => { if (!document.getElementById('pcBody')) { clearInterval(timer); return; } draw(); }, 1000);
  document.getElementById('pcClose').onclick = () => { clearInterval(timer); ui.closeModal(); };
  document.getElementById('pcJson').onclick = () => { const a = document.createElement('a'); a.download = 'railworld-performance-' + Date.now() + '.json'; a.href = URL.createObjectURL(new Blob([JSON.stringify(perfSnapshot(app), null, 1)], { type: 'application/json' })); a.click(); };
  document.getElementById('pcBench').onclick = () => { clearInterval(timer); ui.closeModal(); import('../core/benchmark.js').then(B => ui.benchmark?.(B.standardOpts())); };
  return { draw, stop: () => clearInterval(timer) };
}

// 9.0 Ingebouwde prestatietest ("Prestatietest" in Instellingen): vaste, herhaalbare camerarit langs een echte route,
// één keer per kwaliteitsprofiel. Meet uitsluitend wat de browser betrouwbaar kan meten: tijd tussen frames (rAF),
// CPU-tijd van een spelframe, draw calls, driehoeken en JS-heap. Geen GPU-temperatuur of stroomverbruik (niet uitleesbaar).
// Tijdens de test staan dynamische resolutie, adaptieve kwaliteit en FPS-limiet uit, zodat de profielen eerlijk vergelijkbaar zijn.
import { settings, saveSettings, ADAPT, PROFILES } from './settings.js';

export const BENCH = {
  route: 'koeln-frankfurt', // druk Duits net met stad, stations, tunnels en snelle lijn
  profiles: ['m4battery', 'm4balanced', 'm4quality'],
  warmup: 6, seconds: 40, speed: 55, height: 14,
};

// Statistiek over frametijden in ms (pure functie, unit-getest).
export function frameStats(ms) {
  const a = [...ms].filter(x => Number.isFinite(x) && x > 0).sort((x, y) => x - y), n = a.length;
  if (!n) return { frames: 0 };
  const q = (p) => a[Math.min(n - 1, Math.floor(n * p))], sum = a.reduce((s, x) => s + x, 0);
  const worst = a.slice(Math.floor(n * 0.99)), lowMs = worst.reduce((s, x) => s + x, 0) / worst.length;
  const r1 = (x) => Math.round(x * 10) / 10;
  return { frames: n, avgFps: r1(1000 * n / sum), p50: r1(q(0.5)), p95: r1(q(0.95)), p99: r1(q(0.99)), max: r1(a[n - 1]),
    low1Fps: r1(1000 / lowMs), over33: +(a.filter(x => x > 33.4).length / n).toFixed(3), over50: +(a.filter(x => x > 50).length / n).toFixed(3) };
}

// Advies: het zwaarste profiel dat het doel haalt. "Haalt" = gemiddelde ≥ 95 % van het doel, p95 ≤ 1,25 × frame-budget
// en 1%-low ≥ 60 % van het doel. Haalt geen enkel profiel 60, dan het zwaarste dat 30 haalt; anders het lichtste.
export function recommend(results, target = 60) {
  const ok = (r, T) => r?.stats?.frames > 30 && r.stats.avgFps >= T * 0.95 && r.stats.p95 <= 1250 / T && r.stats.low1Fps >= T * 0.6;
  const order = results.filter(r => r?.stats?.frames).sort((a, b) => weight(b.profile) - weight(a.profile));
  for (const T of target >= 60 ? [60, 30] : [target]) { const r = order.find(x => ok(x, T)); if (r) return { profile: r.profile, fps: T, ...(r.renderer ? { renderer: r.renderer } : {}) }; }
  const light = order[order.length - 1]; return light ? { profile: light.profile, fps: null, ...(light.renderer ? { renderer: light.renderer } : {}) } : null;
}
function weight(p) { const g = PROFILES[p] || {}; return (g.pixelRatio || 1) * 10 + (g.shadows || 0) / 1024 + (g.view || 0) / 2000 + (g.bloom ? 1 : 0); }

// 9.0 renderervergelijking: per profiel WebGPU naast WebGL2 (alleen gemeten resultaten zonder terugval). Pure functie.
export function rendererCompare(results) {
  const by = {}; for (const r of results || []) { if (!r?.stats?.frames || r.fallback || !r.renderer) continue; (by[r.profile] ||= {})[r.renderer] = r; }
  return Object.entries(by).filter(([, v]) => v.webgpu && v.webgl2).map(([profile, v]) => ({ profile,
    webgpu: { avgFps: v.webgpu.stats.avgFps, low1Fps: v.webgpu.stats.low1Fps, p95: v.webgpu.stats.p95, cpuP50: v.webgpu.cpuMs?.p50 ?? null, drawCalls: v.webgpu.drawCalls },
    webgl2: { avgFps: v.webgl2.stats.avgFps, low1Fps: v.webgl2.stats.low1Fps, p95: v.webgl2.stats.p95, cpuP50: v.webgl2.cpuMs?.p50 ?? null, drawCalls: v.webgl2.drawCalls },
    fpsRatio: v.webgl2.stats.avgFps ? Math.round(100 * v.webgpu.stats.avgFps / v.webgl2.stats.avgFps) / 100 : null }));
}

// Camerapositie op tijd t (s) langs de route: vooruit kijkend, iets naast en boven het spoor (pure functie op een Route).
export function benchPose(R, s0, t, o = BENCH) {
  const len = R.length || R.L || 1e9, s = Math.min(len - 50, s0 + o.speed * t), lat = 9 * Math.sin(t * 0.13), p = R.pos(s, lat, o.height + 4 * Math.sin(t * 0.09), {});
  return { s, x: p.x, y: p.y, z: p.z, yaw: R.heading(s) + Math.PI, pitch: -0.1 };
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(f, ms, step = 250) { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (f()) return true; await wait(step); } return false; }

// Voert de test uit in de echte game. app = window.__app. onProgress(fractie, tekst). Resultaat = JSON-rapport.
export async function runBenchmark(app, opt = {}) {
  const o = { ...BENCH, ...opt }, prog = opt.onProgress || (() => { }), keep = { profile: settings.profile, dynRes: settings.dynRes, adaptive: settings.adaptive, fpsLimit: settings.fpsLimit, energySaver: settings.energySaver, renderer: settings.renderer };
  const rends = o.renderers || [null], runs = rends.flatMap(rd => o.profiles.map(prof => ({ rd, prof }))); // 9.0: renderervergelijking = zelfde route, poses en profielen per renderer
  const IDX = app.data?.index || [], RI = IDX.find(r => r.id === o.route) || IDX[0]; if (!RI) throw new Error('geen routes geladen');
  const out = { version: '9.0', kind: 'railworld-benchmark', time: new Date().toISOString(), ua: navigator.userAgent, screen: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1 },
    route: RI.id, seconds: o.seconds, compare: !!o.renderers, speedKmh: Math.round(o.speed * 3.6), gpu: null, results: [], note: 'Gemeten in deze browser op dit apparaat; rAF is begrensd op de verversingsfrequentie van het scherm.' };
  try {
    for (let i = 0; i < runs.length; i++) {
      const { rd, prof } = runs[i], tag = (rd ? rd.toUpperCase() + ' · ' : '') + 'Profiel ' + prof; prog(i / runs.length, `${tag}: laden…`);
      Object.assign(settings, { profile: prof, dynRes: false, adaptive: false, fpsLimit: 0, energySaver: false }); if (rd) settings.renderer = rd; ADAPT.level = 0;
      if (app.game) { try { app.game.dispose(); app.game.r?.renderer?.dispose?.(); } catch (e) { /* oude sessie */ } app.game = null; }
      await app.start({ route: RI.id, mode: 'passenger', from: RI.start?.[0]?.id, dir: 1, time: 17 * 3600 + 1800, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, bench: true });
      const g = app.game; if (!g || !await waitFor(() => g.running, 600000)) throw new Error('route niet gestart');
      const R = g.route, s0 = (g.startStation?.s ?? R.stations?.[0]?.s ?? 2000) - 200; g.timeScale = 1; g.setCam('free'); if (g._blend) g._blend = null;
      const put = (t) => { const P = benchPose(R, s0, t, o); Object.assign(g.cam.free, { x: P.x, y: P.y, z: P.z }); g.cam.yaw = P.yaw; g.cam.pitch = P.pitch; g.world.camS = P.s; return P; };
      put(0); await waitFor(() => g.world.readyAround?.(g.world.camS, 900) !== false, 120000, 500);
      const ft = [], cpu = []; let calls = 0, tris = 0, nInfo = 0, t = 0, heap0 = performance.memory?.usedJSHeapSize || null;
      await new Promise(done => {
        let prev = performance.now(); // echte tijd tussen frames (de spellus kapt dt af op 100 ms)
        app.onFrame = (dt) => { const now = performance.now(), raw = now - prev; prev = now; t += dt; put(t); if (t < o.warmup) return; ft.push(raw); cpu.push(g.cpuMs || 0);
          if ((ft.length & 15) === 0) { const I = g.r.stats(); calls += I.calls; tris += I.triangles; nInfo++; }
          if (t >= o.warmup + o.seconds) { app.onFrame = null; done(); } else prog((i + Math.min(1, (t - o.warmup) / o.seconds)) / runs.length, `${tag}: ${Math.ceil(o.warmup + o.seconds - t)} s`); };
      });
      if (!out.gpu) { out.gpu = g.r.gpuName(); out.renderer = g.r.backend; }
      const cs = frameStats(cpu), heap1 = performance.memory?.usedJSHeapSize || null;
      const B = (typeof window !== 'undefined' && window.__backend) || {};
      out.results.push({ profile: prof, renderer: g.r.backend, requested: rd || settings.renderer || 'auto', fallback: rd && g.r.backend !== rd ? (B.fallback || 'terugval') : null, gpu: g.r.gpuName(), stats: frameStats(ft), cpuMs: { p50: cs.p50 ?? null, p95: cs.p95 ?? null }, drawCalls: nInfo ? Math.round(calls / nInfo) : null, triangles: nInfo ? Math.round(tris / nInfo) : null,
        heapMB: heap1 ? Math.round(heap1 / 1048576) : null, heapGrowMB: heap0 && heap1 ? Math.round((heap1 - heap0) / 1048576) : null, chunks: g.world?.chunks?.size ?? null, pixelRatio: +g.r.renderer.getPixelRatio().toFixed(2), distanceKm: +((o.speed * o.seconds) / 1000).toFixed(1) });
    }
  } finally {
    app.onFrame = null; Object.assign(settings, keep); saveSettings();
  }
  if (o.renderers) out.rendererCompare = rendererCompare(out.results);
  out.recommend60 = recommend(out.results.filter(x => !x.fallback), 60); out.recommend30 = recommend(out.results.filter(x => !x.fallback), 30); prog(1, 'Klaar');
  return out;
}

// Leesbare samenvatting voor in het spel (HTML-tabel).
export function benchTable(rep) {
  const rows = rep.results.map(r => `<tr><td>${rep.compare ? `${r.renderer === 'webgpu' ? 'WebGPU' : 'WebGL2'}${r.fallback ? ' ⚠ (terugval van ' + r.requested + ')' : ''} · ` : ''}${r.profile}</td><td>${r.stats.avgFps ?? '–'}</td><td>${r.stats.low1Fps ?? '–'}</td><td>${r.stats.p50 ?? '–'} / ${r.stats.p95 ?? '–'} / ${r.stats.p99 ?? '–'}</td><td>${r.cpuMs.p50 ?? '–'}</td><td>${r.drawCalls ?? '–'}</td><td>${r.heapMB ?? '–'}</td></tr>`).join('');
  const rec = rep.recommend60; return `<p class="small muted">${rep.gpu || ''} · ${rep.screen.w}×${rep.screen.h} @${rep.screen.dpr}x · route ${rep.route} · ${rep.seconds} s per profiel</p>
    <table class="bench"><tr><th>Profiel</th><th>Gem. FPS</th><th>1%-low</th><th>Frametijd p50/p95/p99 ms</th><th>CPU ms</th><th>Draw calls</th><th>Heap MB</th></tr>${rows}</table>
    ${(rep.rendererCompare || []).length ? `<h3>WebGPU vs WebGL2</h3><table class="bench"><tr><th>Profiel</th><th>WebGPU gem./1%-low</th><th>WebGL2 gem./1%-low</th><th>Verhouding</th></tr>${rep.rendererCompare.map(c => `<tr><td>${c.profile}</td><td>${c.webgpu.avgFps} / ${c.webgpu.low1Fps}</td><td>${c.webgl2.avgFps} / ${c.webgl2.low1Fps}</td><td>${c.fpsRatio ?? '–'}×</td></tr>`).join('')}</table>` : rep.compare ? '<p class="small">⚠ Geen volledige vergelijking: één van beide renderers kon niet starten (zie terugval in de tabel).</p>' : ''}
    <p>${rec ? (rec.fps ? `Advies: <b>${rec.profile}</b>${rec.renderer && rep.compare ? ' met ' + (rec.renderer === 'webgpu' ? 'WebGPU' : 'WebGL2') : ''} haalt stabiel ${rec.fps} FPS op dit apparaat.` : `Geen profiel haalt 30 FPS stabiel; lichtste profiel: <b>${rec.profile}</b>.`) : ''}</p>`;
}

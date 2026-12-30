// 10.2 Performance & Experience: gestandaardiseerde meting, identiek voor elke versie (10.1 ↔ 10.2).
// Meet per scenario in één browserprofiel (Chromium, eigen gebruikersmap, echte server.mjs op localhost):
//   koude start: tijd tot menu, tijd tot rit (game.running) en tot het eerste gerenderde beeld;
//   steady state (na opwarmen; minstens MEAS_S seconden én 40 beelden, hoogstens 180 s): beeldintervallen (gem. FPS, 1%-low, p95/p99), JS-tijd per beeld (frame()), lange taken
//   (>50 ms, PerformanceObserver), tekenaanroepen, driehoeken, geometrieën, texturen, shaderprogramma's, JS-heap;
//   gecachte start: pagina herladen in hetzelfde profiel en dezelfde rit opnieuw starten (HTTP-cache, service worker, IndexedDB).
// BELANGRIJK: in de ontwikkelcontainer draait SwiftShader (softwarerendering op de CPU). Absolute FPS/frametijden zeggen
// niets over echte hardware; alleen de verhouding tussen versies op dezelfde machine en de GPU-onafhankelijke tellers
// (tekenaanroepen, driehoeken, objecten, geheugen) zijn bruikbaar. Elke uitvoer vermeldt de renderer-adapter.
// Gebruik: RENDERER=webgl2|webgpu node tests/e2e/bench102.cjs <game-map> <uitvoer.json> [scenario,...] [poort]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'bench102.json');
const RND = process.env.RENDERER || 'webgl2', PORT = +(process.argv[5] || 8460 + (RND === 'webgpu' ? 1 : 0));
const WARM = +(process.env.WARM_S || 8), MEAS = +(process.env.MEAS_S || 20);
const SCEN = {
  // id: [route, trein, vertrekstation, camera, profiel, uur]
  ost_cab_high: ['oostende-brussel', 'nmbs_m7', 'oostende', 'cab', 'high', 13],
  ost_chase_high: ['oostende-brussel', 'nmbs_m7', 'oostende', 'chase', 'high', 13],
  kf_chase_high: ['koeln-frankfurt', 'ice408', 'koln-hbf', 'chase', 'high', 13],
  ll_cab_high: ['london-lille', 'eurostar', 'calais-frethun', 'cab', 'high', 13],
  ost_cab_mobile: ['oostende-brussel', 'nmbs_m7', 'oostende', 'cab', 'mobile', 13],
  kf_chase_mobile: ['koeln-frankfurt', 'ice408', 'koln-hbf', 'chase', 'mobile', 13],
};
const LIST = (process.argv[4] || Object.keys(SCEN).join(',')).split(',');
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r1 = (x) => x == null ? null : Math.round(x * 10) / 10;
function stats(iv) { // beeldintervallen (ms) → FPS-cijfers
  if (!iv.length) return {}; const avg = iv.reduce((a, b) => a + b, 0) / iv.length; const s = [...iv].sort((a, b) => b - a);
  const worst1 = s.slice(0, Math.max(1, Math.floor(s.length / 100))); const w1 = worst1.reduce((a, b) => a + b, 0) / worst1.length;
  return { frames: iv.length, fpsAvg: r1(1000 / avg), fps1Low: r1(1000 / w1), p50: r1(q(iv, 0.5)), p95: r1(q(iv, 0.95)), p99: r1(q(iv, 0.99)), max: r1(s[0]), over100ms: iv.filter(x => x > 100).length, over250ms: iv.filter(x => x > 250).length };
}
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* nog niet */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
  const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; const res = { version: ver, renderer: RND, warmS: WARM, measS: MEAS, viewport: '1100x640', host: { cpus: os.cpus().length, model: os.cpus()[0]?.model }, runs: [] };
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])];
  for (const id of LIST) {
    const [route, train, from, cam, prof, hour] = SCEN[id]; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b102-'));
    const ctx = await chromium.launchPersistentContext(dir, { args, viewport: { width: 1100, height: 640 } });
    await ctx.addInitScript((x) => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify(x));
      window.__lt = { n: 0, ms: 0, max: 0 }; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__lt.n++; window.__lt.ms += e.duration; window.__lt.max = Math.max(window.__lt.max, e.duration); } }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* niet ondersteund */ } },
    { profile: prof, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
    const run = { id, route, train, from, cam, prof }; const errs = [];
    const once = async (label) => {
      const p = ctx.pages()[0] || await ctx.newPage(); p.removeAllListeners('pageerror'); p.on('pageerror', e => errs.push(label + ': ' + e.message));
      const nav0 = Date.now(); await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '?') + (process.env.BENCH_QS ? '&' + process.env.BENCH_QS : ''), { waitUntil: 'commit' });
      await p.waitForFunction(() => window.RWBoot && window.RWBoot.ready && window.__app && window.__app.data, null, { timeout: 120000, polling: 20 });
      const menuMs = await p.evaluate(() => Math.round(performance.now()));
      const st = await p.evaluate(async (c) => { const t0 = performance.now(); window.__app.start(c);
        await new Promise((f, rj) => { const k = () => { if (window.__game && window.__game.running) f(); else if (performance.now() - t0 > 300000) rj(new Error('start > 300 s')); else setTimeout(k, 20); }; k(); });
        const tRun = performance.now() - t0; await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); return { startMs: Math.round(tRun), firstFrameMs: Math.round(performance.now() - t0) }; },
      { mode: 'driver', route, trainId: train, from, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
      const timeline = await p.evaluate(() => (window.__game && window.__game.loadTimeline) ? window.__game.loadTimeline.slice() : null); // 10.2: laadtijddiagnose (10.1: null)
      return { p, menuMs, ...st, timeline, wallMs: Date.now() - nav0 };
    };
    try {
      const a = await once('koud'); const p = a.p; run.cold = { menuMs: a.menuMs, startMs: a.startMs, firstFrameMs: a.firstFrameMs, timeline: a.timeline };
      await p.evaluate((c) => window.__game.setCam(c), cam); await p.waitForTimeout(WARM * 1000);
      run.steady = await p.evaluate(async (S) => {
        const g = window.__game, R = g.r, r = R.renderer, inf = r.info, gpu = !!r.isWebGPURenderer; const iv = [], js = [], cnt = []; const lt0 = { ...window.__lt };
        const oR = R.render, oF = g.frame; let last = performance.now();
        R.render = function (...x) { if (!gpu) { inf.autoReset = false; inf.reset(); } const o = oR.apply(this, x); if (gpu) { const s = R.stats(); cnt.push([s.calls, s.triangles]); } else cnt.push([inf.render.calls, inf.render.triangles]); return o; };
        g.frame = function (...x) { const t = performance.now(); iv.push(t - last); last = t; const o = oF.apply(this, x); js.push(performance.now() - t); return o; };
        const t0 = performance.now(); await new Promise(f => { const k = () => { const e = performance.now() - t0; if ((e > S * 1000 && iv.length > 40) || e > 180000) f(); else setTimeout(k, 250); }; k(); }); R.render = oR; g.frame = oF; if (!gpu) inf.autoReset = true;
        const avg = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; iv.shift();
        const lt = window.__lt; const mem = inf.memory || {};
        return { iv, jsAvg: avg(js), jsP95: js.length ? [...js].sort((a, b) => a - b)[Math.floor(js.length * 0.95)] : null, calls: Math.round(avg(cnt.map(c => c[0])) || 0), triangles: Math.round(avg(cnt.map(c => c[1])) || 0),
          geometries: mem.geometries, textures: mem.textures, programs: inf.programs ? inf.programs.length : null, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
          longTasks: lt.n - lt0.n, longTaskMs: Math.round(lt.ms - lt0.ms), adapter: gpu ? 'WebGPU' : (() => { try { const gl = r.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'WebGL2'; } catch (e) { return 'WebGL2'; } })(),
          backend: R.backend || (gpu ? 'webgpu' : 'webgl2'), resScale: R.resScale || 1 };
      }, MEAS);
      const iv = run.steady.iv; delete run.steady.iv; Object.assign(run.steady, stats(iv)); run.steady.jsAvg = r1(run.steady.jsAvg); run.steady.jsP95 = r1(run.steady.jsP95);
      const b = await once('gecacht'); run.cached = { menuMs: b.menuMs, startMs: b.startMs, firstFrameMs: b.firstFrameMs, timeline: b.timeline };
    } catch (e) { run.error = String(e.message || e).slice(0, 300); }
    run.pageErrors = errs.slice(0, 5); res.runs.push(run); console.log(id, JSON.stringify({ cold: run.cold, cached: run.cached, steady: run.steady, error: run.error }));
    await ctx.close(); fs.rmSync(dir, { recursive: true, force: true });
    fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  }
  srv.kill(); process.exit(0);
})();

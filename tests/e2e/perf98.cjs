// 9.8: renderbelasting per kwaliteitsprofiel, 9.7.1 ↔ 9.8 vanuit hetzelfde standpunt (tekenaanroepen, driehoeken,
// geometrieën, texturen, JS-heap, laadtijd). Geen fps-claims: in de ontwikkelcontainer draait SwiftShader (software).
// Gebruik: [RENDERER=webgl2|webgpu] node tests/e2e/perf98.cjs <game-map> <uitvoer.json> [profielen,...]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'perf98.json');
const PROFILES = (process.argv[4] || 'm4balanced,medium,mobile').split(','), RND = process.env.RENDERER || 'webgl2';
const { serve, BASE: BASE0, SECURE_BASE, shot } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
const BASE = (process.env.RENDERER || 'webgl2') === 'webgpu' ? SECURE_BASE : BASE0; // WebGPU vraagt een beveiligde context (localhost)
const VIEWS = [['oostende-brussel', 'nmbs_m7', 'oostende', 'cab'], ['oostende-brussel', 'nmbs_m7', 'oostende', 'chase'], ['koeln-frankfurt', 'ice408', 'koln-hbf', 'chase']];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] }); const res = [];
  for (const prof of PROFILES) for (const [route, train, from, cam] of VIEWS) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
    await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: prof, renderer: RND, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    const t0 = Date.now(); await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, world: 'offline' });
    try { await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 500 }); } catch { res.push({ prof, route, cam, error: 'start mislukt' }); await ctx.close(); continue; }
    const load = (Date.now() - t0) / 1000; await p.evaluate(c => window.__game.setCam(c), cam); await p.waitForTimeout(12000);
    const m = await p.evaluate(async () => { const g = window.__game, r = g.r?.renderer || g.renderer?.renderer; const inf = r.info; const ar = inf.autoReset; inf.autoReset = false; inf.reset?.();
      let n = 0; const t = performance.now(); await new Promise(f => { const k = () => { n++; if ((n >= 24 && performance.now() - t > 1500) || performance.now() - t > 60000) f(); else requestAnimationFrame(k); }; requestAnimationFrame(k); });
      const calls = Math.round((inf.render.calls ?? inf.render.drawCalls) / n), tris = Math.round(inf.render.triangles / n); inf.autoReset = ar; // gemiddeld per beeld over ≥24 beelden (schaduwkaarten worden niet elk beeld bijgewerkt)
      return { calls, triangles: tris, geometries: inf.memory.geometries, textures: inf.memory.textures, frames: n, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, backend: window.__backend?.active || (r.isWebGPURenderer ? 'webgpu' : 'webgl2'), backendReason: window.__backend?.reason || '' }; }).catch(e => ({ error: String(e).slice(0, 120) }));
    res.push({ prof, route, train, cam, load, ...m, pageErrors: errs.slice(0, 2) }); console.log(prof, route, cam, JSON.stringify(m)); await ctx.close();
  }
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await b.close();
})();

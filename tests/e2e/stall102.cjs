// 10.2 diagnose van lange haperingen (>500 ms) onder WebGPU: per beeld welke render-pijplijnen er nieuw gemaakt werden
// (backend.createRenderPipeline omwikkeld: object- en materiaalnaam, tijd) en wat er zichtbaar werd. Alleen diagnose.
// Gebruik: RENDERER=webgpu node tests/e2e/stall102.cjs <game-map> <uit.json> <route> <trein> <van> <cam> <profiel> [seconden] [qs]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os'); const { spawn } = require('child_process');
const [ROOT0, OUT0, route, train, from, cam, prof, secs = '60', qs = ''] = process.argv.slice(2); const ROOT = path.resolve(ROOT0), OUT = path.resolve(OUT0);
const RND = process.env.RENDERER || 'webgpu', PORT = 8495;
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server'); }
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'];
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 's102-')), { args, viewport: { width: 1100, height: 640 } });
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: prof, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html?gpuOffscreen' + (qs ? '&' + qs : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
  await p.evaluate((c) => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 300000, polling: 100 });
  const res = await p.evaluate(async ([cam, secs]) => {
    const g = window.__game, core = g.r.renderer, be = core.backend; const t0 = performance.now(); const made = []; let cur = [];
    const orig = be.createRenderPipeline.bind(be);
    be.createRenderPipeline = function (ro, promises) { const a = performance.now(); const r = orig(ro, promises); const ms = performance.now() - a; const e = { t: Math.round(a - t0), ms: Math.round(ms * 10) / 10, async: !!promises, obj: (ro.object?.name || ro.object?.type || '?') + (ro.object?.parent?.name ? '<' + ro.object.parent.name : ''), mat: (ro.material?.name || ro.material?.type || '?'), pass: ro.context?.depth === false ? 'nodepth' : (ro.camera?.isOrthographicCamera ? 'ortho/schaduw' : 'persp') }; made.push(e); cur.push(e); return r; };
    g.setCam(cam); const stalls = []; let prev = performance.now(), n = 0; const ivs = [];
    await new Promise((done) => { const f = () => { const now = performance.now(), iv = now - prev; prev = now; n++; ivs.push(iv);
      if (iv > 500) stalls.push({ t: Math.round(now - t0), ms: Math.round(iv), newPipes: cur.length, pipes: cur.slice(0, 40), wd: window.__rwWatchdog?.last?.() ?? null, chunks: g.world?.chunks?.size ?? null, cam: g.camMode || null });
      cur = []; if (now - t0 < secs * 1000) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    const s = ivs.slice().sort((a, b) => a - b);
    return { frames: n, p50: s[Math.floor(s.length / 2)], max: s[s.length - 1], pipelinesMade: made.length, slowPipes: made.filter(m => m.ms > 50).slice(0, 60), stalls, prewarm: g.prewarmInfo || null };
  }, [cam, +secs]);
  res.errors = errs.slice(0, 5); fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log('frames', res.frames, 'p50', Math.round(res.p50), 'max', Math.round(res.max), 'pijplijnen', res.pipelinesMade, 'traag(>50ms)', res.slowPipes.length, 'haperingen', res.stalls.map(s => `${s.t}ms:${s.ms}ms/${s.newPipes}p`).join(' '));
  await ctx.close(); srv.kill();
})().catch(e => { console.error(e); process.exit(1); });

// 9.6 referentietraject Oostende–Brugge: zelfde camerastandpunten in 9.5 en 9.6 (visueel bewijs §36).
// Trein (M7) wordt naar vaste km-punten verplaatst; per punt een achtervolgcamera- en een cabinebeeld. HUD verborgen.
// Gebruik: NODE_PATH=... node tests/e2e/ref96.cjs <uitmap> <label> [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', LABEL = process.argv[3] || '96', RND = process.argv[4] || 'webgl2', BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const POINTS = [['oostende', 120], ['polder', 6000], ['jabbeke', 12500], ['brugge_in', 21300]].filter(p => !process.env.RW_POINTS || process.env.RW_POINTS.split(',').includes(p[0]));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 14 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  await p.addStyleTag({ content: '#ui{visibility:hidden!important}' });
  const res = { label: LABEL, renderer: RND, backend: await p.evaluate(() => window.__game.r.backend), shots: [] };
  for (const [name, s] of POINTS) {
    await p.evaluate((s) => { const g = window.__game, sim = g.playerTrain; sim.sFront = s; sim.phys.v = 0; g.timeScale = 1; g.clearTrip(); }, s);
    await p.waitForTimeout(6000); await p.waitForFunction(() => { const W = window.__game.world; return !W.queue.length && !W.pending.size; }, null, { timeout: 300000, polling: 1000 }).catch(() => {});
    for (const [cam, yaw, pitch] of [['chase', 2.5, 0.18], ['cab', 0, -0.03]]) {
      await p.evaluate(([cam, yaw, pitch]) => { const g = window.__game; g.setCam(cam); g.cam.yaw = yaw; g.cam.pitch = pitch; if (cam === 'chase') g.cam.dist = 1; }, [cam, yaw, pitch]);
      await p.waitForTimeout(4000); const f = path.join(OUT, `${name}_${cam}_${LABEL}_${RND}.png`); const r = await shotChecked(p, f); res.shots.push({ name, cam, file: path.basename(f), ...r });
    }
    console.log(name, 'ok');
  }
  res.fouten = errs.slice(0, 5); fs.writeFileSync(path.join(OUT, `ref_${LABEL}_${RND}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res.shots.map(x => [x.file, x.black ?? null]))); await b.close();
})();

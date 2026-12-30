// 10.2 Performance Control Center (F8): opent tijdens een rit, toont grafiek (niet leeg) en meetwaarden, exporteert JSON
// (download wordt gecontroleerd), standaardbenchmark-knop aanwezig, geen paginafouten. Per renderer een schermafbeelding.
// Gebruik: RENDERER=webgl2|webgpu node tests/e2e/perfcenter102.cjs <game-map> <uitmap> [poort]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os'); const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'pc102'), RND = process.env.RENDERER || 'webgl2', PORT = +(process.argv[4] || 8530);
(async () => { fs.mkdirSync(OUT, { recursive: true });
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + 'index.html')).ok) break; } catch (e) { /* */ } await new Promise(r => setTimeout(r, 200)); }
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']; if (RND === 'webgpu') args.push('--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pc-')), { viewport: { width: 1280, height: 800 }, args, acceptDownloads: true });
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: 'balanced', renderer: RND, lang: 'nl', voice: false, tutorialSeen: true });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
  await p.evaluate(() => window.__app.start({ route: 'oostende-brussel', mode: 'driver', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 14 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 }));
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 240000, polling: 250 }); await p.waitForTimeout(6000);
  for (const c of ['chase', 'cab']) { await p.evaluate((c) => window.__game.setCam(c), c); await p.waitForTimeout(1500); } // wisseltijden om te tonen
  await p.keyboard.press('F8'); await p.waitForSelector('#pcGraph', { timeout: 20000 }); await p.waitForTimeout(2500);
  const st = await p.evaluate(() => { const cv = document.getElementById('pcGraph'), g = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let lit = 0; for (let i = 3; i < g.length; i += 4) if (g[i] > 0) lit++;
    const B = document.getElementById('pcBody'); const txt = B.innerText; return { graphPx: lit, h3: [...B.querySelectorAll('h3')].map(h => h.textContent), rows: B.querySelectorAll('tr').length, fps: /FPS gemiddeld[^\n]*\n?[^\n]*/.exec(txt)?.[0]?.replace(/\s+/g, ' ').slice(0, 80), bench: !!document.getElementById('pcBench') }; });
  await p.screenshot({ path: path.join(OUT, `perfcenter_${RND}.png`) });
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('#pcJson', { timeout: 30000 })]); const f = path.join(OUT, `export_${RND}.json`); await dl.saveAs(f); const J = JSON.parse(fs.readFileSync(f, 'utf8'));
  const res = { renderer: RND, ...st, export: { keys: Object.keys(J), frames: J.frames?.frames, backend: J.renderer?.backend, actions: J.actions?.length }, errors: errs };
  // knop 'Standaardbenchmark' start echt de standaardbenchmark (laadscherm 'Prestatietest' + standaard-id); daarna afgebroken door herladen.
  if (!process.env.NOBENCH) {
    await p.keyboard.press('F8'); await p.waitForSelector('#pcBench', { timeout: 20000 });
    const spy = p.evaluate(() => new Promise(done => { const t0 = performance.now(); const iv = setInterval(() => { const tx = document.body.innerText; if (/Prestatietest/.test(tx)) { clearInterval(iv); done({ started: true, ms: Math.round(performance.now() - t0), text: (/Prestatietest[^\n]{0,60}/.exec(tx) || [''])[0] }); } else if (performance.now() - t0 > 240000) { clearInterval(iv); done({ started: false }); } }, 100); }));
    await p.click('#pcBench', { timeout: 30000 }); res.benchButton = await spy;
    // verkorte standaardbenchmark (zelfde code en route, 1 profiel, 8 s meten, 6 camerawissels) tot het resultaatvenster en het rapport
    await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
    const t0 = Date.now(); const rep = await p.evaluate(async (rnd) => { const B = await import('./src/core/benchmark.js'); const r = await window.__app.ui.benchmark({ ...B.standardOpts(), renderers: [rnd], profiles: ['m4balanced'], seconds: 8, warmup: 2, camSwitches: 6 });
      return r && { standard: r.standard, route: r.route, renderer: r.results?.[0]?.renderer, frames: r.results?.[0]?.stats?.frames ?? r.results?.[0]?.stats?.n, camSwitch: r.results?.[0]?.camSwitch && { n: r.results[0].camSwitch.n, p50: r.results[0].camSwitch.p50, max: r.results[0].camSwitch.max }, modal: !!document.getElementById('bJson') }; }, RND);
    res.benchShort = { ...rep, wallS: Math.round((Date.now() - t0) / 1000) }; await p.screenshot({ path: path.join(OUT, `benchmark_kort_${RND}.png`) });
  }
  res.ok = st.graphPx > 500 && st.rows >= 10 && st.bench && J.frames?.frames > 0 && !!J.renderer && errs.length === 0 && (process.env.NOBENCH || (res.benchButton?.started && res.benchShort?.standard === 'rw-standard-10.2' && res.benchShort.camSwitch?.n === 6 && res.benchShort.modal));
  fs.writeFileSync(path.join(OUT, `perfcenter_${RND}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
  await ctx.close(); srv.kill(); process.exit(res.ok ? 0 : 1); })();

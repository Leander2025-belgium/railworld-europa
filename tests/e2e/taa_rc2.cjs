// E2E 10.0 RC2 Graphics Engine 6.0: TAA in WebGL2 en WebGPU. Profiel 'high' met TAA aan en uit (settings.taa = 'off'), zelfde
// standpunt (Oostende, achtervolgcamera, stilstand). Meet tekenaanroepen per frame (renderer.info), controleert dat de TAA-pass
// actief is en dat er geen JS-fouten zijn; maakt schermafbeeldingen voor de visuele vergelijking (randen van bovenleiding/perron).
// Gebruik: NODE_PATH=... node tests/e2e/taa_rc2.cjs <uitmap> [webgl2|webgpu]   (SwiftShader: geen hardwaremeting)
const { chromium } = require('playwright'); const { serve, BASE, SECURE_BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || 'out-taa', rnd = process.argv[3] || 'webgl2'; fs.mkdirSync(out, { recursive: true }); const base = rnd === 'webgpu' ? SECURE_BASE : BASE;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  for (const mode of ['on', 'off']) {
    const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, base);
    await ctx.addInitScript(([r, m]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, taa: m === 'off' ? 'off' : undefined })), [rnd, mode]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    const R = res[mode] = {};
    try {
      await p.goto(base + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); /* zoals alle WebGPU-tests: SwiftShader breekt headless bij canvaspresentatie */ await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
      await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 14 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false }));
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
      await p.evaluate(() => { const g = window.__game; g.setCam('chase'); g.paused = false; });
      await p.waitForTimeout(8000);
      R.stats = await p.evaluate(async () => { const g = window.__game, r = g.r || g.renderer || window.__renderer; const fr = []; for (let i = 0; i < 6; i++) { await new Promise(q => requestAnimationFrame(() => q())); const I = r.renderer?.info || r.info?.(); fr.push(I?.render?.calls ?? null); }
        return { backend: r.constructor?.name, taaWebGL: !!r.taa, taaWebGPU: !!r.post?.traa, frames: r.taa?.frames ?? null, calls: fr }; });
      await p.screenshot({ path: path.join(out, `taa_${mode}_${rnd}.png`), timeout: 240000 });
    } catch (e) { R.fail = e.message.split('\n')[0]; }
    R.errors = errs.slice(0, 5); await ctx.close(); console.log(mode, JSON.stringify(R));
  }
  const on = res.on.stats, off = res.off.stats, med = (a) => a ? [...a].filter(x => x != null).sort((x, y) => x - y)[Math.floor(a.length / 2)] : null;
  res.checks = { taaActive: !!on && (rnd === 'webgpu' ? on.taaWebGPU : on.taaWebGL), taaOffWorks: !!off && !off.taaWebGL && !off.taaWebGPU, noErrors: !res.on.errors.length && !res.off.errors.length,
    drawCallsOn: med(on?.calls), drawCallsOff: med(off?.calls) };
  res.checks.extraCallsLe3 = res.checks.drawCallsOn != null && res.checks.drawCallsOff != null && res.checks.drawCallsOn - res.checks.drawCallsOff <= 3;
  res.pass = res.checks.taaActive && res.checks.taaOffWorks && res.checks.noErrors && res.checks.extraCallsLe3;
  fs.writeFileSync(path.join(out, `taa_rc2_${rnd}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify({ pass: res.pass, checks: res.checks }));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();

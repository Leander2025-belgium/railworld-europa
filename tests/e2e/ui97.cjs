// 9.7 §37: hoofdmenu, RailPhone en mobiele HUD (iPhone 13 liggend, emulatie) als vergelijkingsbeelden per versie.
// Gebruik: NODE_PATH=... node tests/e2e/ui97.cjs <game-map> <uitmap> <label>
const { chromium, devices } = require('playwright'); const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || '.'), LABEL = process.argv[4] || 'v';
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
const START = { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, trainId: 'nmbs_m7', time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, world: 'offline', difficulty: 'beginner' };
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const res = { label: LABEL, shots: [], errors: [] };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [name, opt, prof] of [['desktop', { viewport: { width: 1280, height: 720 } }, 'high'], ['mobiel', devices['iPhone 13 landscape'], 'mobile']]) {
    const ctx = await b.newContext({ ...opt, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((pr) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr, lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true, hud: 'extended' })), prof);
    const p = await ctx.newPage(); p.on('pageerror', e => res.errors.push(name + ': ' + String(e.message).slice(0, 200)));
    const shot = async (k) => { const f = `${LABEL}_${name}_${k}.png`; await p.screenshot({ path: path.join(OUT, f), timeout: 240000 }); res.shots.push(f); };
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 }); await p.waitForTimeout(2500);
    if (name === 'desktop') await shot('1_hoofdmenu');
    await p.evaluate(c => window.__app.start(c), START); await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(5000);
    await shot('2_hud');
    if (name === 'desktop') { await p.evaluate(() => window.__app.ui.phone && window.__app.ui.phone()); await p.waitForTimeout(1500); await shot('3_railphone'); }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, LABEL + '_ui.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close();
})().catch(e => { console.error(e); process.exit(2); });

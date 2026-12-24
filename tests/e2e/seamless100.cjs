// E2E 10.0 Seamless World Engine: ICE Köln → Frankfurt (kopmaken) → München. Het volgende deel wordt tijdens de rit op de
// achtergrond opgebouwd; bij de overgang: geen laadscherm (ui.loading wordt niet aangeroepen, #loading blijft verborgen), geen
// hoofdmenu, dezelfde trein/dienst en toestand (km, energie, reizigers, vertraging, rapport, speltijd, weer), en de lus rendert
// meteen verder. Meet ook de duur van de wissel zelf. Gebruik: node tests/e2e/seamless100.cjs <uitvoermap> [webgl2|webgpu]
// 10.0 Seamless 2.0: standaard één gedeelde renderer/canvas (SHARED=0: oude modus met tweede canvas, ter vergelijking);
// meet JS-heap en GPU-objecten (geometrieën/texturen van de renderer) vóór, tijdens (beide werelden) en na de wissel.
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || '.', rnd = process.argv[3] || 'webgl2'; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r.rnd, tutorialSeen: true, seamlessShared: r.shared })), { rnd, shared: process.env.SHARED !== '0' }); const SHARED = process.env.SHARED !== '0';
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  const R = { renderer: rnd };
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, trainId: 'ice3', time: 9 * 3600, season: 'summer', weather: 'rain', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }));
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
    const st = () => p.evaluate(() => { const g = window.__game, s = g.playerTrain; return { route: g.route.data.id, legIdx: g.through?.legIdx ?? null, train: s?.id, dest: s?.run?.dest, start: g.startStation?.name,
      odo: Math.round(s?.odometer || 0), eIn: s?.phys?.energyIn, pax: s?.pax?.length ?? null, delay: Math.round(s?.delay || 0), stops: g.report?.stops?.length ?? null, time: Math.round(g.time), wx: g.weather.type, wet: +(g.weather.wet || 0).toFixed(2),
      menu: !document.getElementById('menu')?.hidden, frames: window.__frames || 0, canvases: document.querySelectorAll('canvas#gl').length, extraCanvas: document.querySelectorAll('body > canvas').length, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, gpu: (() => { const m = g.r.renderer.info?.memory || {}; return { geo: m.geometries ?? null, tex: m.textures ?? null }; })(), ctxShared: window.__app._bg?.game?.r ? window.__app._bg.game.r.renderer === g.r.renderer : null }; });
    // rijtoestand nabootsen
    await p.evaluate(() => { const g = window.__game, s = g.playerTrain; s.odometer = 180000; s.phys.energyIn = 2.5e9; s.delay = 240; g.report.stop('Siegburg/Bonn', 30, 1.2); g.weather.wet = 0.8;
      window.__frames = 0; const f = () => { if (window.__game?.running) window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const a = await st(); R.a = a;
    // achtergrond voorbereiden (zoals seamlessTick dat doet kort voor het einde van het deel) en meten
    const t0 = Date.now(); await p.evaluate(() => { const app = window.__app, g = app.game; window.__autoPrepared = !!app._bg; app.prepareNext(g, g.through, g.through.plan.legs[g.through.legIdx + 1]); }); R.autoPrepared = await p.evaluate(() => window.__autoPrepared);
    R.bgStartedWhileRunning = await p.evaluate(() => !!window.__app._bg && window.__game.running);
    await p.waitForFunction(() => ['ready', 'failed'].includes(window.__app._bg?.state), null, { timeout: 600000, polling: 500 }); R.bgState = await p.evaluate(() => window.__app._bg.state); R.bgMs = Date.now() - t0;
    const fDuring = await p.evaluate(() => window.__frames); R.framesDuringBuild = fDuring; // de rit ging door tijdens het opbouwen
    await p.screenshot({ path: path.join(out, `seamless_${rnd}_1_voor.png`) });
    const pre = await st(); R.pre = pre;
    // overgang: laadscherm-aanroepen tellen
    await p.evaluate(() => { const ui = window.__app.ui, o = ui.loading.bind(ui); window.__loadCalls = 0; ui.loading = (...x) => { window.__loadCalls++; return o(...x); }; window.__loadVisible = 0;
      const el = document.getElementById('loading'); window.__mo = setInterval(() => { if (el && !el.hidden && getComputedStyle(el).display !== 'none') window.__loadVisible++; }, 20); });
    await p.evaluate(() => { window.__ft = []; let last = 0; const f = (t) => { if (last && window.__ft.length < 400) window.__ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const s0 = await p.evaluate(async () => { const t = performance.now(); window.__ft.length = 0; await window.__app.handover(); return performance.now() - t; }); R.swapMs = Math.round(s0);
    await p.evaluate(() => { window.__frames = 0; }); await p.waitForTimeout(4000);
    const c = await st(); R.c = c; R.loadCalls = await p.evaluate(() => window.__loadCalls); R.loadVisible = await p.evaluate(() => window.__loadVisible); R.seamless = await p.evaluate(() => window.__app.seamless || null); R.free = await p.evaluate(() => window.__app.seamlessFree || null); R.frameMaxAfter = await p.evaluate(() => Math.round(Math.max(...window.__ft.slice(0, 120)))); R.frames2 = await p.evaluate(() => window.__ft.slice(0, 12).map(Math.round));
    await p.screenshot({ path: path.join(out, `seamless_${rnd}_2_na.png`) });
    R.checks = {
      bgReady: R.bgState === 'ready', rodeOnWhileBuilding: R.bgStartedWhileRunning && fDuring > 5,
      sameTrain: c.train === a.train && c.dest === a.dest && c.legIdx === 1 && /^reis:auto:frankfurt-nuernberg/.test(c.route) && /Frankfurt/.test(c.start || ''),
      state: c.odo === 180000 && c.eIn >= 2.5e9 && c.eIn < 2.5e9 + 1e6 && c.pax === pre.pax && c.stops === pre.stops && c.delay >= 240 - 5,
      timeWeather: c.time >= pre.time && c.time - pre.time < 120 && c.wx === pre.wx && /rain/i.test(c.wx) && c.wet >= 0.7,
      noLoadingScreen: R.loadCalls === 0 && R.loadVisible === 0, noMenu: !c.menu, oneBgWorld: SHARED ? pre.extraCanvas === 1 && pre.ctxShared === true && R.seamless?.shared === true : pre.extraCanvas === 2, rendersOn: c.frames >= 3, oneCanvas: c.canvases === 1, swapped: R.seamless?.swaps === 1,
      noErrors: errs.length === 0,
    };
    R.pass = Object.values(R.checks).every(Boolean);
  } catch (e) { R.fail = e.message; R.pass = false; }
  R.errors = errs.slice(0, 10);
  fs.writeFileSync(path.join(out, `seamless100_${rnd}.json`), JSON.stringify(R, null, 1)); console.log(JSON.stringify({ pass: R.pass, checks: R.checks, bgMs: R.bgMs, swapMs: R.swapMs, mem: R.a && R.c ? { voor: [R.a.heapMB, R.a.gpu], tijdens: [R.pre?.heapMB, R.pre?.gpu], na: [R.c.heapMB, R.c.gpu], free: R.free, frameMaxAfter: R.frameMaxAfter, frames2: R.frames2, prewarm: R.seamless?.prewarmMs } : null, fail: R.fail, errors: R.errors }));
  await b.close(); process.exit(R.pass ? 0 : 1);
})();

// RC2 Memory Engine 2.0: geheugenanalyse van het referentiescenario (seamcross100: reiziger op de samengestelde reis
// Oostende–Brussel–Köln, start Gent-Sint-Pieters). Meet JS-heap (performance.memory + CDP), GPU-resources (renderer.info)
// en de grootste houders van live geheugen (CDP sampling heap profiler, per functie/bestand). SwiftShader: geen hardwaremeting.
// Gebruik: node tests/e2e/memprobe_rc2.cjs <uitvoermap> [webgl2|webgpu]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || '.', rnd = process.argv[3] || 'webgl2'; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'off' })), rnd);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const cdp = await ctx.newCDPSession(p);
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 65536 });
  const R = { renderer: rnd, samples: [] }; const t0 = Date.now();
  const sample = async (tag) => { const h = await cdp.send('Runtime.getHeapUsage'); const x = await p.evaluate(() => { const g = window.__game, r = g?.renderer?.info || g?.r?.info; return { gpuGeo: r?.memory?.geometries, gpuTex: r?.memory?.textures, chunks: g?.world?.chunks?.size, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; }).catch(() => ({}));
    R.samples.push({ tag, t: Math.round((Date.now() - t0) / 1000), usedMB: Math.round(h.usedSize / 1048576), totalMB: Math.round(h.totalSize / 1048576), ...x }); console.log(JSON.stringify(R.samples.at(-1))); };
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 }); await sample('menu');
    const iv = setInterval(() => sample('load').catch(() => { }), 5000);
    await p.evaluate(async () => { const app = window.__app, D = app.data; const { planJourney } = await import('/src/gameplay/planner.js'); const conn = await (await fetch('data/routes/connections.json')).json();
      const r = await planJourney({ conn, index: D.index, trains: D.trains.trains, load: async (id) => (await fetch('data/routes/' + id + '.json')).json() }, { route: 'oostende-brussel', station: 'oostende' }, { route: 'brussel-koeln', station: 'liege-guillemins' });
      const E = r.entry; if (!D.journeys.some(j => j.id === E.id)) { D.journeys.push(E); D.index.push(E); } await app.selectRoute(E.id);
      app.start({ mode: 'passenger', route: E.id, from: 'gent-sint-pieters', trainId: E.defaultTrain, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false }); });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); clearInterval(iv); await sample('running');
    if (process.env.ALLOC) { await cdp.send('HeapProfiler.stopSampling'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
    if (process.env.FLY) { /* zelfde vlucht als seamcross100: vrije camera 300 km/h van 4 km vóór tot 4 km na Brussel-Zuid */
      const fly = p.evaluate(async () => { const app = window.__app, g = app.game, Rt = g.route, j = Rt.stations.find(s => s.id.split(':').pop() === 'brussel-zuid' || /Brussel-Zuid/.test(s.name));
        const V = 300 / 3.6, s0 = j.s - 4000, s1 = j.s + 4000; g.setCam('free'); if (g._blend) g._blend = null;
        const put = (s) => { const P = Rt.pos(s, 7, 6, {}); Object.assign(g.cam.free, { x: P.x, y: P.y, z: P.z }); g.cam.yaw = Rt.heading(s) + Math.PI; g.cam.pitch = -0.08; g.world.camS = s; };
        put(s0); const t0 = performance.now(); while (!g.world.readyAround(s0, 900) && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 300));
        let s = s0, prev = performance.now(); await new Promise(done => { app.onFrame = () => { const now = performance.now(), dt = Math.min(0.1, (now - prev) / 1000); prev = now; s += V * dt; put(s); if (s >= s1) { app.onFrame = null; done(); } }; }); });
      const iv2 = setInterval(() => sample('fly').catch(() => { }), 10000); await fly; clearInterval(iv2); await sample('flyEnd');
    } else for (let i = 0; i < 6; i++) { await p.waitForTimeout(10000); await sample('ride'); }
    await p.evaluate(() => window.gc && window.gc()); await sample('afterGC');
    R.sizes = await p.evaluate(() => { const g = window.__game, app = window.__app; const L = (o) => { try { return Math.round(JSON.stringify(o).length / 1048576 * 10) / 10; } catch { return -1; } };
      const out = { routeData: L(g.route.data), appIndex: L(app.data.index), trains: L(app.data.trains), journeys: L(app.data.journeys) };
      return out; });
    const prof = (await cdp.send('HeapProfiler.getSamplingProfile')).profile; const byFn = new Map(), byFile = new Map();
    const walk = (n, stack) => { const fr = n.callFrame, name = `${fr.functionName || '(anon)'} ${(fr.url || '').split('/').slice(-2).join('/')}:${fr.lineNumber + 1}`; const self = n.selfSize || 0;
      if (self) { byFn.set(name, (byFn.get(name) || 0) + self); const f = (fr.url || '(native)').split('/').slice(-2).join('/'); byFile.set(f, (byFile.get(f) || 0) + self);
        const top = stack.length ? stack.slice(0, 2).join(' ← ') : name; byFn.set('↳ ' + top, (byFn.get('↳ ' + top) || 0) + self); }
      for (const c of n.children || []) walk(c, fr.url && fr.url.includes('/src/') ? [name, ...stack] : stack); };
    walk(prof.head, []); if (process.env.ALLOC) fs.writeFileSync(path.join(out, 'heapprofile_raw.json'), JSON.stringify(prof)); const mb = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, Math.round(v / 1048576)]);
    R.topFiles = mb(byFile); R.topFns = mb(byFn).filter(x => !x[0].startsWith('↳')).slice(0, 30); R.topSrcCallers = mb(byFn).filter(x => x[0].startsWith('↳')).slice(0, 30);
  } catch (e) { R.fail = e.message; }
  R.errors = errs.slice(0, 10); fs.writeFileSync(path.join(out, `memprobe_${rnd}${process.env.ALLOC ? '_alloc' : ''}.json`), JSON.stringify(R, null, 1)); console.log(JSON.stringify({ sizes: R.sizes, topFiles: R.topFiles?.slice(0, 15), topSrcCallers: R.topSrcCallers?.slice(0, 20), fail: R.fail }, null, 1));
  await b.close();
})();

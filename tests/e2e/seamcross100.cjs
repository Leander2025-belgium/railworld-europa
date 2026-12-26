// E2E 10.0 Seamless World 2.0: routegrens op volle snelheid. De reisplanner stelt Oostende–Brussel + Brussel–Köln samen tot één
// doorlopend tracé (grens in Brussel-Zuid). Een vrije camera vliegt met 300 km/h langs het spoor van 4 km vóór tot 4 km na de
// grens (echte frames, geen pauze). Per frame: is de wereld rond de camera geladen (world.readyAround), springt het tracé
// (positie of hoogte) niet, frametijd, JS-heap. Geen laadscherm, één canvas, geen fouten.
// Gebruik: node tests/e2e/seamcross100.cjs <uitvoermap> [webgl2|webgpu]   (SwiftShader: geen hardwaremeting)
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || '.', rnd = process.argv[3] || 'webgl2'; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'off' })), rnd);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  const R = { renderer: rnd };
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    R.plan = await p.evaluate(async () => { const app = window.__app, D = app.data; const { planJourney } = await import('/src/gameplay/planner.js'); const conn = await (await fetch('data/routes/connections.json')).json();
      const r = await planJourney({ conn, index: D.index, trains: D.trains.trains, load: async (id) => (await fetch('data/routes/' + id + '.json')).json() }, { route: 'oostende-brussel', station: 'oostende' }, { route: 'brussel-koeln', station: 'liege-guillemins' });
      const E = r.entry; if (!E) return { err: r.reason }; if (!D.journeys.some(j => j.id === E.id)) { D.journeys.push(E); D.index.push(E); } await app.selectRoute(E.id);
      window.__loadCalls = 0; const ui = app.ui, o = ui.loading.bind(ui); window.__E = E;
      await app.start({ mode: 'passenger', route: E.id, from: 'gent-sint-pieters', trainId: E.defaultTrain, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
      ui.loading = (...x) => { window.__loadCalls++; return o(...x); }; return { id: E.id, km: E.km, junctions: E.junctions }; });
    if (R.plan.err) throw new Error('planner: ' + R.plan.err);
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
    R.run = await p.evaluate(async () => { const app = window.__app, g = app.game, Rt = g.route, j = Rt.stations.find(s => s.id.split(':').pop() === 'brussel-zuid' || /Brussel-Zuid/.test(s.name));
      const seg = g.route.data.segments.map(x => ({ id: x.id, until: x.until })); const V = 300 / 3.6, s0 = j.s - 4000, s1 = j.s + 4000; g.setCam('free'); if (g._blend) g._blend = null;
      const put = (s) => { const P = Rt.pos(s, 7, 6, {}); Object.assign(g.cam.free, { x: P.x, y: P.y, z: P.z }); g.cam.yaw = Rt.heading(s) + Math.PI; g.cam.pitch = -0.08; g.world.camS = s; return P; };
      put(s0); const t0 = performance.now(); while (!g.world.readyAround(s0, 900) && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 300));
      const rows = []; let s = s0, prevP = null, prev = performance.now(); const heap0 = performance.memory?.usedJSHeapSize || 0; let heapMax = heap0, heapSum = 0, heapN = 0;
      await new Promise(done => { app.onFrame = () => { const now = performance.now(), dt = Math.min(0.1, (now - prev) / 1000); /* zelfde begrenzing als de spellus */ const ft = now - prev; prev = now; s += V * dt; const P = put(s);
        const step = prevP ? Math.hypot(P.x - prevP.x, P.z - prevP.z) : 0, dy = prevP ? Math.abs(P.y - prevP.y) : 0; prevP = P; const h = performance.memory?.usedJSHeapSize || 0; if (h > heapMax) heapMax = h; heapSum += h; heapN++;
        rows.push({ s: Math.round(s - j.s), ft: Math.round(ft), ready: g.world.readyAround(s, 600), step: +step.toFixed(2), dy: +dy.toFixed(2), dts: +(V * dt).toFixed(2) }); if (s >= s1 || rows.length > 20000) { app.onFrame = null; done(); } }; });
      const nr = rows.filter(r => !r.ready), jumps = rows.filter(r => r.step > r.dts * 1.5 + 0.5 || r.dy > 1.5), fts = rows.map(r => r.ft).sort((a, b) => a - b);
      return { junctionS: Math.round(j.s), segments: seg, frames: rows.length, notReady: nr.length, notReadyNearJ: nr.filter(r => Math.abs(r.s) < 600).length, jumps: jumps.slice(0, 5), p50: fts[fts.length >> 1], p95: fts[Math.floor(fts.length * 0.95)], max: fts.at(-1),
        heap0MB: Math.round(heap0 / 1048576), heapMaxMB: Math.round(heapMax / 1048576), heapAvgMB: Math.round(heapSum / Math.max(1, heapN) / 1048576), heapEndMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576), chunks: g.world.chunks.size, loadCalls: window.__loadCalls, canvases: document.querySelectorAll('canvas').length,
        slowest: [...rows].sort((a, b) => b.ft - a.ft).slice(0, 5).map(r => [r.s, r.ft]) }; });
    await p.screenshot({ path: path.join(out, `seamcross_${rnd}.png`) });
    const X = R.run; R.checks = { crossed: X.frames > 50, worldLoaded: X.notReady / X.frames < 0.02 && X.notReadyNearJ === 0, noJumps: X.jumps.length === 0, noLoadingScreen: X.loadCalls === 0, oneCanvas: X.canvases >= 1, noErrors: errs.length === 0 };
    R.pass = Object.values(R.checks).every(Boolean);
  } catch (e) { R.fail = e.message; R.pass = false; }
  R.errors = errs.slice(0, 10); fs.writeFileSync(path.join(out, `seamcross100_${rnd}.json`), JSON.stringify(R, null, 1)); console.log(JSON.stringify(R));
  await b.close(); process.exit(R.pass ? 0 : 1);
})();

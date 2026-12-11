// Vergelijkingsscreenshots (9.0): vaste camerastandpunten op Oostende–Brussel, vóór en na grafische verbeteringen.
// Gebruik: node compare90.cjs <uitvoermap> <label> [profiel] [renderer: auto|webgpu|webgl2]
// WebGPU in headless Chromium: SwiftShader via Dawn (software, alleen functioneel – geen prestatiemeting).
// Standpunten: stationsoverzicht en perron in Oostende, Brugge, Gent-Sint-Pieters, Brussel-Zuid; landschap; cabinezicht. Zelfde tijd/weer.
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
const VIEWS = [
  ['oostende', 'overview', { ds: -260, lat: 40, h: 34, pitch: -0.2, look: 1 }], ['oostende', 'platform', { ds: -40, lat: 'plat', h: 1.75, pitch: -0.02, look: 1 }],
  ['brugge', 'overview', { ds: -240, lat: -45, h: 30, pitch: -0.18, look: 1 }], ['brugge', 'platform', { ds: -50, lat: 'plat', h: 1.75, pitch: -0.02, look: 1 }],
  ['gent-sint-pieters', 'overview', { ds: -280, lat: 45, h: 36, pitch: -0.2, look: 1 }], ['brussel-zuid', 'overview', { ds: -300, lat: -50, h: 40, pitch: -0.2, look: 1 }],
  ['beernem', 'landscape', { ds: 900, lat: 60, h: 22, pitch: -0.08, look: 1 }], ['aalter', 'village', { ds: 0, lat: 120, h: 45, pitch: -0.35, look: -1.2 }],
];
(async () => {
  const OUT = process.argv[2] || '.', label = process.argv[3] || 'before', profile = process.argv[4] || 'high', rnd = process.argv[5] || 'webgl2'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((pr) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr[0], renderer: pr[1], lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off' })), [profile, rnd]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { label, profile, renderer: rnd, shots: [] };
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 10 * 3600 + 1800, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
    r.backend = await p.evaluate(() => ({ active: window.__game.r.backend, gpu: window.__game.r.gpuName() }));
    if (rnd !== 'auto' && r.backend.active !== rnd) throw new Error('renderer ' + r.backend.active + ' i.p.v. ' + rnd);
    await p.addStyleTag({ content: '#hud,#hudDriver,#toasts,.toast,#keyBar,#hudTop,#driverBar{display:none!important}' });
    await p.waitForTimeout(4000); await shot(p, path.join(OUT, `cmp_${label}_0_cab.png`)); r.shots.push('cab');
    for (const [st, name, v] of VIEWS) {
      const ok = await p.evaluate(({ st, v }) => { const g = window.__game, R = g.route, S = g.infra.stations.find(x => x.id.endsWith(st)); if (!S) return false;
        let lat = v.lat; if (lat === 'plat') { const pl = (S.platforms || [])[0]; lat = pl ? (pl.lat ?? pl.l ?? 6) : 6.5; }
        const s = S.s + v.ds, q = R.pos(s, lat, v.h, {}); g.setCam('free'); g._blend = null; Object.assign(g.cam.free, { x: q.x, y: q.y, z: q.z }); g.cam.yaw = R.heading(s) + Math.PI + (v.look === 1 ? 0 : v.look); g.cam.pitch = v.pitch; g.world.camS = s; return true; }, { st, v });
      if (!ok) { r.shots.push(st + ':missing'); continue; }
      await p.waitForFunction(() => window.__game.world.readyAround(window.__game.world.camS, 1200), null, { timeout: 400000, polling: 1000 }).catch(() => {});
      await p.waitForTimeout(6000); await shot(p, path.join(OUT, `cmp_${label}_${st}_${name}.png`)); r.shots.push(st + ':' + name);
    }
  } catch (e) { r.fail = e.message.slice(0, 300); }
  r.errors = errs; r.pass = !r.fail && !errs.length; console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();

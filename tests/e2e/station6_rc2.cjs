// E2E 10.0 RC2 Station Experience 6.0: per station (reizigersmodus) het stationsgebouw van buiten (plein) en de betreedbare hal van
// binnen (speler op de halknoop). Controleert: hal gebouwd (loketten, winkels, deuren), speler staat echt in de hal (vloer), geen JS-fouten.
// Gebruik: NODE_PATH=... node tests/e2e/station6_rc2.cjs <uitmap> [webgl2|webgpu] [route:station ...]   (SwiftShader: geen hardwaremeting)
const { chromium } = require('playwright'); const { serve, BASE, shotChecked } = require('./serve.cjs'); /* RC2: WebGPU-beeld via renderer.capture() (3D-wereld, niet alleen de HUD) */ const fs = require('fs'), path = require('path');
const DEF = ['brussel-koeln:koln-hauptbahnhof', 'rotterdam-amsterdam:amsterdam-centraal', 'milano-bologna:milano-centrale', 'basel-zuerich:zurich-hauptbahnhof', 'brussel-koeln:leuven', 'salzburg-wien:wien-hauptbahnhof'];
(async () => {
  const out = process.argv[2] || 'out-station6', rnd = process.argv[3] || 'webgl2', list = process.argv.slice(4).length ? process.argv.slice(4) : DEF; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = [];
  for (const item of list) {
    const [route, sid] = item.split(':'); const R = { route, station: sid, renderer: rnd };
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
      await p.evaluate(([route, sid]) => window.__app.start({ mode: 'passenger', route, from: sid, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }), [route, sid]);
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
      await p.waitForFunction((sid) => { const g = window.__game; const st = g.infra.stations.find(s => s.id === sid || String(s.id).endsWith(':' + sid)); return st && g.stationViews.get(st.id); }, sid, { timeout: 300000, polling: 1000 });
      R.info = await p.evaluate((sid) => { const g = window.__game; const st = g.infra.stations.find(s => s.id === sid || String(s.id).endsWith(':' + sid)); const sv = g.stationViews.get(st.id);
        window.__sv = sv; return { name: st.name, hall: sv.hall100 || null, hall6: sv.hall6 || null, nodes: Object.keys(sv.nodes) }; }, sid);
      // buiten: plein, kijkend naar het gebouw
      await p.evaluate(() => { const g = window.__game, sv = window.__sv; g.enterStationPlaza(sv.st); const n = sv.nodes.plaza, h = sv.nodes.hall, L = Math.hypot(h.x - n.x, h.z - n.z) || 1, ux = (n.x - h.x) / L, uz = (n.z - h.z) / L; g.player.enterStation(sv, n.x + ux * 14, n.y, n.z + uz * 14, 0); g.player.yaw = Math.atan2(-uz, -ux); g.cam.yaw = g.player.yaw; g.cam.pitch = 0.18; });
      await p.waitForTimeout(4000); R.shotOut = await shotChecked(p, path.join(out, `station6_${sid}_buiten_${rnd}.png`));
      // binnen: halknoop, kijkend langs de gevel
      R.inside = await p.evaluate(() => { const g = window.__game, sv = window.__sv, h = sv.nodes.hall; g.player.enterStation(sv, h.x, h.y, h.z, 0); const H = sv.hall6;
        const ax = H && (H.X1 - H.X0) > (H.Z1 - H.Z0) ? 0 : Math.PI / 2; g.player.yaw = ax; g.cam.yaw = ax; g.cam.pitch = 0.05;
        const pp = g.player.p; return { p: { x: +pp.x.toFixed(1), y: +pp.y.toFixed(2), z: +pp.z.toFixed(1) }, inRect: !!H && pp.x > H.X0 && pp.x < H.X1 && pp.z > H.Z0 && pp.z < H.Z1, space: g.player.space?.kind || null }; });
      await p.waitForTimeout(4000); R.shotIn = await shotChecked(p, path.join(out, `station6_${sid}_binnen_${rnd}.png`));
      const hl = R.info.hall; R.kind = R.info.hall6 ? 'hal6' : 'landmark';
      /* Hal 6.0-stations: hal gebouwd + speler in de hal. Eigen 9.x-landmarks (geen Hal 6.0): alleen beeld + geen fouten, apart gemeld (kind: 'landmark'). */
      R.checks = R.kind === 'hal6' ? { hallBuilt: !!hl && hl.counters > 0 && hl.doors > 0 && hl.shops > 0, playerInHall: R.inside.inRect, imageOutside: !R.shotOut.black, imageInside: !R.shotIn.black, noErrors: errs.length === 0 }
        : { imageOutside: !R.shotOut.black, imageInside: !R.shotIn.black, noErrors: errs.length === 0 };
      R.pass = Object.values(R.checks).every(Boolean);
    } catch (e) { R.fail = e.message.split('\n')[0]; R.pass = false; }
    R.errors = errs.slice(0, 5); res.push(R); console.log(JSON.stringify(R)); await ctx.close();
  }
  fs.writeFileSync(path.join(out, `station6_rc2_${rnd}.json`), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ pass: res.every(r => r.pass), n: res.length, passed: res.filter(r => r.pass).length }));
  await b.close(); process.exit(res.every(r => r.pass) ? 0 : 1);
})();

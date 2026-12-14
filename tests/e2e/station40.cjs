// 9.3 Stations 4.0: schermafbeeldingen van het nieuwe stationsgebouw Oostende vanaf het stationsplein (dag en avond),
// en een controle dat de looproute plein → ingang → perron nog werkt (geen teleport). Vergelijkbare beelden van 9.2: compare93.
// Gebruik: NODE_PATH=... node tests/e2e/station40.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs'); const { shotChecked } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const ST = process.env.STATION || 'oostende', ROUTE = process.env.ROUTE || 'oostende-brussel', MINTRIS = +(process.env.MINTRIS || 20000); // 9.3: STATION=brugge voor het tweede Stations 4.0-model
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  const res = { renderer: RND, steps: [] }; let fail = 0; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK  ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  for (const [name, hour] of [['dag', 11], ['avond', 21.75]]) {
    await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route: ROUTE, from: ST, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, world: 'sim' });
    await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player?.space && window.__game.world?.city, null, { timeout: 600000, polling: 1000 });
    const v = await p.evaluate((ST) => { const g = window.__game, sv = g.stationViews.get(ST), n = sv.nodes.plaza, e = sv.nodes.entrance; const a = sv.toWorld(n.x, n.y, n.z), c = sv.toWorld(e.x, e.y, e.z);
      const dx = a.x - c.x, dz = a.z - c.z, L = Math.hypot(dx, dz); let ok = false, at = null; // eerste stadsvloer buiten het plein (vooraan, dan iets opzij), niet in een OSM-gebouw
      for (const d of [38, 30, 46, 55, 65, 80]) { for (const o of [0, 8, -8, 16, -16, 24, -24]) { const x = a.x + dx / L * d - dz / L * o, z = a.z + dz / L * d + dx / L * o; if (g.enterCity(x, z, Math.atan2(-(a.z - z), -(a.x - x)) + Math.PI)) { ok = true; at = { d, o }; break; } } if (ok) break; } g.setCam('fp'); g.cam.yaw = g.player.yaw; g.cam.pitch = 0.16;
      const grp = sv.group.getObjectByName('landmark:' + ST); let tris = 0; grp?.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return { ok, at, tris: Math.round(tris), space: g.player.space.kind }; }, ST);
    step('standpunt ' + name, v, v.ok !== false && v.tris > MINTRIS); await p.waitForTimeout(6000);
    { const r = await shotChecked(p, path.join(OUT, `station40_${ST}_${name}_${RND}.png`)).catch(e => ({ black: true, err: e.message })); step('beeld ' + name, r, !r.black); }
  }
  { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer actief', be, be === RND); }
  step('JS-fouten', errs.slice(0, 5), errs.length === 0);
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `station40_${ST === 'oostende' ? '' : ST + '_'}${RND}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

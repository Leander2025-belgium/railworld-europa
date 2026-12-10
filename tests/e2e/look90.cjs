// E2E (9.0 fase 3): visuele controle van de nieuwe materialen en shaders in de echte game.
// Start een route, zet de camera op een paar standpunten en maakt screenshots. Faalt bij JS-fouten of shaderfouten (console).
// Gebruik: node look90.cjs <uitvoermap> <route> [profiel] [tijd-uur] [cameras=cab,chase,outside]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', id = process.argv[3] || 'gent-kortrijk-lille', profile = process.argv[4] || 'medium', hour = +(process.argv[5] || 11), cams = (process.argv[6] || 'cab,chase,outside').split(',');
  const IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript((pr) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr, lang: 'nl', voice: false, tutorialSeen: true })), profile);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error' || /Shader Error|WebGLProgram|VALIDATE_STATUS/.test(m.text())) errs.push('console: ' + m.text().slice(0, 400)); });
  const t0 = Date.now(); const r = { id, profile, hour };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: IDX.find(x => x.id === id).start[0].id, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 }); r.loadS = Math.round((Date.now() - t0) / 1000);
    await p.waitForTimeout(15000);
    r.scan = await p.evaluate(async () => { const m = await import('./src/rendering/scanned.js'); const t = await import('./src/rendering/terrainDetail.js'); return { res: m.scanState.res, sets: m.scanState.sets.size, terrain: t.terrainDetail.ready }; });
    for (const c of cams) { await p.evaluate((c) => { const g = window.__game; if (g.setCam) g.setCam(c); else g.camMode = c; }, c); await p.waitForTimeout(6000);
      await p.screenshot({ path: path.join(OUT, `look_${id}_${profile}_${hour}h_${c}.png`), timeout: 300000 }).catch(e => errs.push('shot ' + e.message)); }
    r.info = await p.evaluate(() => { const i = window.__game.r.info(); return { calls: i.render?.calls, tris: i.render?.triangles, programs: i.programs?.length, textures: i.memory?.textures }; });
  } catch (e) { r.fail = e.message.slice(0, 300); }
  r.errors = errs; r.pass = !r.fail && !errs.length; console.log(JSON.stringify(r)); fs.writeFileSync(path.join(OUT, `look90_${id}_${profile}.json`), JSON.stringify(r, null, 1));
  await b.close(); process.exit(r.pass ? 0 : 1);
})();

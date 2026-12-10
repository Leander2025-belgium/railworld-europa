// E2E (9.0): visuele controle van individueel herbouwde stations in de echte game.
// Start de vrije modus bij het station, zet een vrije camera op twee standpunten (luchtbeeld schuin en perronhoogte)
// en maakt screenshots. Faalt bij JS-fouten, shaderfouten of als de StationView geen landmark-groep heeft.
// Gebruik: node station90.cjs <uitvoermap> <route>:<station-id>[,<route>:<station-id>...] [profiel] [uur]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', list = (process.argv[3] || 'amsterdam-arnhem:utrecht-centraal').split(','), profile = process.argv[4] || 'medium', hour = +(process.argv[5] || 11);
  fs.mkdirSync(OUT, { recursive: true }); const results = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const item of list) {
    const [route, sid] = item.split(':'); const r = { route, station: sid, profile, hour }; const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
    await ctx.addInitScript((pr) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr, lang: 'nl', voice: false, tutorialSeen: true, hud: 'off' })), profile);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('response', rs => { if (rs.status() >= 400) errs.push('http ' + rs.status() + ' ' + rs.url().replace(/^.*?\/\/[^/]+/, '')); }); p.on('console', m => { if (m.type() === 'error' || /Shader Error|WebGLProgram|VALIDATE_STATUS/.test(m.text())) errs.push('console: ' + m.text().slice(0, 400)); });
    try {
      await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
      await p.evaluate(c => window.__app.start(c), { mode: 'free', route, from: sid, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
      await p.waitForTimeout(12000);
      r.landmark = await p.evaluate((sid) => { const g = window.__game; const st = g.infra.stationById[sid] || g.infra.stations.find(s => String(s.id).endsWith(sid)); if (!st) return { err: 'station niet gevonden' };
        const sv = [...g.stationViews.values()].find(v => v.st === st); let lm = null; sv?.group.traverse(o => { if (o.name && o.name.startsWith('landmark:')) lm = o.name; }); return { s: Math.round(st.s), landmark: lm, view: !!sv, tracks: st.tracks.length, platforms: st.platforms.length }; }, sid);
      const shots = [['aerial', 150, 70, 0.32], ['platform', 0, 2.5, 0.02]];
      for (const [name, off, h, pitch] of shots) {
        await p.evaluate(([sid, name, off, h, pitch]) => { const g = window.__game; const st = g.infra.stationById[sid] || g.infra.stations.find(s => String(s.id).endsWith(sid)); const side = st.buildingSide || 1;
          const pl = st.platforms[0]; const latP = pl ? (pl.lat0 + pl.lat1) / 2 : 0;
          const eye = name === 'aerial' ? g.route.pos(st.s - st.platLen * 0.55, -side * off, h, {}) : g.route.pos(st.s - st.platLen * 0.42, latP, 0.76 + h, {});
          const tgt = name === 'aerial' ? g.route.pos(st.s, side * 10, 8, {}) : g.route.pos(st.s + 40, latP, 0.76 + 4, {});
          g.setCam('free'); g.camWorldOverride = null; g.cam.free = { x: eye.x, y: eye.y, z: eye.z, yaw: 0, pitch: 0 };
          const dx = tgt.x - eye.x, dz = tgt.z - eye.z, dy = tgt.y - eye.y; g.cam.yaw = Math.atan2(dz, dx); g.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, [sid, name, off, h, pitch]);
        await p.waitForTimeout(9000);
        await p.screenshot({ path: path.join(OUT, `station_${sid}_${name}.png`), timeout: 300000 }).catch(e => errs.push('shot ' + e.message));
      }
    } catch (e) { r.fail = e.message.slice(0, 300); }
    r.errors = errs; r.pass = !r.fail && !errs.length && !!r.landmark?.landmark; console.log(JSON.stringify(r)); results.push(r); await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, `station90_${Date.now()}.json`), JSON.stringify(results, null, 1));
  await b.close(); process.exit(results.every(r => r.pass) ? 0 : 1);
})();

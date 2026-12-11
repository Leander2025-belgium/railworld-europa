// E2E (9.0): binnenvaart op echte brede waterlopen. Start een route langs de Rijn, zoekt een schip, kijkt erop en controleert dat het vaart.
// Gebruik: node ships90.cjs <uitvoermap> [route] [station-deel]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', id = process.argv[3] || 'koeln-mainz', near = (process.argv[4] || 'boppard').toLowerCase(); fs.mkdirSync(OUT, { recursive: true });
  const RT = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/' + id + '.json'), 'utf8')); const st = (RT.stations || []).find(s => (s.id + s.name).toLowerCase().includes(near)) || RT.stations[0];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { id, station: st.name };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: st.id, dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
    const ships = () => p.evaluate(() => [...window.__game.world.chunks.values()].flatMap(c => c.dyn?.ships || []).map(S => ({ x: S.mesh.position.x + S.bx, z: S.mesh.position.z + S.bz, y: S.mesh.position.y, d: S.d, len: Math.round(S.lane.len) })));
    await p.waitForFunction(() => [...window.__game.world.chunks.values()].filter(c => c.ready).length >= 6, null, { timeout: 600000, polling: 1000 });
    let L = await ships(); for (let k = 0; k < 20 && !L.length; k++) { await p.waitForTimeout(3000); L = await ships(); }
    r.n = L.length; r.lanes = [...new Set(L.map(x => x.len))];
    if (L.length) { const S0 = L[0];
      await p.evaluate((S) => { const g = window.__game; g.setCam('free'); g._blend = null; Object.assign(g.cam.free, { x: S.x - 120, y: S.y + 45, z: S.z - 120 }); g.cam.yaw = Math.atan2(120, 120); g.cam.pitch = -0.3; const nr = g.route.nearest(S.x, S.z, 50); if (nr) g.world.camS = nr.s; }, S0);
      await p.waitForTimeout(12000); await p.screenshot({ path: path.join(OUT, 'ships90_' + id + '.png') });
      const L2 = await ships(); r.moved = +Math.abs(L2[0].d - S0.d).toFixed(1); r.finiteY = L2.every(x => Number.isFinite(x.y)); }
  } catch (e) { r.fail = e.message.slice(0, 300); }
  r.errors = errs; r.pass = !r.fail && !errs.length && r.n > 0 && r.moved > 1 && r.finiteY;
  console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();

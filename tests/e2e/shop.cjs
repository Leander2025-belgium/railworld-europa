// E2E (7.1): betreedbare stationswinkel. Start als reiziger, zet de speler voor de deur van een winkel, loopt naar binnen
// via de echte botsingslogica (player.tryMove) en controleert dat de speler binnen staat en de winkelprompt verschijnt.
// Gebruik: node shop.cjs <uitvoermap> [route] [station]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.', route = process.argv[3] || 'brugge-blankenberge', from = process.argv[4] || 'brugge';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(([route, from]) => window.__app.start({ mode: 'passenger', route, from, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false }), [route, from]);
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player.space?.kind === 'station', null, { timeout: 300000, polling: 1000 });
  const shops = await p.evaluate(() => window.__game.player.space.sv.inter.filter(i => i.kind === 'shop').map(i => i.name));
  const res = [];
  for (let k = 0; k < Math.min(2, shops.length); k++) {
    const r = await p.evaluate((k) => { const g = window.__game, P = g.player, it = P.space.sv.inter.filter(i => i.kind === 'shop')[k];
      P.p.x = it.door.x; P.p.z = it.door.z; P.p.y = it.y; const fy0 = P.floorAt(P.p.x, P.p.z, P.p.y);
      let moved = 0; const walk = (tx, tz) => { for (let i = 0; i < 200; i++) { const dx = tx - P.p.x, dz = tz - P.p.z, d = Math.hypot(dx, dz); if (d < 0.15) break; const st = Math.min(0.08, d); if (P.tryMove(dx / d * st, dz / d * st, null)) moved++; } };
      walk(it.inside.x, it.inside.z); const inside = Math.hypot(it.inside.x - P.p.x, it.inside.z - P.p.z) < 0.3; walk(it.x, it.z);
      // naar binnen kijken
      const dist = Math.hypot(it.x - P.p.x, it.z - P.p.z); return { name: it.name, floorAtDoor: fy0, inside, distCounter: dist, moved }; }, k);
    await p.waitForTimeout(1500); r.prompt = await p.evaluate(() => document.querySelector('#prompt')?.innerText || '');
    // terug naar de deur en naar binnen kijken voor de screenshot
    await p.evaluate((k) => { const P = window.__game.player, it = P.space.sv.inter.filter(i => i.kind === 'shop')[k]; const tx = it.inside.x + (it.door.x - it.inside.x) * 0.95, tz = it.inside.z + (it.door.z - it.inside.z) * 0.95;
      for (const [x, z] of [[it.inside.x, it.inside.z], [tx, tz]]) for (let i = 0; i < 200; i++) { const dx = x - P.p.x, dz = z - P.p.z, d = Math.hypot(dx, dz); if (d < 0.15) break; P.tryMove(dx / d * Math.min(0.08, d), dz / d * Math.min(0.08, d), null); }
      const g = window.__game; g.cam.yaw = Math.atan2(it.inside.z - it.door.z, it.inside.x - it.door.x); g.cam.pitch = -0.12; }, k); await p.waitForTimeout(1200);
    await p.screenshot({ path: `${out}/shop_${k}.png` }); res.push(r);
  }
  const ok = res.length > 0 && res.every(r => r.inside && r.distCounter < 0.5 && /Winkel|Shop/i.test(r.prompt)) && errs.length === 0;
  console.log(JSON.stringify({ shops, res, errors: errs.slice(0, 5), ok })); await b.close(); process.exit(ok ? 0 : 1);
})();

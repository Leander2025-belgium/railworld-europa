// E2E (8.0): verticaal transport in de echte game. Vrije modus op een station met onderdoorgang: zoekt een lift (rijdende kooi)
// en een roltrap, rijdt met de speler van de onderdoorgang naar het perron en laat de roltrap de speler meenemen.
// Gebruik: node tests/e2e/lift.cjs <uitmap> [route] [station]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'oostende-brussel', from = process.argv[4] || 'brugge';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 560 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'free', route, from, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  await p.waitForFunction(() => [...window.__game.stationViews.values()].some(sv => sv.vert && sv.vert.lifts.length), null, { timeout: 120000, polling: 1000 }).catch(() => {});
  const info = await p.evaluate(() => { const g = window.__game; const sv = [...g.stationViews.values()].find(s => s.vert && s.vert.lifts.length); if (!sv) return null;
    g.setCam('fp'); const L = sv.vert.lifts[0]; g.camWorldOverride = null; g.player.enterStation(sv, L.x1 + 1.2, L.levels[0], L.cz, Math.PI); g.cam.yaw = Math.PI; g.cam.pitch = 0;
    return { station: sv.st.name, lifts: sv.vert.lifts.length, escalators: sv.vert.escalators.length, levels: L.levels }; });
  const res = { info }; if (!info) { console.log(JSON.stringify({ ok: false, res })); await b.close(); process.exit(1); }
  // lift roepen (onderdoorgang), instappen, naar boven
  await p.evaluate(() => { const g = window.__game, sv = g.player.space.sv, L = sv.vert.lifts[0]; sv.vert.call(L, 0); });
  await p.waitForFunction(() => { const L = window.__game.player.space.sv.vert.lifts[0]; return L.state === 'open'; }, null, { timeout: 60000, polling: 200 });
  await p.screenshot({ path: path.join(OUT, 'lift_open_under.png'), timeout: 180000 });
  res.enter = await p.evaluate(() => { const g = window.__game, P = g.player, L = P.space.sv.vert.lifts[0]; const ok = P.tryMove(L.cx - P.p.x, 0, null); return { ok, x: +P.p.x.toFixed(2), inside: !!P.space.sv.vert.insideLift(P.p) }; });
  await p.evaluate(() => { const g = window.__game, L = g.player.space.sv.vert.lifts[0]; g.player.space.sv.vert.go(L); g.cam.yaw = 0; });
  await p.waitForFunction(() => { const L = window.__game.player.space.sv.vert.lifts[0]; return L.state === 'moving' && L.y > L.levels[0] + 0.3; }, null, { timeout: 120000, polling: 100 });
  const mid = await p.evaluate(() => +window.__game.player.p.y.toFixed(2));
  await p.waitForFunction(() => { const L = window.__game.player.space.sv.vert.lifts[0]; return L.at === 1 && L.state === 'open'; }, null, { timeout: 90000, polling: 200 });
  res.ride = await p.evaluate(() => { const g = window.__game, P = g.player, L = P.space.sv.vert.lifts[0]; return { y: +P.p.y.toFixed(2), top: L.levels[1], doorOpen: L.doors[1].b.open }; }); res.ride.midY = mid;
  res.exit = await p.evaluate(() => { const P = window.__game.player, L = P.space.sv.vert.lifts[0]; const ok = P.tryMove(2.2, 0, null); return { ok, y: +P.p.y.toFixed(2), out: P.p.x > L.x1 }; });
  await p.evaluate(() => { const g = window.__game; g.cam.yaw = Math.PI; g.cam.pitch = -0.1; }); await p.waitForTimeout(2500);
  await p.screenshot({ path: path.join(OUT, 'lift_platform.png'), timeout: 180000 });
  // roltrap
  if (info.escalators) { res.esc = await p.evaluate(async () => { const g = window.__game, P = g.player, E = P.space.sv.vert.escalators[0]; P.p.x = E.xa + 0.3; P.p.z = (E.z0 + E.z1) / 2; P.p.y = E.ya; g.cam.yaw = 0; g.cam.pitch = 0.1;
      const t0 = performance.now(), g0 = g.t; while (g.t - g0 < 40 && performance.now() - t0 < 600000 && P.p.x < E.xb - 0.6) await new Promise(r => setTimeout(r, 250)); /* speltijd: SwiftShader haalt ~1-2 fps */ return { x: +P.p.x.toFixed(2), y: +P.p.y.toFixed(2), xb: E.xb, yb: E.yb, s: +((performance.now() - t0) / 1000).toFixed(1) }; });
    await p.screenshot({ path: path.join(OUT, 'escalator.png'), timeout: 180000 }); }
  res.errors = errs.slice(0, 3);
  const ok = res.enter.inside && res.ride.midY > info.levels[0] + 0.1 && res.ride.midY < info.levels[1] && Math.abs(res.ride.y - info.levels[1]) < 0.1 && res.ride.doorOpen && res.exit.ok && res.exit.out && (!res.esc || (res.esc.x > res.esc.xb - 1 && Math.abs(res.esc.y - res.esc.yb) < 0.3)) && errs.length === 0;
  res.pass = ok; fs.writeFileSync(path.join(OUT, 'lift.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close(); process.exit(ok ? 0 : 1);
})();

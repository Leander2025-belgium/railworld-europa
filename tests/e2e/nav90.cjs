// E2E (9.0): navigatie naar een gekozen doel (elk perron, winkel/kiosk, ticketautomaat, uitgang) met echte beweging via Player.update.
// Gebruik: node nav90.cjs <uitvoermap> [route] [station]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'oostende-brussel', from = process.argv[4] || 'brugge';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 800, height: 480 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route, from, time: 10 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player.space, null, { timeout: 400000, polling: 1000 });
  const res = await p.evaluate(() => { const g = window.__game, P = g.player; g.camWorldOverride = null; const start = { ...P.p }, sv = P.space.sv; const T = g.navTargets(); const out = [];
    const walk = (tx, tz) => { let t = 0; while (t < 90) { const dx = tx - P.p.x, dz = tz - P.p.z; if (Math.hypot(dx, dz) < 0.35) return true; if (!P.trans) P.yaw = g.cam.yaw = Math.atan2(dz, dx); P.update(1 / 30, { fw: 1, st: 0 }, { portals: g.portals }); t += 1 / 30; } return false; };
    for (const tg of T) { P.enterStation(sv, start.x, start.y, start.z, 0); P.markValid && P.markValid(); const N = g.navTo(tg.id); if (!N) { out.push({ t: tg.label, path: false }); continue; }
      const pts = N.path.slice(); let ok = true; for (let i = 1; i < pts.length && ok; i++) ok = walk(pts[i].x, pts[i].z); const txt = g.navUpdate();
      out.push({ t: tg.label, kind: tg.kind, n: pts.length, walked: ok, arrived: N.done(P.p), cleared: !g.nav, y: +P.p.y.toFixed(2) }); g.nav = null; g.navUpdate(); }
    return { station: sv.st.name, targets: T.length, out, select: document.querySelector('#navSel').options.length }; });
  const kinds = new Set(res.out.map(o => o.kind)); res.errors = errs;
  res.pass = !errs.length && res.out.length >= 3 && res.out.every(o => o.walked && o.arrived) && kinds.has('platform') && kinds.has('exit') && kinds.has('train');
  fs.writeFileSync(path.join(OUT, `nav90_${from}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

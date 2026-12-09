// E2E (8.1): ontwikkelaarsmodus (botsingsweergave) en 'Speler herstellen' in de echte game (vrije modus, Brugge).
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 520 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'free', route: 'oostende-brussel', from: 'brugge', time: 13 * 3600, season: 'summer', weather: 'clear', traffic: false, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player.space, null, { timeout: 400000, polling: 1000 });
  const r = {}; r.overlay = await p.evaluate(() => { const g = window.__game, P = g.player, sv = P.space.sv; P.enterStation(sv, -24, -1.2, (sv.st.platforms[0].lat0 + sv.st.platforms[0].lat1) / 2, Math.PI); g.cam.yaw = 0.6; g.cam.pitch = -0.25; g.camWorldOverride = null; return g.collisionDebug(true); });
  await p.waitForTimeout(3000); await p.screenshot({ path: path.join(OUT, 'devmode_collision.png'), timeout: 240000 }).catch(e => errs.push('shot'));
  r.off = await p.evaluate(() => window.__game.collisionDebug(false));
  r.recover = await p.evaluate(() => { const g = window.__game, P = g.player; for (let i = 0; i < 40; i++) P.update(1 / 30, { fw: 1, st: 0 }, null); const good = { ...P.p }; P.p.x += 500; P.p.y = -40; const how = g.recoverPlayer(); return { how, back: Math.hypot(P.p.x - good.x, P.p.z - good.z) < 3, y: +P.p.y.toFixed(2) }; });
  r.button = await p.evaluate(() => { const g = window.__game, P = g.player; P.p.x += 500; document.querySelector('#btnRecover').click(); return Math.abs(P.p.x) < 400; });
  r.errors = errs; r.pass = r.overlay > 50 && r.off === false && r.recover.back && r.button && !errs.length; fs.writeFileSync(path.join(OUT, 'assist81.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();

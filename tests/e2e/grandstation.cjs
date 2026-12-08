// E2E (8.0): Grand Station-hal in de echte game (vrije modus): galerij, roltrappen en lift in Antwerpen-Centraal / Frankfurt Hbf,
// rit met de roltrap omhoog, winkel-UI met openingsuren; plus een schermafbeelding van het berglandschap (Bernina) in de zomer.
// Gebruik: node tests/e2e/grandstation.cjs <uitmap> [route:station,...]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.'; const LIST = (process.argv[3] || 'brussel-antwerpen:antwerpen-centraal,koeln-frankfurt:frankfurt-main-hbf').split(',').map(a => a.split(':'));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const res = []; let ok = true;
  for (const [route, from] of LIST) {
    const ctx = await b.newContext({ viewport: { width: 960, height: 600 } }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'free', route, from, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
    await p.waitForFunction((id) => { const sv = [...window.__game.stationViews.values()].find(s => String(s.st.id).endsWith(id)); return sv && sv.concourse; }, from, { timeout: 120000, polling: 1000 }).catch(() => {});
    const r = { route, from };
    r.info = await p.evaluate((id) => { const g = window.__game; const sv = [...g.stationViews.values()].find(s => String(s.st.id).endsWith(id)); if (!sv || !sv.concourse) return null; const c = sv.concourse;
      g.setCam('fp'); g.camWorldOverride = null; const E = sv.vert.escalators.find(e => Math.abs(Math.max(e.ya, e.yb) - c.GY) < 0.05 && e.ya < e.yb) || sv.vert.escalators[0]; g.player.enterStation(sv, (E.c[0] + E.c[1]) / 2, E.ya, E.aa + 0.3, 0); g.cam.yaw = Math.PI / 2 * Math.sign(E.ab - E.aa); g.cam.pitch = 0.15;
      return { GY: c.GY, escalators: sv.vert.escalators.length, lifts: sv.vert.lifts.length, shops: sv.inter.filter(i => i.kind === 'shop').map(i => i.name) }; }, from);
    if (r.info) {
      await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, `grand_${from}_escalator.png`), timeout: 180000 });
      r.ride = await p.evaluate(async () => { const P = window.__game.player; const t0 = performance.now(), g0 = window.__game.t; const y0 = P.p.y; while (window.__game.t - g0 < 60 && performance.now() - t0 < 900000 && Math.abs(P.p.y - P.space.sv.concourse.GY) > 0.1) await new Promise(q => setTimeout(q, 250)); return { y0: +y0.toFixed(2), y: +P.p.y.toFixed(2), s: +((performance.now() - t0) / 1000).toFixed(1) }; });
      await p.evaluate(() => { const g = window.__game, c = g.player.space.sv.concourse; g.cam.yaw = c.side > 0 ? Math.PI : 0; g.cam.pitch = -0.12; g.player.p.z = c.zc; g.player.p.x = c.x(7.5); });
      await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, `grand_${from}_gallery.png`), timeout: 180000 });
      // winkel-UI via de interactie op de galerij of het dwarsperron
      r.shop = await p.evaluate(() => { const g = window.__game, P = g.player, it = P.space.sv.inter.find(i => i.kind === 'shop'); P.p.x = it.x; P.p.z = it.z; P.p.y = it.y; g.interact(); const m = document.querySelector('#modal'); return { name: it.name, modal: !!m && /Openingsuren/.test(m.textContent), text: m ? m.textContent.slice(0, 120) : null }; });
      await p.screenshot({ path: path.join(OUT, `grand_${from}_shop.png`), timeout: 180000 });
    }
    r.errors = errs.slice(0, 3); r.pass = !!r.info && r.info.escalators === 2 && r.info.lifts === 1 && Math.abs(r.ride.y - r.info.GY) < 0.15 && r.shop.modal && errs.length === 0; ok = ok && r.pass;
    res.push(r); console.error(JSON.stringify(r)); await ctx.close();
  }
  // berglandschap: Bernina, buitencamera
  { const ctx = await b.newContext({ viewport: { width: 960, height: 600 } }); await serve(ctx); await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
    const p = await ctx.newPage(); await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'bernina', trainId: 'rhb_allegra', from: 'ospizio-bernina', dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true }).catch(e => e);
    const started = await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }).then(() => true).catch(() => false);
    if (started) { await p.evaluate(() => { const g = window.__game; g.setCam('drone'); }); await p.waitForTimeout(12000); await p.screenshot({ path: path.join(OUT, 'mountains_bernina.png'), timeout: 180000 }); }
    res.push({ mountains: started }); await ctx.close(); }
  fs.writeFileSync(path.join(OUT, 'grandstation.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify({ ok, res })); await b.close(); process.exit(ok ? 0 : 1);
})();

// E2E (6.0): de drie GLB-cabines (ICE 3, TGV Duplex, NMBS M7) en het M7-dubbeldeksinterieur in de echte game.
// Per trein: machinistenmodus, cabinecamera vooruit en naar de lessenaar; controleert dat de cabine de voorruit van het model volgt
// (cab.shell), het juiste type heeft en dat de instrumenten getekend worden. Voor de M7: speler in rijtuig 2, beneden- en bovendek.
// Gebruik: node tests/e2e/cabs.cjs <uitmap> [trein]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path');
const SC = [['brussel-koeln', 'ice406', 'brussel-zuid', 'ice'], ['paris-lille', 'tgv_duplex', 'paris-nord', 'tgv'], ['oostende-brussel', 'nmbs_m7', 'oostende', 'nmbs']];
(async () => {
  const OUT = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const res = []; let ok = true;
  // 7.0: argument 'trein=cabinetype,...'; onbekende treinen rijden in sandbox op brugge-blankenberge
  const LIST = process.argv[3] ? process.argv[3].split(',').map(a => { const [t, ty] = a.split('='); return SC.find(s => s[1] === t) || ['brugge-blankenberge', t, 'brugge', ty]; }) : SC;
  for (const [route, train, from, type] of LIST) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
    await p.evaluate(() => { const g = window.__game; g.setCam('cab'); g.cam.yaw = 0; g.cam.pitch = -0.08; }); await p.waitForTimeout(6000);
    const info = await p.evaluate(() => { const c = window.__game.cab; return c ? { type: c.type, shell: !!c.shell, variant: c.variant ? c.variant.name + '/' + c.variant.parts : null, glb: !!c.T.glb, eye: c.eye.toArray().map(v => +v.toFixed(2)), tilt: c.shell ? +c.shell.tilt.toFixed(2) : null, screens: ['speedo', 'mfd1', 'mfd2', 'mfd3', 'amp', 'tvm', 'kvb', 'tbl', 'dis'].filter(k => c[k]), controls: c.controls.length } : null; });
    await p.screenshot({ path: path.join(OUT, `cab_${train}_view.png`), timeout: 240000 });
    await p.evaluate(() => { window.__game.cam.pitch = -0.5; }); await p.waitForTimeout(4000); await p.screenshot({ path: path.join(OUT, `cab_${train}_desk.png`), timeout: 240000 });
    let interior = null;
    if (train === 'nmbs_m7') {
      // interieur: conducteursmodus (daar zijn interieur en reizigers actief; in machinistenmodus niet)
      await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
      await p.evaluate(c => window.__app.start(c), { mode: 'conductor', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }); await p.waitForTimeout(3000);
      const g0 = await p.evaluate(() => { const g = window.__game; g.setCam('fp'); const okk = g.enterTrainAt(g.playerTrain, 1); const I = g.player.space?.I; return { ok: okk, m7: !!I?.m7, decks: I?.decks?.map(d => +d.y.toFixed(2)), seats: I?.seats?.length, x0: I?.x0, x1: I?.x1 }; });
      interior = g0;
      for (const [name, di, x, yaw] of [['lower', 0, 2, Math.PI], ['upper', 1, 2, Math.PI]]) {
        await p.evaluate(([di, x, yaw]) => { const g = window.__game, P = g.player, I = P.space.I; P.p.x = x; P.p.y = I.decks[di].y; P.p.z = 0; P.sitting = null; g.cam.yaw = yaw; g.cam.pitch = -0.12; }, [di, x, yaw]);
        await p.waitForTimeout(4000); await p.screenshot({ path: path.join(OUT, `m7_interior_${name}.png`), timeout: 240000 });
        interior[name] = await p.evaluate(() => { const P = window.__game.player; return { y: +P.p.y.toFixed(2), space: P.space?.kind }; });
      }
    }
    const pass = !!info && info.type === type && info.shell && errs.length === 0 && (!interior || (interior.ok && interior.m7 && interior.seats > 40)); ok = ok && pass;
    res.push({ train, ...info, interior, errors: errs.slice(0, 3), pass }); console.error(JSON.stringify(res[res.length - 1])); await ctx.close();
  }
  console.log(JSON.stringify({ ok, res })); await b.close(); process.exit(ok ? 0 : 1);
})();

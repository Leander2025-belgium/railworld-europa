// E2E (6.0): start ritten met de drie GLB-treinen en controleert dat het eigen model (niet de procedurele trein) in de scène staat,
// met drie LOD-niveaus, GLB-wielstellen en zonder JS-fouten. Maakt achtervolg- en zijopnames.
// Gebruik: node tests/e2e/glbtrains.cjs <uitmap>
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path');
const SC = [['brussel-koeln', 'ice406', 'brussel-zuid'], ['paris-lille', 'tgv_duplex', 'paris-nord'], ['oostende-brussel', 'nmbs_m7', 'oostende']];
(async () => { const OUT = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const res = []; let ok = true;
  // 7.0: lijst treinen als argument; onbekende treinen rijden in sandbox op brugge-blankenberge
  const LIST = process.argv[3] ? process.argv[3].split(',').map(t => SC.find(s => s[1] === t) || ['brugge-blankenberge', t, 'brugge']) : SC;
  for (const [route, train, from] of LIST) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }); await p.waitForTimeout(3000);
    const info = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); return { glbLoaded: g.glbTrains, cars: v.cars.length, glbCars: v.cars.filter(c => c.T.glb).length, lodLevels: v.cars.map(c => c.body.children.find(o => o.isLOD)?.levels.length || 0), glbWheels: v.cars.filter(c => c.T.wheelParts).length, model: v.cars[0].T.glb?.name }; });
    // vaste standpunten t.o.v. het eerste rijtuig (vrije camera), los van spelcamera's die in stations kunnen botsen met overkappingen
    for (const [name, off, look] of [['front3q', [1, 9, 3.2, 7], [1, -4, 1.9, 0]], ['side', [0, 0, 2.6, 13], [0, 0, 2.2, 0]], ['bogie', [0, 'b', 1.0, 3.6], [0, 'b', 0.7, 0]]]) {
      await p.evaluate(([off, look]) => { const g = window.__game, v = g.views.get(g.playerTrain.id), c = v.cars[0], T = c.T, THREE = c.g.position.constructor;
        const xl = (o) => (o[1] === 'b' ? (T.wheels[0]?.x ?? 0) : (o[0] ? T.L / 2 : 0) + o[1]) * (c.flip ? -1 : 1); const pw = c.g.localToWorld(new THREE(xl(off), off[2], off[3])), lw = c.g.localToWorld(new THREE(xl(look), look[2], look[3]));
        g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); }, [off, look]);
      await p.waitForTimeout(5000); await p.screenshot({ path: path.join(OUT, `glb_${train}_${name}.png`), timeout: 240000 }); }
    for (const cam of ['chase']) { await p.evaluate(c => window.__game.setCam(c), cam); await p.waitForTimeout(4000); await p.screenshot({ path: path.join(OUT, `glb_${train}_${cam}.png`), timeout: 240000 }); }
    const pass = info.glbCars >= 2 && info.lodLevels.some(n => n === 3) && errs.length === 0; ok = ok && pass; res.push({ route, train, ...info, errors: errs.slice(0, 3), pass }); await ctx.close(); }
  console.log(JSON.stringify({ ok, res })); await b.close(); process.exit(ok ? 0 : 1); })();

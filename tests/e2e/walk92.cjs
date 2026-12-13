// 9.2 e2e: kopmaken te voet. Machinist zet de rijrichting op 0 en de rem aan, neemt de sleutel mee, loopt door de trein
// (Player.update + doorgangen tussen rijtuigen, geen teleport) naar de andere stuurpost, neemt daar de cabine in en rijdt terug.
// Gebruik: NODE_PATH=... node tests/e2e/walk92.cjs [uitvoermap] [webgl2|webgpu] [trein]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shot: shot3d } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2', TRAIN = process.argv[4] || 'nmbs_m7'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'extended' })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: TRAIN, from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  const res = { renderer: RND, train: TRAIN, steps: [] }; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); }; let fail = 0;
  step('backend', await p.evaluate(() => window.__game.r.backend));
  await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; sim.doorTarget = 0; sim.doors = 0; window.__toasts = []; });
  await p.waitForTimeout(1500);
  // eerst zonder voorbereiding: geweigerd (rijrichting niet op 0)
  step('weigering', await p.evaluate(() => { const g = window.__game; g.D.reverser = 1; g.driverAction('walk'); return { walking: !!g.walking }; })); 
  const st = await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; g.D.reverser = 0; g.D.brake = 0.6; g.driverAction('walk'); const w = g.walking, P = g.player;
    return { walking: !!w, cam: g.camMode, path: w && w.path, cars: g.views.get(sim.id).cars.map(c => (c.T.interior ? 'I' : '-') + (c.T.cab ? 'C' : '')).join(' '), ci: P.space?.ci, cabEnd: sim.cabEnd }; });
  step('start lopen', st); if (!st.walking || st.cam !== 'fp' || st.ci == null) fail++;
  await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, `walk_binnen_${RND}.png`), timeout: 180000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, `walk_binnen_${RND}_3d.png`));
  // lopen: vooruit door het middenpad, in stappen van 1/30 s; na een doorgang verder in dezelfde richting
  const walk = await p.evaluate(() => { const g = window.__game, P = g.player, w = g.walking; const seen = [P.space.ci]; let t = 0, stuck = 0, lastX = P.p.x;
    while (t < 400 && !g.walkAtEnd()) { const ci0 = P.space.ci; P.p.z += (0 - P.p.z) * 0.2; P.update(1 / 30, { fw: 1, st: 0 }, { portals: g.portals }); t += 1 / 30;
      if (P.space.ci !== ci0) { seen.push(P.space.ci); stuck = 0; } else if (Math.abs(P.p.x - lastX) < 1e-4) { stuck++; if (stuck > 90) break; } else stuck = 0; lastX = P.p.x; }
    return { atEnd: g.walkAtEnd(), cars: seen, t: +t.toFixed(1), ci: P.space.ci, x: +P.p.x.toFixed(2), z: +P.p.z.toFixed(2), stuck }; });
  step('gelopen', walk); if (!walk.atEnd) fail++;
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, `walk_einde_${RND}.png`), timeout: 180000 });
  const take = await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; const ok = g.walkTakeCab(); return { ok, cabEnd: sim.cabEnd, cam: g.camMode, walking: !!g.walking, shunting: sim.shunting }; });
  step('cabine ingenomen', take); if (!take.ok || take.cabEnd !== 'rear' || take.cam !== 'cab') fail++;
  await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, `walk_cabine_${RND}.png`), timeout: 180000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, `walk_cabine_${RND}_3d.png`));
  // terugrijden vanuit de andere cabine (rangeerbeweging, max. 40 km/h)
  const drv = await p.evaluate(async () => { const g = window.__game, sim = g.playerTrain, s0 = sim.sFront; g.clearTrip(); g.D.reverser = 1; g.D.brake = 0; g.timeScale = 4; const t0 = performance.now(); let vmax = 0;
    while (performance.now() - t0 < 120000 && Math.abs(sim.sFront - s0) < 25) { const v = Math.abs(sim.phys.v); vmax = Math.max(vmax, v); g.D.traction = v < 3 ? 0.3 : 0; g.D.master = v < 3 ? 0.3 : 0; await new Promise(r => setTimeout(r, 100)); }
    g.D.traction = 0; g.D.master = 0; g.D.brake = 0.6; return { moved: +(sim.sFront - s0).toFixed(1), dirSign: Math.sign(sim.sFront - s0), trainDir: sim.dir, vmaxKmh: +(vmax * 3.6).toFixed(1), limit: g.hud?.limit }; });
  step('terugrijden', drv); if (Math.abs(drv.moved) < 20 || drv.dirSign !== -drv.trainDir) fail++;
  res.errors = errs; console.log(errs.length ? errs.slice(0, 10).join('\n') : 'GEEN JS-FOUTEN'); if (errs.length) fail++;
  fs.writeFileSync(path.join(OUT, `walk92_${RND}.json`), JSON.stringify(res, null, 1)); console.log(fail ? 'MISLUKT: ' + fail : 'ALLES GESLAAGD');
  await b.close(); process.exit(fail ? 1 : 0);
})();

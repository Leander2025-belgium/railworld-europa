// 9.2 e2e: rangeren op Oostende–Brussel met echte OSM-zijsporen. Speler (HLE 18 + rijtuigen) rijdt voorbij een wissel,
// legt die om, duwt het zijspoor in, botst zacht tegen opgestelde wagens, koppelt, trekt ze eruit en koppelt ze weer af.
// Gebruik: NODE_PATH=... node tests/e2e/shunt92.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shot: shot3d } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r })), RND);
  const p = await ctx.newPage(); const errs = []; const toasts = [];
  p.on('pageerror', e => errs.push(e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join('\n'))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_hle18', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  const res = { steps: [] }; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); };
  const info = await p.evaluate(() => { const g = window.__game, n = g.net; const c = n.cuts.find(c => c.siding.side === g.playerTrain.dir) || n.cuts[0];
    window.__toasts = []; return { sidings: n.sidings.length, switches: n.switches.length, cuts: n.cuts.map(c => [c.id, c.siding.id, c.formation.length]), target: c && { cut: c.id, sp: c.siding.id, swS: c.siding.swS, stubS: c.siding.stubS, sNear: c.sNear, into: c.into }, len: g.playerTrain.len, dir: g.playerTrain.dir }; });
  step('net', info); const T = info.target; if (!T) throw new Error('geen cut');
  // de wissel ligt in de rijrichting met de staart naar het zijspoor (into = -dir): trein voorbij de wissel zetten (rangeerpositie)
  const ok = await p.evaluate((T) => { const g = window.__game, sim = g.playerTrain; if (T.into === sim.dir) return 'kop-in niet in deze test';
    sim.sFront = T.swS + sim.dir * (sim.len + 40); sim.phys.v = 0; sim.state = 'run'; sim.doors = 0; sim.doorTarget = 0; sim.autopilot = false; sim.dwellUntil = 0;
    g.timeScale = 6; g.setCam('chase'); return 'ok'; }, T); step('positie', ok);
  await p.waitForTimeout(1500); await p.evaluate(() => window.__game.clearTrip());
  // rijrichting achteruit en wissel omleggen
  step('wissel', await p.evaluate(() => { const g = window.__game; g.D.reverser = -1; g.driverAction('switchNext'); const sw = g.net.nextSwitch(g.playerTrain, 800, -1); return { id: sw?.id, target: sw?.target }; }));
  await p.waitForFunction(() => window.__game.net.nextSwitch(window.__game.playerTrain, 800, -1)?.set === 'diverging', null, { timeout: 30000, polling: 200 });
  // achteruit inrijden, langzaam (≤ 10 km/h), tot de wagens geraakt worden
  const drive = async (rev, untilJs, maxMs, vmax = 2.5) => p.evaluate(async ([rev, untilJs, maxMs, vmax]) => { const g = window.__game, sim = g.playerTrain, until = new Function('g', 'sim', untilJs); g.D.reverser = rev; const t0 = performance.now(); let maxV = 0;
    while (performance.now() - t0 < maxMs) { const v = Math.abs(sim.phys.v); maxV = Math.max(maxV, v); g.D.traction = v < vmax ? 0.25 : 0; g.D.brake = v > vmax + 0.5 ? 0.4 : 0; if (until(g, sim)) break; await new Promise(r => setTimeout(r, 100)); }
    g.D.traction = 0; g.D.brake = 0.6; return { ok: !!until(g, sim), s: +sim.sFront.toFixed(1), v: +sim.phys.v.toFixed(2), siding: sim.siding?.id || null, state: sim.state, doors: sim.doorTarget, ctl: { p: +sim.phys.ctl.power.toFixed(2), b: +sim.phys.ctl.brake.toFixed(2), e: sim.phys.ctl.emergency, r: sim.phys.ctl.reverser }, maxKmh: +(maxV * 3.6).toFixed(1), off: !!sim.offMain }; }, [rev, untilJs, maxMs, vmax]);
  step('inrijden', await drive(-1, "return !!sim.siding", 180000));
  await p.screenshot({ path: path.join(OUT, 'shunt_inrijden.png'), timeout: 180000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, 'shunt_inrijden_3d.png'));
  step('tot wagens', await drive(-1, "return !!g.net.couplable(sim, 0.4)", 240000, 1.0));
  await p.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) < 0.3, null, { timeout: 30000 });
  step('koppelen', await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; const n0 = sim.spec.formation.length, m0 = sim.phys.mass; g.driverAction('couple'); return { cars: [n0, sim.spec.formation.length], massT: [Math.round(m0 / 1000), Math.round(sim.phys.mass / 1000)], len: +sim.len.toFixed(1), cuts: g.net.cuts.length, extraRear: sim.extraRear, chainCars: g.chain.n || g.consist.cars.length }; }));
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, 'shunt_gekoppeld.png'), timeout: 180000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, 'shunt_gekoppeld_3d.png'));
  const s0 = await p.evaluate(() => window.__game.playerTrain.sFront);
  step('uittrekken', await drive(1, "return sim.dir * (sim.sFront - (" + s0 + ")) > 40", 240000));
  await p.evaluate(() => { const g = window.__game; g.D.brake = 1; }); await p.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) < 0.05, null, { timeout: 60000 });
  step('ontkoppelen', await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; g.D.reverser = 0; g.driverAction('uncouple'); return { cars: sim.spec.formation.length, cuts: g.net.cuts.length, siding: sim.siding?.id || null, len: +sim.len.toFixed(1), massT: Math.round(sim.phys.mass / 1000) }; }));
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, 'shunt_ontkoppeld.png'), timeout: 180000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, 'shunt_ontkoppeld_3d.png'));
  step('kopmaken', await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; g.D.reverser = 0; g.driverAction('cabChange'); const r = { cabEnd: sim.cabEnd, flip: g.cabFlip, shunting: sim.shunting }; g.driverAction('cabChange'); return r; }));
  step('rapport', await p.evaluate(() => window.__game.report?.events?.slice?.(-8)?.map(e => e.kind || e.type || e[0]) || null));
  step('backend', await p.evaluate(() => window.__game.r.backend));
  console.log(errs.length ? errs.slice(0, 10).join('\n') : 'GEEN JS-FOUTEN'); res.errors = errs;
  fs.writeFileSync(path.join(OUT, 'shunt92.json'), JSON.stringify(res, null, 1)); await b.close(); process.exit(errs.length ? 1 : 0);
})();

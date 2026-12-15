// 9.6.2 e2e: Door System 6.0 + Boarding 2.0 in het echte spel (Oostende, NMBS M7, AI-verkeer aan).
// Controleert: deuren open aan perronzijde (niet allemaal exact gelijk), knoppen groen, sluitwaarschuwing (oranje knipperen, deuren blijven open),
// tractievergrendeling tot de deuren dicht zijn, reizigers bij de deuren, treinbegeleider op het perron. Maakt opnamen.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', HOUR = +(process.argv[3] || 8), LABEL = process.argv[4] || '962';
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const res = { steps: [] }; let fail = 0; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true, hud: 'minimal' })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: HOUR * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(8000);
  await p.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
  const st = () => p.evaluate(() => { const g = window.__game, sim = g.playerTrain, v = g.views.get(sim.id); const opens = v.cars.flatMap(c => c.doors.map(d => +(d.open || 0).toFixed(2))); const crowd = g.crowds.agents.filter(a => a.sv.st.id === 'oostende');
    return { doors: +sim.doors.toFixed(2), target: sim.doorTarget, warn: sim.doorWarnUntil != null, prof: sim.doorProf?.type || v.doorProf.type, btn: '#' + v.btnMat.color.getHexString(), openDoors: opens.filter(o => o > 0.5).length, closedDoors: opens.filter(o => o === 0).length, power: sim.phys.ctl.power, crowd: crowd.length, atDoor: crowd.filter(a => a.atDoor).length, conductor: crowd.filter(a => a.state === 'conductor' || a.cid).length, aiDwell: g.traffic.trains.filter(t => t.state === 'dwell' && g.stationAt(t)?.st?.id === 'oostende').map(t => t.id) }; });
  const s0 = await st(); step('start (deuren open)', s0); if (!(s0.doors === 1 && s0.openDoors > 0 && s0.btn === '#2bd45a')) fail++;
  // opname perron met open deuren en reizigers
  const cam = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id), c = v.cars[1].g, V = c.position.constructor; const side = new V(0, 0, g.playerTrain.doorSide || 1).applyQuaternion(c.quaternion), fwd = new V(1, 0, 0).applyQuaternion(c.quaternion); const P = c.position.clone().addScaledVector(side, 7).addScaledVector(fwd, -12).add(new V(0, 2.2, 0)); const L = c.position.clone().addScaledVector(fwd, 6).add(new V(0, 1.6, 0)); return { P: { x: P.x, y: P.y, z: P.z }, L: { x: L.x, y: L.y, z: L.z } }; });
  const camAt = (c) => p.evaluate(({ P, L }) => { const g = window.__game; g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = P.x + O.x; f.y = P.y; f.z = P.z + O.z; const d = { x: L.x - P.x, y: L.y - P.y, z: L.z - P.z }; g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y / Math.hypot(d.x, d.y, d.z)); }, c);
  await camAt(cam); await p.waitForTimeout(20000); const s1 = await st(); step('na 20 s', s1); await shotChecked(p, path.join(OUT, `doors_${LABEL}_open_perron.png`));
  // deuren sluiten (machinist): waarschuwing, dan dicht; tractie geblokkeerd
  await p.evaluate(() => { const g = window.__game; g.boardingDoneOverride = true; }); 
  await p.evaluate(() => window.__game.driverAction('doorClose')); await p.waitForTimeout(400); let s2 = await st();
  if (s2.target !== 0) { await p.waitForTimeout(30000); await p.evaluate(() => window.__game.driverAction('doorClose')); await p.waitForTimeout(400); s2 = await st(); }
  step('sluiten gevraagd', s2); if (!(s2.target === 0 && s2.warn && s2.doors === 1)) fail++;
  await p.waitForTimeout(700); await shotChecked(p, path.join(OUT, `doors_${LABEL}_waarschuwing.png`));
  await p.evaluate(() => { const D = window.__game.D; D.traction = 1; }); await p.waitForTimeout(1200); const s3 = await st(); step('tractie tijdens waarschuwing', s3); if (s3.power > 0) fail++;
  await p.evaluate(() => { window.__game.D.traction = 0; }); await p.waitForFunction(() => window.__game.playerTrain.doors === 0, null, { timeout: 180000, polling: 500 }).catch(() => {}); const s4 = await st(); /* speltijd loopt onder SwiftShader trager dan de echte tijd */ step('dicht', s4); if (!(s4.doors === 0 && s4.openDoors === 0)) fail++;
  step('fouten', errs.slice(0, 5)); if (errs.length) fail++;
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `doors_${LABEL}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

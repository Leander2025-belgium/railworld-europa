// E2E (8.0): externe camera's (chase, side, drone) bij hoge snelheid in bogen met verkanting.
// Meet per frame (vaste dt 1/60, 1/30 en wisselend) de camerapositie t.o.v. de koptrein in een koers-only stelsel:
// de tweede afgeleide (schok) moet klein zijn, en de camera mag niet rollen (horizon recht).
// Gebruik: node tests/e2e/chase.cjs <uitmap> [route] [trein] [van]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'koeln-frankfurt', train = process.argv[4] || 'ice3', from = process.argv[5] || 'siegburg-bonn';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 640, height: 400 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'verylow', lang: 'nl', voice: false, sandbox: true, dynRes: false, adaptive: false, camPreset: 'stable', camShake: 0, camSway: 0, camVert: 0, camTilt: 0 })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  await p.evaluate(() => { const g = window.__game; const tr = g.playerTrain; tr.autopilot = true; tr.autoDoors = true; g.timeScale = 8; });
  await p.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) > 40, null, { timeout: 600000, polling: 1000 }).catch(() => {});
  const res = await p.evaluate(async () => {
    const g = window.__game; g.timeScale = 1; const orig = g.frame.bind(g); g.frame = () => {};
    const out = { vKmh: Math.round(Math.abs(g.playerTrain.phys.v) * 3.6) };
    for (const mode of ['chase', 'side', 'drone']) { g.setCam(mode); for (let i = 0; i < 40; i++) orig(1 / 60); // blend afronden
      for (const [name, dts] of [['f60', Array(90).fill(1 / 60)], ['f30', Array(45).fill(1 / 30)], ['var', Array.from({ length: 80 }, (_, i) => [1 / 60, 1 / 30, 1 / 144, 1 / 45][i % 4])]]) {
        const S = []; let maxRoll = 0;
        for (const dt of dts) { orig(dt); const v = g.views.get(g.playerTrain.id), lead = v?.cars[0]; if (!lead) continue; lead.body.updateWorldMatrix(true, false);
          const tp = new lead.body.position.constructor().setFromMatrixPosition(lead.body.matrixWorld), c = g.camera.position;
          const up = new tp.constructor(0, 1, 0).applyQuaternion(g.camera.quaternion), fw = new tp.constructor(0, 0, -1).applyQuaternion(g.camera.quaternion);
          const right = new tp.constructor().crossVectors(fw, new tp.constructor(0, 1, 0)).normalize(); maxRoll = Math.max(maxRoll, Math.abs(Math.asin(Math.max(-1, Math.min(1, up.dot(right))))));
          S.push({ x: c.x - tp.x, y: c.y - tp.y, z: c.z - tp.z, dt }); }
        // schok: afwijking van lineaire extrapolatie, genormaliseerd naar 60 fps
        let jerk = 0; for (let i = 2; i < S.length; i++) { const k = S[i].dt / S[i - 1].dt; for (const a of ['x', 'y', 'z']) { const pred = S[i - 1][a] + (S[i - 1][a] - S[i - 2][a]) * k; jerk = Math.max(jerk, Math.abs(S[i][a] - pred) * (1 / 60) / S[i].dt); } }
        out[mode + '_' + name] = { frames: S.length, maxJerkM: +jerk.toFixed(4), maxRollDeg: +(maxRoll * 180 / Math.PI).toFixed(3) }; } }
    g.frame = orig; return out; });
  await p.evaluate(() => window.__game.setCam('chase')); await p.waitForTimeout(1500);
  fs.writeFileSync(path.join(OUT, 'chase_partial.json'), JSON.stringify(res, null, 1));
  try { await p.screenshot({ path: path.join(OUT, 'chase.png'), timeout: 240000 }); } catch (e) { res.screenshot = 'timeout (SwiftShader)'; }
  res.errors = errs.slice(0, 3); let ok = res.vKmh > 100 && errs.length === 0;
  for (const [k, m] of Object.entries(res)) if (m && m.maxJerkM != null) { m.pass = m.frames > 30 && m.maxJerkM < 0.08 && m.maxRollDeg < 0.5; ok = ok && m.pass; }
  res.pass = ok; fs.writeFileSync(path.join(OUT, 'chase.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close(); process.exit(ok ? 0 : 1);
})();

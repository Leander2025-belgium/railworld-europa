// E2E (7.0): Smooth Motion. Rijdt met de automatische piloot en meet per gerenderd frame:
//  1) de camerapositie in het lokale stelsel van de cabine (Stable: moet constant zijn = geen kunstmatige trilling, camera en trein synchroon)
//  2) de weergegeven treinverplaatsing per frame t.o.v. v·dt (vloeiend: verhouding ≈ 1, geen 0/2-patroon van een vaste stap zonder interpolatie)
//  3) dezelfde meting met preset Realistic (beweging aanwezig maar begrensd).
// Gebruik: node tests/e2e/motion.cjs <uitmap> [route] [trein] [van]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'koeln-frankfurt', train = process.argv[4] || 'ice3', from = process.argv[5] || 'siegburg-bonn';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const res = {}; let ok = true;
  for (const preset of ['stable', 'realistic']) {
    const ctx = await b.newContext({ viewport: { width: 640, height: 400 } }); await serve(ctx);
    await ctx.addInitScript((pr) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'verylow', lang: 'nl', voice: false, sandbox: true, dynRes: false, camPreset: pr, ...({ stable: { camShake: 0, camSway: 0, camVert: 0, camTilt: 0, camSmooth: 0 }, realistic: { camShake: 0.2, camSway: 0.35, camVert: 0.35, camTilt: 0.5, camSmooth: 0 } })[pr] })), preset);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
    // snel op snelheid: autopilot + tijdversnelling, daarna normale tijd
    await p.evaluate(() => { const g = window.__game; g.setCam('cab'); g.cam.yaw = 0; g.cam.pitch = -0.05; const tr = g.playerTrain; tr.autopilot = true; tr.autoDoors = true; g.timeScale = 8; });
    await p.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) > 25, null, { timeout: 600000, polling: 1000 }).catch(() => {});
    // frames synchroon aansturen met vaste frametijden (1/60, 1/144 s); referentie: dezelfde meting zonder interpolatie (= 6.0)
    const r = await p.evaluate(async () => {
      const g = window.__game; g.timeScale = 1; const orig = g.frame.bind(g); g.frame = () => {}; // rAF-lus tijdelijk stil
      const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
      const measure = (dt, N, noInterp) => { g.noInterp = noInterp; const S = [];
        for (let n = 0; n < N; n++) { orig(dt); const v = g.views.get(g.playerTrain.id), lead = v?.cars[0]; if (!lead) continue; lead.body.updateWorldMatrix(true, false);
          const loc = g.camera.position.clone().applyMatrix4(lead.body.matrixWorld.clone().invert()); S.push({ lx: loc.x, ly: loc.y, lz: loc.z, s: v.sRender, v: g.playerTrain.phys.v }); }
        const ratios = []; for (let i = 1; i < S.length; i++) { const exp = Math.abs(S[i].v) * dt; if (exp > 0.01) ratios.push(Math.abs(S[i].s - S[i - 1].s) / exp); }
        return { dt: +dt.toFixed(4), frames: S.length, camLocalSdM: +Math.max(sd(S.map(x => x.lx)), sd(S.map(x => x.ly)), sd(S.map(x => x.lz))).toFixed(5), stepRatioMean: +(ratios.reduce((a, b) => a + b, 0) / Math.max(1, ratios.length)).toFixed(3), stepRatioSd: +sd(ratios).toFixed(3), zeroFrames: ratios.filter(x => x < 0.2).length };
      };
      const out = { vKmh: Math.round(Math.abs(g.playerTrain.phys.v) * 3.6), f60: measure(1 / 60, 60, false), f144: measure(1 / 144, 72, false), ref60_noInterp: measure(1 / 60, 60, true) };
      g.noInterp = false; g.frame = orig; return out;
    });
    await p.screenshot({ path: path.join(OUT, `motion_${preset}.png`), timeout: 240000 });
    r.errors = errs.slice(0, 3);
    const good = (m) => m.frames >= 40 && m.zeroFrames === 0 && Math.abs(m.stepRatioMean - 1) < 0.1 && m.stepRatioSd < 0.15 && (preset === 'stable' ? m.camLocalSdM < 0.0005 : m.camLocalSdM < 0.05);
    r.pass = r.vKmh > 60 && errs.length === 0 && good(r.f60) && good(r.f144) && r.ref60_noInterp.zeroFrames > 10; // referentie moet het oude schokpatroon tonen
    res[preset] = r; ok = ok && r.pass; console.error(preset, JSON.stringify(r)); await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'motion.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify({ ok, res })); await b.close(); process.exit(ok ? 0 : 1);
})();

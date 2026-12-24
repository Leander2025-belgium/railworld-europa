// 10.0 regressietest schermruimte-effecten, WebGL2 en WebGPU apart (SwiftShader – geen echte GPU, geen prestatiecijfers):
//  A. bewegingsonscherpte: cabine, Oostende–Brussel, trein op 160 km/h gehouden; beeld met motionBlur 'off' en 'normal'.
//     Rijbeelden (snelheid gehouden) zijn visueel bewijs; het landschap verschuift tussen de opnames, dus de meting gebeurt op een
//     stilstaand beeld met een vaste, gesimuleerde camerabeweging (testhaak r.mbTestShift): scherpte (|Laplace|) van spoor/ballast daalt,
//     de cabine-instrumenten blijven scherp; pauze = geen vervaging.
//  B. natte reflecties: perron Oostende in zware regen, wetReflections aan en uit. Controle: het beeld verandert op het perron.
// Gebruik: node post100.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  const metric = (p, f, bx = [0.3, 0.55, 0.7, 0.75]) => p.evaluate(async ([u, bx]) => { const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = u; });
    const w = i.width, h = i.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, w, h).data, L = (X, Y) => { const k = (Y * w + X) * 4; return (d[k] + d[k + 1] + d[k + 2]) / 3; };
    let s = 0, n = 0; for (let Y = Math.floor(h * bx[1]); Y < h * bx[3]; Y += 2) for (let X = Math.floor(w * bx[0]); X < w * bx[2]; X += 2) { s += Math.abs(4 * L(X, Y) - L(X - 1, Y) - L(X + 1, Y) - L(X, Y - 1) - L(X, Y + 1)); n++; }
    return +(s / n).toFixed(3); }, ['data:image/png;base64,' + fs.readFileSync(f).toString('base64'), bx]);
  const diff = (p, A, B, box) => p.evaluate(async ([a, b2, bx]) => { const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const [I, J] = await Promise.all([a, b2].map(load)); const w = I.width, h = I.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(I, 0, 0); const d1 = x.getImageData(0, 0, w, h).data; x.drawImage(J, 0, 0); const d2 = x.getImageData(0, 0, w, h).data;
    let s = 0, n = 0; for (let Y = Math.floor(h * bx[1]); Y < h * bx[3]; Y++) for (let X = Math.floor(w * bx[0]); X < w * bx[2]; X++) { const k = (Y * w + X) * 4; s += Math.abs(d1[k] - d2[k]) + Math.abs(d1[k + 1] - d2[k + 1]) + Math.abs(d1[k + 2] - d2[k + 2]); n++; }
    return +(s / n / 3).toFixed(3); }, [A, B].map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')).concat([box]));
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const R = res[rnd] = { renderer: rnd }, wait = rnd === 'webgpu' ? 9000 : 3000;
    const ctx = await b.newContext({ viewport: { width: 1024, height: 576 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off', autoExposure: false, motionBlur: 'normal' })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    const set = (k, v) => p.evaluate(async ([k, v]) => { (await import('/src/core/settings.js')).settings[k] = v; }, [k, v]);
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      // A. bewegingsonscherpte
      await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false }));
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend); R.p100 = await p.evaluate(() => !!window.__game.r.p100);
      await p.evaluate(() => { const g = window.__game, tr = g.playerTrain; tr.sFront = Math.max(tr.sFront, 9000); g.setCam('cab'); window.__keep = setInterval(() => { const t = g.playerTrain; if (t?.phys) t.phys.v = t.dir * 160 / 3.6; if (g.protection?.pzb) g.protection.pzb.emergency = false; }, 30); });
      await p.waitForTimeout(wait * 2);
      const fOn = path.join(OUT, `mb_${rnd}_normaal.png`), fOff = path.join(OUT, `mb_${rnd}_uit.png`), fStill = path.join(OUT, `mb_${rnd}_stilstand.png`);
      await shot(p, fOn); R.mbNow = await p.evaluate(() => window.__game.r._pp?.mbNow);
      await set('motionBlur', 'off'); await p.waitForTimeout(wait); await shot(p, fOff);
      await set('motionBlur', 'normal'); await p.evaluate(() => { window.__game.paused = true; }); await p.waitForTimeout(wait); await shot(p, fStill); R.mbPaused = await p.evaluate(() => window.__game.r._pp?.mbNow);
      R.sharp = { normaal: await metric(p, fOn), uit: await metric(p, fOff), stilstand: await metric(p, fStill) };
      const IB = [0.72, 0.76, 0.98, 0.95]; R.interior = { normaal: await metric(p, fOn, IB), uit: await metric(p, fOff, IB) }; // cabine-instrumenten rechts: moeten scherp blijven
      await p.evaluate(() => { clearInterval(window.__keep); window.__game.paused = false; });
      // A2. deterministisch: trein stil (tijd stil), camera in de cabine; vaste verschuiving van 160 km/h × 1/60 s langs de kijkrichting
      await p.evaluate(() => { const g = window.__game; g.timeScale = 0; g.playerTrain.phys.v = 0; const d = new (g.camera.position.constructor)(); g.camera.getWorldDirection(d); d.y = 0; d.normalize().multiplyScalar(160 / 3.6 / 60); g.r.mbTestShift = d; });
      const dOn = path.join(OUT, `mbtest_${rnd}_normaal.png`), dOff = path.join(OUT, `mbtest_${rnd}_uit.png`);
      await set('motionBlur', 'normal'); await p.waitForTimeout(wait); await shot(p, dOn); await set('motionBlur', 'off'); await p.waitForTimeout(wait); await shot(p, dOff);
      R.sharpStatic = { normaal: await metric(p, dOn), uit: await metric(p, dOff) }; R.interiorStatic = { normaal: await metric(p, dOn, [0.72, 0.76, 0.98, 0.95]), uit: await metric(p, dOff, [0.72, 0.76, 0.98, 0.95]) };
      await p.evaluate(() => { const g = window.__game; g.r.mbTestShift = null; g.timeScale = 1; });
      // B. natte reflecties (vrije camera op het perron, tijd stil)
      await p.evaluate(() => { const g = window.__game; g.weather.set('heavyRain', true); g.weather.wet = 1; g.timeScale = 0; g.setCam('free'); g._blend = null;
        const st = g.route.stations.find(s => /oostende/.test(s.id)) || g.route.stations[0], c = g.route.pos(st.s + 60, -7, 1.7, {}), t = g.route.pos(st.s + 160, -6, 0.6, {});
        Object.assign(g.cam.free, { x: c.x, y: c.y, z: c.z }); g.world.camS = st.s + 60; g.cam.yaw = Math.atan2(t.z - c.z, t.x - c.x); g.cam.pitch = -0.12; });
      R.wetF = await p.evaluate(() => window.__game.r.wetF);
      await set('motionBlur', 'off'); await p.waitForTimeout(wait * 2);
      const wOn = path.join(OUT, `wet_${rnd}_aan.png`), wOff = path.join(OUT, `wet_${rnd}_uit.png`), wOn2 = path.join(OUT, `wet_${rnd}_aan2.png`);
      // wachten tot de wereld rond het perron geladen is (streaming na de camerasprong): twee opeenvolgende beelden bijna gelijk
      { const s1 = path.join(OUT, `settle_${rnd}_a.png`), s2 = path.join(OUT, `settle_${rnd}_b.png`); await shot(p, s1);
        for (let i = 0; i < 12; i++) { await p.waitForTimeout(wait); await shot(p, s2); const d = await diff(p, s1, s2, [0, 0, 1, 1]); R.settle = { tries: i + 1, diff: d }; if (d < 0.5) break; fs.copyFileSync(s2, s1); } }
      await shot(p, wOn); await set('wetReflections', false); await p.waitForTimeout(wait); await shot(p, wOff); await set('wetReflections', true); await p.waitForTimeout(wait); await shot(p, wOn2);
      R.wetDiff = await diff(p, wOn, wOff, [0, 0.5, 1, 1]); R.wetDrift = await diff(p, wOn, wOn2, [0, 0.5, 1, 1]);
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.errors = errs.slice(0, 6);
    R.checks = { active: R.active === rnd, pipeline: R.p100 === true, mbActiveWhileDriving: R.mbNow > 0, mbOffWhenPaused: R.mbPaused === 0,
      blurReducesSharpness: (R.sharpStatic?.normaal ?? 99) < (R.sharpStatic?.uit ?? 0) * 0.9, cabInteriorSharp: (R.interiorStatic?.normaal ?? 0) >= (R.interiorStatic?.uit ?? 99) * 0.95, wetChangesImage: (R.wetDiff ?? 0) > 1.5 * (R.wetDrift ?? 99) && (R.wetDiff ?? 0) > 0.3, noErrors: !errs.length && !R.fail };
    R.pass = Object.values(R.checks).every(Boolean); await ctx.close();
  }
  const pass = Object.values(res).every(r => r.pass); fs.writeFileSync(path.join(OUT, 'post100.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1)); await b.close(); process.exit(pass ? 0 : 1);
})();

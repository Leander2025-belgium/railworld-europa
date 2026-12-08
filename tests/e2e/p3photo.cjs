// E2E (8.0 P3): museum-showroom (GLB, hal, sfeer, livrei-voorbeeld) en fotomodus (scherptediepte, brandpuntsafstand,
// camerapad, 2x-PNG). Gebruik: node tests/e2e/p3photo.cjs <uitmap>
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 560 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  const res = {};
  // museum
  await p.evaluate(() => { window.__app.ui.collection(); const id = 'nmbs_am08'; window.__app.ui.showTrain(id); window.__app.ui.specs(window.__app.data.trains.trains.find(x => x.id === id)); });
  await p.waitForFunction(() => { const s = window.__app.ui.showroom; return s && s.glbTried?.has('nmbs_am08'); }, null, { timeout: 30000 });
  await p.waitForTimeout(6000);
  res.museum = await p.evaluate(() => { const s = window.__app.ui.showroom; let glb = 0; s.train.traverse(o => { if (o.isMesh && o.geometry?.attributes?.color) glb++; });
    return { hall: !!s.hall && s.hall.visible, spots: s.spots.length, mood: s.mood, cars: s.train.children.length, glbMeshes: glb, bar: !!document.getElementById('museumBar') }; });
  await p.screenshot({ path: path.join(OUT, 'museum_hal.png'), timeout: 180000 });
  await p.click('#museumBar [data-a="liv"]'); await p.click('#museumBar [data-a="mood"]'); await p.waitForTimeout(3000);
  res.museum.after = await p.evaluate(() => { const s = window.__app.ui.showroom; return { liv: s.liv, mood: s.mood }; });
  await p.screenshot({ path: path.join(OUT, 'museum_livrei.png'), timeout: 180000 });
  // fotomodus
  await p.evaluate(() => { window.__app.ui.showroom.on = false; window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: 'oostende', trainId: 'nmbs_am08', dir: 1, time: 16 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false }); });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }); await p.waitForTimeout(4000);
  res.photo = await p.evaluate(async () => { const g = window.__game, P = await import('./src/ui/photo.js'); g.setCam('photo'); const f = g.cam.free, T = g.playerTrain;
    const tp = T.frontWorld ? T.frontWorld() : null; return { fov0: g.camera.fov, free: !!f, tp: !!tp }; });
  // camera naast de trein, kijkend naar de kop
  await p.evaluate(async () => { const g = window.__game; const c = g.camera.position, O = window.__ORIGIN || { x: 0, z: 0 }; g.cam.free.x = c.x + (g.cam.free.x - c.x); g.cam.pitch = -0.08; });
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, 'photo_plain.png'), timeout: 180000 });
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Equal'); await p.waitForTimeout(1500); } await p.waitForTimeout(3000);
  res.dof = await p.evaluate(async () => { const P = await import('./src/ui/photo.js'); P.photo.dof = true; P.photo.focus = 25; { const g0 = window.__game.t; const t0 = performance.now(); while ((window.__game.t - g0 < 0.5 || !window.__game.r._dofC) && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 250)); }  const g = window.__game; return { dofComposer: !!g.r._dofC, fov: +g.camera.fov.toFixed(2), mm: Math.round(P.fovToMm(P.photo.fov)) }; });
  await p.screenshot({ path: path.join(OUT, 'photo_dof.png'), timeout: 180000 });
  res.path = await p.evaluate(async () => { const g = window.__game, P = await import('./src/ui/photo.js'); const f = g.cam.free; P.photo.path.length = 0; P.pathAdd(f); const p0 = { x: f.x, z: f.z };
    P.pathAdd({ ...f, x: f.x + 40, z: f.z + 10, yaw: f.yaw + 0.4 }); P.photo.play = { t: 0 }; let mid = { x: p0.x, z: p0.z }; const t0 = performance.now(); /* speltijd: SwiftShader ~1 fps */
    while (P.photo.play && performance.now() - t0 < 300000) { await new Promise(r => setTimeout(r, 200)); if (P.photo.play && P.photo.play.t > 1.5 && mid.x === p0.x) mid = { x: g.cam.free.x, z: g.cam.free.z }; }
    return { moved: Math.hypot(mid.x - p0.x, mid.z - p0.z) > 0.5, end: Math.hypot(g.cam.free.x - (p0.x + 40), g.cam.free.z - (p0.z + 10)) < 1, done: !P.photo.play }; });
  res.save = await p.evaluate(async () => { const P = await import('./src/ui/photo.js'); P.photo.hires = 2; const cv = window.__game.r.renderer.domElement; const w0 = cv.width, h0 = cv.height; window.__app.savePhoto();
    return { w0, h0, ...window.__app.lastPhoto, after: [cv.width, cv.height] }; });
  res.exit = await p.evaluate(() => { const g = window.__game; g.setCam('cab'); return new Promise(r => setTimeout(() => r({ fov: +g.camera.fov.toFixed(2), dof: !!g.r.dof }), 1500)); });
  res.errors = errs.slice(0, 3);
  const ok = res.museum.hall && res.museum.cars >= 2 && res.museum.after.liv && res.dof.dofComposer && res.dof.mm > 30 && res.path.moved && res.path.end && res.path.done
    && res.save.w >= res.save.w0 * 1.9 && res.save.after[0] === res.save.w0 && Math.abs(res.exit.fov - res.photo.fov0) < 0.01 && !res.exit.dof && !errs.length;
  res.pass = ok; fs.writeFileSync(path.join(OUT, 'p3photo.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close(); process.exit(ok ? 0 : 1);
})();

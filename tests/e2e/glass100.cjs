// E2E/beeld (10.0): treinruiten onder een scherpe kijkhoek. Vrije camera 6 m naast en 25 m vóór het tweede rijtuig van de eigen
// trein (ICE 4, Hamburg Hbf, 11 u, helder), kijkend langs de zijwand. Voor A/B-vergelijking tussen twee spelmappen.
// Gebruik: node tests/e2e/glass100.cjs <spelmap> <uitvoermap> <label> [webgl2|webgpu]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'); const { serve, BASE: B0, SECURE_BASE, shot } = require(path.join(ROOT, 'tests/e2e/serve.cjs')); const OUT = path.resolve(process.argv[3] || '.'), LABEL = process.argv[4] || 'v', rnd = process.argv[5] || 'webgl2'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const BASE = rnd === 'webgpu' ? SECURE_BASE : B0, R = { renderer: rnd, label: LABEL };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(rnd === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: 'high', renderer: rnd, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false, autoExposure: false });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'hamburg-hannover', trainId: 'ice4', from: 'hamburg-hbf', dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }); await p.waitForTimeout(8000);
    for (const [k, along, side] of [['schuin', 25, 6], ['scherp', 45, 3.2]]) {
      R[k] = await p.evaluate(async ([along, side]) => { const g = window.__game, THREE = await import('three'); g.scene.updateMatrixWorld(true); const v = g.views.get(g.playerTrain.id), car = v.cars[Math.min(1, v.cars.length - 1)].g;
        const T = new THREE.Vector3().setFromMatrixPosition(car.matrixWorld), ax = new THREE.Vector3(1, 0, 0).transformDirection(car.matrixWorld).setY(0).normalize(), sd = new THREE.Vector3(-ax.z, 0, ax.x);
        const C = T.clone().addScaledVector(ax, along).addScaledVector(sd, side); C.y = T.y + 1.4; g.setCam('free'); g._blend = null; const f = g.cam.free, O = { x: f.x - g.camera.position.x, y: f.y - g.camera.position.y, z: f.z - g.camera.position.z };
        Object.assign(f, { x: C.x + O.x, y: C.y + O.y, z: C.z + O.z }); g.cam.yaw = Math.atan2(T.z - C.z, T.x - C.x); g.cam.pitch = -0.02; return { cars: v.cars.length }; }, [along, side]);
      await p.waitForTimeout(rnd === 'webgpu' ? 12000 : 6000); await shot(p, path.join(OUT, `${LABEL}_${rnd}_${k}.png`));
    }
  } catch (e) { R.fail = e.message.slice(0, 300); }
  R.errors = errs.slice(0, 5); console.log(JSON.stringify(R)); await b.close(); process.exit(R.fail ? 1 : 0);
})();

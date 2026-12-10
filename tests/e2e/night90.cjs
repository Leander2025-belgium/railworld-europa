// E2E (9.0): nacht in de stad: verlichte ramen van de echte OSM-gebouwen en straatverlichting langs echte straten.
// Zet de vrije camera op ooghoogte naast de eerste straatlamp die het dichtst bij het startstation staat en maakt een screenshot.
// Gebruik: node night90.cjs <uitvoermap> <route> [uur]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', id = process.argv[3] || 'amsterdam-leiden', hour = +(process.argv[4] || 23);
  const IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { id, hour };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: IDX.find(x => x.id === id).start[0].id, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 }); await p.waitForTimeout(12000);
    r.pick = await p.evaluate(async () => { const g = window.__game, THREE = await import('three'); const O = (await import('./src/world/origin.js')).ORIGIN; let best = null, n = 0; const M = new THREE.Matrix4(), v = new THREE.Vector3();
      g.scene.traverse(o => { if (o.name === 'streetlamps' && o.isInstancedMesh && o.material.emissive) { n += o.count; for (let i = 0; i < o.count; i += 7) { o.getMatrixAt(i, M); v.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); const d = Math.hypot(v.x - g.camera.position.x, v.z - g.camera.position.z); if (!best || d < best.d) best = { d, x: v.x + O.x, y: v.y, z: v.z + O.z, q: new THREE.Quaternion().setFromRotationMatrix(M) }; } } });
      if (!best) return { lamps: n }; const fw = new THREE.Vector3(1, 0, 0).applyQuaternion(best.q); // arm wijst naar de straat
      g.setCam('free'); Object.assign(g.cam.free, { x: best.x - fw.x * 2 - fw.z * 18, y: best.y + 3.2, z: best.z - fw.z * 2 + fw.x * 18 }); g.cam.yaw = Math.atan2(-fw.z, fw.x) * 0 + Math.atan2(fw.x, fw.z) ; g.cam.pitch = -0.08;
      return { lamps: n, at: [Math.round(best.x), Math.round(best.z)] }; });
    await p.waitForTimeout(8000);
    for (const [k, off] of [['a', 0], ['b', Math.PI / 2], ['c', Math.PI], ['d', -Math.PI / 2]]) { await p.evaluate(o => { const g = window.__game; g.cam.yaw = (g._y0 ??= g.cam.yaw) + o; }, off); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, `night90_${id}_${k}.png`) }); }
  } catch (e) { r.fail = e.message.slice(0, 300); }
  r.errors = errs; r.pass = !r.fail && !errs.length && (r.pick?.lamps || 0) > 0; console.log(JSON.stringify(r));
  await b.close(); process.exit(r.pass ? 0 : 1);
})();

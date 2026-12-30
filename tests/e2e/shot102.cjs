// 10.2: vergelijkingsbeeld (zelfde scène, zelfde instellingen) voor 10.1 ↔ 10.2. Alleen visuele controle, geen prestatiemeting.
// Gebruik: node tests/e2e/shot102.cjs <game-map> <uitvoer.png> <route> <trein> <van> <camera> <profiel> [renderer]
const { chromium } = require('playwright'); const path = require('path');
const [ROOT, OUT, route, train, from, cam, prof, rend = 'webgl2'] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), ...process.argv.slice(4)];
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx, BASE);
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: prof, renderer: rend, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off' });
  const p = await ctx.newPage(); await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 500 });
  if (cam === 'crowd') { // vrije camera 30 m van de grootste groep reizigers op een perron (niet in een trein), 5 m hoog, kijkend naar die groep
    await p.waitForTimeout(8000);
    const r = await p.evaluate(() => { const g = window.__game; g.setCam('free'); const L = g.crowd.people.filter(q => q.visible && !q.carRef && q.rx != null); if (!L.length) return null;
      let best = L[0], bn = -1; for (const a of L) { let n = 0; for (const b of L) if (Math.hypot(a.rx - b.rx, a.rz - b.rz) < 25) n++; if (n > bn) { bn = n; best = a; } }
      const cw = g.cameraWorld(), off = { x: cw.x - g.camera.position.x, z: cw.z - g.camera.position.z }; const ang = 0.6, D = 30;
      const f = g.cam.free; f.x = best.rx + off.x + Math.cos(ang) * D; f.z = best.rz + off.z + Math.sin(ang) * D; f.y = (best.ry || 0) + 5;
      g.cam.yaw = Math.atan2(best.rz + off.z - f.z, best.rx + off.x - f.x); g.cam.pitch = -0.12; return { n: L.length, cluster: bn }; });
    console.log('crowd', JSON.stringify(r)); await p.waitForTimeout(12000);
  } else if (cam === 'row') { // achtervolgcamera, dan een rij reizigers (vast zaadje) op de grond vóór de camera op 8–120 m: overgang naar de verre LOD
    await p.evaluate(() => window.__game.setCam('chase')); await p.waitForTimeout(10000);
    const r = await p.evaluate(async () => { const THREE = await import('three'); const g = window.__game, C = g.camera, sc = g.scene; g.paused = true;
      const fw = new THREE.Vector3(); C.getWorldDirection(fw); fw.y = 0; fw.normalize(); const side = new THREE.Vector3(-fw.z, 0, fw.x); const rc = new THREE.Raycaster(); let n = 0;
      for (let i = 0; i < 24; i++) { const d = 8 + i * 5, lat = ((i % 3) - 1) * 1.5 + 9; const o = C.position.clone().addScaledVector(fw, d).addScaledVector(side, lat); o.y += 50;
        rc.set(o, new THREE.Vector3(0, -1, 0)); const hit = rc.intersectObjects(sc.children, true).find(h => h.object.isMesh && !h.object.isInstancedMesh && h.object.visible && h.point.y < C.position.y - 4.5 && h.face && h.face.normal.y > 0.7); /* bovenste vlakke ondergrond, niet de bovenleiding */ if (!hit) continue;
        const q = g.crowd.spawn({ seed: 100 + i, pose: i % 4 === 3 ? 'walk' : 'stand', speed: 0, acc: i % 5 === 0 ? 'suitcase' : null }); q.rx = hit.point.x; q.ry = hit.point.y; q.rz = hit.point.z; q.yaw = i; n++; }
      g.paused = false; return n; });
    console.log('row', r); await p.waitForTimeout(6000); await p.evaluate(() => { window.__game.paused = true; }); await p.waitForTimeout(1500);
  } else { await p.evaluate(c => window.__game.setCam(c), cam); await p.waitForTimeout(12000); }
  const info = await p.evaluate(() => ({ people: window.__game.crowd?.visible, lo: window.__game.crowd?.visibleLo ?? null }));
  await p.evaluate(() => { for (const el of document.querySelectorAll('#hud, .hud, #toasts, .toast')) el.style.visibility = 'hidden'; });
  await p.screenshot({ path: OUT }); console.log(OUT, JSON.stringify(info)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });

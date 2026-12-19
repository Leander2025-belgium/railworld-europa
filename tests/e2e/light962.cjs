// 9.6.2 e2e: Train Lighting 3.0 + nachtcabine. Controleert dat de koplamp(bundel) aan de kop in rijrichting staat (dir +1 en -1),
// dat sluitseinen aan de staart branden, dim/grootlicht en uit werken, en maakt nachtopnamen (buiten, cabine met en zonder leeslamp).
// Gebruik: NODE_PATH=... node tests/e2e/light962.cjs <uitmap> [uur] [label]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', HOUR = +(process.argv[3] || 22.5), LABEL = process.argv[4] || '962';
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const res = { label: LABEL, steps: [], shots: {} }; let fail = 0; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [route, from, dir, tag] of [['oostende-brussel', 'oostende', 1, 'p'], ['oostende-brussel', 'brussel-zuid', -1, 'm']]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true, hud: 'minimal' })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: 'nmbs_m7', from, dir, time: HOUR * 3600, season: 'autumn', weather: tag === 'p' ? 'fog' : 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(5000);
    await p.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
    const chk = () => p.evaluate(() => { const g = window.__game, sim = g.playerTrain, v = g.views.get(sim.id); const c0 = v.cars[0].g.position, cN = v.cars[v.cars.length - 1].g.position; const fwd = c0.clone().sub(cN).normalize(); if (sim.cabEnd === 'rear') fwd.negate();
      const mid = c0.clone().add(cN).multiplyScalar(0.5); const hp = g.headSpot.position.clone().sub(mid), tp = g.headSpot.target.position.clone().sub(g.headSpot.position);
      const vis = (c, e, t) => c.lamps[e][t].some(m => m.visible); const L = v.leadInfo(); return { dir: sim.dir, intensity: Math.round(g.headSpot.intensity), aheadDot: +hp.dot(fwd).toFixed(1), aimDot: +tp.normalize().dot(fwd).toFixed(2), leadWhite: vis(L.lead, L.leadEnd, 'w'), trailRed: vis(L.trail, L.trailEnd, 'r'), leadRed: vis(L.lead, L.leadEnd, 'r'), headI: +v.headMat.emissiveIntensity.toFixed(2), cone: !!g.beamCone?.visible }; });
    const r1 = await chk(); step(tag + ' dimlicht', r1); if (!(r1.aheadDot > 0 && r1.aimDot > 0.9 && r1.leadWhite && r1.trailRed && !r1.leadRed && r1.intensity > 0)) fail++;
    await p.evaluate(() => window.__game.driverAction('lights')); await p.waitForTimeout(600); const r2 = await chk(); step(tag + ' grootlicht', r2); if (!(r2.headI > r1.headI && r2.intensity > r1.intensity)) fail++;
    await p.evaluate(() => window.__game.driverAction('lights')); await p.waitForTimeout(600); const r3 = await chk(); step(tag + ' uit', r3); if (r3.intensity !== 0 || r3.leadWhite) fail++;
    await p.evaluate(() => window.__game.driverAction('lights')); await p.waitForTimeout(600);
    if (tag === 'p') {
      // buitenopname van de kop (nacht + mist: bundel)
      const fd = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id), L = v.leadInfo(), c = L.lead.g, V = c.position.constructor; const fwd = new V(L.sign, 0, 0).applyQuaternion(c.quaternion), side = new V(0, 0, 1).applyQuaternion(c.quaternion); const n = c.position.clone().addScaledVector(fwd, L.lead.L / 2); return { n: { x: n.x, y: n.y, z: n.z }, f: { x: fwd.x, z: fwd.z }, s: { x: side.x, z: side.z } }; });
      await p.evaluate(({ n, f, s }) => { const g = window.__game; g.setCam('free'); const fr = g.cam.free; const O = { x: fr.x - g.camera.position.x, z: fr.z - g.camera.position.z }; const P = { x: n.x + f.x * 18 + s.x * 7, y: n.y + 3, z: n.z + f.z * 18 + s.z * 7 }; fr.x = P.x + O.x; fr.y = P.y; fr.z = P.z + O.z; const d = { x: n.x + f.x * 8 - P.x, y: n.y + 1.5 - P.y, z: n.z + f.z * 8 - P.z }; g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y / Math.hypot(d.x, d.y, d.z)); }, fd);
      await p.waitForTimeout(5000); { const f = path.join(OUT, `light_${LABEL}_kop_nacht_mist.png`); const s = await shotChecked(p, f); res.shots.kop = s; }
      await p.evaluate(() => window.__game.setCam('cab')); await p.waitForTimeout(4000); { const f = path.join(OUT, `light_${LABEL}_cabine_nacht.png`); await shotChecked(p, f); }
      await p.evaluate(() => { window.__game.driverAction('cabLight'); }); await p.waitForTimeout(2500); { const f = path.join(OUT, `light_${LABEL}_cabine_nacht_leeslamp.png`); await shotChecked(p, f); }
      const cab = await p.evaluate(() => { const g = window.__game, c = g.cab || null; return { D: { dim: g.D.dim, cabLight: g.D.cabLight }, refl: c?.refl ? +c.refl.material.opacity.toFixed(3) : null, glow: c?.glow ? +c.glow.intensity.toFixed(3) : null, scrB: c?._scrB ?? null }; });
      step('nachtcabine', cab);
      await p.evaluate(() => { window.__game.driverAction('dimmer'); window.__game.driverAction('dimmer'); }); await p.waitForTimeout(1500); { const f = path.join(OUT, `light_${LABEL}_cabine_nacht_gedimd.png`); await shotChecked(p, f); }
      const cab2 = await p.evaluate(() => { const g = window.__game, c = g.cab; return { dim: g.D.dim, scrB: c?._scrB ?? null }; }); step('gedimd', cab2); if (!(cab2.scrB != null && cab.scrB != null && cab2.scrB < cab.scrB)) fail++;
    }
    step(tag + ' fouten', errs.slice(0, 5)); if (errs.length) fail++; await ctx.close();
  }
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `light_${LABEL}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

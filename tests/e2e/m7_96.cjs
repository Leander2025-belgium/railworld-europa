// 9.6 e2e/visueel bewijs: NMBS M7 vlaggenschip. Zelfde opstelling voor 9.5 en 9.6 (vergelijkingsbeelden):
// exterieur (3/4 voor, zijkant, close-up ruit van buiten), cabine, benedendek, bovendek, tussenverdieping, instapportaal.
// Controleert ook: binnen lopen (benedendek → trap → bovendek) met Player.update, geen JS-fouten, beelden niet zwart.
// Gebruik: NODE_PATH=... node tests/e2e/m7_96.cjs <uitmap> [webgl2|webgpu] [label]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shotChecked } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2', LABEL = process.argv[4] || '96'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'minimal' })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 14 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(4000);
  await p.addStyleTag({ content: '#ui { visibility: hidden !important; }' }); // zelfde beeld zonder HUD voor 9.5 en 9.6
  const res = { renderer: RND, label: LABEL, shots: {}, steps: [] }; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); }; let fail = 0;
  const shoot = async (name) => { const f = path.join(OUT, `m7_${LABEL}_${name}_${RND}.png`); const s = await shotChecked(p, f); res.shots[name] = { file: path.basename(f), black: s.black, mean: s.mean }; if (s.black) fail++; console.log('opname', name, s.black ? 'ZWART' : 'ok'); };
  step('model', await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); return { cars: v.cars.map(c => c.T.code), glb: v.cars.filter(c => c.T.glb).length, tris: v.cars[0].T.glb?.lods?.map(l => l.triangles) }; }));
  // vrije camera op vaste punten t.o.v. rijtuig ci (lokale coördinaten: x langs het rijtuig, y hoogte, z zijwaarts)
  const freeCam = async (ci, pos, look, wait = 5000) => { await p.evaluate(([ci, pos, look]) => { const g = window.__game, v = g.views.get(g.playerTrain.id), c = v.cars[ci], T = c.T, V = c.g.position.constructor;
      const X = (x) => (typeof x === 'string' ? T.L / 2 + +x : x) * (c.flip ? -1 : 1); const pw = c.g.localToWorld(new V(X(pos[0]), pos[1], pos[2])), lw = c.g.localToWorld(new V(X(look[0]), look[1], look[2]));
      g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); }, [ci, pos, look]);
    await p.waitForTimeout(wait); };
  await freeCam(0, ['9', 3.4, 7.5], ['-5', 1.9, 0], 8000); await shoot('ext_front3q');
  await freeCam(1, [0, 2.6, 14], [0, 2.3, 0]); await shoot('ext_side');
  await freeCam(1, [1.2, 3.2, 3.2], [1.0, 2.8, 0]); await shoot('ext_raam_bovendek');
  // cabine
  await p.evaluate(() => window.__game.setCam('cab')); await p.waitForTimeout(4000); await shoot('cabine');
  // binnen: lopen via de echte spelerbeweging (doorgang benedendek → trap → bovendek)
  await p.evaluate(() => { const g = window.__game; g.D.reverser = 0; g.D.brake = 0.7; g.driverAction('walk'); }); await p.waitForTimeout(2000);
  const inside = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); g.ensureInteriors(v); const ci = 1, c = v.cars[ci], I = c.I; if (!I) return null;
    g.player.enterCar(v, ci, I, 0, I.decks[0].y, 0, 0); g.setCam('fp'); g.cam.yaw = g.player.yaw; g.cam.pitch = -0.05; g.updateInsideVisibility(); return { ci, decks: I.decks.map(d => +d.y.toFixed(2)), seats: I.seats.length, type: I.type, x0: I.x0, x1: I.x1 }; });
  step('binnen', inside); if (!inside) fail++;
  if (inside) {
    await p.waitForTimeout(3000); await shoot('benedendek');
    // naar het portaal en de trap op (bovendek) met Player.update
    const climb = await p.evaluate(() => { const g = window.__game, P = g.player, I = P.space.I; let t = 0; const goal = (x, z, maxT) => { const t0 = t; while (t - t0 < maxT) { const dx = x - P.p.x, dz = z - P.p.z; if (Math.hypot(dx, dz) < 0.25) return true; P.yaw = Math.atan2(dz, dx); P.update(1 / 30, { fw: 1, st: 0 }, { portals: g.portals }); t += 1 / 30; } return false; };
      const r = [goal(2.5, -0.6, 20), goal(6.9, -0.6, 20), goal(6.9, 0.9, 10), goal(4.0, 0.9, 15), goal(2.4, 0.9, 10), goal(0, 0, 20)]; return { r, y: +P.p.y.toFixed(2), deck: I.decks.findIndex(d => Math.abs(d.y - P.p.y) < 0.2), t: +t.toFixed(1) }; });
    step('trap naar bovendek', climb); if (climb.deck !== 1) fail++;
    await p.evaluate(() => { const g = window.__game; g.player.yaw = 0; g.cam.yaw = 0; g.cam.pitch = -0.08; }); await p.waitForTimeout(2500); await shoot('bovendek');
    await p.evaluate(() => { const g = window.__game, P = g.player, v = P.space.view, I = P.space.I; P.enterCar(v, 1, I, -2.0, I.decks[1].y, -0.35, Math.PI / 2); g.cam.yaw = P.yaw; g.cam.pitch = -0.38; }); await p.waitForTimeout(2000); await shoot('bovendek_raam');
    await p.evaluate(() => { const g = window.__game, P = g.player, v = P.space.view, I = P.space.I; P.enterCar(v, 1, I, I.x1 - 1.2, I.decks[2].y, 0, Math.PI); g.cam.yaw = P.yaw; g.cam.pitch = -0.05; }); await p.waitForTimeout(2500); await shoot('tussenverdieping');
    await p.evaluate(() => { const g = window.__game, P = g.player, v = P.space.view, I = P.space.I; P.enterCar(v, 1, I, 8.2, I.decks[0].y, -0.5, Math.PI * 0.85); g.cam.yaw = P.yaw; g.cam.pitch = 0.05; }); await p.waitForTimeout(2500); await shoot('portaal');
  }
  { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer', be); if (be !== RND) fail++; }
  step('fouten', errs.slice(0, 5)); if (errs.length) fail++;
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `m7_${LABEL}_${RND}.json`), JSON.stringify(res, null, 1));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();

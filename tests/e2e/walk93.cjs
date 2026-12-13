// 9.3 e2e: lopen van het stationsplein van Oostende de echte stad in en terug, met Player.update (botsingen, vloer,
// overgang station ↔ stad zonder teleport). Faalt als de speler vastzit, niet in de stad komt, of niet terug in het station.
// Gebruik: NODE_PATH=... node tests/e2e/walk93.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shot: shot3d } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player?.space, null, { timeout: 600000, polling: 1000 });
  const res = { renderer: RND, steps: [] }; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); }; let fail = 0;
  step('start', await p.evaluate(() => { const g = window.__game, P = g.player; return { space: P.space.kind, st: P.space.sv?.st.id, city: !!g.world.city }; }));
  // doel: een punt op de echte stadsbodem aan de stadskant van het station (weg van het spoor), bereikbaar in rechte lijn
  const plan = await p.evaluate(() => { const g = window.__game, P = g.player, sv = P.space.sv, L = g.world.city; const w0 = sv.toWorld(P.p.x, P.p.y, P.p.z); const R = g.route, n = R.nearest(w0.x, w0.z, 6); const f = R.frame(n.s, {}); const side = Math.sign(n.lat) || 1;
    const nx = -f.tz * side, nz = f.tx * side; const out = []; for (const d of [70, 90, 110, 130]) for (const a of [0, 0.3, -0.3, 0.6, -0.6]) { const ux = nx * Math.cos(a) - nz * Math.sin(a), uz = nx * Math.sin(a) + nz * Math.cos(a); out.push({ x: w0.x + ux * d, z: w0.z + uz * d, d, a }); }
    return { from: { x: w0.x, z: w0.z }, cands: out }; });
  // lopen: richting doel, kleine zijstappen bij blokkade; stappen van 1/30 s via de echte spelerbeweging
  const walkTo = async (tx, tz, maxT, wantKind) => p.evaluate(([tx, tz, maxT, wantKind]) => { const g = window.__game, P = g.player; const ctx = { portals: g.portals, leave: g.leaveSpace }; let t = 0, stuck = 0, kinds = [P.space.kind], best = 1e9, side = 1;
    const W = () => P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : { x: P.p.x, y: P.p.y, z: P.p.z };
    while (t < maxT) { const w = W(); const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz); best = Math.min(best, d); if (d < 2.5 && (!wantKind || P.space.kind === wantKind)) break;
      let yawW = Math.atan2(dz, dx) + (stuck > 20 ? side * 0.9 : 0); if (stuck > 60) { side = -side; stuck = 0; }
      if (P.space.kind === 'station') { const sv = P.space.sv, c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), ux = Math.cos(yawW), uz = Math.sin(yawW); P.yaw = Math.atan2(ux * s + uz * c, ux * c - uz * s); } else P.yaw = yawW; g.cam.yaw = P.yaw;
      const before = W(); P.update(1 / 30, { fw: 1, st: 0 }, ctx); g.cityStationSwitch(P); t += 1 / 30; const after = W(); if (Math.hypot(after.x - before.x, after.z - before.z) < 0.005) stuck++; else if (stuck < 20) stuck = 0;
      if (P.space.kind !== kinds[kinds.length - 1]) kinds.push(P.space.kind); }
    const w = W(); return { t: +t.toFixed(1), kinds, space: P.space.kind, dist: +Math.hypot(tx - w.x, tz - w.z).toFixed(1), best: +best.toFixed(1), y: +P.p.y.toFixed(2), log: g.spaceLog.slice(-4) }; }, [tx, tz, maxT, wantKind]);
  // kies het eerste doel met stadsbodem
  const target = await p.evaluate(async (cands) => { const m = await import('./src/city/cityWalk.js'); const L = window.__game.world.city; for (const c of cands) { const f = m.cityFloor(L, c.x, c.z); if (f != null) return { ...c, y: f }; } return null; }, plan.cands);
  step('doel', target); if (!target) { fail++; }
  if (target) {
    const out = await walkTo(target.x, target.z, 150, 'city'); step('naar de stad', out); if (out.space !== 'city' || out.dist > 3) fail++;
    await p.evaluate(() => { const g = window.__game; g.setCam('fp'); }); await p.waitForTimeout(3000);
    await p.waitForFunction(() => { const i = window.__game.world.city.info(); return i.queue === 0; }, null, { timeout: 600000, polling: 2000 }).catch(() => {});
    await p.evaluate(() => { const g = window.__game, P = g.player; P.yaw += Math.PI; g.cam.yaw = P.yaw; }); await p.waitForTimeout(3000);
    await p.screenshot({ path: path.join(OUT, `walk93_stad_${RND}.png`), timeout: 300000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, `walk93_stad_${RND}_3d.png`));
    const back = await walkTo(plan.from.x, plan.from.z, 150, 'station'); step('terug naar het station', back); if (back.space !== 'station' || back.dist > 4) fail++;
  }
  step('fouten', errs.slice(0, 5)); if (errs.length) fail++;
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `walk93_${RND}.json`), JSON.stringify(res, null, 1));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();

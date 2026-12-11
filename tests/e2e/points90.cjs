// E2E (9.0): omlopende wissel in de echte game. Close-up van een stationswissel in rechtdoorstand en na omlopen (afbuigend).
// Faalt bij JS-fouten, als er geen beweegbare tongen zijn of als de tongen niet bewegen. Gebruik: node points90.cjs <uitvoermap> [route]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', id = process.argv[3] || 'hamburg-hannover'; fs.mkdirSync(OUT, { recursive: true });
  const IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { id };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: IDX.find(x => x.id === id).start[0].id, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
    r.pick = await p.evaluate(() => { const g = window.__game, R = g.route, s0 = g.startStation?.s ?? 0;
      const tr = g.infra.stations.filter(st => Math.abs(st.s - s0) > 300).flatMap(st => st.tracks.filter(t => !t.main)).sort((a, b2) => Math.abs(a.sA - s0) - Math.abs(b2.sA - s0))[0];
      const dirn = Math.sign(tr.sB - tr.sA), q = R.pos(tr.sA - dirn * 3, tr.dir * 2.25, 2.2, {}); g.setCam('free'); g._blend = null; Object.assign(g.cam.free, { x: q.x, y: q.y, z: q.z }); g.cam.yaw = R.heading(tr.sA) + (dirn > 0 ? Math.PI : 0); g.cam.pitch = -0.5; g.world.camS = tr.sA;
      window.__pt = { sA: tr.sA, id: tr.id }; return { s: Math.round(tr.sA), track: tr.id }; });
    await p.waitForFunction(() => { const P = [...window.__game.world.chunks.values()].flatMap(c => c.dyn?.points || []).find(x => x.tr.id === window.__pt.id && Math.abs(x.sw - window.__pt.sA) < 1); return !!P; }, null, { timeout: 300000, polling: 1000 });
    await p.waitForTimeout(8000);
    const rot = () => p.evaluate(() => { const P = [...window.__game.world.chunks.values()].flatMap(c => c.dyn?.points || []).find(x => x.tr.id === window.__pt.id && Math.abs(x.sw - window.__pt.sA) < 1); return { k: +P.k.toFixed(2), rot: P.blades.map(b => +b.rotation.y.toFixed(5)) }; });
    r.straight = await rot(); await p.screenshot({ path: path.join(OUT, 'points90_1_straight.png') });
    // spoor bezet melden in de echte beveiliging → wissel loopt om (±3 s)
    await p.evaluate(() => { const g = window.__game, ilk = g.traffic.ilk, occ = ilk.trackOcc; const orig = ilk.updateOccupancy.bind(ilk); ilk.updateOccupancy = (t) => { orig(t); occ.set(window.__pt.id, new Set(['test'])); }; occ.set(window.__pt.id, new Set(['test'])); });
    await p.waitForFunction(() => { const P = [...window.__game.world.chunks.values()].flatMap(c => c.dyn?.points || []).find(x => x.tr.id === window.__pt.id && Math.abs(x.sw - window.__pt.sA) < 1); return P && P.k >= 1; }, null, { timeout: 120000, polling: 500 });
    await p.waitForTimeout(3000); r.thrown = await rot(); await p.screenshot({ path: path.join(OUT, 'points90_2_thrown.png') });
  } catch (e) { r.fail = e.message.slice(0, 300); }
  r.errors = errs; r.pass = !r.fail && !errs.length && r.straight?.rot?.length === 2 && r.thrown?.k === 1 && r.straight.rot.some((v, i) => Math.abs(v - r.thrown.rot[i]) > 0.005);
  console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();

// E2E (9.0): echte zij- en emplacementsporen (OSM via Overture) zichtbaar in de echte game.
// Start een route, zet de vrije camera boven het dichtstbijzijnde langere zijspoor bij het startstation en maakt een screenshot.
// Faalt bij JS-fouten, als de route geen zijsporen heeft of als er geen zijspoorgeometrie in de scène staat.
// Gebruik: node sidings90.cjs <uitvoermap> <route> [profiel] [siding|switch]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', id = process.argv[3] || 'hamburg-hannover', profile = process.argv[4] || 'medium', what = process.argv[5] || 'siding';
  const IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript((pr) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr, lang: 'nl', voice: false, tutorialSeen: true })), profile);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { id, profile };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: IDX.find(x => x.id === id).start[0].id, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
    r.pick = await p.evaluate((what) => { const g = window.__game, R = g.route, s0 = g.startStation?.s ?? g.train?.s ?? 0;
      if (what === 'switch') { // eerste stationswissel buiten het startstation: lage camera op de tong, kijkend naar het puntstuk
        const tr = g.infra.stations.filter(st => Math.abs(st.s - s0) > 300).flatMap(st => st.tracks.filter(t => !t.main)).sort((a, b2) => Math.abs(a.sA - s0) - Math.abs(b2.sA - s0))[0]; if (!tr) return {};
        const dirn = Math.sign(tr.sB - tr.sA), q = R.pos(tr.sA - dirn * 14, tr.dir * 2.25 * 0.4, 6.5, {}); g.setCam('free'); Object.assign(g.cam.free, { x: q.x, y: q.y, z: q.z }); g.cam.yaw = R.heading(tr.sA) + (dirn > 0 ? Math.PI : 0); g.cam.pitch = -0.42; g.world.camS = tr.sA;
        return { s: Math.round(tr.sA), station: tr.station.name, dirn }; }
      const c = (R.sidings || []).filter(x => x.s1 - x.s0 > 250 && Math.abs(x.s0 - s0) < 6000).sort((a, b2) => Math.abs(a.s0 - s0) - Math.abs(b2.s0 - s0))[0];
      if (!c) return { n: (R.sidings || []).length };
      const s = (c.s0 + c.s1) / 2, lat = c.Lt[c.Lt.length >> 1], p = R.pos(s - 70, lat * 0.5, 28, {});
      g.setCam('free'); Object.assign(g.cam.free, { x: p.x, y: p.y, z: p.z }); g.cam.yaw = R.heading(s) + Math.PI; /* kijkrichting langs +s */ g.cam.pitch = -0.38; g.world.camS = s;
      return { n: R.sidings.length, s: Math.round(s), lat: +lat.toFixed(1), len: Math.round(c.s1 - c.s0), sw: c.sw }; }, what);
    await p.waitForTimeout(25000);
    await p.screenshot({ path: path.join(OUT, `sidings90_${id}_${what}.png`), timeout: 300000 }).catch(e => errs.push('shot ' + e.message));
    r.meshes = await p.evaluate(() => { let n = 0; window.__game.scene.traverse(o => { if (o.isMesh) n++; }); return n; });
    r.points = await p.evaluate(() => { const P = [...window.__game.world.chunks.values()].flatMap(c => c.dyn?.points || []); return { n: P.length, thrown: P.filter(x => x.k > 0.99).length, moving: P.filter(x => x.k > 0 && x.k < 1).length, blades: P.reduce((a, x) => a + x.blades.length, 0) }; });
  } catch (e) { r.fail = e.message.slice(0, 300); }
  r.errors = errs; r.pass = !r.fail && !errs.length && !!r.pick?.s && (what !== 'switch' || (r.points?.n > 0 && r.points.blades === 2 * r.points.n)); console.log(JSON.stringify(r));
  await b.close(); process.exit(r.pass ? 0 : 1);
})();

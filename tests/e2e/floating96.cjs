// 9.6 Landscape 4.0 QA: zwevende/verzonken bomen meten. Per geladen chunk: elke boominstantie (stam) → verticale straal
// naar het terreinoppervlak (ch.terrain van alle geladen chunks). Rapporteert het aantal bomen dat > 0,3 m zweeft of > 1,5 m
// verzonken is, op meerdere punten langs de route (vrije camera verplaatst, wereld laadt mee).
// Gebruik: NODE_PATH=... node tests/e2e/floating96.cjs <uitmap> [route] [vanaf-station] [label]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE } = require('./serve.cjs');
const ROUTE = process.argv[3] || 'oostende-brussel', FROM = process.argv[4] || 'oostende', LABEL = process.argv[5] || '96';
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: ROUTE, trainId: 'nmbs_am08', from: FROM, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  const res = { route: ROUTE, label: LABEL, points: [] };
  await p.evaluate(async () => { const T = await import('three'); window.__T = T; });
  const measure = (NAME) => p.evaluate((NAME) => { const g = window.__game, W = g.world, T = window.__T; const Ray = new T.Raycaster();
    const terr = [...W.chunks.values()].map(c => c.terrain).filter(Boolean); terr.forEach(t => t.updateMatrixWorld(true));
    const seen = new Set(); let n = 0, flo = 0, bur = 0, miss = 0, worst = 0; const ex = [];
    const M = new T.Matrix4(), P = new T.Vector3(), O = new T.Vector3(), dn = new T.Vector3(0, -1, 0);
    for (const ch of W.chunks.values()) { if (!ch.group) continue; ch.group.updateMatrixWorld(true); ch.group.traverse(o => { if (!o.isInstancedMesh || o.name !== NAME) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); P.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); const k = Math.round(P.x * 10) + ':' + Math.round(P.z * 10); if (seen.has(k)) continue; seen.add(k);
        Ray.set(O.set(P.x, P.y + 300, P.z), dn); const h = Ray.intersectObjects(terr, false)[0]; if (!h) { miss++; continue; } n++; const d = P.y - h.point.y;
        if (d > 0.3) { flo++; if (ex.length < 6) ex.push({ x: +P.x.toFixed(1), z: +P.z.toFixed(1), d: +d.toFixed(2), mesh: o.name }); } if (d < -1.5) bur++; worst = Math.max(worst, d); } }); }
    return { trees: n, zwevend: flo, verzonken: bur, buitenTerrein: miss, maxZweef: +worst.toFixed(2), voorbeelden: ex, chunks: terr.length }; }, NAME);
  // meetpunten: start en verder langs de route (trein verplaatst zoals in xo92, wereld laadt rond de camera)
  for (const ds of [0, 4000, 9000, 15000]) {
    if (ds) { await p.evaluate((ds) => { const g = window.__game, sim = g.playerTrain; sim.sFront = Math.min(g.route.L - 50, sim.sFront + ds); sim.phys.v = 0; g.clearTrip(); }, ds); }
    await p.waitForTimeout(8000); await p.waitForFunction(() => { const W = window.__game.world; return !W.queue.length && !W.pending.size; }, null, { timeout: 300000, polling: 1000 }).catch(() => {});
    await p.waitForTimeout(2000); for (const NAME of ['trees', 'streetlamps']) { const m = await measure(NAME); m.s = ds; m.soort = NAME; res.points.push(m); console.log(JSON.stringify(m)); }
  }
  const tot = res.points.filter(m => m.soort === 'trees').reduce((a, m) => ({ trees: a.trees + m.trees, zwevend: a.zwevend + m.zwevend, verzonken: a.verzonken + m.verzonken }), { trees: 0, zwevend: 0, verzonken: 0 });
  const lt = res.points.filter(m => m.soort === 'streetlamps'); res.lantaarns = { n: lt.reduce((a, m) => a + m.trees, 0), zwevend: lt.reduce((a, m) => a + m.zwevend, 0), max: Math.max(...lt.map(m => m.maxZweef)) }; console.log('LANTAARNS', JSON.stringify(res.lantaarns));
  res.totaal = { ...tot, pctZwevend: +(tot.zwevend / Math.max(1, tot.trees) * 100).toFixed(2) }; res.fouten = errs.slice(0, 5); console.log('TOTAAL', JSON.stringify(res.totaal));
  fs.writeFileSync(path.join(OUT, `floating_${LABEL}.json`), JSON.stringify(res, null, 1)); await b.close();
})();

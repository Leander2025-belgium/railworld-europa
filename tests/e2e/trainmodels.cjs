// Rendert elk GLB-treinmodel vanuit vaste standpunten (tools/trainmodels/preview.html) en controleert dat het laadt.
// Gebruik: node tests/e2e/trainmodels.cjs <uitmap> [model ...]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const fs = require('fs');
(async () => { const out = process.argv[2] || '.'; const man = JSON.parse(fs.readFileSync(__dirname + '/../../assets/trains/manifest.json', 'utf8'));
  const sel = process.argv.slice(3); const models = sel.length ? sel : man.models.map(m => m.file.replace('.glb', ''));
  const views = (process.env.VIEWS || 'front3q,side').split(','); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx); const res = []; let ok = true;
  for (const m of models) for (const v of views) { const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', x => { if (x.type() === 'error') errs.push(x.text()); });
    await p.goto(`${BASE}tools/trainmodels/preview.html?m=${m}&view=${v}&lod=${process.env.LOD || 0}`); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
    const tri = await p.evaluate(() => window.__tris); await p.screenshot({ path: `${out}/${m.replace('/', '_')}_${v}.png` }); res.push({ m, v, tri, errs }); if (errs.length || !tri) ok = false; await p.close(); }
  console.log(JSON.stringify({ ok, res })); await b.close(); process.exit(ok ? 0 : 1); })();

// 9.0 regressietest: de impostor-atlas van de bomen moet in WebGPU dezelfde dekking per boomsoort hebben als in WebGL2
// (fout was: WebGPU negeerde setViewport op een render target → elke soort over de hele atlas getekend).
// Gebruik: node impostor90.cjs <uitvoermap>
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ serviceWorkers: 'block' }); await serve(ctx, BASE); const res = {};
  for (const [k, q] of [['webgl2', '?gl'], ['webgpu', '']]) {
    const p = await ctx.newPage(); await p.goto(BASE + 'tests/e2e/pages/impostor-gpu.html' + q); await p.waitForFunction(() => window.__out?.done, null, { timeout: 180000 });
    const o = await p.evaluate(() => window.__out); if (o.url) fs.writeFileSync(path.join(OUT, `impostor_${k}.png`), Buffer.from(o.url.split(',')[1], 'base64')); delete o.url; res[k] = o; await p.close();
  }
  const a = res.webgl2.tiles || [], g = res.webgpu.tiles || [];
  const diff = a.map((x, i) => Math.abs(x - (g[i] ?? -1)));
  res.checks = { webgpuActive: res.webgpu.backend === 'webgpu', noError: !res.webgl2.err && !res.webgpu.err, sameTiles: a.length > 0 && a.length === g.length, coverage: diff.length > 0 && Math.max(...diff) < 0.12 }; // WebGPU dekt structureel ~3–8 % minder (alphaTest zonder alpha-to-coverage); de oude fout gaf ~35 %
  res.maxTileDiff = +Math.max(...diff).toFixed(3); res.pass = Object.values(res.checks).every(Boolean);
  console.log(JSON.stringify(res)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

// 9.5 geheugentest (uitbreiding van mem94): ook unieke texturen die nog in de scène gebruikt worden → 'orphan' = renderer − scène.
// 9.4 geheugentest: lange rit met autopilot en tijdversnelling ×16; volgt renderer.info.memory (geometrieën, texturen),
// het aantal scène-objecten en de JS-heap. Een lek toont zich als een blijvende stijging over de hele rit.
// Gebruik: NODE_PATH=... node tests/e2e/mem94.cjs [uitvoermap] [webgl2|webgpu] [minuten]
// Let op: SwiftShader (software) — dit meet het geheugenverloop, geen echte GPU-geheugengrootte.
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs');
const OUT = process.argv[2] || '.', RND = process.argv[3] || 'webgl2', MIN = +(process.argv[4] || 8); const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, trainId: 'nmbs_m7', time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, world: 'sim', difficulty: 'beginner' });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(3000);
  await p.evaluate(() => { const g = window.__game, t = g.playerTrain; t.autopilot = true; t.autoDoors = true; g.timeScale = 16; });
  const sample = () => p.evaluate(() => { try { globalThis.gc?.(); } catch { } const g = window.__game, m = g.r?.stats?.() || {}; let objs = 0; const used = new Set(); const names = {}; g.scene?.traverse((o) => { objs++; const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture && !used.has(v)) { used.add(v); const n = (v.name || v.image?.src || v.source?.data?.src || k).toString().split('/').pop().slice(0, 40); names[n] = (names[n] || 0) + 1; } } }); if (g.scene?.environment?.isTexture) used.add(g.scene.environment); if (g.scene?.background?.isTexture) used.add(g.scene.background);
    return { geo: m.geometries ?? null, tex: m.textures ?? null, calls: m.calls ?? null, objs, texUsed: used.size, top: Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 6), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, s: Math.round(g.playerTrain?.sFront || 0), state: g.playerTrain?.state }; });
  const rows = []; const t0 = Date.now();
  while (Date.now() - t0 < MIN * 60000) { const r = await sample(); r.t = Math.round((Date.now() - t0) / 1000); rows.push(r); console.log(JSON.stringify(r)); await p.waitForTimeout(20000); }
  const first = rows[1] || rows[0], last = rows[rows.length - 1]; const half = rows.slice(Math.floor(rows.length / 2));
  const maxOf = (k) => Math.max(...half.map(r => r[k] ?? 0)), minOf = (k) => Math.min(...half.map(r => r[k] ?? 0));
  const res = { renderer: RND, minutes: MIN, km: +((last.s - first.s) / 1000).toFixed(1), first, last, secondHalf: { geo: [minOf('geo'), maxOf('geo')], tex: [minOf('tex'), maxOf('tex')], heapMB: [minOf('heapMB'), maxOf('heapMB')], objs: [minOf('objs'), maxOf('objs')], texUsed: [minOf('texUsed'), maxOf('texUsed')] }, errors: errs.slice(0, 5), rows };
  fs.writeFileSync(path.join(OUT, `mem95_${RND}.json`), JSON.stringify(res, null, 1)); console.log('KLAAR', JSON.stringify({ ...res, rows: undefined })); await b.close();
})().catch(e => { console.error('FOUT', e.message); process.exit(1); });

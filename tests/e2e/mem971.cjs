// 9.7.1 test 11: lange samengestelde rit zonder geheugengroei. Köln Hbf → Frankfurt (deel 1) → doorgaande overgang → München (deel 2),
// autopiloot ×16. Gemeten: JS-heap (na gc), renderer.info.memory (geometrieën/texturen) en scène-objecten, vóór en na de overgang
// en over de tweede helft van deel 2. Een lek toont zich als (a) resten van deel 1 na de overgang of (b) een blijvende stijging.
// Gebruik: NODE_PATH=... node tests/e2e/mem971.cjs <uitmap> [webgl2|webgpu] [minuten deel 2]
// SwiftShader (software): meet het verloop, geen echte GPU-geheugengrootte.
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs');
const OUT = process.argv[2] || '.', RND = process.argv[3] || 'webgl2', MIN = +(process.argv[4] || 8); const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: r, lang: 'nl', voice: false, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, trainId: 'ice3', time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }));
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(3000);
  const sample = () => p.evaluate(() => { try { globalThis.gc?.(); } catch { } const g = window.__game, m = g.r?.stats?.() || {}; let objs = 0; g.scene?.traverse(() => { objs++; });
    return { route: g.route?.data?.id, leg: g.through?.legIdx ?? null, geo: m.geometries ?? null, tex: m.textures ?? null, objs, conv: g.r?.conv ? { pairs: g.r.conv.pairs.length, made: g.r.conv.count } : undefined,
      maps: (() => { const core = g.r?.renderer; if (!core || !g.r.conv) return undefined; const out = []; const seen = new Set();
        const walk = (o, pre, d) => { if (!o || typeof o !== 'object' || seen.has(o) || d > 3) return; seen.add(o); for (const k of Object.keys(o)) { let v; try { v = o[k]; } catch { continue; } if (v instanceof Map || v instanceof Set) out.push([pre + k, v.size]); else if (Array.isArray(v)) out.push([pre + k, v.length]); else if (v && typeof v === 'object' && !(v.isObject3D) && !(v instanceof HTMLElement)) walk(v, pre + k + '.', d + 1); } };
        walk(core, '', 0); return Object.fromEntries(out.filter(x => x[1] > 20).sort((a, b) => b[1] - a[1]).slice(0, 12)); })(), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, s: Math.round(g.playerTrain?.sFront || 0) }; });
  const auto = () => p.evaluate(() => { const g = window.__game, t = g.playerTrain; t.autopilot = true; t.autoDoors = true; g.timeScale = 16; });
  const rows = []; const t0 = Date.now(); const tick = async (tag) => { const r = await sample(); r.t = Math.round((Date.now() - t0) / 1000); r.tag = tag; rows.push(r); console.log(JSON.stringify(r)); return r; };
  await auto(); for (let i = 0; i < 6; i++) { await tick('leg1'); await p.waitForTimeout(20000); }
  const before = await tick('beforeHandover');
  await p.evaluate(() => window.__app.handover());
  await p.waitForFunction((r) => window.__game?.running && window.__game.route.data.id !== r, before.route, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(4000);
  const after = await tick('afterHandover'); await auto();
  const t1 = Date.now(); while (Date.now() - t1 < MIN * 60000) { await p.waitForTimeout(20000); await tick('leg2'); }
  const L2 = rows.filter(r => r.tag === 'leg2'), half = L2.slice(Math.floor(L2.length / 2)); const rng = (k) => [Math.min(...half.map(r => r[k] ?? 0)), Math.max(...half.map(r => r[k] ?? 0))];
  const res = { renderer: RND, minutes: MIN, km2: +((L2.at(-1).s - after.s) / 1000).toFixed(1), before, after, secondHalf: { geo: rng('geo'), tex: rng('tex'), heapMB: rng('heapMB'), objs: rng('objs') }, errors: errs.slice(0, 5) };
  // lek = blijvende groei. Streaming bouwt na de overgang eerst het zichtvenster op (stijging), daarna hoort het vlak te blijven:
  // gemiddelde van het laatste kwart vs. het derde kwart van deel 2 (strenger naarmate de rit langer duurt), plus het ruwe bereik ter info.
  const mean = (a, k) => a.reduce((t, r) => t + (r[k] ?? 0), 0) / Math.max(1, a.length); const q = Math.floor(L2.length / 4);
  const q3 = L2.slice(2 * q, 3 * q), q4 = L2.slice(3 * q); res.quarters = {}; for (const k of ['geo', 'tex', 'heapMB', 'objs']) res.quarters[k] = [+mean(q3, k).toFixed(1), +mean(q4, k).toFixed(1)];
  const grow = (k) => { const [a, z] = res.quarters[k]; return a ? (z - a) / a : 0; };
  // overgang: de wereld van deel 1 is opgeruimd (texturen/geometrie niet opgeteld) — deel 2 mag groter zijn (andere route), maar niet deel1+deel2
  res.checks = { handoverFreed: after.geo != null ? after.geo < before.geo * 1.8 + 200 && after.tex < before.tex * 1.8 + 40 : null, legChanged: after.route !== before.route && after.leg === 1,
    geoStable: grow('geo') < 0.15, texStable: grow('tex') < 0.15, heapStable: grow('heapMB') < 0.15, noErrors: !errs.length, moved: res.km2 > 2 };
  res.pass = Object.values(res.checks).every(v => v !== false); res.rows = rows;
  fs.writeFileSync(path.join(OUT, `mem971_${RND}.json`), JSON.stringify(res, null, 1)); console.log('KLAAR', JSON.stringify({ ...res, rows: undefined })); await b.close(); process.exit(res.pass ? 0 : 1);
})().catch(e => { console.error('FOUT', e.message); process.exit(1); });

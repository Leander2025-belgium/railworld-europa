// 10.2 Instant Loading: waar gaat de menutijd naartoe? Koud laden, 2× herladen zonder rit, en herladen na een rit.
// Per laadbeurt: opstartstappen (RWBoot.steps), aantal resources, hoeveel via de service worker, totale/langste duur,
// bytes over het netwerk, en de 8 traagste resources. Gebruik:
//   RENDERER=webgl2|webgpu node tests/e2e/menuprobe102.cjs <game-map> <uitvoer.json> [poort] [extra-query]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'menuprobe.json'), RND = process.env.RENDERER || 'webgl2';
const PORT = +(process.argv[4] || 8480), Q = process.argv[5] || '';
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp102-'));
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  if (RND === 'webgpu') args.push('--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan');
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1100, height: 640 }, args });
  await ctx.addInitScript((x) => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify(x)); }, { profile: 'high', renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
  await ctx.addInitScript(() => { const t0 = performance.now(); let n = 0, bytes = 0; try { n = localStorage.length; for (let i = 0; i < n; i++) { const k = localStorage.key(i); bytes += k.length + (localStorage.getItem(k) || '').length; } } catch (e) { /* */ } window.__lsProbe = { ms: Math.round(performance.now() - t0), at: Math.round(t0), n, kB: Math.round(bytes * 2 / 1024) }; });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); const dialogs = []; if (process.env.DIALOG) p.on('dialog', async (d) => { dialogs.push(d.type() + ':' + Math.round(performance.now())); console.log('dialoog', d.type()); await d.accept(); });
  const url = BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '') + (Q ? (RND === 'webgpu' ? '&' : '?') + Q : '');
  const measure = async (label, nav) => {
    const t0 = Date.now(); await nav(); await p.waitForFunction(() => window.RWBoot?.ready && window.__app?.data, null, { timeout: 120000, polling: 20 }); const wall = Date.now() - t0;
    const r = await p.evaluate(() => { const E = performance.getEntriesByType('resource'), N = performance.getEntriesByType('navigation')[0];
      const sw = E.filter(e => e.workerStart > 0).length, net = E.reduce((a, e) => a + (e.transferSize || 0), 0);
      const slow = [...E].sort((a, b) => b.duration - a.duration).slice(0, 8).map(e => ({ n: e.name.replace(location.origin, ''), ms: Math.round(e.duration), start: Math.round(e.startTime), tx: e.transferSize, sw: e.workerStart > 0 ? Math.round(e.responseStart - e.workerStart) : null }));
      const lastEnd = Math.round(Math.max(0, ...E.map(e => e.responseEnd)));
      return { ls: window.__lsProbe, steps: (window.RWBoot.steps || []).map(s => [s.stage, Math.round(s.t)]), n: E.length, viaSW: sw, netKB: Math.round(net / 1024), lastResourceEnd: lastEnd,
        nav: N ? { ttfb: Math.round(N.responseStart), respEnd: Math.round(N.responseEnd), domInteractive: Math.round(N.domInteractive), dcl: Math.round(N.domContentLoadedEventEnd), sw: N.workerStart > 0, workerStart: Math.round(N.workerStart), fetchStart: Math.round(N.fetchStart) } : null, first: [...E].sort((a, b) => a.startTime - b.startTime).slice(0, 4).map(e => [e.name.replace(location.origin, ''), Math.round(e.startTime), Math.round(e.responseEnd)]), controller: !!navigator.serviceWorker?.controller, slow }; });
    console.log(label, wall + ' ms', JSON.stringify({ ls: r.ls, first: r.first, n: r.n, viaSW: r.viaSW, netKB: r.netKB, lastResourceEnd: r.lastResourceEnd, nav: r.nav, steps: r.steps }));
    return { label, wall, ...r };
  };
  const res = { renderer: RND, query: Q, runs: [] };
  res.runs.push(await measure('koud', () => p.goto(url)));
  await p.waitForTimeout(3000); // service worker activeren
  res.runs.push(await measure('herladen-1', () => p.reload()));
  res.runs.push(await measure('herladen-2', () => p.reload()));
  // een rit starten (zoals bench102) en daarna herladen
  await p.evaluate(() => { window.__app.start({ route: 'oostende-brussel', mode: 'driver', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 10 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false }); });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 180000, polling: 200 }); await p.waitForTimeout(5000);
  if (process.env.IDLE) { await p.evaluate(() => { window.__game.running = false; }); await p.waitForTimeout(+process.env.IDLE); console.log('rit gestopt, gewacht', process.env.IDLE, 'ms'); }
  if (process.env.PREDISPOSE) { const t0 = Date.now(); const info = await p.evaluate(async (mode) => { const a = window.__app, g = a.game; const t = performance.now(); g.running = false; try { g.dispose(); } catch (e) { /* */ } const t1 = performance.now(); try { if (mode === 'full') { const r = g.r.renderer; const d = r.dispose?.(); if (d?.then) await d; r.forceContextLoss?.(); } } catch (e) { /* */ } return { disposeMs: Math.round(t1 - t), rendererMs: Math.round(performance.now() - t1) }; }, process.env.PREDISPOSE); console.log('vooraf opruimen', Date.now() - t0 + ' ms', JSON.stringify(info)); res.predispose = info; }
  if (process.env.SPLIT) { const t0 = Date.now(); await p.goto('about:blank'); const tb = Date.now() - t0; console.log('naar about:blank', tb + ' ms'); res.blankMs = tb;
    res.runs.push(await measure('laden-na-rit-via-blank', () => p.goto(url))); }
  else res.runs.push(await measure('herladen-na-rit', () => p.reload()));

  res.errors = errs; res.dialogs = dialogs; fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  await ctx.close(); srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

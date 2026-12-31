// 10.2 Memory Engine 4.0: geheugeninventaris per subsysteem + duplicaten (src/core/memScan.js) na een rit.
// Gebruik: node tests/e2e/memscan102.cjs <root> <poort> <uit.json> <webgl2|webgpu> <route> <trein> <van> <profiel> <rijseconden>
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs');
const [ROOT, PORT, OUT, RND, ROUTE, TRAIN, FROM, PROF, DRIVE] = process.argv.slice(2);
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', PORT], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan'] : [])] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: PROF, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
  const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/index.html` + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: ROUTE, trainId: TRAIN, from: FROM, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, difficulty: 'beginner', seed: 7 });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
  await p.evaluate(() => { const g = window.__game; g.timeScale = 4; if (g.playerTrain) g.playerTrain.autopilot = true; });
  await p.waitForTimeout(+DRIVE * 1000);
  const r = await p.evaluate(async () => { const { memScan } = await import('/src/core/memScan.js'); window.gc?.(); const g = window.__game;
    const names = {}; for (const c of g.r.scene.children) { const k = (c.name || c.type).replace(/[\d_-]+$/, ''); names[k] = (names[k] || 0) + 1; }
    const SC = await import('/src/rendering/scanned.js'); const used = new Set(); g.r.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.scanned) used.add(m.userData.scanned); });
    const sets = [...SC.scanState.sets.entries()].map(([n, s]) => ({ n, used: used.has(n), cpuOnly: !!s.cpuOnly, kb: ['diff', 'nor', 'arm'].reduce((a, k) => a + ((s[k]?.mipmaps || []).reduce((x, m) => x + (m?.data?.byteLength || 0), 0)), 0) >> 10, comp: !!s.diff?.isCompressedTexture }));
    const ct = []; const seenT = new Set(); g.r.scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t?.isCompressedTexture && !seenT.has(t)) { seenT.add(t); const b = (t.mipmaps || []).reduce((a, x) => a + (x?.data?.byteLength || 0), 0); const pr = g.r.renderer.properties?.get?.(t); ct.push({ name: t.name, key: k, kb: Math.round(b / 1024), gpuOnly: !!t.userData.gpuOnly, onUpd: !!t.onUpdate, up: !!(pr && (pr.__webglTexture || pr.initialized)), obj: o.name, mat: m.name, w: t.image?.width }); } } });
    const LT = (window.__loadTimeline || []).filter(x => /scanLazy|firstExposure|running|worldAround/.test(x.k)); const sleeping = [...g.stationViews.values()].map(sv => [sv.st.id, !!sv._dispSleep, Math.round(Math.abs(sv.st.s - g.world.camS))]);
    return { lazy: SC.scanLazyInfo?.(), LT, sleeping, sets, ktx: ct.sort((a, b) => b.kb - a.kb).slice(0, 30), scan: memScan(g.r.scene, { top: 25 }), heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), info: g.r.renderer.info?.memory, topNames: Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 40) }; });
  fs.writeFileSync(OUT, JSON.stringify(r, null, 1)); console.log(JSON.stringify({lazy:r.lazy, LT:r.LT, sleeping:r.sleeping, used: r.sets.filter(x=>!x.cpuOnly).map(x=>x.n+(x.used?'+':'-')+(x.kb?x.kb+'k':'')).join(' ')}));console.log(JSON.stringify({ heap: r.heapMB, geoMB: r.scan.geoMB, texMB: r.scan.texMB, dup: r.scan.duplicates }));
  await b.close(); srv.kill();
})().catch(e => { console.error(e); process.exit(1); });

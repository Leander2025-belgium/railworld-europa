// 10.2 diagnose (WebGPU): welke render-objecten bouwen bij een camerawissel nieuwe node-toestanden (shaders), en waarom niet
// gedekt door het voorverwarmen? Vergelijkt materiaal- en dynamische cachesleutels (lichten/omgeving) van de vervangers met die
// van de echte objecten. Zo is gevonden dat WebGPU de lichtsleutel op licht-ids baseert (stableLights.js).
// Gebruik: RENDERER=webgpu node tests/e2e/keyprobe102.cjs <game-map> <uit.json> [profiel] [poort]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'camprobe.json'), PROF = process.argv[4] || 'low';
const RND = process.env.RENDERER || 'webgl2', PORT = +(process.argv[5] || 8490);
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp102-'));
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  if (RND === 'webgpu') args.push('--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan');
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 960, height: 540 }, args });
  if (process.env.LIGHTDBG) await ctx.addInitScript(() => { window.__LIGHTDBG = 1; });
  if (process.env.DEEP) await ctx.addInitScript(() => { window.__DEEP = 1; });
  if (process.env.PROGDIFF) await ctx.addInitScript(() => { window.__PROGDIFF = 1; });
  await ctx.addInitScript((x) => { localStorage.setItem('tsd2.settings', JSON.stringify(x)); }, { profile: PROF, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
  const p = ctx.pages()[0] || await ctx.newPage();
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.RWBoot?.ready && window.__app?.data, null, { timeout: 120000 });
  await p.evaluate(() => { window.__app.start({ route: 'oostende-brussel', mode: 'driver', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 14 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false }); });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 240000, polling: 250 }); await p.waitForTimeout(6000);

  const res = await p.evaluate(async () => {
    const g = window.__game, R = g.r, r3 = R.renderer, N = r3._nodes; const keys = []; let mode = 'pw';
    const f0 = N.getForRender.bind(N);
    const path = (o) => { const s = []; for (let x = o; x && s.length < 4; x = x.parent) s.push((x.name || x.type).slice(0, 24)); return s.join('<'); };
    N.getForRender = (ro) => { const hit = N.nodeBuilderCache?.has?.(ro.initialCacheKey); const t0 = performance.now(); const res = f0(ro); const d = performance.now() - t0;
      keys.push({ mode, ms: Math.round(d), hit, key: String(ro.getMaterialCacheKey()), dyn: ro.getDynamicCacheKey(), path: path(ro.object), mt: ro.material?.type, inst: !!ro.object.isInstancedMesh, ic: !!ro.object.instanceColor, cnt: ro.object.count, own: ro.scene === g.scene, lk: ro.lightsNode?.getCacheKey?.(true), lid: ro.lightsNode?.id, ln: (ro.lightsNode?.getLights?.() || ro.lightsNode?._lights || []).map(l => l.type[0] + (l.castShadow ? 'S' : '') + (l.userData?.rwPlaceholder ? 'p' : '') + (l.intensity ? '' : '0')).join(''), shadow: !!ro.material?.isShadowPassMaterial }); return res; };
    await R.prewarmAll(30000); mode = 'switch';
    for (const c of ['side', 'drone', 'chase', 'trackside', 'platform', 'cinematic']) { g.setCam(c); await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); await new Promise(f => setTimeout(f, 400)); }
    const pw = keys.filter(k => k.mode === 'pw'); const sw = keys.filter(k => k.mode === 'switch' && k.hit === false);
    const pwSet = new Set(pw.map(k => k.key));
    const lks = (a) => [...new Set(a.map(k => k.lid + ':' + k.lk + ':' + k.ln))]; const out = { pwLights: lks(pw), swLights: lks(sw), pwCalls: pw.length, pwUnique: pwSet.size, swNew: sw.length, samples: [] };
    // per nieuw (niet gecachet) object: dichtstbijzijnde vervangersleutel met hetzelfde materiaaltype
    const diff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return [a.slice(Math.max(0, i - 20), a.length - j + 20), b.slice(Math.max(0, i - 20), b.length - j + 20)]; };
    for (const k of sw.slice(0, 40)) { const cand = pw.filter(x => x.mt === k.mt); let best = null, bl = -1; for (const c of cand) { let i = 0; while (i < c.key.length && c.key[i] === k.key[i]) i++; if (i > bl) { bl = i; best = c; } }
      out.samples.push({ path: k.path, mt: k.mt, ms: k.ms, inst: k.inst, ic: k.ic, cnt: k.cnt, shadow: k.shadow, own: k.own, inPw: pwSet.has(k.key), sameDyn: best ? best.dyn === k.dyn : null, d: best ? diff(k.key, best.key) : 'geen vervanger van dit type' }); }
    return out; });
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res).slice(0, 200));
  await ctx.close(); srv.kill(); })();

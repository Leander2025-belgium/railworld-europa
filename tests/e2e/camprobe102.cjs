// 10.2: waar gaat de tijd van een camerawissel naartoe? Meet per wissel de duur van elke Game-methode en van renderer.render
// in het eerste beeld na de wissel (bovenste niveau: alle methoden van de Game- en Renderer-instantie worden tijdelijk omwikkeld).
// Gebruik: RENDERER=webgl2|webgpu node tests/e2e/camprobe102.cjs <game-map> <uitvoer.json> [profiel] [poort]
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
  const res = await p.evaluate(async (SEQ) => {
    const g = window.__game, R = g.r; const T = new Map(); let on = false;
    const wrap = (obj, label) => { const seen = new Set(); let pr = Object.getPrototypeOf(obj); const names = new Set(Object.keys(obj).filter(k => typeof obj[k] === 'function'));
      while (pr && pr !== Object.prototype) { for (const k of Object.getOwnPropertyNames(pr)) if (k !== 'constructor' && typeof Object.getOwnPropertyDescriptor(pr, k)?.value === 'function') names.add(k); pr = Object.getPrototypeOf(pr); }
      for (const k of names) { if (seen.has(k)) continue; seen.add(k); const f = obj[k]; if (typeof f !== 'function') continue;
        obj[k] = function (...a) { if (!on) return f.apply(this, a); const t0 = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t0; const key = label + '.' + k; T.set(key, (T.get(key) || 0) + d); } }; } };
    const progs = () => new Map((R.renderer.info.programs || []).map(x => [x.cacheKey, x.name]));
    if (window.__LIGHTDBG) { const S = R._stableL; const info = () => { const c = {}; g.scene.traverseVisible((o) => { if (o.isLight) c[o.type] = (c[o.type] || 0) + 1; }); return { vis: c, hw: S && { ...S.hw }, ph: S?.placeholders, n: S?.lights.length, list: S?.lights.map(l => l.type + ':' + (l.parent ? l.parent.name || l.parent.type : 'los')) }; };
      const a = info(); g.setCam('chase'); await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); const b = info(); return [{ cam: 'lights', ms: 0, objs: 0, top: [JSON.stringify(a), JSON.stringify(b)] }]; }
    if (window.__PROGDIFF) { const before = progs(); g.setCam('chase'); await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); await new Promise(f => setTimeout(f, 3000)); const after = progs(); const nw = [...after].filter(([k]) => !before.has(k)).map(([k, n]) => { const parts = k.split(','); let best = null, bd = 1e9; for (const [k0] of before) { const q = k0.split(','); if (q.length !== parts.length) continue; let d = 0; const diff = []; for (let i = 0; i < q.length; i++) if (q[i] !== parts[i]) { d++; diff.push(i + ':' + q[i] + '->' + parts[i]); } if (d < bd) { bd = d; best = diff; } } return n + ' | len ' + parts.length + ' | ' + (best ? best.join(' ') : 'geen gelijke lengte'); }); return [{ cam: 'progdiff', ms: 0, objs: nw.length, top: nw }]; }
    wrap(g, 'game'); wrap(R, 'r'); if (g.world) wrap(g.world, 'world'); if (window.__DEEP) { const r3 = R.renderer; wrap(r3, 'three'); if (r3.backend) wrap(r3.backend, 'be'); for (const k of ['_nodes', '_bindings', '_pipelines', '_textures', '_geometries', '_objects', '_attributes', '_renderLists', '_renderContexts', '_animation', '_background']) if (r3[k] && typeof r3[k] === 'object') wrap(r3[k], k.slice(1)); if (r3.backend?.textureUtils) wrap(r3.backend.textureUtils, 'texU'); if (r3.backend?.pipelineUtils) wrap(r3.backend.pipelineUtils, 'pipeU'); } if (window.__DEEP) { const N = R.renderer._nodes, f0 = N.getForRender.bind(N), cA = R.renderer.backend.createAttribute?.bind(R.renderer.backend); window.__slow = []; const path = (o) => { const s = []; for (let x = o; x && s.length < 4; x = x.parent) s.push(x.name || x.type); return s.join('<'); };
      N.getForRender = (ro) => { const t0 = performance.now(); const res = f0(ro); const d = performance.now() - t0; if (on && d > 3) window.__slow.push([Math.round(d), path(ro.object), ro.material?.type, ro.camera?.isOrthographicCamera ? 'ortho/schaduw' : ro.camera?.type, ro.material?.name || '']); return res; }; }
    const frame = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
    const out = []; const cams = SEQ || ['chase', 'side', 'drone', 'trackside', 'platform', 'cinematic', 'cab', 'chase', 'drone', 'cab'];
    for (const c of cams) { await frame(); T.clear(); const o0 = (() => { let n = 0; g.scene.traverse(() => n++); return n; })(); on = true; const t0 = performance.now(); g.setCam(c); await frame(); on = false; const ms = Math.round(performance.now() - t0);
      const o1 = (() => { let n = 0; g.scene.traverse(() => n++); return n; })();
      if (window.__DEEP && window.__slow?.length) { const sl = window.__slow.splice(0); out.push({ cam: c + ':slow', ms: sl.length, objs: 0, top: sl.sort((a, b) => b[0] - a[0]).slice(0, 15) }); }
      out.push({ cam: c, ms, objs: o1 - o0, top: [...T].sort((a, b) => b[1] - a[1]).slice(0, window.__DEEP ? 24 : 10).map(([k, v]) => [k, Math.round(v)]) }); }
    return out; }, process.env.CAMSEQ ? process.env.CAMSEQ.split(",") : null);
  for (const r of res) console.log(r.cam, r.ms + ' ms', 'objs+' + r.objs, JSON.stringify(r.top));
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await ctx.close(); srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

// 10.2 Freeze Prevention: stresstest van alle bekende vastloopmomenten in één lopende rit, identiek voor elke versie.
// Fasen: camerawissels (normaal + snel na elkaar + salvo's), RailPhone openen/sluiten, cabine verlaten/betreden (door de
// trein lopen), grafisch profiel wijzigen, tabblad verbergen/tonen, schermrotatie (viewport staand/liggend), internetverbinding
// weg/terug, WebGL-contextverlies + herstel (WEBGL_lose_context) of WebGPU-apparaatverlies (device.destroy()).
// Per fase: aantal acties, beeldintervallen (p50/p95/max), 'haperingen' (> max(1000 ms, 4× mediaan)), of de spellus daarna
// nog beelden maakt, en paginafouten. Aan het eind: geheugen- en GPU-objectgroei (lekken) en een eindcontrole.
// SwiftShader: absolute tijden zeggen niets over echte hardware; wel: hangt/crasht het, groeit het geheugen, hoeveel trager
// dan een normaal beeld is een wissel. Gebruik:
//   RENDERER=webgl2|webgpu CAMS=500 node tests/e2e/freeze102.cjs <game-map> <uitvoer.json> [profiel] [poort]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'freeze102.json'), PROF = process.argv[4] || 'low';
const RND = process.env.RENDERER || 'webgl2', PORT = +(process.argv[5] || 8470 + (RND === 'webgpu' ? 1 : 0)), NCAM = +(process.env.CAMS || 500);
const PHASES = (process.env.PHASES || 'cams,phone,walk,profile,hidden,rotate,offline,ctxloss').split(',');
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f102-'));
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 960, height: 540 }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
  await ctx.addInitScript((x) => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify(x)); }, { profile: PROF, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200))); p.on('crash', () => errs.push('PAGINA GECRASHT'));
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; const res = { version: ver, renderer: RND, profile: PROF, phases: {} };
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 120000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 500 });
  // beeldmeter: elk gerenderd beeld (g.frame) krijgt een tijdstempel; ook na een wissel van game-object (window.__game)
  await p.evaluate(() => { const F = window.__F = { ts: [], mark: [] }; const hook = () => { const g = window.__game; if (!g || g.__fh) return; g.__fh = 1; const o = g.frame; g.frame = function (...a) { const r = o.apply(this, a); F.ts.push(performance.now()); if (F.ts.length > 20000) F.ts.splice(0, 10000); return r; }; }; hook(); setInterval(hook, 200); });
  await p.waitForTimeout(6000);
  const mem = () => p.evaluate(() => { const g = window.__game, r = g?.r?.renderer, m = r?.info?.memory || {}; return { heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, geometries: m.geometries, textures: m.textures, programs: r?.info?.programs?.length ?? null, sceneObjs: (() => { let n = 0; g?.scene?.traverse(() => n++); return n; })() }; });
  const frameStats = (t0, t1) => p.evaluate(([a, b]) => { const ts = window.__F.ts.filter(x => x >= a && x <= b); const iv = []; for (let i = 1; i < ts.length; i++) iv.push(ts[i] - ts[i - 1]); const s = [...iv].sort((x, y) => x - y); const q = (f) => s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(f * s.length))]) : null; const med = q(0.5) || 0; const th = Math.max(1000, 4 * med); return { frames: ts.length, p50: med, p95: q(0.95), max: s.length ? Math.round(s[s.length - 1]) : null, hitches: iv.filter(x => x > th).length, hitchThresholdMs: Math.round(th) }; }, [t0, t1]);
  const now = () => p.evaluate(() => performance.now());
  const alive = async () => { const n0 = await p.evaluate(() => window.__F.ts.length); await p.waitForTimeout(4000); const n1 = await p.evaluate(() => window.__F.ts.length); const run = await p.evaluate(() => !!(window.__game && window.__game.running)); return { framesIn4s: n1 - n0, running: run }; };
  const phase = async (name, fn) => { if (!PHASES.includes(name)) return; const e0 = errs.length, m0 = await mem(), t0 = await now(); let info = {}; try { info = (await fn()) || {}; } catch (e) { info.error = String(e.message || e).slice(0, 300); }
    const t1 = await now(); const st = await frameStats(t0, t1); const al = await alive(); const m1 = await mem();
    res.phases[name] = { ...info, ms: Math.round(t1 - t0), ...st, after: al, mem0: m0, mem1: m1, errors: errs.slice(e0, e0 + 5) }; console.log(name, JSON.stringify(res.phases[name])); fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); };
  res.memStart = await mem();
  await phase('cams', async () => p.evaluate(async (N) => {
    const L = ['cab', 'chase', 'side', 'drone', 'trackside', 'platform', 'cinematic', 'free', 'photo']; const F = window.__F; const per = []; let i = 0;
    const nextFrame = (n0) => new Promise((f) => { const t = performance.now(); const k = () => (F.ts.length > n0 || performance.now() - t > 20000) ? f(performance.now() - t) : setTimeout(k, 5); k(); });
    const n1 = Math.round(N * 0.6), n2 = Math.round(N * 0.2), n3 = N - n1 - n2;
    for (; i < n1; i++) { const g = window.__game, n0 = F.ts.length, t = performance.now(); g.setCam(L[i % L.length]); g.updateInsideVisibility?.(); await nextFrame(n0); per.push(performance.now() - t); }
    for (let k = 0; k < n2; k++, i++) { const g = window.__game; g.setCam(L[(i * 5) % L.length]); g.updateInsideVisibility?.(); await new Promise(f => setTimeout(f, 16)); } // snel na elkaar (elke 16 ms, sneller dan beelden)
    for (let k = 0; k < n3; k += 5) { const g = window.__game; for (let j = 0; j < 5; j++, i++) { g.setCam(L[(i * 7) % L.length]); g.updateInsideVisibility?.(); } const n0 = F.ts.length; await nextFrame(n0); } // salvo's van 5 in één tik
    window.__game.setCam('cab'); window.__game.updateInsideVisibility?.(); const s = [...per].sort((a, b) => a - b);
    return { switches: i, switchToFrameP50: Math.round(s[Math.floor(s.length / 2)]), switchToFrameP95: Math.round(s[Math.floor(s.length * 0.95)]), switchToFrameMax: Math.round(s[s.length - 1]), firstSwitches: per.slice(0, 9).map(Math.round) };
  }, NCAM));
  await phase('phone', async () => p.evaluate(async () => { const ui = window.__app.ui; let n = 0; for (let k = 0; k < 20; k++) { ui.phone(); await new Promise(f => setTimeout(f, 300)); const el = document.getElementById('phone'); if (el) el.hidden = true; await new Promise(f => setTimeout(f, 200)); n++; } return { opens: n }; }));
  await phase('walk', async () => p.evaluate(async () => { const g = window.__game; let n = 0; for (let k = 0; k < 10; k++) { g.driverAction?.('walk'); await new Promise(f => setTimeout(f, 1500)); n++; } if (g.walking) g.driverAction?.('walk'); await new Promise(f => setTimeout(f, 1500)); return { toggles: n, walkingAtEnd: !!g.walking, cam: g.camMode }; }));
  await phase('profile', async () => p.evaluate(async () => { const S = await import('./src/core/settings.js'); const g = window.__game; const orig = S.settings.profile; const L = ['verylow', 'medium', 'high', 'low', 'mobile', orig]; let n = 0;
    for (let k = 0; k < 12; k++) { S.settings.profile = L[k % L.length]; g.r.applyProfile(); n++; await new Promise(f => setTimeout(f, 1200)); } S.settings.profile = orig; g.r.applyProfile(); return { changes: n }; }));
  await phase('hidden', async () => p.evaluate(async () => { let n = 0; const d = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden'), v = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    for (let k = 0; k < 10; k++) { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(f => setTimeout(f, 1500));
      delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); await new Promise(f => setTimeout(f, 1500)); n++; } void d; void v; return { cycles: n }; }));
  await phase('rotate', async () => { let n = 0; for (let k = 0; k < 10; k++) { await p.setViewportSize(k % 2 ? { width: 960, height: 540 } : { width: 540, height: 960 }); await p.waitForTimeout(1500); n++; } await p.setViewportSize({ width: 960, height: 540 }); return { rotations: n }; });
  await phase('offline', async () => { await ctx.setOffline(true); await p.waitForTimeout(20000); await ctx.setOffline(false); await p.waitForTimeout(3000); return { offlineS: 20 }; });
  const SHOT = process.env.SHOT ? path.resolve(process.env.SHOT) : null; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const shot = async (n) => { if (!SHOT) return null; const f = path.join(SHOT, RND + '_' + n + '.png'); await p.screenshot({ path: f }); const st = await p.evaluate(() => { const c = document.createElement('canvas'), gl = document.getElementById('gl'); return gl ? { w: gl.width, h: gl.height } : null; }); return f; };
  if (PHASES.includes('ctxloss')) await shot('voor_contextverlies');
  await phase('ctxloss', async () => p.evaluate(async () => {
    const g = window.__game, R = g.r, r = R.renderer; const out = { backend: r.isWebGPURenderer ? 'webgpu' : 'webgl2' };
    if (!r.isWebGPURenderer) { const gl = r.getContext(), ext = gl.getExtension('WEBGL_lose_context'); if (!ext) return { ...out, skipped: 'geen WEBGL_lose_context' }; ext.loseContext(); await new Promise(f => setTimeout(f, 3000)); out.lostSeen = gl.isContextLost(); ext.restoreContext(); await new Promise(f => setTimeout(f, 8000)); out.lostAfter = gl.isContextLost(); }
    else { const dev = r.backend?.device; if (!dev) return { ...out, skipped: 'geen device' }; dev.destroy(); await new Promise(f => setTimeout(f, 12000)); }
    // 10.2 herbouwt de rit (nieuwe Game): wachten tot die loopt (max. 120 s); 10.1 herstelt ter plaatse (zelfde Game)
    if (window.__rwRecover) { const t0 = performance.now(); while (performance.now() - t0 < 120000 && !(window.__game !== g && window.__game?.running && window.__rwRecover?.done)) await new Promise(f => setTimeout(f, 250)); out.rebuildMs = Math.round(performance.now() - t0); }
    const g2 = window.__game; out.sameGame = g2 === g; out.running = !!g2?.running; out.backendNow = g2?.r?.renderer?.isWebGPURenderer ? 'webgpu' : 'webgl2'; out.recovered = window.__rwRecover || null; return out; }));
  if (PHASES.includes('ctxloss')) { await p.waitForTimeout(3000); await shot('na_contextverlies'); }
  res.memEnd = await mem(); res.final = await alive(); res.pageErrors = errs.slice(0, 20); res.pageErrorCount = errs.length;
  console.log('eind', JSON.stringify({ memStart: res.memStart, memEnd: res.memEnd, final: res.final, errors: errs.length }));
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); srv.kill(); process.exit(0);
})();

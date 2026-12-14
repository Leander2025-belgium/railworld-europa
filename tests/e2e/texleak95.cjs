// 9.5 §24 textuurlek-onderzoek: volgt elke textuur die de WebGL-renderer registreert (dispose-luisteraar) en die nooit wordt vrijgegeven,
// en vergelijkt met de texturen die de scène nog gebruikt. Verweesde texturen worden geclassificeerd (type, afmetingen, bron, naam).
// Gebruik: NODE_PATH=... node tests/e2e/texleak95.cjs [uitvoermap] [minuten]   (SwiftShader: geheugenverloop, geen GPU-geheugengrootte)
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const { serve, BASE } = require('./serve.cjs');
const OUT = process.argv[2] || '.', MIN = +(process.argv[3] || 8);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, trainId: 'nmbs_m7', time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, world: 'sim', difficulty: 'beginner' });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
  // haak: EventDispatcher.addEventListener('dispose') op een textuur = de renderer heeft hem geüpload; dispatchEvent('dispose') = vrijgegeven
  await p.evaluate(() => { let P = Object.getPrototypeOf(window.__game.scene); while (P && P.constructor.name !== 'EventDispatcher') P = Object.getPrototypeOf(P);
    const live = window.__texLive = new Map(); const add = P.addEventListener, disp = P.dispatchEvent; const g = window.__game;
    P.addEventListener = function (type, fn) { if (type === 'dispose' && this.isTexture && !live.has(this)) live.set(this, { s: Math.round(g.playerTrain?.sFront || 0), t: performance.now() | 0 }); return add.call(this, type, fn); };
    P.dispatchEvent = function (ev) { if (ev?.type === 'dispose' && this.isTexture) live.delete(this); return disp.call(this, ev); }; });
  await p.evaluate(() => { const g = window.__game, t = g.playerTrain; t.autopilot = true; t.autoDoors = true; g.timeScale = 16; });
  const report = () => p.evaluate(() => { try { globalThis.gc?.(); } catch { } const g = window.__game, used = new Set();
    g.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k in m) if (m[k]?.isTexture) used.add(m[k]); for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) used.add(u.value);
      if (m.userData?.lt?.tex) used.add(m.userData.lt.tex); } }); if (g.scene.environment?.isTexture) used.add(g.scene.environment); if (g.scene.background?.isTexture) used.add(g.scene.background);
    const orph = [...window.__texLive].filter(([t]) => !used.has(t)); const cls = {};
    for (const [t, meta] of orph) { const im = t.image || t.source?.data; const src = (im?.currentSrc || im?.src || '').split('/').slice(-2).join('/');
      const k = `${t.constructor.name} ${im?.width ?? '?'}x${im?.height ?? '?'} ${t.name || ''} ${src || (im?.tagName || im?.constructor?.name || '')}`.trim(); (cls[k] ||= { n: 0, firstS: meta.s, lastS: meta.s }); cls[k].n++; cls[k].lastS = meta.s; }
    return { s: Math.round(g.playerTrain?.sFront || 0), rendererTex: g.r?.stats?.().textures, live: window.__texLive.size, used: used.size, orphans: orph.length, classes: Object.entries(cls).sort((a, b) => b[1].n - a[1].n).slice(0, 15) }; });
  const rows = []; const t0 = Date.now();
  while (Date.now() - t0 < MIN * 60000) { await p.waitForTimeout(30000); const r = await report(); r.t = Math.round((Date.now() - t0) / 1000); rows.push(r); console.log(JSON.stringify({ ...r, classes: r.classes.slice(0, 4) })); }
  fs.writeFileSync(path.join(OUT, 'texleak95.json'), JSON.stringify({ minutes: MIN, rows, errors: errs.slice(0, 5) }, null, 1)); console.log('KLAAR', JSON.stringify(rows[rows.length - 1], null, 1)); await b.close();
})().catch(e => { console.error('FOUT', e.message); process.exit(1); });

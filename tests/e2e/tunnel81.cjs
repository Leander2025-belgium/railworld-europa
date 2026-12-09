// E2E (8.1): tunnelverlichting in de echte game. Machinist met autopiloot rijdt een tunnel in; we fotograferen vanuit de cabine
// bij de inrit (overgang), diep in de tunnel en na de uitrit en meten de gemiddelde helderheid van het scherm:
// geen wit scherm (gemiddelde < 0.8, weinig uitgebrande pixels) en niet pikzwart (> 0.02). Ook de koplamp moet branden.
// Gebruik: node tunnel81.cjs <uitmap> [route] [vertrek] [richting]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'brussel-antwerpen', from = process.argv[4] || 'brussel-zuid', dir = +(process.argv[5] || 1), tag = process.env.TAG || route;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 800, height: 450 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, from, dir, time: 12 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  const tun = await p.evaluate(() => { const g = window.__game, s = g.playerTrain.sFront, d = g.playerTrain.dir; const T = (g.route.tunnels || []).map(t => ({ s0: t.s0 ?? t[0], s1: t.s1 ?? t[1] })).filter(t => d > 0 ? t.s1 > s : t.s0 < s).sort((a, b) => d > 0 ? a.s0 - b.s0 : b.s1 - a.s1)[0];
    g.setCam('cab'); g.timeScale = 6; g.playerTrain.autopilot = true; g.playerTrain.autoDoors = true; return { s, d, T }; });
  // helderheid meten op een echte schermafdruk
  const lum = async (file) => { const buf = await p.screenshot({ path: file, timeout: 240000 }); const pg = await ctx.newPage();
    const r = await pg.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = 200; c.height = 112; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 200, 112); const d = x.getImageData(0, 0, 200, 112).data; let s = 0, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; s += l; if (l > 0.93) hi++; } return { mean: +(s / (d.length / 4)).toFixed(3), white: +(hi / (d.length / 4)).toFixed(3) }; }, buf.toString('base64')); await pg.close(); return r; };
  const res = { route, from, tunnel: tun.T, shots: [] }; const want = [['entry', 0.15, 0.7], ['inside', 0.9, 1.01], ['exit', -1, -1]]; let wi = 0; const t0 = Date.now(); let wasIn = false;
  while (wi < want.length && Date.now() - t0 < 1500000) {
    const st = await p.evaluate(() => { const g = window.__game; return { s: g.playerTrain.sFront, v: g.playerTrain.phys.v, td: g.route.tunnelDepth(g.world.camS), tf: g.tunnelF, head: g.headSpot.intensity, fogFar: g.r.scene.fog.far }; });
    const [name, lo, hi] = want[wi]; if (st.td > 0.5) wasIn = true;
    const hit = name === 'exit' ? (wasIn && st.td === 0 && st.tf < 0.05) : (st.tf >= lo && st.tf <= hi);
    if (hit) { const L = await lum(path.join(OUT, `tunnel_${tag}_${name}.png`)); res.shots.push({ name, s: Math.round(st.s), kmh: Math.round(st.v * 3.6), tunnelF: +st.tf.toFixed(2), headlight: +st.head.toFixed(1), fogFar: Math.round(st.fogFar), ...L }); console.error(JSON.stringify(res.shots.at(-1))); wi++;
      if (name === 'entry') await p.evaluate(() => { window.__game.timeScale = 3; }); if (name === 'inside') await p.evaluate(() => { window.__game.timeScale = 6; }); }
    else await p.waitForTimeout(name === 'entry' ? 300 : 1500);
  }
  const ins = res.shots.find(x => x.name === 'inside');
  res.errors = errs.slice(0, 3); res.pass = res.shots.length === 3 && res.shots.every(x => x.mean < 0.8 && x.white < 0.25) && ins && ins.mean > 0.02 && ins.headlight > 0 && errs.length === 0;
  fs.writeFileSync(path.join(OUT, `tunnel_${tag}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

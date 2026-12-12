// 9.0 regressietest lichtstralen (god rays), WebGL2 en WebGPU apart: ochtendzon (zomer 06:25, helder, zon boven land), vrije camera naar de zon
// gericht. Twee beelden per renderer: stralen aan en (sterkte 0) uit. Controleert dat de zon in beeld is (vis > 0), dat de
// stralen het beeld zichtbaar veranderen en dat er geen fouten zijn. Bewaart beide beelden.
// Gebruik: node godrays90.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const ctx = await b.newContext({ viewport: { width: 1024, height: 576 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: false })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const R = res[rnd] = { renderer: rnd };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      await p.evaluate(() => window.__app.start({ mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 6 * 3600 + 1500, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false }));
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend);
      await p.evaluate(() => { const g = window.__game; g.timeScale = 0; g.setCam('free'); g._blend = null; const sd = g.r.sunDirV, R = g.route, s0 = g.startStation?.s ?? R.stations?.[0]?.s ?? 2000, c = R.pos(s0 + 150, 25, 3, {});
        Object.assign(g.cam.free, { x: c.x, y: c.y, z: c.z }); g.world.camS = s0 + 150; g.cam.yaw = Math.atan2(sd.z, sd.x); g.cam.pitch = Math.asin(Math.max(-0.2, Math.min(0.5, sd.y))) * 0.6; });
      await p.waitForTimeout(rnd === 'webgpu' ? 12000 : 5000);
      R.params = await p.evaluate(() => { const P = window.__game.r._gp; return P ? { vis: +P.vis.toFixed(3), uv: [+P.uv.x.toFixed(3), +P.uv.y.toFixed(3)] } : null; });
      const fa = path.join(OUT, `godrays_${rnd}_aan.png`), fu = path.join(OUT, `godrays_${rnd}_uit.png`);
      await shot(p, fa);
      await p.evaluate(() => { const r = window.__game.r; if (r.godray) r.godray.uniforms.strength.value = 0; if (r.godU) r.godU.strength.value = 0; });
      await p.waitForTimeout(rnd === 'webgpu' ? 6000 : 1500); await shot(p, fu);
      R.diff = await p.evaluate(async (imgs) => { const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
        const [A, B] = await Promise.all(imgs.map(load)); const w = A.width, h = A.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d');
        x.drawImage(A, 0, 0); const a = x.getImageData(0, 0, w, h).data; x.drawImage(B, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
        let s = 0, brighter = 0; for (let i = 0; i < a.length; i += 4) { const da = (a[i] + a[i + 1] + a[i + 2]) - (d[i] + d[i + 1] + d[i + 2]); s += Math.abs(da); if (da > 6) brighter++; }
        return { meanAbs: +(s / (a.length / 4) / 3).toFixed(3), brighterFrac: +(brighter / (a.length / 4)).toFixed(4) }; }, [fa, fu].map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')));
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.errors = errs.slice(0, 5);
    R.checks = { active: R.active === rnd, sunVisible: (R.params?.vis ?? 0) > 0.05, raysChangeImage: (R.diff?.brighterFrac ?? 0) > 0.01, noErrors: !errs.length && !R.fail };
    R.pass = Object.values(R.checks).every(Boolean); await ctx.close();
  }
  const pass = Object.values(res).every(r => r.pass); console.log(JSON.stringify(res, null, 1)); await b.close(); process.exit(pass ? 0 : 1);
})();

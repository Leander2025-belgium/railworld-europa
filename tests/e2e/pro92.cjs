// 9.2 RAILWAY SIMULATION PRO – verplichte e2e-scenario's in echte spelscènes, per renderer (WebGL2 en WebGPU apart).
// Gebruik: NODE_PATH=... node tests/e2e/pro92.cjs <uitvoermap> [webgl2|webgpu|beide] [ride,cold,red,res]
//  ride : volledige rit Oostende → Brugge (NMBS M7, autopiloot = rijden + halteren volgens de simulatie), aankomst in Brugge
//  cold : Expert-koude start in de cabine (batterij, stuurpost, hulpcompressor, pantograaf, hoofdschakelaar, compressor,
//         hoofdleiding, remproef, rijrichting), daarna optrekken tot 40 km/h en remmen tot stilstand
//  red  : vertrek vóór de vertrektijd tegen een rood uitrijsein in → automatische ingreep van de beveiliging (TBL1+).
//         TBL1+ grijpt zoals in werkelijkheid pas AAN het rode sein in (noodrem); de trein moet binnen de doorschietlengte
//         (≤ 50 m) stilstaan. De STS wordt wel geregistreerd. (ETCS zou vóór het sein stoppen.)
//  res  : HUD op 1920×1080, 1280×720, 1024×768 (tablet), 390×844 (telefoon) – screenshots + geen horizontale overloop
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, SECURE_BASE: BASE, shot: shot3d } = require('./serve.cjs');
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide', only = (process.argv[4] || 'ride,cold,red,res').split(','); fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {}; let fail = 0;
  const open = async (rnd, cfg, vp = { width: 1280, height: 720 }) => {
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block' }); await serve(ctx, BASE, { api: null });
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, worldMode: 'sim', hud: 'extended' })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, ...cfg });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
    const backend = await p.evaluate(() => window.__game.r.backend);
    return { ctx, p, errs, backend };
  };
  // WebGPU (offscreen): paginascreenshot = HUD; de 3D-scène wordt apart uitgelezen via renderer.capture() → <naam>_3d.png
  const shot = async (p, n) => { await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 240000 }).catch(e => console.log('screenshot', n, e.message)); if (n.startsWith('webgpu')) await shot3d(p, path.join(OUT, n + '_3d.png')).catch(e => console.log('capture', n, e.message)); };
  const until = (p, js, ms) => p.waitForFunction(new Function('return (' + js + ')'), null, { timeout: ms, polling: 1000 }).then(() => true, () => false);
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const R = res[rnd] = {};
    if (only.includes('ride')) {
      const { ctx, p, errs, backend } = await open(rnd, { trainId: 'nmbs_m7', to: 'brugge', difficulty: 'beginner' }); const r = R.ride = { backend };
      await p.evaluate(() => { const g = window.__game; g.setCam('cab'); g.cam.pitch = -0.05; g.driverAction('autopilot'); });
      r.t0 = await p.evaluate(() => window.__game.time); await shot(p, `${rnd}_ride_start`);
      await p.evaluate(() => { window.__game.timeScale = 8; });
      const half = await until(p, "Math.abs(window.__game.playerTrain.sFront - 12000) < 2500", 900000); if (half) { await p.evaluate(() => { window.__game.timeScale = 1; }); await p.waitForTimeout(2500); await shot(p, `${rnd}_ride_mid`); await p.evaluate(() => { window.__game.timeScale = 8; }); }
      r.arrived = await until(p, "(() => { const g = window.__game, s = g.playerTrain; const st = g.infra.stations.find(x => /brugge/i.test(x.id)); return s.state === 'dwell' && Math.abs(s.sFront - st.s) < st.platLen; })()", 1500000);
      await p.evaluate(() => { window.__game.timeScale = 1; }); await p.waitForTimeout(2000); await shot(p, `${rnd}_ride_brugge`);
      Object.assign(r, await p.evaluate(() => { const g = window.__game, s = g.playerTrain, rep = g.report; return { gameMin: +((g.time - 0) / 60).toFixed(1), s: Math.round(s.sFront), stops: (rep.stops || []).map(x => x.name || x[0]), events: (rep.events || []).map(e => e.kind || e.type).slice(-10), spad: (rep.events || []).some(e => (e.kind || e.type) === 'spad'), delay: s.delay, energyKWh: +g.hud?.phys?.draw?.toFixed?.(1) }; }));
      r.minutes = +((await p.evaluate(() => window.__game.time) - r.t0) / 60).toFixed(1); r.errors = errs.slice(0, 5); if (!r.arrived || r.spad || errs.length) fail++;
      console.log(rnd, 'ride', JSON.stringify(r)); await ctx.close();
    }
    if (only.includes('cold')) {
      const { ctx, p, errs, backend } = await open(rnd, { trainId: 'nmbs_hle18', difficulty: 'expert', traffic: false }); const r = R.cold = { backend };
      await p.evaluate(() => { const g = window.__game, s = g.playerTrain; s.state = 'run'; s.doorTarget = 0; s.doors = 0; s.dwellUntil = 0; g.setCam('cab'); g.cam.pitch = -0.35; });
      await p.waitForTimeout(2000); await shot(p, `${rnd}_cold_dark`);
      r.initial = await p.evaluate(() => { const g = window.__game, S = g.startup; return { level: S.level, powered: S.powered, mr: +S.mr.toFixed(1), bp: +S.bp.toFixed(1), panto: g.D.panto, main: g.D.mainSwitch, ready: S.ready(g.D) }; });
      const A = (a) => p.evaluate((a) => window.__game.driverAction(a), a);
      await p.evaluate(() => { window.__game.timeScale = 6; });
      await A('panto'); r.pantoRefused = await p.evaluate(() => !window.__game.D.panto);
      await A('battery'); await A('cabActivate'); await until(p, 'window.__game.startup.powered', 120000);
      await A('auxCompressor'); await until(p, 'window.__game.startup.pantoRes >= 4.6', 300000); await A('panto'); await A('mainSwitch'); await A('compressor');
      await until(p, 'window.__game.startup.mr >= 8.5 && window.__game.startup.bp >= 4.9', 900000);
      await A('brakeTest'); r.brakeTest = await until(p, "window.__game.startup.brakeTest === 'done'", 600000);
      await p.evaluate(() => { window.__game.D.brake = 0; }); await A('reverser');
      r.ready = await p.evaluate(() => window.__game.startup.ready(window.__game.D)); await shot(p, `${rnd}_cold_ready`);
      await p.evaluate(() => { window.__game.D.traction = 0.6; }); r.reached40 = await until(p, 'Math.abs(window.__game.playerTrain.phys.v) * 3.6 >= 40', 600000);
      await p.evaluate(() => { const g = window.__game; g.D.traction = 0; g.D.brake = 0.8; }); r.stopped = await until(p, 'Math.abs(window.__game.playerTrain.phys.v) < 0.05', 600000);
      r.steps = await p.evaluate(() => window.__game.startup.log); r.errors = errs.slice(0, 5); if (!r.ready || !r.reached40 || !r.stopped || !r.pantoRefused || errs.length) fail++;
      console.log(rnd, 'cold', JSON.stringify(r)); await ctx.close();
    }
    if (only.includes('red')) {
      const { ctx, p, errs, backend } = await open(rnd, { trainId: 'nmbs_m7', difficulty: 'advanced', traffic: false, time: 13 * 3600 - 600 }); const r = R.red = { backend };
      const sig = await p.evaluate(() => { const g = window.__game, s = g.playerTrain, st = g.startStation, tr = s.assign[st.id] || g.infra.mainTrack(st, s.dir); const sg = tr.exitSignal; return { id: sg.id, aspect: sg.aspect, dist: Math.round(s.dir * (sg.s - s.sFront)), dep: s.dwellUntil - g.time }; });
      r.signal = sig; await p.evaluate(() => { const g = window.__game, s = g.playerTrain; s.doorTarget = 0; s.doors = 0; s.state = 'run'; s.dwellUntil = g.time; g.D.brake = 0; g.D.reverser = 1; g.D.master = 1; g.D.traction = 1; g.setCam('cab'); });
      r.moved = await until(p, 'window.__game.playerTrain.phys.v > 1', 300000); r.vMax = 0;
      r.intervened = await until(p, "(() => { const g = window.__game, h = g.hud; if (h) window.__vMax = Math.max(window.__vMax || 0, g.playerTrain.phys.v * 3.6); return !!(h && (h.emergency || h.nat?.service || h.nat?.emergency || h.pzb?.emergency)); })()", 600000); r.hudAtIntervention = await p.evaluate(() => { const h = window.__game.hud || {}; return { emergency: h.emergency, nat: h.nat ? { service: h.nat.service, emergency: h.nat.emergency } : null, pzb: h.pzb ? { emergency: h.pzb.emergency } : null }; });
      await p.evaluate(() => { window.__game.D.master = 0; window.__game.D.traction = 0; }); await until(p, 'Math.abs(window.__game.playerTrain.phys.v) < 0.05', 600000); await shot(p, `${rnd}_red_stop`);
      Object.assign(r, await p.evaluate((id) => { const g = window.__game, s = g.playerTrain, sg = g.infra.signals.find(x => x.id === id); return { aspectNow: sg.aspect, distToSignal: +(s.dir * (sg.s - s.sFront)).toFixed(1), spad: (g.report.events || []).some(e => (e.kind || e.type) === 'spad'), atp: g.atpSys, vMax: +(window.__vMax || 0).toFixed(1), events: (g.report.events || []).map(e => e.kind || e.type) }; }, sig.id));
      r.errors = errs.slice(0, 5); r.overrunM = Math.max(0, -r.distToSignal); if (!r.moved || !r.intervened || r.overrunM > 50 || errs.length) fail++;
      console.log(rnd, 'red', JSON.stringify(r)); await ctx.close();
    }
    if (only.includes('res')) {
      R.res = [];
      for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
        const { ctx, p, errs, backend } = await open(rnd, { trainId: 'nmbs_m7', difficulty: 'advanced', traffic: false }, vp);
        await p.waitForTimeout(3000); await shot(p, `${rnd}_hud_${vp.width}x${vp.height}`);
        const o = await p.evaluate(() => { const h = document.getElementById('dhud'); const r = h ? [...h.querySelectorAll('.dh-panel')].map(e => e.getBoundingClientRect()) : []; return { overflowX: document.documentElement.scrollWidth > innerWidth + 1, panels: r.map(x => [Math.round(x.left), Math.round(x.right)]), inView: r.every(x => x.left >= -1 && x.right <= innerWidth + 1) }; });
        R.res.push({ vp: `${vp.width}x${vp.height}`, backend, ...o, errors: errs.slice(0, 3) }); if (o.overflowX || !o.inView || errs.length) fail++; await ctx.close();
      }
      console.log(rnd, 'res', JSON.stringify(R.res));
    }
  }
  fs.writeFileSync(path.join(OUT, 'pro92.json'), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT: ${fail}` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})();

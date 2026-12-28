// E2E 10.0 RC2 Seamless World 3.0: een ECHTE rijdende trein (machinistmodus, autopiloot, echte fysica en beveiliging) rijdt met
// lijnsnelheid over een vroegere routegrens van een doorlopende reis (data/routes/journeys.json). De trein start ±14 km vóór de
// grens; de haltes tussen start en grens (en de grenshalte zelf) worden in deze test uit de rit gehaald, zodat de trein met hoge
// snelheid over de grens rijdt in plaats van er te stoppen (een doorrijdende dienst). Per seconde: positie, snelheid, route-id,
// game-object, wereld geladen. Controle: geen sprong, geen andere route/pagina, snelheid niet teruggezet, wereld geladen, geen fouten.
// Gebruik: node tests/e2e/seamdrive_rc2.cjs <uitmap> [webgl2|webgpu] [reis-id ...]   (SwiftShader: geen hardwaremeting)
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
const DEF = ['reis:oostende-frankfurt', 'reis:amsterdam-brussel', 'reis:amsterdam-koeln', 'reis:muenchen-wien', 'reis:berlin-praha', 'reis:paris-montpellier', 'reis:frankfurt-muenchen', 'reis:paris-brussel'];  /* RC2+: Paris – Haute-Picardie – Fretin – Brussel */
(async () => {
  const out = process.argv[2] || 'out-seamdrive', rnd = process.argv[3] || 'webgl2', ids = process.argv.slice(4).length ? process.argv.slice(4) : DEF; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const results = [];
  for (const JID of ids) {
    const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    const R = { id: JID, renderer: rnd };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
      const pre = await p.evaluate(async (id) => { const app = window.__app; const E = app.data.journeys.find(j => j.id === id); if (!E) return { err: 'reis ontbreekt: ' + id };
        await app.selectRoute(id); const d = await (await fetch('data/routes/journeys.json')).json(); return { ok: true, start: E.start?.map(s => s.id) }; }, JID);
      if (pre.err) throw new Error(pre.err);
      // eerst laden om de grens en een startstation ±14 km ervoor te bepalen
      await p.evaluate((id) => { window.__marker = 'zelfde-pagina'; window.__loadCalls = 0; const ui = window.__app.ui, o = ui.loading.bind(ui); ui.loading = (...x) => { window.__loadCalls++; return o(...x); };
        return window.__app.start({ mode: 'driver', route: id, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false }); }, JID);
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
      const info = await p.evaluate((bi) => { const g = window.__game, Rt = g.route; const j = Rt.data.segments.filter(s => s.until)[bi] || Rt.data.segments.find(s => s.until); /* 10.1: SEAM_BORDER=n kiest de n-de interne grens */ const B = Rt.stationById[j.until];
        const cand = Rt.stations.filter(s => s.s < B.s - 9000).sort((a, b) => b.s - a.s); return { L: Rt.L, border: B.s, borderName: B.name, borderId: B.id, from: (cand[0] || Rt.stations[0]).id, fromS: (cand[0] || Rt.stations[0]).s }; }, +(process.env.SEAM_BORDER || 0));
      R.border = info.borderName;
      await p.evaluate(([id, from]) => window.__app.start({ mode: 'driver', route: id, from, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false }), [JID, info.from]);
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
      R.setup = await p.evaluate(([border, fromS]) => { const g = window.__game, tr = g.playerTrain; window.__gid = g.__id || (g.__id = Math.random());
        const run = tr.run; const before = run.stops.length; const cur = tr.stopIdx; run.stops = run.stops.filter((st, i) => i <= cur || !(st.s > fromS + 50 && st.s < border + 3000)); /* RC2-fix: de huidige vertrekhalte nooit verwijderen (stoppositie kan > 50 m na het stationspunt liggen, bv. Mâcon-Loché TGV +142 m; anders eindigt de rit meteen) */ tr.stopIdx = Math.min(tr.stopIdx, run.stops.length);
        g.timeScale = 6; g.setCam('chase'); if (!tr.autopilot && g.controls?.autopilot) g.controls.autopilot(); if (!tr.autopilot) { tr.autopilot = true; tr.autoDoors = true; }
        window.__train0 = tr; window.__loadCalls = 0; return { removedStops: before - run.stops.length, stopsLeft: run.stops.length - tr.stopIdx, autopilot: tr.autopilot, train: tr.spec?.id || tr.trainId }; }, [info.border, info.fromS]);
      const samples = []; const t0 = Date.now(); let shot = false;
      while (Date.now() - t0 < (+process.env.SEAM_MAX_S || 900) * 1000) { /* 10.0 RC2: lange aanloop (LGV zonder tussenstations) vraagt meer tijd */
        await p.waitForTimeout(1000);
        const st = await p.evaluate(() => { const g = window.__game, tr = g.playerTrain; return { s: tr.sFront, v: tr.phys.v, route: g.route.data.id, same: (g.__id === window.__gid) && tr === window.__train0, marker: window.__marker,
          ready: g.world.readyAround(tr.sFront, 700), lim: g.route.lineLimit(tr.sFront), loadCalls: window.__loadCalls, emerg: !!(tr.phys.emergency || tr.emergency), heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576) }; });
        st.toBorder = Math.round(info.border - st.s); samples.push(st);
        if (!shot && st.s > info.border + 200) { shot = true; await p.screenshot({ path: path.join(out, `seamdrive_${JID.replace('reis:', '')}_${rnd}.png`), timeout: 240000 }).catch(() => {}); }
        if (st.s > info.border + 2500) break;
      }
      const near = samples.filter(x => Math.abs(x.toBorder) < 1500); const vCross = near.length ? Math.max(...near.map(x => x.v)) * 3.6 : 0; const limCross = near.length ? Math.max(...near.map(x => x.lim)) : 0;
      let maxJump = 0; for (let i = 1; i < samples.length; i++) maxJump = Math.max(maxJump, Math.abs(samples[i].s - samples[i - 1].s));
      let vDrop = 0; for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i].toBorder) < 1500) vDrop = Math.max(vDrop, (samples[i - 1].v - samples[i].v) * 3.6);
      const last = samples.at(-1) || {}; const atB = samples.reduce((b, x) => Math.abs(x.toBorder) < Math.abs(b.toBorder) ? x : b, samples[0] || { toBorder: 1e9 }); const limB = atB.lim ?? 0;
      R.result = { samples: samples.length, vCrossKmh: Math.round(vCross), lineLimitNearBorderMax: limCross, vAtBorderKmh: Math.round((atB.v || 0) * 3.6), lineLimitAtBorderKmh: limB, ge160: vCross >= 160, vmaxKmh: Math.round(Math.max(...samples.map(x => x.v)) * 3.6), maxJumpPerS: Math.round(maxJump), maxVDropNearBorderKmh: Math.round(vDrop), heapMaxMB: Math.max(...samples.map(x => x.heap)), last };
      R.checks = { crossed: last.s > info.border + 2500, atLineSpeed: (atB.v || 0) * 3.6 >= 0.8 * limB, sameRouteAndTrain: samples.every(x => x.route === samples[0].route && x.same && x.marker === 'zelfde-pagina'), noJump: maxJump < 6 * 300 / 3.6 * 1.6,
        noLoadingScreen: samples.every(x => x.loadCalls === 0), worldLoaded: samples.filter(x => Math.abs(x.toBorder) < 1500).every(x => x.ready), noEmergency: samples.every(x => !x.emerg), noErrors: errs.length === 0 };
      R.pass = Object.values(R.checks).every(Boolean);
    } catch (e) { R.fail = e.message.split('\n')[0]; R.pass = false; }
    R.errors = errs.slice(0, 5); R.samplesBorder = (typeof samples !== 'undefined') ? undefined : undefined; results.push(R); console.log(JSON.stringify(R));
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, `seamdrive_rc2_${rnd}.json`), JSON.stringify(results, null, 1));
  console.log(JSON.stringify({ pass: results.every(r => r.pass), n: results.length, passed: results.filter(r => r.pass).length }));
  await b.close(); process.exit(results.every(r => r.pass) ? 0 : 1);
})();

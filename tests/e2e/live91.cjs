// 9.1 Live Europe – per renderer (WebGL2 en WebGPU apart), tegen een ECHTE RailWorld API Hub (node server.mjs):
//  live     : Live World op Oostende–Brussel (passagier in Brussel-Zuid): echte klok, weer via de hub, echte vertrekken
//             (iRail) op het bord met LIVE-label, drukte afgeleid uit live gegevens, geen JS-fouten
//  offline  : Offline World met weer "live" gekozen → geen enkel verzoek naar /api/v1 of open-meteo, weer valt terug op helder
//  sim      : Simulatie: geen verzoeken naar /api/v1/board, bord toont gesimuleerde dienstregeling
//  nohub    : Live World zonder hub → nette melding, gesimuleerd bord, geen fouten
//  map      : live-kaart met echte (GPS), geschatte, geplande en gesimuleerde posities, apart getoond
// Gebruik: node live91.cjs <uitvoermap> <hub-url, bv. http://127.0.0.1:8099> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', HUB = process.argv[3] || 'http://127.0.0.1:8099', which = process.argv[4] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  const run = async (rnd, world, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE, { api: opts.noHub ? null : HUB });
    await ctx.addInitScript(([r, w]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off', worldMode: w })), [rnd, world]);
    const reqs = []; ctx.on('request', q => { const u = q.url(); if (/\/api\/v1\/|open-meteo|irail|ovapi/.test(u)) reqs.push(u.replace(/^https?:\/\/[^/]+/, '')); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const toasts = [];
    const R = { errors: errs };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      await p.exposeFunction('__toast', (x) => toasts.push(x)); await p.evaluate(async () => { const { bus } = await import('./src/core/util.js').catch(() => ({})); bus?.on?.('toast', (x) => window.__toast(x.text)); });
      await p.evaluate((w) => window.__app.start({ mode: 'passenger', route: 'oostende-brussel', from: 'brussel-zuid', dir: -1, time: 3 * 3600, season: 'summer', weather: 'live', dynamicWeather: false, traffic: true, events: false, world: w }), world);
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend);
      if (world === 'live') await p.waitForFunction(() => { const L = window.__game.liveWorld; return L && L.ok === false || (L?.boards?.size > 0); }, null, { timeout: 120000, polling: 1000 }).catch(() => { });
      await p.waitForTimeout(6000);
      R.state = JSON.parse(await p.evaluate(() => { const g = window.__game; const d = new Date(); const local = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
        const bd = g.boardDepartures('brussel-zuid', 7200, 12); const seen = new WeakSet(); const safe = (k, v) => { if (v && typeof v === 'object') { if (seen.has(v)) return '[kring]'; seen.add(v); } return v; }; return JSON.stringify({ world: g.worldMode, time: g.time, clockDiff: Math.abs(((g.time % 86400) - local + 129600) % 86400 - 43200), weather: g.weather.type, liveWx: g.liveWx, live: g.liveWorld?.info?.() || null,
          board: { n: bd.length, live: bd.live || null, real: bd.filter(x => x.real).length, first: bd.slice(0, 3).map(x => ({ t: x.time, train: x.train, dest: x.dest, track: typeof x.track === "object" ? x.track?.no ?? null : x.track, delay: x.delay, note: x.note })) }, crowdFactor: g.crowdFactor ?? null }, safe); }));
      if (opts.board) { await p.evaluate(() => window.__app.ui.board('brussel-zuid')); await p.waitForTimeout(800); const f = path.join(OUT, `live91_${rnd}_${world}_board.png`); await p.screenshot({ path: f }); R.boardShot = f; await p.evaluate(() => window.__app.ui.closeModal()); }
      const f = path.join(OUT, `live91_${rnd}_${world}${opts.noHub ? '_nohub' : ''}.png`); await shot(p, f); R.shot = f;
      if (opts.map) { // live-kaart
        await p.evaluate(() => { window.__game.paused = true; window.__app.ui.worldMap(); }); await p.waitForFunction(() => window.__app.ui.mapView && window.__app.ui.mapRedraw, null, { timeout: 60000 });
        await p.evaluate(() => { const V = window.__app.ui.mapView; V.lon = 5.2; V.lat = 51.4; V.z = 2.2; document.getElementById('mapLive').click(); });
        await p.waitForFunction(() => { const it = window.__app.ui.mapLive?.items || []; const t = document.getElementById('mapInfo').textContent; return it.some(v => v.kind !== 'sim') && !t.includes('⏳'); }, null, { timeout: 120000, polling: 1000 }).catch(() => { });
        await p.waitForTimeout(1500); R.map = await p.evaluate(() => { const it = window.__app.ui.mapLive.items; const c = {}; for (const v of it) c[v.kind] = (c[v.kind] || 0) + 1; return { counts: c, info: document.getElementById('mapInfo').textContent.slice(0, 400) }; });
        const fm = path.join(OUT, `live91_${rnd}_map.png`); await p.screenshot({ path: fm }); R.mapShot = fm;
      }
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.requests = reqs.filter(u => !u.includes('/health')).slice(0, 40); R.healthProbes = reqs.filter(u => u.includes('/health')).length; R.toasts = toasts.slice(0, 8);
    await ctx.close(); return R;
  };
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const L = await run(rnd, 'live', { board: true, map: true }), O = await run(rnd, 'offline'), S = await run(rnd, 'sim'), N = await run(rnd, 'live', { noHub: true });
    const r = res[rnd] = { live: L, offline: O, sim: S, nohub: N };
    r.checks = {
      active: [L, O, S, N].every(x => x.active === rnd),
      liveClock: L.state?.world === 'live' && L.state.clockDiff < 120,
      liveWeatherViaHub: /Live Hub/.test(L.state?.liveWx?.source || ''),
      liveBoardReal: L.state?.board?.live?.kind === 'realtime' && L.state.board.real > 0 && L.state.board.live.source === 'irail',
      liveCrowd: L.state?.live?.crowd?.departures30 >= 0 && typeof L.state?.crowdFactor === 'number',
      mapKinds: (L.map?.counts?.gps || 0) > 0 && (L.map?.counts?.estimated || 0) > 0 && (L.map?.counts?.scheduled || 0) > 0 && (L.map?.counts?.sim || 0) > 0,
      offlineNoNetwork: O.state?.world === 'offline' && O.requests.length === 0 && O.healthProbes === 0 && O.state.weather === 'clear',
      simNoBoardFetch: S.state?.world === 'sim' && !S.requests.some(u => u.includes('/board')) && !S.state.board.live,
      noHubGraceful: N.state?.world === 'live' && N.state.live?.ok === false && !N.state.board.live && N.state.board.n > 0,
      noErrors: [L, O, S, N].every(x => !x.errors.length && !x.fail),
    };
    r.pass = Object.values(r.checks).every(Boolean);
  }
  const pass = Object.values(res).every(r => r.pass); console.log(JSON.stringify(res, (k, v) => (k === 'shot' ? undefined : v), 1)); await b.close(); process.exit(pass ? 0 : 1);
})();

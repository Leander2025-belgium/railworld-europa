// 9.0 regressietest Driving HUD: machinistenmodus op meerdere schermresoluties en in de drie HUD-indelingen.
// Controleert per combinatie: HUD zichtbaar; snelheidsmeter en panelen volledig binnen beeld en NIET overlapt door de
// toetsenbalk/aanraakknoppen; getoonde waarden = simulatie (snelheid, toegestane snelheid, volgende halte, aantal haltes);
// overschrijdingswaarschuwing verschijnt bij te hoge snelheid; HUD zichtbaar in alle camerastandpunten behalve fotomodus.
// Gebruik: node hud90.cjs <uitvoermap> [webgl2|webgpu]
const { chromium } = require('playwright'); const { serve, BASE, SECURE_BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
const SIZES = [[1366, 768], [1920, 1080], [1280, 800], [1024, 768], [844, 390]];
const MODES = ['extended', 'compact', 'cab'];
(async () => {
  const OUT = process.argv[2] || '.', rnd = process.argv[3] || 'webgl2'; fs.mkdirSync(OUT, { recursive: true }); const B = rnd === 'webgpu' ? SECURE_BASE : BASE;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }); await serve(ctx, B);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, hud: 'extended' })), rnd);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  const res = { renderer: rnd, combos: [], cams: {} };
  try {
    await p.goto(B + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
    await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 10 * 3600 + 1800, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false }));
    await p.waitForFunction(() => window.__game?.running && window.__game.hud?.trip, null, { timeout: 900000, polling: 1000 });
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(600);
      for (const m of MODES) {
        await p.evaluate((m) => { window.__app.ui ? 0 : 0; const S = JSON.parse(localStorage.getItem('tsd2.settings') || '{}'); S.hud = m; localStorage.setItem('tsd2.settings', JSON.stringify(S)); }, m);
        await p.evaluate(async (m) => { const mod = await import('/src/core/settings.js'); mod.settings.hud = m; }, m);
        await p.waitForTimeout(700);
        const r = await p.evaluate(() => {
          const g = window.__game, H = g.hud, T = H.trip, q = (s) => document.querySelector(s), rect = (e) => e && !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null; // ook position:fixed
          const inter = (a, b2) => a && b2 ? Math.max(0, Math.min(a.right, b2.right) - Math.max(a.left, b2.left)) * Math.max(0, Math.min(a.bottom, b2.bottom) - Math.max(a.top, b2.top)) : 0;
          const root = q('#dhud'), gauge = rect(q('#dhud .dh-gauge')), left = rect(q('#dhud .dh-left')), right = rect(q('#dhud .dh-right')), kb = rect(q('#keyBar')), tc = rect(q('#touch'));
          const inView = (r) => !r || (r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1);
          const shown = q('#dhud .dh-stops tbody')?.querySelectorAll('tr').length ?? 0, nsName = q('#dhud .dh-nname')?.textContent || '', comp = q('#dhud .dh-compact')?.textContent || '';
          return { mode: root?.className, visible: !!root && !root.hidden && !!gauge, speedShown: +q('#dhud .dh-v').textContent, speedSim: Math.round(H.v), limShown: q('#dhud .dh-lim').textContent, limSim: String(Math.round(H.limit)),
            nextStopSim: T.stops[0]?.name || null, nextStopShown: (nsName + ' ' + comp).includes(T.stops[0]?.name || '§'), stopsSim: T.stops.length, stopsShown: shown,
            kbSeen: !!kb, overlapGaugeKb: inter(gauge, kb) + inter(gauge, tc), overlapLeftKb: inter(left, kb) + inter(left, tc), overlapRightKb: inter(right, kb) + inter(right, tc), leftRightOverlap: inter(left, right), inView: inView(gauge) && inView(left) && inView(right), kbH: getComputedStyle(document.documentElement).getPropertyValue('--kbH') };
        });
        r.size = `${w}x${h}`; r.want = m; const narrow = w <= 520;
        r.ok = r.visible && r.kbSeen && r.mode === 'dh-' + m && Math.abs(r.speedShown - r.speedSim) <= 1 && r.limShown === r.limSim && r.nextStopShown && r.overlapGaugeKb === 0 && r.overlapLeftKb === 0 && r.overlapRightKb === 0 && r.leftRightOverlap === 0 && r.inView
          && (m !== 'extended' || narrow || r.stopsShown === Math.max(1, r.stopsSim));
        res.combos.push(r); await shot(p, path.join(OUT, `hud_${rnd}_${w}x${h}_${m}.png`));
      }
    }
    // overschrijdingswaarschuwing (snelheid tijdelijk boven de toegestane snelheid zetten)
    await p.setViewportSize({ width: 1366, height: 768 }); await p.evaluate(async () => { (await import('/src/core/settings.js')).settings.hud = 'extended'; const g = window.__game; g.playerTrain.phys.v = g.playerTrain.dir * ((g.limitNow || 40) + 25) / 3.6; });
    await p.waitForTimeout(300); res.overspeed = await p.evaluate(() => ({ warn: !document.querySelector('#dhud .dh-warn').hidden, txt: document.querySelector('#dhud .dh-warn').textContent, cls: document.querySelector('#dhud').className }));
    await shot(p, path.join(OUT, `hud_${rnd}_overspeed.png`)); await p.evaluate(() => { const g = window.__game; g.playerTrain.phys.v = 0; });
    // alle camerastandpunten
    for (const c of ['cab', 'chase', 'side', 'drone', 'trackside', 'platform', 'cinematic', 'free', 'photo']) {
      await p.evaluate((c) => window.__game.setCam(c), c); await p.waitForTimeout(500);
      res.cams[c] = await p.evaluate(() => { const r = document.querySelector('#dhud'); return !!r && !r.hidden && document.querySelector('#dhud .dh-gauge').offsetParent !== null; });
    }
    await p.evaluate(() => window.__game.setCam('cab'));
  } catch (e) { res.fail = e.message.slice(0, 300); }
  res.errors = errs.slice(0, 5);
  const camsOk = Object.entries(res.cams).every(([c, v]) => c === 'photo' ? v === false : v === true);
  res.checks = { combos: res.combos.length === SIZES.length * MODES.length && res.combos.every(c => c.ok), overspeedWarning: !!res.overspeed?.warn, allCameras: camsOk && Object.keys(res.cams).length === 9, noErrors: !errs.length && !res.fail };
  res.pass = Object.values(res.checks).every(Boolean);
  fs.writeFileSync(path.join(OUT, `hud90_${rnd}.json`), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ checks: res.checks, failed: res.combos.filter(c => !c.ok), overspeed: res.overspeed, cams: res.cams, errors: res.errors, fail: res.fail }, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

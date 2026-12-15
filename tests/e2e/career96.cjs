// 9.6 Career 2.0: RailPhone-app Jobs toont echte loopbaangegevens; ritloon komt op de RailPhone-rekening (virtueel spelgeld).
// Gebruik: NODE_PATH=... node tests/e2e/career96.cjs <uitmap>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); let fail = 0; const res = {};
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 700 }, serviceWorkers: 'block' }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'brugge-blankenberge', trainId: 'nmbs_am08', from: 'brugge', dir: 1, time: 10 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  res.jobs = await p.evaluate(() => { window.__app.ui.phone('jobs'); const el = document.getElementById('phone'); return { visible: !el.hidden, text: el.innerText.slice(0, 600), buttons: el.querySelectorAll('[data-rp="job"]').length }; });
  await p.screenshot({ path: path.join(OUT, 'railphone_jobs.png') });
  if (!/Opdrachten van vandaag/.test(res.jobs.text) || /Voorbereiding/.test(res.jobs.text)) fail++;
  res.loon = await p.evaluate(async () => { const E = await import('./src/gameplay/economy.js'); const b0 = E.balance(); const a = window.__app, g = window.__game;
    const rep0 = a.ui.report; a.ui.report = () => {}; let err = null; // rapportscherm niet nodig voor deze controle
    try { a.finishDrive({ report: { xp: 10, pay: 25, km: 5, stops: [], events: [], total: 50, stars: 2 }, sim: g.playerTrain, exam: null }); } catch (e) { err = e.message; } a.ui.report = rep0;
    return { voor: b0, na: E.balance(), laatste: E.transactions(1)[0], err }; });
  if (Math.round((res.loon.na - res.loon.voor) * 100) !== 2500) fail++;
  res.fouten = errs.slice(0, 5); if (errs.length) fail++;
  fs.writeFileSync(path.join(OUT, 'career96.json'), JSON.stringify({ ...res, fail }, null, 1)); console.log(JSON.stringify(res)); console.log(fail ? 'MISLUKT ' + fail : 'OK'); await b.close(); process.exit(fail ? 1 : 0);
})();

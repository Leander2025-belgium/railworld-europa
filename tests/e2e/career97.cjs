// 9.7 Career 4.0 — praktijktest in de echte game: solliciteren, rooster, dienst als treindienstleider starten,
// echt verkeer laten lopen, dienst afsluiten (score uit het verkeer), loon als spelgeld, RailPhone-dienstrooster.
// Gebruik: NODE_PATH=... node tests/e2e/career97.cjs <uitmap>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || 'out-career97', MIN = +(process.argv[3] || 10);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (sessionStorage.getItem('c97')) return; sessionStorage.setItem('c97', '1');
    localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, subtitles: true, renderer: 'webgl2', tutorialSeen: true }));
    localStorage.setItem('tsd2.career', JSON.stringify({ rank: 0, xp: 0, money: 0, certs: [], passed: ['theory'], stats: { km: 0, hours: 0, stops: 0, onTime: 0, spads: 0, pzb: 0, energy: 0, shifts: 0 }, reports: [], achievements: [], legacy: {} }));
    localStorage.removeItem('rw.wallet'); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  // 1. loopbaanscherm: treindienstleider zonder theorie → opleiding; theorie via de UI beantwoorden; dan aangenomen
  await p.evaluate(() => window.__app.ui.career()); await p.waitForSelector('#career4');
  await p.selectOption('#c4Emp', 'be'); await p.selectOption('#c4Role', 'dispatcher'); await p.click('#c4Apply');
  const r1 = await p.evaluate(() => { const C = JSON.parse(localStorage.getItem('tsd2.career')); return { emp: C.c4.employer, last: C.c4.apps.at(-1).status }; });
  step('sollicitatie zonder theorie = opleiding', r1, r1.emp === null && r1.last === 'training');
  await p.click('[data-c4exam="theory_dispatcher"]');
  for (let i = 0; i < 10; i++) { await p.waitForSelector('.answer'); await p.evaluate(() => { const D = window.__app.data.career4.questions.theory_dispatcher; const h = document.querySelector('#modal h3').textContent; const q = D.find(x => x.q.nl === h); document.querySelector(`.answer[data-k="${q.ok}"]`).click(); }); }
  await p.waitForSelector('#mOk'); const ex = await p.textContent('#modal h3'); await p.click('#mOk'); step('theorie-examen treindienstleider via de UI', ex, ex === 'Geslaagd');
  await p.selectOption('#c4Emp', 'be'); await p.selectOption('#c4Role', 'dispatcher'); await p.click('#c4Apply');
  const r2 = await p.evaluate(() => { const C = JSON.parse(localStorage.getItem('tsd2.career')); return { emp: C.c4.employer, role: C.c4.role, shifts: document.querySelectorAll('[data-c4shift]').length, week: C.c4.roster?.week }; });
  step('aangenomen + rooster met 5 diensten', r2, r2.emp === 'be' && r2.role === 'dispatcher' && r2.shifts === 5);
  await shotChecked(p, path.join(OUT, 'career97_1_loopbaan.png'));
  // 2. dienst starten (eerste dienst) → dienstleidersmodus met knop "Dienst afsluiten"
  const sid = await p.getAttribute('[data-c4shift]', 'data-c4shift'); await p.click(`[data-c4shift="${sid}"]`);
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  const r3 = await p.evaluate(() => { const g = window.__game; document.getElementById('dispatch').hidden = false; return { mode: g.mode, shift: g.cfg.shift?.id, btn: !!document.querySelector('.dispEnd'), trains: g.traffic.trains.length }; });
  step('dienst gestart als treindienstleider', r3, r3.mode === 'dispatcher' && r3.shift === sid && r3.btn && r3.trains > 0);
  // 3. MIN spelminuten echt verkeer (tijd ×20)
  const t0 = await p.evaluate(() => { const g = window.__game; g.timeScale = 20; return g.time; });
  for (let i = 0; i < 60; i++) { const tt = await p.evaluate(() => window.__game.time); console.log('  spelminuten', ((tt - t0) / 60).toFixed(1)); if (tt > t0 + MIN * 60) break; await p.waitForTimeout(20000); }
  await p.evaluate(() => { window.__game.timeScale = 1; }); await shotChecked(p, path.join(OUT, 'career97_2_dienst.png'));
  const w0 = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.wallet') || '{"eur":0}').eur);
  await p.click('.dispEnd'); await p.waitForSelector('#mOk');
  const r4 = await p.evaluate(() => { const C = JSON.parse(localStorage.getItem('tsd2.career')); const W = JSON.parse(localStorage.getItem('rw.wallet') || '{}'); return { txt: [...document.querySelectorAll('#modal p')].map(x => x.textContent), done: C.c4.done, pay: C.c4.pay.at(-1), wallet: W.eur, tx: (W.tx || []).at(-1) }; });
  step('dienst afgesloten: score uit verkeer, loon als spelgeld', r4, r4.done.includes(sid) && r4.pay?.eur > 0 && r4.wallet > w0 && /Loon dienst/.test(r4.tx?.l || ''));
  await shotChecked(p, path.join(OUT, 'career97_3_afgesloten.png'));
  res.errors = errs; step('geen JS-fouten', errs.slice(0, 5), errs.length === 0);
  fs.writeFileSync(path.join(OUT, 'career97.json'), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

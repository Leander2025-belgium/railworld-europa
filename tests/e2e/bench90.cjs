// E2E (9.0): ingebouwde prestatietest draait in de echte game (korte variant), levert een volledig rapport en zet instellingen terug.
// Gebruik: node bench90.cjs <uitvoermap> [route] [seconden]
// Let op: onder SwiftShader (geen GPU) zeggen de FPS-waarden niets over echte hardware; dit test alleen de werking.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'oostende-brussel', secs = +(process.argv[4] || 6); fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, tutorialSeen: true, fpsLimit: 45, dynRes: true, energySaver: 'auto' })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { route, secs };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    // via de echte knop in Instellingen, met kortere duur
    await p.evaluate(async ({ route, secs }) => { const B = await import('./src/core/benchmark.js'); Object.assign(B.BENCH, { route, seconds: secs, warmup: 2, profiles: ['m4battery', 'm4balanced'] }); window.__app.ui.settingsScreen(); }, { route, secs });
    await p.click('#btnBench');
    await p.waitForFunction(() => window.__bench, null, { timeout: 1500000, polling: 1000 });
    r.rep = await p.evaluate(() => window.__bench);
    r.modal = await p.evaluate(() => !document.getElementById('modal').hidden && !!document.querySelector('table.bench'));
    r.restored = await p.evaluate(() => JSON.parse(localStorage.getItem('tsd2.settings')));
    await p.screenshot({ path: path.join(OUT, 'bench90_report.png') });
  } catch (e) { r.fail = e.message.slice(0, 300); }
  const R = r.rep?.results || [], S = r.restored || {};
  r.checks = { two: R.length === 2, frames: R.every(x => x.stats.frames > 5 && x.stats.p95 > 0 && x.cpuMs.p50 != null && x.drawCalls > 0), rec: !!r.rep?.recommend30?.profile, modal: !!r.modal,
    restored: S.profile === 'medium' && S.fpsLimit === 45 && S.dynRes === true && S.energySaver === 'auto' };
  r.errors = errs; r.pass = !r.fail && !errs.length && Object.values(r.checks).every(Boolean);
  fs.writeFileSync(path.join(OUT, 'bench90.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify({ ...r, rep: { gpu: r.rep?.gpu, results: R.map(x => ({ p: x.profile, s: x.stats, cpu: x.cpuMs, dc: x.drawCalls })) , rec: r.rep?.recommend30 } }));
  await b.close(); process.exit(r.pass ? 0 : 1);
})();

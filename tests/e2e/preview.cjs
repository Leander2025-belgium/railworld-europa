// Screenshot van world-preview.html: node tests/e2e/preview.cjs <uitvoer.png> '<querystring>'
const { chromium } = require('playwright');
const { serve, BASE } = require('./serve.cjs');
(async () => {
  const [out, qs] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } }); await serve(ctx); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'tests/e2e/world-preview.html?' + qs);
  await p.waitForFunction(() => window.__state && window.__state.loaded && window.__state.loaded.queue === 0 && window.__state.loaded.n > 4, null, { timeout: 240000, polling: 500 }).catch(() => errs.push('time-out laden'));
  await p.waitForTimeout(1500); const ft = await p.evaluate(() => new Promise(r => { const t0 = performance.now(); let n = 0; const f = () => { if (++n < 5) requestAnimationFrame(f); else r((performance.now() - t0) / 5); }; requestAnimationFrame(f); })); console.log('frame ms', Math.round(ft), JSON.stringify(await p.evaluate(() => window.__state.info))); await p.screenshot({ path: out, timeout: 600000 });
  console.log(JSON.stringify(await p.evaluate(() => window.__state)), errs.length ? errs.join('\n') : 'GEEN FOUTEN'); await b.close();
})();

// E2E (9.0): Control Center 3.0 onder `python3 -m http.server`: dekking/datakwaliteit uit statische bestanden + live prestaties uit een spel in een tweede tabblad.
const { chromium } = require('playwright'); const { ROOT } = require('./serve.cjs'); const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', BASE = 'http://localhost:8092/'; const srv = spawn('python3', ['-m', 'http.server', '8092', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const cc = await ctx.newPage(); const errs = []; cc.on('pageerror', e => errs.push(e.message)); await cc.goto(BASE + 'tools/control/index.html?nosw');
  await cc.waitForFunction(() => document.querySelectorAll('#qa tr').length > 10, null, { timeout: 60000 });
  const game = await ctx.newPage(); game.on('pageerror', e => errs.push('game: ' + e.message)); await game.goto(BASE + 'index.html?nosw'); await game.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await game.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'koeln-dortmund', time: 11 * 3600, season: 'summer', weather: 'clear', traffic: true, events: false });
  await game.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  await cc.waitForFunction(() => /FPS/.test(document.querySelector('#live').textContent), null, { timeout: 120000 }).catch(() => errs.push('geen live data'));
  const r = await cc.evaluate(() => ({ cards: [...document.querySelectorAll('#cov .card')].map(c => c.innerText.replace(/\n/g, ' | ')), qaRows: document.querySelectorAll('#qa tr').length - 1, live: document.querySelector('#live').innerText.replace(/\n/g, ' | ').slice(0, 400) }));
  await cc.screenshot({ path: path.join(OUT, 'control_center.png'), fullPage: false }).catch(() => { });
  r.errors = errs.filter(e => !/api\//.test(e)); r.pass = r.qaRows === 70 && r.cards.length >= 5 && /FPS/.test(r.live) && !r.errors.length;
  fs.writeFileSync(path.join(OUT, 'cc90.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r)); await b.close(); srv.kill(); process.exit(r.pass ? 0 : 1);
})();

// E2E (9.0): Oostende → München zonder hoofdmenu: doorlopende reis Oostende–Brussel–Keulen–Frankfurt, in Frankfurt (Main) Hbf
// overstappen (echte kopstation-overstap) op de doorlopende reis Frankfurt–Würzburg–Nürnberg–München. Zelfde sessie, geen herladen.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1000, height: 600 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  const J = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/journeys.json'), 'utf8')).journeys; const j1 = J.find(x => x.id === 'reis:oostende-frankfurt');
  const last = j1.start[j1.start.length - 1];
  await p.evaluate(([st]) => window.__app.start({ mode: 'driver', route: 'reis:oostende-frankfurt', from: st, dir: -1, time: 10 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: true, events: false }), [last.id]);
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
  const r = { first: await p.evaluate(() => ({ route: window.__game.route.data.id, st: window.__game.startStation?.name, km: +(window.__game.route.L / 1000).toFixed(0) })) };
  await p.waitForFunction(() => !document.querySelector('#btnTransfer').hidden, null, { timeout: 60000, polling: 500 }).catch(() => errs.push('geen overstapknop'));
  await p.click('#btnTransfer'); await p.waitForSelector('#modal .answer[data-i]'); r.options = await p.$$eval('#modal .answer[data-i]', a => a.map(x => x.textContent.trim().replace(/\s+/g, ' ')));
  await p.screenshot({ path: path.join(OUT, 'xfer90_frankfurt_menu.png') });
  const pick = r.options.findIndex(o => /München/.test(o) && /Würzburg/.test(o)); await p.click(`#modal .answer[data-i="${Math.max(0, pick)}"]`);
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.route?.data?.id === 'reis:frankfurt-muenchen', null, { timeout: 400000, polling: 1000 }).catch(() => errs.push('overstap niet uitgevoerd'));
  await p.waitForTimeout(3000); r.second = await p.evaluate(() => ({ route: window.__game.route.data.id, st: window.__game.startStation?.name, to: window.__game.route.data.stations.at(-1).name, km: +(window.__game.route.L / 1000).toFixed(0), chain: window.__app.journey }));
  await p.screenshot({ path: path.join(OUT, 'xfer90_after.png') }); r.errors = errs;
  r.pass = pick >= 0 && r.second.route === 'reis:frankfurt-muenchen' && /Frankfurt/.test(r.second.st || '') && /München/.test(r.second.to) && !errs.length;
  fs.writeFileSync(path.join(OUT, 'xfer90.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();

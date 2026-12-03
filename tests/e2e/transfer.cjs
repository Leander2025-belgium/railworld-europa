// E2E (5.0): doorreizen zonder hoofdmenu. Start als machinist op Oostende–Brussel in Brussel-Zuid, opent de overstapknop,
// kiest de aansluiting naar Keulen en controleert dat de nieuwe route draait (zelfde sessie, geen herladen van de pagina).
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  const SRC = process.env.XFER_FROM || 'brussel-zuid';
  await p.evaluate((st) => window.__app.start({ mode: 'driver', route: 'oostende-brussel', from: st, dir: -1, time: 10 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: true, events: false }), SRC);
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 }); const g1 = await p.evaluate(() => window.__game.route.data.id);
  await p.waitForFunction(() => !document.querySelector('#btnTransfer').hidden, null, { timeout: 60000, polling: 500 });
  const label = await p.textContent('#btnTransfer'); await p.screenshot({ path: out + '/xfer_1_button.png' });
  await p.click('#btnTransfer'); await p.waitForSelector('#modal .answer[data-i]'); const options = await p.$$eval('#modal .answer[data-i]', a => a.map(x => x.textContent.trim()));
  await p.screenshot({ path: out + '/xfer_2_menu.png' });
  const pick = options.findIndex(o => /K(ö|oe)ln/.test(o)); await p.click(`#modal .answer[data-i="${Math.max(0, pick)}"]`);
  try { await p.waitForFunction((r) => window.__game && window.__game.running && window.__game.route?.data?.id !== r, g1, { timeout: 300000, polling: 1000 }); } catch (e) { console.log("TIMEOUT", JSON.stringify({ errs, st: await p.evaluate(() => ({ running: window.__game?.running, route: window.__game?.route?.data?.id, toasts: document.querySelector("#toasts")?.innerText, screen: [...document.querySelectorAll(".screen")].filter(x => !x.hidden).map(x => x.id) })) })); }
  await p.waitForTimeout(3000); const g2 = await p.evaluate(() => ({ route: window.__game.route.data.id, st: window.__game.startStation?.name, train: window.__game.playerTrain?.id, journey: window.__app.journey }));
  await p.screenshot({ path: out + '/xfer_3_after.png' });
  const ok = g1 === 'oostende-brussel' && g2.route === 'brussel-koeln' && /Brussel-Zuid|Bruxelles-Midi/.test(g2.st || '') && errs.length === 0;
  console.log(JSON.stringify({ before: g1, button: label, options, after: g2, errors: errs.slice(0, 5), ok })); await b.close(); process.exit(ok ? 0 : 1);
})();

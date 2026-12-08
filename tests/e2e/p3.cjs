// E2E (7.2, P3): uitdagingenscherm, scenario-editor (opslaan + export), livrei-editor (eigen livrei -> procedureel model in de rit),
// uitdaging spelen (doelen verschijnen in het eindrapport), fotomodus (filter + opgeslagen PNG). Gebruik: node p3.cjs <uitmap>
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const fs = require('fs');
(async () => {
  const out = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 700 }, acceptDownloads: true }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 }); const R = {};
  // 1. uitdagingen
  await p.click('#btnChallenges'); await p.waitForSelector('#p3Screen:not([hidden]) .p3card'); R.challengeCards = await p.$$eval('.p3card', x => x.length); await p.screenshot({ path: out + '/p3_challenges.png' });
  // 2. scenario-editor: nieuw, opslaan, export
  await p.click('#p3New'); await p.waitForSelector('#eName'); await p.fill('#eName', 'E2E-scenario'); await p.fill('[data-goal="minTotal"]', '55'); await p.screenshot({ path: out + '/p3_editor.png' });
  await p.click('#eSave'); R.saved = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.scenarios') || '[]').map(s => ({ name: s.name, route: s.route, from: s.from, goals: s.goals })));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#eExp')]); const jp = out + '/p3_scenario.json'; await dl.saveAs(jp); R.exportFormat = JSON.parse(fs.readFileSync(jp, 'utf8')).format;
  // 3. livrei-editor
  await p.click('[data-back]:visible'); await p.click('#btnLivEd'); await p.waitForSelector('#lTrain'); await p.selectOption('#lTrain', 'ice4');
  await p.waitForSelector('[data-p="nacht"]'); await p.click('[data-p="nacht"]'); await p.click('#lSave'); await p.screenshot({ path: out + '/p3_livery.png' });
  R.livery = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.liveries') || '{}').ice4);
  // 4. rit met eigen livrei: geen GLB-rijtuigen, romp in de eigen kleur
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'brugge-blankenberge', trainId: 'ice4', from: 'brugge', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true }));
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 });
  R.liveryRide = await p.evaluate(() => { const g = window.__game; const v = g.views.get(g.playerTrain.id) || [...g.views.values()][0]; let glb = 0; v.root.traverse(o => { if (o.name === 'glb') glb++; }); return { spec: g.playerTrain.spec.livery.body, custom: !!g.playerTrain.spec.customLivery, glbNodes: glb }; });
  await p.evaluate(() => window.__game.setCam('chase')); await p.waitForTimeout(3000); await p.screenshot({ path: out + '/p3_livery_ride.png' });
  // 5. fotomodus: filter zwart-wit + vignet, foto opslaan
  await p.evaluate(() => window.__game.setCam('photo')); await p.waitForTimeout(1500); await p.keyboard.press('Digit4'); await p.keyboard.press('Digit0'); await p.waitForTimeout(800);
  R.photoFilter = await p.evaluate(() => document.getElementById('gl').style.filter); R.photoBar = await p.evaluate(() => getComputedStyle(document.getElementById('photoBar')).display);
  await p.screenshot({ path: out + '/p3_photo_ui.png' });
  const [pd] = await Promise.all([p.waitForEvent('download'), p.keyboard.press('Enter')]); await pd.saveAs(out + '/p3_photo_saved.png'); R.photoBytes = fs.statSync(out + '/p3_photo_saved.png').size;
  // 6. uitdaging spelen en afronden met een (gesimuleerd) rapport -> doelen in het eindrapport
  await p.evaluate(() => { window.__game.running = false; }); await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.click('#btnChallenges'); await p.waitForSelector('[data-play="ch-polder"]'); await p.click('[data-play="ch-polder"]');
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 });
  R.challengeCfg = await p.evaluate(() => ({ route: window.__game.route.data.id, train: window.__game.playerTrain?.spec.id, scenario: window.__game.cfg.scenario?.id }));
  await p.evaluate(() => { const g = window.__game; window.__app.finishDrive({ report: { km: 3, punct: 100, accuracy: 85, safety: 100, energy: 90, comfort: 95, total: 92, kwh: 40, xp: 10, pay: 5, stops: [{ name: 'X', delay: 0, err: 1 }], events: [], stars: 3 }, sim: g.playerTrain, exam: null }); });
  await p.waitForSelector('.scenRes'); R.goalResult = await p.$eval('.scenRes', e => e.innerText); await p.screenshot({ path: out + '/p3_challenge_result.png' });
  R.best = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.challengeBest') || '{}')['ch-polder']);
  R.errors = errs.slice(0, 8);
  R.ok = R.challengeCards >= 8 && R.saved.some(s => s.name === 'E2E-scenario' && s.goals.minTotal === 55) && R.exportFormat === 'railworld-scenario' && R.livery?.body === '#1c1f2b' && R.liveryRide.custom && R.liveryRide.glbNodes === 0 && R.liveryRide.spec === '#1c1f2b'
    && /grayscale/.test(R.photoFilter) && R.photoBar === 'flex' && R.photoBytes > 20000 && R.challengeCfg.scenario === 'ch-polder' && /gehaald/i.test(R.goalResult) && R.best?.ok && errs.length === 0;
  console.log(JSON.stringify(R, null, 1)); await b.close(); process.exit(R.ok ? 0 : 1);
})();

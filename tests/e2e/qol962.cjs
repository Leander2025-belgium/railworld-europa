// 9.6.2 e2e: hoofdmenu 9.6.2, laadscherm met ritgegevens, recente ritten, bevestiging bij verlaten, HUD-grootte, omroepwachtrij in passagiersmodus.
// Gebruik: NODE_PATH=... node tests/e2e/qol962.cjs <uitmap>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', 1); localStorage.removeItem('rw.recent.v1'); localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, subtitles: true, renderer: 'webgl2', tutorialSeen: true, hudScale: 1.25 })); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 }); await p.waitForTimeout(2500);
  const ver = await p.evaluate(() => document.querySelector('.ver .pill')?.textContent); step('menuversie', ver, ver === require('../../package.json').version.replace(/\.0$/, ''));
  await shotChecked(p, path.join(OUT, 'qol_menu.png'));
  const hudScale = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hudScale').trim()); step('hudScale', hudScale, hudScale === '1.25');
  // rit starten (passagier Oostende → Brugge) en het laadscherm vastleggen
  await p.evaluate(async () => { await window.__app.selectRoute('oostende-brussel'); window.__app.start({ mode: 'passenger', route: 'oostende-brussel', from: 'oostende', to: 'brugge', dest: 'brugge', dir: 1, time: 8 * 3600 + 48 * 60, season: 'summer', weather: 'lightRain', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, world: 'offline' }); });
  await p.waitForFunction(() => !document.getElementById('loading').hidden && document.getElementById('loadRide').textContent.length > 5, null, { timeout: 60000 });
  const lr = await p.evaluate(() => document.getElementById('loadRide').innerText.replace(/\s+/g, ' ')); step('laadscherm', lr, /Oostende → Brugge/.test(lr) && /2\d(\.\d)? km/.test(lr));
  await shotChecked(p, path.join(OUT, 'qol_loading.png'));
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.recent.v1') || '[]')); step('recent opgeslagen', rec.map(r => r.route + '/' + r.mode), rec.length === 1 && rec[0].route === 'oostende-brussel');
  // omroepen: wachten tot de wachtrij iets afspeelde (spel-tijd), geen overlap
  // echte vertrekker uit Oostende (eerste vertrek op het bord); de speler stapt in (zelfde als instappen via de deur) en rijdt mee
  const ann = await p.evaluate(async () => { const g = window.__game, A = window.__audio, t0 = g.time; const dep = g.boardDepartures('oostende', 3600, 4)[0]; g.timeScale = 6; const start = performance.now(); let boarded = false;
    while (performance.now() - start < 900000) { const sim = dep && g.trainById(dep.trainId); const stPlayed = (A._ann?.log || []).some(x => x[0] === 'play' && x[2] === 'station'); if (!boarded && sim && sim.state === 'dwell' && g.views.get(sim.id) && (stPlayed || g.time - t0 > 150)) { if (g.enterTrainAt(sim, 1)) { g.passengerTrain = sim; g.updateInsideVisibility?.(); boarded = true; } }
      const plays = (A._ann?.log || []).filter(x => x[0] === 'play'); if (boarded && plays.some(x => x[2] === 'train') && g.time - t0 > 60) break; if (g.time - t0 > 1800) break; await new Promise(r => setTimeout(r, 2000)); }
    g.timeScale = 1; return { dep: dep && [dep.train, dep.dest, Math.round(dep.time - t0)], boarded, log: (A._ann?.log || []).slice(-16), gameSec: Math.round(g.time - t0) }; });
  console.log('omroeplog', JSON.stringify(ann));
  const plays = ann.log.filter(x => x[0] === 'play'), keys = plays.map(x => x[1]); step('omroepen', { boarded: ann.boarded, plays: plays.map(x => x[2] + ':' + x[1]) }, ann.boarded && plays.some(x => x[2] === 'station') && plays.some(x => x[2] === 'train') && new Set(keys).size === keys.length);
  // bevestiging bij verlaten
  await p.evaluate(() => { window.__app.savedAt = performance.now() - 120000; window.__app.ui.pauseMenu(); }); await p.click('#pMenu');
  const modal = await p.evaluate(() => ({ save: !!document.getElementById('lvSave'), go: !!document.getElementById('lvGo'), back: !!document.getElementById('lvBack'), txt: document.querySelector('#modal h3')?.textContent }));
  step('verlaatbevestiging', modal, modal.save && modal.go && modal.back);
  await shotChecked(p, path.join(OUT, 'qol_leave.png'));
  await p.click('#lvBack'); const back = await p.evaluate(() => !!document.getElementById('pRes')); step('terug naar pauzemenu', back, back);
  await p.evaluate(() => { document.getElementById('pRes').click(); });
  // opslaan → niet meer 'unsaved'
  const uns = await p.evaluate(() => { window.__app.saveTo('auto', true); return window.__app.unsaved(); }); step('na opslaan niet onopgeslagen', uns, uns === false);
  // herladen → recente ritten in het menu
  await p.evaluate(() => { window.__app._leaving = true; }); await p.reload(); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 }); await p.waitForTimeout(2500);
  const mr = await p.evaluate(() => ({ hidden: document.getElementById('menuRecent').hidden, n: document.querySelectorAll('#menuRecent .recentRide').length, txt: document.getElementById('menuRecent').innerText.replace(/\s+/g, ' ').slice(0, 160), cont: !document.getElementById('btnContinue').hidden }));
  step('menu: recente ritten + verder spelen', mr, !mr.hidden && mr.n === 1 && mr.cont);
  await shotChecked(p, path.join(OUT, 'qol_menu_recent.png'));
  step('JS-fouten', errs.slice(0, 5), errs.length === 0);
  res.fail = fail; fs.writeFileSync(path.join(OUT, 'qol962.json'), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

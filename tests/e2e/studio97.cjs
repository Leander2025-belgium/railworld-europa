// 9.7 Studio e2e: scenario-editor met weerscenario, verstoring, eigen dienst en eigen dienstregeling via de echte UI;
// validatie (fout blokkeert opslaan), undo/redo, opslaan + spelen, en in het spel nagaan dat alles echt werkt.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs'); const OUT = process.argv[2] || 'out-studio97';
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true })); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(async () => { await window.__app.selectRoute('oostende-brussel'); }); await p.evaluate(async () => { const { scenarioEditor } = await import('./src/ui/p3.js'); await scenarioEditor(window.__app.ui); });
  await p.waitForSelector('#stAddW'); await p.selectOption('#eTrain', 'nmbs_am08').catch(() => {}); await p.selectOption('#eFrom', 'oostende'); await p.selectOption('#eTo', 'gent-sint-pieters'); await p.fill('#eName', 'Studio e2e'); await p.dispatchEvent('#eTo', 'change');
  await p.click('#stAddW'); await p.fill('.st-w .w-at', '0'); await p.selectOption('.st-w .w-type', 'snow'); await p.dispatchEvent('.st-w .w-type', 'change');
  await p.click('#stAddD'); await p.fill('.st-d .d-at', '0'); await p.fill('.st-d .d-km', '12'); await p.fill('.st-d .d-v', '40'); await p.dispatchEvent('.st-d .d-v', 'change');
  await p.click('#stAddS'); await p.evaluate(() => { const r = document.querySelector('.st-s'); r.querySelector('.s-time').value = '09:20'; r.querySelectorAll('.s-stop').forEach(c => c.checked = ['oostende', 'brugge', 'gent-sint-pieters'].includes(c.value)); r.querySelector('.s-time').dispatchEvent(new Event('change', { bubbles: true })); });
  await p.check('#spOn'); await p.dispatchEvent('#spOn', 'change'); await p.waitForSelector('.sp-stop');
  await p.evaluate(() => { document.querySelectorAll('.sp-stop').forEach(c => c.checked = ['brugge'].includes(c.value)); const d = document.getElementById('spDwell'); d.value = '90'; d.dispatchEvent(new Event('change', { bubbles: true })); });
  const val = await p.evaluate(() => document.getElementById('stVal').innerText); step('validatie: geldig scenario', val, /geldig/.test(val));
  // fout: verstoring buiten het traject → opslaan geblokkeerd
  await p.fill('.st-d .d-km', '900'); await p.dispatchEvent('.st-d .d-km', 'change'); const v2 = await p.evaluate(() => document.getElementById('stVal').innerText);
  await p.click('#eSave'); const saved0 = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.scenarios') || '[]').length); step('fout getoond en opslaan geblokkeerd', { v2, saved0 }, /buiten het traject/.test(v2) && saved0 === 0);
  // undo herstelt km 12, redo zet 900 terug, nog eens undo
  await p.click('#stUndo'); const u = await p.$eval('.st-d .d-km', e => e.value); await p.click('#stRedo'); const r = await p.$eval('.st-d .d-km', e => e.value); await p.click('#stUndo'); const u2 = await p.$eval('.st-d .d-km', e => e.value);
  step('ongedaan maken / opnieuw', { u, r, u2 }, u === '12' && r === '900' && u2 === '12');
  await shotChecked(p, path.join(OUT, 'studio97_editor.png'));
  await p.click('#eSave'); const sc = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.scenarios') || '[]').find(x => x.name === 'Studio e2e'));
  step('opgeslagen als v2-scenario', sc && { w: sc.weatherPlan, d: sc.disruptions, s: sc.services, sp: sc.stopPlan }, !!sc && sc.weatherPlan[0]?.type === 'snow' && sc.disruptions[0]?.km === 12 && sc.services[0]?.stops.length === 3 && sc.stopPlan?.stops.join() === 'brugge' && sc.stopPlan.dwell === 90);
  await p.click('#ePlay');
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.playerTrain, null, { timeout: 600000, polling: 1000 });
  await p.waitForTimeout(3000);
  const g = await p.evaluate(() => { const g = window.__game; return { wx: g.weather.type, log: g.studioLog, tsr: g.ctx.tsr.filter(e => e.scripted).map(e => ({ s0: Math.round(e.s0), v: e.v })), usr: g.runs.filter(r => r.lineId === 'USR1').map(r => ({ id: r.id, dep: r.stops[0].dep, stops: r.stops.map(s => s.station) })), stops: g.playerRun.stops.map(s => [s.station, s.dep && s.arr ? s.dep - s.arr : null]) }; });
  step('in het spel: sneeuw, snelheidsbeperking km 12, eigen dienst, eigen haltes (90 s)', g, g.wx === 'snow' && g.tsr.some(e => Math.abs(e.s0 - 12000) < 2 && e.v === 40) && g.usr.length === 2 && g.usr[1].dep - g.usr[0].dep === 3600 && g.usr[0].stops.length === 3 && g.stops.map(s => s[0]).join() === 'oostende,brugge,gent-sint-pieters' && g.stops[1][1] === 90);
  await shotChecked(p, path.join(OUT, 'studio97_in_spel.png'));
  res.errors = errs; step('geen JS-fouten', errs.slice(0, 5), errs.length === 0);
  fs.writeFileSync(path.join(OUT, 'studio97.json'), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

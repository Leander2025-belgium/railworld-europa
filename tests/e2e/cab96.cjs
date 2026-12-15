// 9.6 Cab 6.0: statusscherm (MFD2) in de taal van het land + storingsdiagnose, in de echte game.
// Per trein: normaal (geen storingen), pantograaf neer + tractie (storing) en noodrem. Schermen worden rechtstreeks uit
// het canvas van het cabinescherm gelezen + een schermafdruk van de cabine.
// Gebruik: NODE_PATH=... node tests/e2e/cab96.cjs <uitmap> [route:trein:vanaf,...]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
const SC = (process.argv[3] || 'oostende-brussel:nmbs_m7:oostende,brussel-koeln:ice406:brussel-zuid,paris-lille:tgv_duplex:paris-nord').split(',').map(s => s.split(':'));
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const res = []; let fail = 0;
  for (const [route, train, from] of SC) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, tutorialSeen: true })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
    await p.evaluate(() => { const g = window.__game; g.setCam('cab'); g.cam.yaw = 0; g.cam.pitch = -0.35; }); await p.waitForTimeout(5000);
    const grab = async (tag) => { const r = await p.evaluate(() => { const c = window.__game.cab; if (!c || !c.mfd2) return null; return { png: c.mfd2.cv.toDataURL('image/png'), faults: (c.faults || []).map(f => f.key || f), country: c.spec.country }; });
      if (r) fs.writeFileSync(path.join(OUT, `status_${train}_${tag}.png`), Buffer.from(r.png.split(',')[1], 'base64')); return r && { faults: r.faults, country: r.country }; };
    const out = { route, train, normaal: await grab('normaal') };
    // GSM-R: seinpost oproepen, antwoord komt na ~3 s uit de echte toestand
    await p.evaluate(() => window.__game.driverAction('gsmrCall')); await p.waitForFunction(() => window.__game.radio?.log.some(m => m.from === 'post'), null, { timeout: 90000, polling: 500 }).catch(() => {}); await p.waitForTimeout(1500);
    const gs = await p.evaluate(() => { const c = window.__game.cab, R = window.__game.radio; return { png: c?.gsmr ? c.gsmr.cv.toDataURL('image/png') : null, log: R ? R.log.map(m => m.from + ': ' + m.text) : [] }; });
    if (gs.png) fs.writeFileSync(path.join(OUT, `gsmr_${train}.png`), Buffer.from(gs.png.split(',')[1], 'base64')); out.gsmr = gs.log; if (!gs.png || !gs.log.some(l => l.startsWith('post:'))) fail++;
    await p.screenshot({ path: path.join(OUT, `cabine_${train}.png`) });
    if (out.normaal) {
      await p.evaluate(() => { const g = window.__game; g.driverAction('panto'); g.D.traction = 0.5; g.D.brake = 0; }); await p.waitForTimeout(2500); out.pantoNeer = await grab('panto_neer');
      await p.evaluate(() => { const g = window.__game; g.D.traction = 0; g.driverAction('emergency'); }); await p.waitForTimeout(2500); out.noodrem = await grab('noodrem');
      if (out.normaal.faults.length) fail++; if (!out.pantoNeer.faults.length) fail++; if (!out.noodrem.faults.length) fail++;
    } else out.opm = 'geen statusscherm (mfd2) in deze cabine';
    out.fouten = errs.slice(0, 3); if (errs.length) fail++; res.push(out); console.log(JSON.stringify(out)); await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'cab96.json'), JSON.stringify({ res, fail }, null, 1)); console.log(fail ? 'MISLUKT ' + fail : 'OK'); await b.close(); process.exit(fail ? 1 : 0);
})();

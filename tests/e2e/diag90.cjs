// E2E (9.0): diagnosescherm. 1) hoofdmenu → Diagnose → volledige installatie: 0 ontbrekende bestanden. 2) rit Oostende–Brussel, F6:
// wereldgegevens (gebouwen, bomen, gras, stations, fototexturen) worden getoond. 3) wereldpakketten: herkent de lokale installatie.
// Gebruik: node diag90.cjs <uitvoermap> [route]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', id = process.argv[3] || 'oostende-brussel'; fs.mkdirSync(OUT, { recursive: true });
  const IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { id };
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.click('#btnDiag'); await p.waitForSelector('#dgFull'); await p.click('#dgFull');
    await p.waitForFunction(() => /Installatie (✅|⚠)/.test(document.getElementById('dgBody')?.textContent || ''), null, { timeout: 600000, polling: 1000 });
    r.menu = await p.evaluate(() => document.getElementById('dgBody').textContent.match(/Installatie[^A-Z]*/)[0].slice(0, 80)); await p.screenshot({ path: path.join(OUT, 'diag90_1_menu.png') });
    await p.click('#dgClose');
    // wereldpakketten
    await p.click('#btnPacks'); await p.waitForFunction(() => /aanwezig in deze installatie|ontbreken/.test(document.getElementById('packsBody')?.textContent || ''), null, { timeout: 300000, polling: 1000 });
    r.packs = await p.evaluate(() => { const t = document.getElementById('packsBody').textContent; return { allLocal: t.includes('Alle wereldgegevens staan in deze installatie'), rows: (t.match(/aanwezig in deze installatie/g) || []).length }; });
    await p.screenshot({ path: path.join(OUT, 'diag90_2_packs.png') });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: id, from: IDX.find(x => x.id === id).start[0].id, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 });
    await p.waitForFunction(() => [...window.__game.world.chunks.values()].filter(c => c.ready).length >= 6, null, { timeout: 600000, polling: 1000 });
    await p.keyboard.press('F6'); await p.waitForFunction(() => /Huidige wereld/.test(document.getElementById('dgBody')?.textContent || '') && /Installatie (✅|⚠)/.test(document.getElementById('dgBody').textContent), null, { timeout: 600000, polling: 1000 });
    r.world = await p.evaluate(async () => { const m = await import('./src/ui/diagnostics.js'); return m.worldInfo(window.__game); });
    await p.screenshot({ path: path.join(OUT, 'diag90_3_world.png'), fullPage: false });
  } catch (e) { r.fail = e.message.slice(0, 300); }
  const W = r.world || {};
  r.checks = { installComplete: /✅ compleet/.test(r.menu || ''), packsLocal: !!r.packs?.allLocal, buildings: W.buildings > 50, trees: W.trees > 100, stations: W.stationsBuilt > 0, landuse: !!W.landuse && !!W.osmObjects };
  r.errors = errs; r.pass = !r.fail && !errs.length && Object.values(r.checks).every(Boolean);
  console.log(JSON.stringify({ ...r, world: { ...W, emptyChunks: (W.emptyChunks || []).length } })); await b.close(); process.exit(r.pass ? 0 : 1);
})();

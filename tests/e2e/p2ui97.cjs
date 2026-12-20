// 9.7 P2 — UI-test in de echte game: Maatschappij (oprichten, kopen, dienst, personeel, 7 dagen via de knoppen),
// RailPhone-apps Dienstrooster, Bedrijf, Ik (inventaris: eten, kleding op de avatar), Agenda (afspraak toevoegen),
// Reishistoriek en Statistieken tonen echte gegevens. Gebruik: NODE_PATH=... node tests/e2e/p2ui97.cjs <uitmap>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || 'out-p2ui97';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (sessionStorage.getItem('p2')) return; sessionStorage.setItem('p2', '1');
    localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, subtitles: true, renderer: 'webgl2', tutorialSeen: true }));
    localStorage.removeItem('rw.company'); localStorage.removeItem('rw.life'); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  p.on('dialog', d => d.accept());
  let fail = 0; const res = { steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  // 1. Maatschappij via het hoofdmenu
  await p.click('#btnCompany'); await p.fill('#coName', 'Kustlijn Spoor'); await p.click('#coNew');
  await p.click('[data-cotab="fleet"]'); await p.selectOption('#coSpec', 'nmbs_am08'); await p.click('#coBuy'); await p.selectOption('#coDepot', 'BE'); await p.click('#coBuildDepot');
  await p.click('[data-cotab="services"]'); await p.selectOption('#coRoute', 'brussel-antwerpen'); await p.fill('#coPer', '6'); await p.click('#coAdd');
  await p.click('[data-cotab="staff"]'); for (const k of ['driver', 'conductor', 'mechanic', 'dispatcher']) { const sel = `[data-cohire="${k}"]:not([data-n="1"]):not([data-n="-1"])`; if (await p.$(sel + ':not([disabled])')) await p.click(sel); }
  await p.click('#coWeek'); await p.click('[data-cotab="finance"]');
  const c1 = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('rw.company')); return { name: c.name, day: c.day, fleet: c.fleet.length, services: c.services.length, staff: c.staff, hist: c.history.length, trips: c.history.reduce((a, d) => a + d.trips, 0), pax: c.history.reduce((a, d) => a + d.pax, 0), rows: document.querySelectorAll('#coBody table tr').length }; });
  step('maatschappij: oprichten, kopen, depot, dienst, personeel, 7 dagen', c1, c1.day === 8 && c1.fleet === 1 && c1.services === 1 && c1.hist === 7 && c1.trips > 50 && c1.pax > 1000 && c1.rows === 8);
  await shotChecked(p, path.join(OUT, 'p2_1_maatschappij.png'));
  // 2. RailPhone in een lopende rit (reizigersmodus)
  await p.evaluate(async () => { await window.__app.selectRoute('oostende-brussel'); window.__app.start({ mode: 'passenger', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false }); });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(3000);
  await p.evaluate(() => { const L = JSON.parse(localStorage.getItem('rw.life') || 'null') || { v: 1, energy: 80, food: 70, t: null, inv: {}, worn: {}, agenda: [], trips: [], days: 0 }; L.inv = { 'Croissant': 1, 'Regenjas': 1 }; localStorage.setItem('rw.life', JSON.stringify(L)); });
  const app = async (k) => { await p.evaluate((k) => window.__app.ui.phone(k), k); await p.waitForTimeout(300); return p.evaluate(() => document.querySelector('#phone .phbody')?.innerText || ''); };
  const home = await p.evaluate(() => { window.__app.ui.phone('home'); return [...document.querySelectorAll('#phone .rpApp')].map(b => b.dataset.app); });
  step('RailPhone-startscherm met nieuwe apps', home, ['roster', 'company', 'me', 'agenda', 'history', 'stats'].every(a => home.includes(a)));
  const co = await app('company'); step('app Bedrijf toont de maatschappij', co.slice(0, 120), /Kustlijn Spoor/.test(co) && /Dag 8/.test(co));
  await p.click('[data-rp="coday"]'); const co2 = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.company')).day); step('app Bedrijf: volgende dag', co2, co2 === 9);
  const ro = await app('roster'); step('app Dienstrooster zonder werkgever verwijst naar Loopbaan', ro.slice(0, 80), /werkgever/.test(ro));
  let me = await app('me'); step('app Ik: behoeften + inventaris', me.slice(0, 160), /Energie/.test(me) && /Croissant/.test(me) && /Regenjas/.test(me));
  const f0 = await p.evaluate(() => JSON.parse(localStorage.getItem('rw.life')).food);
  await p.click('[data-rp="lifeuse"][data-n="Croissant"]'); await p.click('[data-rp="lifeuse"][data-n="Regenjas"]');
  const L1 = await p.evaluate(() => { const L = JSON.parse(localStorage.getItem('rw.life')); return { food: L.food, inv: L.inv, worn: L.worn }; });
  step('eten + kleding dragen', { f0, ...L1 }, L1.food > f0 && !L1.inv.Croissant && L1.worn.coat === 'Regenjas');
  await p.evaluate(() => { const g = window.__game; g.setCam && g.setCam('tp'); }); await p.waitForTimeout(3000);
  const av = await p.evaluate(() => { const g = window.__game; return g.avatar ? '#' + g.avatar.children[0].material.color.getHexString() : null; });
  step('jaskleur op de avatar', av, av === null || av === '#f2c200');
  await app('agenda'); await p.fill('#agText', 'Lunch in Brugge'); await p.fill('#agHour', '13:00'); await p.click('[data-rp="lifeadd"]');
  const ag = await p.evaluate(() => document.querySelector('#phone .phbody').innerText); step('app Agenda: afspraak toegevoegd', ag.slice(0, 160), /Lunch in Brugge/.test(ag));
  const hi = await app('history'); step('app Reishistoriek', hi.slice(0, 80), /ritten/.test(hi));
  const stt = await app('stats'); step('app Statistieken met loopbaan + maatschappij', stt.slice(0, 200), /XP/.test(stt) && /Maatschappij/.test(stt));
  await shotChecked(p, path.join(OUT, 'p2_2_railphone_stats.png'));
  res.errors = errs; step('geen JS-fouten', errs.slice(0, 5), errs.length === 0);
  fs.writeFileSync(path.join(OUT, 'p2ui97.json'), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

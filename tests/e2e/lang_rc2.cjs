// RC2 Language Engine 3.0 — taal wisselen zonder herstart in de echte game (WebGL2, SwiftShader).
// Controleert: menu en instellingen wisselen meteen naar FR/DE/EN (geen paginaherlading), html lang, rijdende HUD wordt
// herbouwd in de nieuwe taal, bedragen in lokale notatie, geen JS-fouten. Gebruik: NODE_PATH=... node tests/e2e/lang_rc2.cjs <uitmap>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || 'out-lang-rc2';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (sessionStorage.getItem('lg')) return; sessionStorage.setItem('lg', '1');
    localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, subtitles: true, renderer: 'webgl2', tutorialSeen: true })); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(() => { window.__noReload = 1; });
  const menuTxt = () => p.evaluate(() => document.querySelector('#menu')?.innerText || '');
  const nl = await menuTxt();
  await p.click('#btnSettings'); await p.waitForSelector('#xLang');
  const want = { fr: [/Paramètres|Réglages/, /Caméra/, /Moteur graphique/], de: [/Einstellungen/, /Kamera/, /Grafik-Engine/], en: [/Settings/, /Camera/, /Graphics engine/] };
  for (const L of ['fr', 'de', 'en']) {
    await p.selectOption('#xLang', L); await p.waitForFunction((L) => document.documentElement.lang === L, L, { timeout: 15000 });
    await p.waitForTimeout(300);
    const s = await p.evaluate(() => ({ h: document.querySelector('#settingsScreen h2')?.innerText, body: document.querySelector('#settingsBody')?.innerText || '', reload: !window.__noReload, sel: document.querySelector('#xLang')?.value, saved: JSON.parse(localStorage.getItem('tsd2.settings')).lang }));
    const ok = !s.reload && s.sel === L && s.saved === L && want[L].every(r => r.test(s.h + '\n' + s.body)) && !/Grafische engine|Camerapreset/.test(s.body);
    step('instellingen live in ' + L, { h: s.h, reload: s.reload, saved: s.saved, sample: s.body.slice(0, 90) }, ok);
    await shotChecked(p, path.join(OUT, `lang_settings_${L}.png`));
  }
  await p.click('#settingsScreen [data-back]'); await p.waitForTimeout(300);
  const en = await menuTxt(); step('hoofdmenu na wissel (en) verschilt van nl', { nl: nl.slice(0, 60), en: en.slice(0, 60) }, en !== nl && en.length > 20);
  { /* RC2+: treinnamen/-beschrijvingen en routenamen met Nederlandse exoniemen volgen de taal (localizeFields) */
    const d = await p.evaluate(() => { const D = window.__app.data; const tr = D.trains.trains.find(t => t.id === 'br185') || D.trains.trains[0]; const r = D.index.find(x => /Liège|Luik/.test(x.name));
      return { train: tr.name, desc: tr.desc.slice(0, 50), json: JSON.parse(JSON.stringify(tr)).name, route: r && r.name, nl: r && r.nameNl, sel: document.querySelector('#sTrain, #trainSel, select[id*=rain]')?.selectedOptions?.[0]?.textContent || '' }; });
    step('treinen en routes in en (localizeFields)', d, !/Goederentrein/.test(d.train) && d.json === d.train && (!d.route || (/Liège/.test(d.route) && !/Luik/.test(d.route) && /Luik/.test(d.nl)))); }
  await shotChecked(p, path.join(OUT, 'lang_menu_en.png'));
  // rijdende HUD + RailPhone-bedragen: wissel tijdens de rit
  await p.evaluate(async () => { await window.__app.selectRoute('oostende-brussel'); window.__app.start({ mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_am08', from: 'oostende', dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear' }); });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(3000);
  for (const L of ['de', 'fr', 'nl', 'en']) {
    const r = await p.evaluate(async (L) => { const m = await import('/src/core/i18n.js'); const e = await import('/src/gameplay/economy.js'); await m.setLang(L); await new Promise(r => setTimeout(r, 400));
      return { lang: document.documentElement.lang, hud: !!document.querySelector('#hud .dhud, #hud [class*="dhud"]') || !!window.__app.ui.dhud, money: e.fmtEur(1234.5), reload: !window.__noReload, miss: m.i18nInfo().missingCount, keys: document.querySelector('#keyBar')?.innerText.replace(/\s+/g, ' ').slice(0, 160) || '' }; }, L);
    const moneyOk = { nl: /^€\s1\.234,50$/, fr: /^1\s234,50\s€$/, de: /^1\.234,50\s€$/, en: /^€1,234\.50$/ }[L].test(r.money.replace(/[\u00a0\u202f]/g, ' '));
    const kb = { nl: /Deuren.*Hoorn/, fr: /Portes.*Klaxon/, de: /Türen.*Horn/, en: /Doors.*Horn/ }[L].test(r.keys);
    step('rit: taal ' + L + ' zonder herstart (HUD, toetsenbalk, bedragen)', r, r.lang === L && r.hud && !r.reload && moneyOk && kb);
    await shotChecked(p, path.join(OUT, `lang_drive_${L}.png`));
  }
  step('geen JS-fouten', errs.slice(0, 5), errs.length === 0);
  res.pass = fail === 0; res.fail = fail; fs.writeFileSync(path.join(OUT, 'lang_rc2.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ pass: res.pass, fail })); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

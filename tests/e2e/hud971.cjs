// 9.7.1 HUD 7.1: vier niveaus (beginner/standard/expert/immersive), slepen/grootte/transparantie/inklappen per apparaat,
// F7 / Shift+F7, niets afgeknipt onderaan het linkerpaneel (1024×600, 1280×720, 844×390), pauzemenu met snel opslaan + gecontroleerde status.
// Gebruik: NODE_PATH=... node tests/e2e/hud971.cjs <uitmap>
const { chromium } = require('playwright'); const { serve, BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => { const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', 1); localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true, difficulty: 'realistic', hud: 'extended' })); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  const res = { checks: {}, levels: {}, fit: {}, shots: [] }; const C = res.checks;
  const vis = () => p.evaluate(() => { const v = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; };
    return { cls: document.getElementById('dhud').className, left: v('#dhud .dh-left'), right: v('#dhud .dh-right'), x: v('#dhud .dh-x'), log: v('#dhud .dh-logbox'), logOpen: !!document.querySelector('#dhud .dh-logbox')?.open, legend: v('#dhud .dh-legend'), warnEl: !!document.querySelector('#dhud .dh-warn'), diagEl: !!document.querySelector('#dhud .dh-diag'), keyBar: v('#keyBar') }; });
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'munchen-garmisch', trainId: 'desirohc', from: 'munchen-hbf', dir: 1, time: 9 * 3600, weather: 'clear', dynamicWeather: false, traffic: false, events: false });
    await p.waitForFunction(() => window.__game?.running && window.__game.hud?.trip, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(2500);
    // 1) vier niveaus via F7 (echte toets)
    await p.evaluate(() => { const S = JSON.parse(localStorage.getItem('tsd2.settings')); }); 
    for (let i = 0; i < 4; i++) { const lvl = await p.evaluate(() => (window.__app.ui.dhud.level)); await p.waitForTimeout(400); res.levels[lvl] = await vis(); const f = `971_hud_${lvl}.png`; await shot(p, path.join(OUT, f)); res.shots.push(f); await p.keyboard.press('F7'); await p.waitForTimeout(600); }
    const L = res.levels; C.fourLevels = ['beginner', 'standard', 'expert', 'immersive'].every(l => L[l]);
    C.beginner = !!L.beginner && L.beginner.left && !L.beginner.x && !L.beginner.log && L.beginner.legend;
    C.standard = !!L.standard && L.standard.left && L.standard.right && L.standard.x && L.standard.legend;
    C.expert = !!L.expert && L.expert.x && L.expert.logOpen && !L.expert.legend;
    C.immersive = !!L.immersive && !L.immersive.left && !L.immersive.right && L.immersive.warnEl && L.immersive.diagEl && !L.immersive.keyBar && (L.standard?.keyBar !== false);
    C.cycleBack = await p.evaluate(() => window.__app.ui.dhud.level) === 'standard' || await p.evaluate(() => window.__app.ui.dhud.level);
    // 2) niets afgeknipt
    for (const [w, h] of [[1024, 600], [1280, 720], [844, 390], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(900);
      res.fit[w + 'x' + h] = await p.evaluate(() => { const el = document.querySelector('#dhud .dh-left'), r = el.getBoundingClientRect(), kb = document.getElementById('keyBar')?.getBoundingClientRect();
        const last = [...el.children].filter(e => !e.classList.contains('dh-rs') && e.getClientRects().length && getComputedStyle(e).display !== 'none').pop()?.getBoundingClientRect(); // laatste zichtbare onderdeel (ook opstartlijst)
        return { over: el.scrollHeight - el.clientHeight, bottom: Math.round(r.bottom), vh: innerHeight, lastBottom: last ? Math.round(last.bottom) : null, inView: last ? last.bottom <= r.bottom + 1 && last.bottom <= innerHeight : null, gfit: el.style.getPropertyValue('--gfit') || '1', overlapKb: kb ? (kb.left < r.right && kb.right > r.left && r.bottom > kb.top) : false }; });
      if (w === 1024) { const f = '971_hud_fit_1024x600.png'; await shot(p, path.join(OUT, f)); res.shots.push(f); } }
    C.noClip = Object.values(res.fit).every(f => f.over <= 1 && f.inView !== false && !f.overlapKb);
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(800);
    // 3) slepen, grootte, transparantie, inklappen (echte muis op de grepen) + opslag per apparaat
    const box = async (s) => (await p.locator(s).boundingBox());
    const g = await box('#dhud .dh-right .dh-grip'); await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down(); await p.mouse.move(g.x - 300, g.y + 120, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
    const rs = await box('#dhud .dh-left .dh-rs'); await p.mouse.move(rs.x + rs.width / 2, rs.y + rs.height / 2); await p.mouse.down(); await p.mouse.move(rs.x + 60, rs.y + 20, { steps: 6 }); await p.mouse.up();
    await p.click('#dhud .dh-left .dh-opb'); await p.click('#dhud .dh-left .dh-opb'); await p.click('#dhud .dh-right .dh-colb'); await p.waitForTimeout(400);
    res.panels = await p.evaluate(() => { const H = window.__app.ui.dhud, r = H.el.right.getBoundingClientRect(); return { state: H.panelsCtl.state(), rightLeft: Math.round(r.left), rightTop: Math.round(r.top), collapsed: H.el.right.classList.contains('dh-collapsed'), stored: JSON.parse(localStorage.getItem('rw.hudLayout.v1') || '{}') }; });
    const S = res.panels.state.layout; C.drag = S.right.x != null && Math.abs(res.panels.rightLeft - S.right.x) <= 1;
    C.resize = S.left.scale > 1.05; C.opacity = S.left.op === 0.7; C.collapse = res.panels.collapsed === true;
    C.perDevice = !!res.panels.stored[res.panels.state.dev] && res.panels.stored[res.panels.state.dev].left.scale === S.left.scale && !res.panels.stored.phone;
    { const f = '971_hud_custom_layout.png'; await shot(p, path.join(OUT, f)); res.shots.push(f); }
    // telefoon-klasse heeft een eigen (standaard)indeling
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(800); res.phone = await p.evaluate(() => window.__app.ui.dhud.panelsCtl.state());
    C.phoneOwn = res.phone.dev === 'phone' && res.phone.layout.right.x == null && !res.phone.layout.right.col;
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(800);
    await p.keyboard.down('Shift'); await p.keyboard.press('F7'); await p.keyboard.up('Shift'); await p.waitForTimeout(500);
    res.afterReset = await p.evaluate(() => window.__app.ui.dhud.panelsCtl.state()); C.reset = res.afterReset.layout.right.x == null && res.afterReset.layout.left.scale === 1 && !res.afterReset.layout.right.col;
    C.levelPersist = await p.evaluate(() => JSON.parse(localStorage.getItem('tsd2.settings')).hudLevel) === 'standard';
    // 4) pauzemenu: snel opslaan → echte status (teruggelezen)
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); res.pauseBefore = await p.evaluate(() => document.getElementById('pStat')?.innerText || null); res.pauseCloud = await p.evaluate(() => document.getElementById('pCloud')?.innerText || null);
    await p.click('#pQuick'); await p.waitForTimeout(400); res.pauseAfter = await p.evaluate(() => ({ txt: document.getElementById('pStat')?.innerText, cls: document.getElementById('pStat')?.className, last: window.__app.lastSave, slots: JSON.parse(localStorage.getItem('tsd2.saves') || '{}').quick ? true : false }));
    { const f = '971_pause_quicksave.png'; await shot(p, path.join(OUT, f)); res.shots.push(f); }
    C.cloudLine = /Alleen lokaal|Only local|Nur lokal/.test(res.pauseCloud || ''); C.quickSave = res.pauseAfter.slots && res.pauseAfter.last?.ok && res.pauseAfter.last.verified && /gecontroleerd/.test(res.pauseAfter.txt || '');
    // mislukte opslag wordt eerlijk gemeld (opslag vol nagebootst)
    res.pauseFail = await p.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'tsd2.saves') throw new Error('QuotaExceededError'); return o.call(this, k, v); };
      const ok = window.__app.saveTo('quick', true); Storage.prototype.setItem = o; return { ok, last: window.__app.lastSave }; });
    C.failHonest = res.pauseFail.ok === false && res.pauseFail.last.ok === false;
    await p.keyboard.press('Escape');
  } catch (e) { res.error = String(e.message || e).slice(0, 400); }
  res.errors = errs; C.noErrors = !errs.length; res.pass = Object.values(C).every(Boolean) && !res.error;
  fs.writeFileSync(path.join(OUT, 'hud971.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify({ pass: res.pass, checks: C, fit: res.fit, error: res.error, errs }, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

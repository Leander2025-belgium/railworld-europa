// E2E (6.0): pijltjesbediening bij ALLE treintypes, met echte toetsaanslagen (Playwright keyboard) in de draaiende game.
// Per trein: ↑ verhoogt tractie, → verlaagt tractie, ↓ verhoogt rem, ← verlaagt rem, W werkt nog (WASD), spatie = noodrem;
// de toetsenbalk licht op, toont percentages en is klikbaar; de pagina scrolt niet; geen JS-fouten.
// Gebruik: node tests/e2e/keyboard.cjs <uitmap> [max-aantal-treinen] [vanaf-index]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', MAX = +(process.argv[3] || 999), OFF = +(process.argv[4] || 0); const JF = path.join(OUT, `keyboard${OFF ? '_' + OFF : ''}.json`);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 800, height: 480 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, sandbox: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  const trains = (await p.evaluate(() => (window.__app.data.trains.trains || window.__app.data.trains).map(t => ({ id: t.id, narrow: !!t.narrow, traction: t.traction })))).slice(OFF, OFF + MAX);
  const res = []; let shot = 0;
  const pct = () => p.evaluate(() => ({ ...(window.__game.ctlPct || { trac: 0, brake: 0 }), scroll: scrollY + document.documentElement.scrollTop }));
  // houdt een echte toets ingedrukt tot het effect zichtbaar is (SwiftShader haalt soms <1 fps), max 10 s; verzamelt oplichtende toetsen
  const hold = async (key, cond = null, ms = 10000) => { const lit = new Set(); const t0 = Date.now(); const base = await pct(); await p.keyboard.down(key);
    while (Date.now() - t0 < ms) { await p.waitForTimeout(300); (await p.evaluate(() => [...document.querySelectorAll('#keyBar .kbKey.on')].map(b => b.dataset.act))).forEach(a => lit.add(a)); if (cond && cond(await pct(), base) && Date.now() - t0 > 1200) break; if (!cond && Date.now() - t0 > 2500) break; }
    await p.keyboard.up(key); await p.waitForTimeout(1500); return [...lit]; };
  for (const tr of trains) {
    const route = tr.narrow ? 'albula' : 'brugge-blankenberge', from = tr.narrow ? 'chur' : 'brugge'; const r = { train: tr.id, kind: tr.traction };
    try {
      await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
      await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: tr.id, from, dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
      await p.waitForFunction(() => window.__game && window.__game.running && window.__game.ctlPct, null, { timeout: 300000, polling: 500 });
      await p.evaluate(() => window.__game.setCam('cab')); await p.mouse.click(500, 200); await p.waitForTimeout(500);
      // zorg voor vertrekklare toestand: rem los via ←, tractie 0
      await hold('ArrowLeft', (q) => q.brake < 0.01); const p0 = await pct();
      r.upLit = await hold('ArrowUp', (q, b) => q.trac > b.trac + 0.3); const p1 = await pct();
      await hold('ArrowRight', (q) => q.trac < 0.01); const p2 = await pct();
      r.downLit = await hold('ArrowDown', (q, b) => q.brake > b.brake + 0.3); const p3 = await pct();
      await hold('ArrowLeft', (q) => q.brake < 0.01); const p4 = await pct();
      await hold('KeyW', (q, b) => q.trac > b.trac + 0.15); const p5 = await pct(); await hold('KeyS', (q) => q.trac < 0.01);
      // muisklik op de toetsenbalk (Tractie +)
      const box = await p.locator('#keyBar .kbKey[data-act="tracUp"]').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); let clickLit = false;
      for (let i = 0; i < 30 && !(clickLit && (await pct()).trac > 0.1); i++) { await p.waitForTimeout(300); clickLit = clickLit || await p.evaluate(() => document.querySelector('#keyBar .kbKey[data-act="tracUp"]').classList.contains('on')); } await p.mouse.up(); const p6 = await pct();
      await p.keyboard.press('Space'); await p.waitForFunction(() => (window.__game.ctlPct || {}).brake > 0.99, null, { timeout: 15000, polling: 300 }).catch(() => {}); const p7 = await pct();
      const bar = await p.evaluate(() => ({ visible: !document.getElementById('keyBar').hidden, trac: document.getElementById('kbTrac').textContent, brake: document.getElementById('kbBrake').textContent, keys: [...document.querySelectorAll('#keyBar kbd')].map(k => k.textContent) }));
      Object.assign(r, { p0, p1, p2, p3, p4, p5, p6, p7, clickLit, bar });
      r.pass = p1.trac > p0.trac + 0.1 && p2.trac < p1.trac - 0.1 && p3.brake > p2.brake + 0.1 && p4.brake < p3.brake - 0.1 && p5.trac > p4.trac + 0.05 && p6.trac > 0.05 && clickLit && p7.brake > 0.99 &&
        r.upLit.includes('tracUp') && r.downLit.includes('brakeUp') && bar.visible && Math.max(p1.scroll, p3.scroll, p7.scroll) === 0;
      if (shot < 2) { await p.keyboard.down('ArrowUp'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `keys_${tr.id}.png`), timeout: 240000 }); await p.keyboard.up('ArrowUp'); shot++; }
    } catch (e) { r.pass = false; r.error = e.message.split('\n')[0]; }
    r.errors = errs.splice(0); if (r.errors.length) r.pass = false; res.push(r); fs.writeFileSync(JF, JSON.stringify(res, null, 1));
    console.error(JSON.stringify({ train: r.train, pass: r.pass, t: r.p1 && [r.p0.trac, r.p1.trac, r.p2.trac].map(x => +x.toFixed(2)), b: r.p3 && [r.p2.brake, r.p3.brake, r.p4.brake, r.p7.brake].map(x => +x.toFixed(2)), err: r.error || r.errors[0] }));
  }
  const ok = res.every(r => r.pass); 
  console.log(JSON.stringify({ ok, trains: res.length, passed: res.filter(r => r.pass).length, failed: res.filter(r => !r.pass).map(r => r.train) })); await b.close(); process.exit(ok ? 0 : 1);
})();

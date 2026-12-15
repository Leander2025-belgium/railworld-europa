// 9.6.1 schermafbeeldingen HUD 6.0 + noodremdiagnose (ook bruikbaar op 9.6 ter vergelijking: leest alleen de DOM).
// Scenario op een Duitse route (PZB): rijden op ~100 km/h → 1000 Hz-beïnvloeding (echte PZB-magneet-API van de cabine) →
// HUD toont de bewakingscurve als toegestane snelheid; daarna bewust niet remmen → echte PZB-dwangremming → diagnosepaneel
// → stilstand → Frei → hersteld. Opnamen op desktop, tablet en telefoon. Moeilijkheid via argv (beginner toont uitleg).
// Gebruik: NODE_PATH=... node tests/e2e/hud961.cjs <uitmap> [route] [trein] [moeilijkheid] [label]
const { chromium } = require('playwright'); const { serve, BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const OUT = process.argv[2] || '.', ROUTE = process.argv[3] || 'munchen-garmisch', TRAIN = process.argv[4] || 'desirohc', DIFF = process.argv[5] || 'realistic', LABEL = process.argv[6] || '961';
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((d) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true, hud: 'extended', difficulty: d })), DIFF);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  const res = { label: LABEL, route: ROUTE, train: TRAIN, diff: DIFF, shots: [], steps: {} };
  const snap = async (name) => { for (const [w, h, tag] of [[1366, 768, 'desktop'], [1024, 768, 'tablet'], [844, 390, 'phone']]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); const f = `${LABEL}_${DIFF}_${name}_${tag}.png`; await shot(p, path.join(OUT, f)); res.shots.push(f); } await p.setViewportSize({ width: 1366, height: 768 }); };
  const state = () => p.evaluate(() => { const g = window.__game, H = g.hud || {}, P = g.protection.pzb, q = (s) => document.querySelector(s);
    return { v: Math.round(H.v || 0), hudLimit: Math.round(H.limit || 0), pzbLimit: typeof P.limit === 'function' && Number.isFinite(P.limit()) ? Math.round(P.limit()) : null, emergency: !!P.emergency, restrictive: !!P.restrictive, lamps: P.lamps ? P.lamps() : null,
      dom: { lim: q('#dhud .dh-lim')?.textContent, limsrc: q('#dhud .dh-limsrc')?.textContent || null, auth: q('#dhud .dh-auth')?.innerText || null, target: q('#dhud .dh-target')?.innerText || null, adv: q('#dhud .dh-adv:not([hidden])')?.innerText || null, hint: q('#dhud .dh-hint:not([hidden])')?.innerText || null, diag: q('#dhud .dh-diag:not([hidden])')?.innerText || null, warn: q('#dhud .dh-warn:not([hidden])')?.innerText || null, log: q('#dhud .dh-log')?.innerText || null } }; });
  try {
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: ROUTE, trainId: TRAIN, dir: 1, time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: DIFF, traffic: false, events: false });
    await p.waitForFunction(() => window.__game?.running && window.__game.hud?.trip, null, { timeout: 900000, polling: 1000 });
    // vrije baan zoeken: trein op ~100 km/h zetten met tractie, deuren dicht; Wachsam wordt door de bot bediend
    await p.evaluate(() => { const g = window.__game, sim = g.playerTrain, D = g.D; sim.doors = 0; sim.doorTarget = 0; sim.state = 'run'; D.reverser = 1; D.mainSwitch = true; D.panto = true; D.brake = 0; D.master = 0.35; D.traction = 0.35; sim.phys.v = 100 / 3.6;
      if (g.protection.pzb) g.protection.pzb.reset(); g.__bot = setInterval(() => { const P = g.protection.pzb; if (P.waitAck) g.driverAction('pzbWachsam'); if (Math.abs(sim.phys.v) < 95 / 3.6 && !P.emergency && !g.__noHold) sim.phys.v = 100 / 3.6; }, 100); });
    await p.waitForTimeout(3000); res.steps.cruise = await state(); await snap('1_cruise');
    // 1000 Hz-beïnvloeding: zelfde aanroep als een actieve magneet in de cabine
    await p.evaluate(() => { const g = window.__game; g.__noHold = true; g.protection.pzb.clock = g.time; g.protection.pzb.magnet(1000, true, g.playerTrain.phys); });
    await p.waitForTimeout(6000); res.steps.monitoring = await state(); await snap('2_1000hz');
    // niet remmen → curve wordt overschreden → echte dwangremming
    await p.evaluate(() => { const g = window.__game, D = g.D; D.master = 0.6; D.traction = 0.6; g.__keep = setInterval(() => { if (!g.protection.pzb.emergency && g.playerTrain.phys.v < 100 / 3.6) g.playerTrain.phys.v = 100 / 3.6; }, 100); });
    await p.waitForFunction(() => window.__game.protection.pzb.emergency, null, { timeout: 180000, polling: 250 }).catch(() => {});
    await p.evaluate(() => { clearInterval(window.__game.__keep); const D = window.__game.D; D.master = 0; D.traction = 0; });
    await p.waitForTimeout(1500); res.steps.trip = await state(); await snap('3_trip_diag');
    await p.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) < 0.05, null, { timeout: 240000, polling: 500 }).catch(() => {});
    await p.waitForTimeout(1000); res.steps.standstill = await state(); await snap('4_standstill');
    await p.evaluate(() => window.__game.driverAction('pzbFrei')); await p.waitForTimeout(2500); res.steps.afterFrei = await state(); await snap('5_after_frei');
  } catch (e) { res.error = String(e.message || e).slice(0, 300); }
  res.errors = errs; fs.writeFileSync(path.join(OUT, `hud961_${LABEL}_${DIFF}.json`), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1).slice(0, 6000));
  await b.close();
})();

// 9.3 verplichte praktijktest 16: desktop- en mobiele bediening in de open wereld, met ECHTE invoer.
//  desktop : toetsenbord W (vasthouden) → speler loopt in de stad; D draait/stapt opzij; N opent de RailPhone; Escape sluit.
//  mobiel  : telefoonemulatie (touchscreen, isMobile, 412×915): aanraakbediening zichtbaar; joystick slepen met echte
//            touch-events (CDP Input.dispatchTouchEvent) → speler loopt; 📱-knop tikken → RailPhone open; ✕ tikken → dicht;
//            bestuurdersmodus: ▲ vasthouden → tractie > 0; Rem+ vasthouden → rem > 0.
// Een stap slaagt alleen als de beweging/actie werkelijk in de simulatie gebeurde (positie, open venster, tractie).
// Gebruik: NODE_PATH=... node tests/e2e/controls93.cjs [uitvoermap] [webgl2|webgpu]
const { chromium, devices } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs'); const { shotChecked } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const START = { mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, world: 'sim' };
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = { renderer: RND, steps: [] }; let fail = 0; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK  ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  const open = async (ctxOpts) => { const ctx = await b.newContext({ ...ctxOpts, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 }); return { ctx, p, errs }; };
  const start = async (p, cfg) => { await p.evaluate(c => window.__app.start(c), cfg); await p.waitForFunction((m) => window.__game && window.__game.running && (m === 'driver' || (window.__game.player?.space && window.__game.world?.city)), cfg.mode, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(1500); };
  const pos = (p) => p.evaluate(() => { const P = window.__game.player; return { x: P.p.x, z: P.p.z, yaw: P.yaw, kind: P.space?.kind, t: window.__game.time }; });
  // geslaagd als de speler ≥ 40 % van de loopsnelheid (1,45 m/s) haalde over de verstreken SPELtijd (SwiftShader haalt geen echte tijd)
  const walked = (a, b, min = 0.6) => { const d = Math.hypot(b.x - a.x, b.z - a.z), dt = Math.max(0, b.t - a.t); return { meter: +d.toFixed(2), spelS: +dt.toFixed(2), ok: d > min && d >= 0.4 * 1.45 * Math.max(0, dt - 0.6) }; };
  const phoneOpen = (p) => p.evaluate(() => { const e = document.getElementById('phone'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; });
  try {
    // ---------------- desktop ----------------
    { const { ctx, p, errs } = await open({ viewport: { width: 1280, height: 720 } }); await start(p, START);
      // naar de dichtstbijzijnde straat kijken (zoals een speler met de muis draait), zodat W niet tegen de eigen voordeur loopt
      const look = await p.evaluate(() => { const g = window.__game, P = g.player; g.setCam('fp'); const C = g.world.city.cities.find(c => c.roads) || g.world.city.cities[0]; let best = null;
        for (const r of C.roads) { if (!['residential', 'tertiary', 'secondary', 'primary', 'living_street', 'pedestrian', 'unclassified'].includes(r.cls)) continue; for (const [x, z] of r.P) { const d = Math.hypot(x - P.p.x, z - P.p.z); if (d > 6 && d < 80 && (!best || d < best.d)) best = { d, x, z }; } }
        if (best) { P.yaw = Math.atan2(best.z - P.p.z, best.x - P.p.x); g.cam.yaw = P.yaw; g.cam.pitch = 0; } return best ? { d: +best.d.toFixed(1) } : null; });
      step('desktop: kijkrichting naar de straat', look, !!look); await p.waitForTimeout(500);
      const a = await pos(p); await p.keyboard.down('KeyW'); await p.waitForTimeout(3000); await p.keyboard.up('KeyW'); await p.waitForTimeout(400); const bpos = await pos(p);
      const wW = walked(a, bpos); step('desktop: W vasthouden → lopen', { ...wW, ruimte: bpos.kind }, wW.ok);
      if (!wW.ok) { // misschien tegen een gevel: omdraaien en opnieuw
        await p.keyboard.down('KeyS'); await p.waitForTimeout(2500); await p.keyboard.up('KeyS'); const c = await pos(p); step('desktop: S vasthouden → achteruit', { meter: +Math.hypot(c.x - bpos.x, c.z - bpos.z).toFixed(2) }, Math.hypot(c.x - bpos.x, c.z - bpos.z) > 1); }
      const c0 = await pos(p); await p.keyboard.down('KeyD'); await p.waitForTimeout(1500); await p.keyboard.up('KeyD'); const c1 = await pos(p); const wD = walked(c0, c1, 0.3); step('desktop: D → zijwaarts', wD, wD.ok);
      await p.keyboard.press('KeyN'); await p.waitForTimeout(800); const ph = await phoneOpen(p); step('desktop: N → RailPhone open', { open: ph }, ph);
      await p.keyboard.press('Escape'); await p.waitForTimeout(800); const ph2 = await phoneOpen(p); step('desktop: Escape → RailPhone dicht', { open: ph2 }, !ph2);
      { const r = await shotChecked(p, path.join(OUT, `controls93_desktop_${RND}.png`)).catch(e => ({ black: true, err: e.message })); step('desktop: beeld niet zwart', r, !r.black); }
      { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('desktop: renderer actief', be, be === RND); } step('desktop: JS-fouten', errs.slice(0, 5), errs.length === 0); await ctx.close(); }
    // ---------------- mobiel ----------------
    { const dev = devices['Pixel 7']; const { ctx, p, errs } = await open({ ...dev }); await start(p, START);
      // 9.4 Mobile Edition: #mobileUI met zwevende joystickzone links en knoppen met een title
      const ui = await p.evaluate(() => { const M = document.getElementById('mobileUI'); return { mobileUI: !!M && M.isConnected, stickZone: !!M?.querySelector('.mStickZone'), knoppen: [...(M?.querySelectorAll('button') || [])].map(b => b.title), oudeTouch: !document.getElementById('touch')?.hidden, w: innerWidth, h: innerHeight }; });
      step('mobiel: aanraakbediening zichtbaar (joystickzone + knoppen)', ui, ui.mobileUI && ui.stickZone && ui.knoppen.includes('Gebruiken') && ui.knoppen.includes('RailPhone') && !ui.oudeTouch);
      await p.evaluate(() => window.__game.setCam('fp'));
      const sr = await p.evaluate(() => { const r = document.querySelector('#mobileUI .mStickZone').getBoundingClientRect(); return { x: r.x + r.width * 0.4, y: r.y + r.height * 0.7 }; });
      const cdp = await ctx.newCDPSession(p); const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      const a = await pos(p); await tp('touchStart', sr.x, sr.y); for (let i = 1; i <= 8; i++) { await tp('touchMove', sr.x, sr.y - i * 6); await p.waitForTimeout(30); }
      const tm = await p.evaluate(() => window.__game.touchMove); await p.waitForTimeout(3000); await tp('touchEnd'); await p.waitForTimeout(400); const bpos = await pos(p);
      const after = await p.evaluate(() => window.__game.touchMove); const wT = walked(a, bpos);
      step('mobiel: joystick slepen (echte touch) → lopen', { touchMove: tm, ...wT, losgelaten: after === null || after === undefined }, wT.ok && tm && tm.y > 0.5 && (after == null));
      const pb = await p.evaluate(() => { const b = [...document.querySelectorAll('#mobileUI button')].find(x => x.title === 'RailPhone'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await p.touchscreen.tap(pb.x, pb.y); await p.waitForTimeout(900); const ph = await phoneOpen(p);
      const fit = await p.evaluate(() => { const r = document.getElementById('phone').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight }; });
      step('mobiel: 📱 tikken → RailPhone open en binnen het scherm', { open: ph, ...fit }, ph && fit.l >= -1 && fit.r <= fit.w + 1 && fit.t >= -1 && fit.b <= fit.h + 1);
      await p.screenshot({ path: path.join(OUT, `controls93_mobiel_phone_${RND}.png`), timeout: 300000 }).catch(() => { });
      const cb = await p.evaluate(() => { const b = document.querySelector('#phone .phclose'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      if (cb) { await p.touchscreen.tap(cb.x, cb.y); await p.waitForTimeout(800); } const ph2 = await phoneOpen(p); step('mobiel: ✕ tikken → RailPhone dicht', { open: ph2 }, !!cb && !ph2);
      { const r = await shotChecked(p, path.join(OUT, `controls93_mobiel_stad_${RND}.png`)).catch(e => ({ black: true, err: e.message })); step('mobiel: stad: beeld niet zwart', r, !r.black); }
      // bestuurdersmodus op de telefoon
      await start(p, { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, trainId: 'nmbs_m7', time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, world: 'sim', difficulty: 'beginner' });
      const btn = async (title) => p.evaluate((l) => { const b = [...document.querySelectorAll('#mobileUI button')].find(x => x.title === l); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, title);
      const lv = await p.evaluate(() => { const t = document.querySelector('#mobileUI .mLvTrack'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.x + r.width / 2, top: r.top, bot: r.bottom, mid: r.top + r.height / 2 }; });
      const em = await btn('Noodrem'), dr = await btn('Deuren'); step('mobiel: rijhendel + bestuurdersknoppen aanwezig', { hendel: !!lv, noodrem: !!em, deuren: !!dr }, !!lv && !!em && !!dr);
      const ctl = () => p.evaluate(() => ({ ...(window.__game.ctlPct || {}), lever: window.__game.touchLever }));
      const drag = async (y0, y1) => { await tp('touchStart', lv.x, y0); for (let i = 1; i <= 6; i++) { await tp('touchMove', lv.x, y0 + (y1 - y0) * i / 6); await p.waitForTimeout(40); } };
      if (lv) { const c0 = await ctl(); await drag(lv.mid, lv.top + 4); await p.waitForTimeout(2200); const c1 = await ctl(); await tp('touchEnd'); await p.waitForTimeout(300); step('mobiel: hendel omhoog slepen → tractie', { voor: c0, tijdens: c1 }, c1.lever > 0.5 && (c1.trac || 0) > (c0.trac || 0));
        const c2 = await ctl(); await drag(lv.mid, lv.bot - 4); await p.waitForTimeout(2200); const c3 = await ctl(); await tp('touchEnd'); step('mobiel: hendel omlaag slepen → rem', { voor: c2, tijdens: c3 }, c3.lever < -0.5 && (c3.brake || 0) > (c2.brake || 0)); }
      await p.screenshot({ path: path.join(OUT, `controls93_mobiel_cabine_${RND}.png`), timeout: 300000 }).catch(() => { });
      step('mobiel: JS-fouten', errs.slice(0, 5), errs.length === 0); await ctx.close(); }
  } catch (e) { step('uitzondering', e.message.slice(0, 300), false); }
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `controls93_${RND}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

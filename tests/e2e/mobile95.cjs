// 9.5 §16 mobiele controle (EMULATIE: Playwright-apparaatprofielen + Chromium/SwiftShader, geen echte telefoon, geen Safari).
// Per toestel (iPhone 13 liggend, Pixel 7 liggend, iPad Pro 11 liggend) in machinistmodus met het bijhorende mobiele profiel:
//  - aanraakbediening zichtbaar; rij-HUD 9.5 (snelheid, limiet, routeprofiel 20 km) zichtbaar en binnen beeld;
//  - GEEN overlap tussen HUD-panelen/routeprofiel en aanraakknoppen of hendel;
//  - hendel slepen met echte touch-events → tractie; loslaten + omlaag → rem;
//  - beeld niet zwart; 0 JS-fouten; frametijden gemeten (alleen als emulatie-cijfer vermeld, niet als telefoonprestatie).
// Gebruik: NODE_PATH=... node tests/e2e/mobile95.cjs [uitvoermap] [webgl2|webgpu]
const { chromium, devices } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const DEVS = [['iPhone 13 landscape', 'mobile'], ['Pixel 7 landscape', 'mobile'], ['iPad Pro 11 landscape', 'tablet']];
const START = { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, trainId: 'nmbs_m7', time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, world: 'sim', difficulty: 'beginner' };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = { renderer: RND, emulation: true, devices: [] }; let fail = 0;
  for (const [devName, profile] of DEVS) {
    const dev = devices[devName]; if (!dev) { console.log('FOUT onbekend toestel', devName); fail++; continue; }
    const D = { device: devName, profile, steps: [] }; const step = (k, v, ok = true) => { D.steps.push([k, v, ok]); console.log(ok ? 'OK  ' : 'FOUT', devName, '·', k, JSON.stringify(v)); if (!ok) fail++; };
    const ctx = await b.newContext({ ...dev, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript(([r, pr]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr, lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'extended' })), [RND, profile]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    try {
      await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
      await p.evaluate(c => window.__app.start(c), START); await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(4000);
      const L = await p.evaluate(() => {
        const vis = (e) => e && e.getClientRects().length && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05 ? e.getBoundingClientRect() : null;
        const inter = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
        const M = document.getElementById('mobileUI'); const ctl = [...(M?.querySelectorAll('.mBtn, .mLever') || [])].map(e => [e.title || e.className, vis(e)]).filter(x => x[1]);
        const hudSel = ['#dhud .dh-gauge', '#dhud .dh-left', '#dhud .dh-right', '#dhud .dh-profile', '#dhud canvas', '#dhud .dh-compact'];
        const hud = []; for (const s of hudSel) for (const e of document.querySelectorAll(s)) { const r = vis(e); if (r && r.width * r.height > 0) hud.push([s, r]); }
        const ov = []; for (const [hs, hr] of hud) for (const [cn, cr] of ctl) { const a = inter(hr, cr); if (a > 4) ov.push([hs, cn, Math.round(a)]); }
        const out = hud.filter(([, r]) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(x => x[0]);
        const prof = [...document.querySelectorAll('#dhud *')].find(e => /0–20 km|0-20 km/.test(e.textContent || '') && e.children.length === 0);
        return { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, mobileUI: !!M, controls: ctl.length, hudParts: hud.map(x => x[0]), overlaps: ov, outOfView: out, profileText: !!prof, pr: window.__game.r?.renderer?.getPixelRatio?.() ?? null };
      });
      step('aanraakbediening zichtbaar', { mobileUI: L.mobileUI, knoppen: L.controls, w: L.w, h: L.h }, L.mobileUI && L.controls >= 4);
      step('rij-HUD zichtbaar en binnen beeld', { delen: L.hudParts, buitenBeeld: L.outOfView }, L.hudParts.length >= 1 && L.outOfView.length === 0);
      step('geen overlap HUD ↔ aanraakknoppen', L.overlaps.slice(0, 6), L.overlaps.length === 0);
      // ℹ tikken → rechterpaneel met routeprofiel 0–20 km; opnieuw controleren op overlap en binnen beeld
      const ib = await p.evaluate(() => { const b = [...document.querySelectorAll('#mobileUI .mBtn')].find(x => x.title === 'Rit-informatie'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (ib) { await p.touchscreen.tap(ib.x, ib.y); await p.waitForTimeout(1200);
        const R = await p.evaluate(() => { const vis = (e) => e && e.getClientRects().length && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null;
          const inter = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
          const prof = vis(document.querySelector('#dhud .dh-profile')), right = vis(document.querySelector('#dhud .dh-right'));
          const ctl = [...document.querySelectorAll('#mobileUI .mBtn, #mobileUI .mLever')].map(e => [e.title || e.className, vis(e)]).filter(x => x[1]);
          const ov = []; for (const [n, hr] of [['profiel', prof], ['rechterpaneel', right]]) if (hr) for (const [cn, cr] of ctl) { const a = inter(hr, cr); if (a > 4) ov.push([n, cn, Math.round(a)]); }
          const inV = (r) => !!r && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
          return { profiel: prof ? { w: Math.round(prof.width), h: Math.round(prof.height), binnenBeeld: inV(prof) } : null, overlaps: ov }; });
        step('ℹ → routeprofiel 20 km zichtbaar, binnen beeld, zonder overlap', R, !!R.profiel && R.profiel.w > 80 && R.profiel.h > 20 && R.profiel.binnenBeeld && R.overlaps.length === 0);
        await shotChecked(p, path.join(OUT, `mobile95_${devName.replace(/\W+/g, '_')}_info_${RND}.png`)).catch(() => null);
        await p.touchscreen.tap(ib.x, ib.y); await p.waitForTimeout(500); } else step('ℹ-knop aanwezig', null, false);
      // hendel met echte touch-events
      const cdp = await ctx.newCDPSession(p); const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      const lv = await p.evaluate(() => { const t = document.querySelector('#mobileUI .mLvTrack'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, top: r.top, bot: r.bottom, mid: r.top + r.height / 2 }; });
      const ctl = () => p.evaluate(() => ({ trac: +(window.__game.ctlPct?.trac || 0), brake: +(window.__game.ctlPct?.brake || 0), lever: window.__game.touchLever }));
      const drag = async (y0, y1) => { await tp('touchStart', lv.x, y0); for (let i = 1; i <= 6; i++) { await tp('touchMove', lv.x, y0 + (y1 - y0) * i / 6); await p.waitForTimeout(40); } };
      if (lv) { const c0 = await ctl(); await drag(lv.mid, lv.top + 4); await p.waitForTimeout(2200); const c1 = await ctl(); await tp('touchEnd'); step('hendel omhoog (touch) → tractie', { voor: c0, tijdens: c1 }, c1.lever > 0.5 && c1.trac > c0.trac);
        await p.waitForTimeout(300); const c2 = await ctl(); await drag(lv.mid, lv.bot - 4); await p.waitForTimeout(2200); const c3 = await ctl(); await tp('touchEnd'); step('hendel omlaag (touch) → rem', { voor: c2, tijdens: c3 }, c3.lever < -0.5 && c3.brake > c2.brake);
      } else step('hendel aanwezig', null, false);
      // frametijden (emulatie): 15 s rAF-intervallen
      const ft = await p.evaluate(() => new Promise((ok) => { const d = []; let last = performance.now(); const t0 = last; const f = (t) => { d.push(t - last); last = t; if (t - t0 < 15000) requestAnimationFrame(f); else { d.sort((a, c) => a - c); const q = (x) => +d[Math.min(d.length - 1, Math.floor(d.length * x))].toFixed(1); ok({ frames: d.length, median: q(0.5), p95: q(0.95), fps: +(d.length / 15).toFixed(1) }); } }; requestAnimationFrame(f); }));
      D.frameTimes = ft; step('frametijden gemeten (SwiftShader-emulatie, geen telefoonmeting)', ft, ft.frames > 0);
      const shot = await shotChecked(p, path.join(OUT, `mobile95_${devName.replace(/\W+/g, '_')}_${RND}.png`)).catch(e => ({ black: true, err: e.message }));
      step('beeld niet zwart', shot, !shot.black);
      const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer actief', be, be === RND);
      step('JS-fouten', errs.slice(0, 5), errs.length === 0);
    } catch (e) { step('uitzondering', e.message, false); }
    res.devices.push(D); await ctx.close();
  }
  res.fail = fail; fs.writeFileSync(path.join(OUT, `mobile95_${RND}.json`), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT: ${fail}` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FOUT', e.message); process.exit(1); });

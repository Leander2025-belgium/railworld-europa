// 10.2 Mobile Experience 3.0 – lay-outcontrole op veel schermformaten, staand en liggend (EMULATIE: Playwright-toestelprofielen
// in Chromium/SwiftShader – geen echte telefoon, geen Safari; dit meet alleen de schikking van de bediening, geen prestaties).
// Per toestel één rit (machinist, mobiel profiel); daarna dezelfde rit in de andere oriëntatie (viewport gedraaid).
// Gemeten per geval: overlap tussen bedieningselementen, overlap bediening ↔ rij-HUD, elementen (deels) buiten beeld,
// horizontaal scrollen, noodrem zichtbaar en binnen beeld, kleinste knopmaat. Optioneel: MODE=pro|simple, SCALE=1.2, SWAP=1.
// Gebruik: NODE_PATH=... node tests/e2e/mobile102.cjs <game-map> <uitvoermap>
const { chromium, devices } = require('playwright'); const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'mobile102');
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
const DEVS = (process.env.DEVS || 'iPhone SE,iPhone 13,iPhone 15 Pro Max,Pixel 7,Galaxy S9+,iPad Mini,iPad Pro 11').split(',');
const START = { mode: 'driver', route: 'oostende-brussel', from: 'oostende', dir: 1, trainId: 'nmbs_m7', time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, world: 'sim', difficulty: 'beginner' };
const MOB = { mode: process.env.MODE || 'simple', scale: +(process.env.SCALE || 1), swap: process.env.SWAP === '1', opacity: 0.85, haptics: true };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const res = { root: ROOT, emulation: true, mob: MOB, cases: [] };
  for (const name of DEVS) {
    const dev = devices[name]; if (!dev) { res.cases.push({ device: name, error: 'onbekend toestel' }); continue; }
    const ctx = await b.newContext({ ...dev, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((m) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'mobile', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true, hud: 'extended', mob: m })), MOB);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    try {
      await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app?.data, null, { timeout: 90000 });
      await p.evaluate(c => window.__app.start(c), START); await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
      for (const orient of ['portrait', 'landscape']) {
        const v = dev.viewport, W = orient === 'portrait' ? Math.min(v.width, v.height) : Math.max(v.width, v.height), H = orient === 'portrait' ? Math.max(v.width, v.height) : Math.min(v.width, v.height);
        await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(2500); await p.waitForFunction(() => document.getElementById('mobileUI')?.dataset.fitWH === innerWidth + 'x' + innerHeight, null, { timeout: 30000, polling: 250 }).catch(() => console.log('let op: geen indelingsronde na draaien')); await p.waitForTimeout(400);
        const L = await p.evaluate(() => {
          const vis = (e) => { if (!e || !e.getClientRects().length) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return null; const r = e.getBoundingClientRect(); return r.width * r.height > 0 ? r : null; };
          const inter = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
          const M = document.getElementById('mobileUI'); const ctl = [...(M?.querySelectorAll('.mBtn, .mLever') || [])].map(e => [e.title || e.className, vis(e)]).filter(x => x[1]);
          const hudSel = ['#dhud .dh-left', '#dhud .dh-right', '#dhud .dh-profile', '#hudTop', '#hudDriver', '#btnTransfer', '#toasts .toast'];
          const hud = []; for (const s of hudSel) for (const e of document.querySelectorAll(s)) { const r = vis(e); if (r) hud.push([s, r]); }
          const cc = []; for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) { const a = inter(ctl[i][1], ctl[j][1]); if (a > 4) cc.push([ctl[i][0], ctl[j][0], Math.round(a)]); }
          { const a = document.querySelector('#dhud .dh-left'), b = document.querySelector('#dhud .dh-right'); const ra = vis(a), rb = vis(b); if (ra && rb && inter(ra, rb) > 4) cc.push(['#dhud .dh-left', '#dhud .dh-right', Math.round(inter(ra, rb))]); } // paneel↔paneel
          const ch = []; for (const [hs, hr] of hud) for (const [cn, cr] of ctl) { const a = inter(hr, cr); if (a > 4) ch.push([hs, cn, Math.round(a)]); }
          const out = [...ctl, ...hud].filter(([, r]) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(x => x[0]);
          const em = ctl.find(x => x[0] === 'Noodrem'); const minSize = ctl.length ? Math.round(Math.min(...ctl.map(([, r]) => Math.min(r.width, r.height)))) : null;
          return { w: innerWidth, h: innerHeight, controls: ctl.length, hud: hud.map(x => x[0]), ctlOverlap: cc, hudOverlap: ch, outOfView: out, hscroll: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1,
            fit: M?.dataset.fit || '', emergency: !!em && em[1].left >= 0 && em[1].right <= innerWidth && em[1].top >= 0 && em[1].bottom <= innerHeight, minSize };
        });
        const ok = L.controls >= 4 && L.minSize >= 40 /* aanraakdoel: ≥ 40 px (compacte liggende rij), elders ≥ 44 px */ && !L.ctlOverlap.length && !L.hudOverlap.length && !L.outOfView.length && !L.hscroll && L.emergency;
        const C = { device: name, orient, ...L, ok }; res.cases.push(C);
        const f = (name + '_' + orient).replace(/[^a-z0-9]+/gi, '_') + '.png'; await p.screenshot({ path: path.join(OUT, f) }); C.shot = f;
        console.log(ok ? 'OK  ' : 'FOUT', ok ? '' : 'fit=' + L.fit, name, orient, `${L.w}×${L.h}`, 'knoppen', L.controls, 'min', L.minSize, 'px', L.ctlOverlap.length ? 'knop↔knop ' + JSON.stringify(L.ctlOverlap.slice(0, 3)) : '', L.hudOverlap.length ? 'knop↔HUD ' + JSON.stringify(L.hudOverlap.slice(0, 3)) : '', L.outOfView.length ? 'buiten ' + L.outOfView.join(',') : '', L.hscroll ? 'HSCROLL' : '', L.emergency ? '' : 'NOODREM-NIET-ZICHTBAAR');
      }
    } catch (e) { res.cases.push({ device: name, error: String(e.message).slice(0, 200) }); console.log('FOUT', name, e.message); }
    res.cases.filter(c => c.device === name).forEach(c => { c.pageErrors = errs.slice(0, 5); });
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'mobile102.json'), JSON.stringify(res, null, 1));
  const n = res.cases.filter(c => c.ok).length; console.log(`klaar: ${n}/${res.cases.length} gevallen zonder overlap/knippen/scrollen`); await b.close();
})().catch(e => { console.error(e); process.exit(1); });

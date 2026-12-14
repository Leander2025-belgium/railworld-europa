// 9.3 e2e: Oostende-stadslaag in de echte game. Start oostende-brussel, zet de vrije camera op echte standpunten
// (Wapenplein, Zeedijk, Visserskaai, stationsplein, luchtbeeld), wacht tot de stadscellen gebouwd zijn en maakt screenshots.
// Faalt bij JS-/shaderfouten, als de stadslaag niet laadt, als er geen gebouwen in LOD0 staan of als het beeld (bijna) zwart is.
// Gebruik: NODE_PATH=... node tests/e2e/city93.cjs [uitvoermap] [webgl2|webgpu] [profiel] [uur] [views]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shot: shot3d } = require('./serve.cjs');
const OUT = process.argv[2] || '.', RND = process.argv[3] || 'webgl2', PROFILE = process.argv[4] || 'high', HOUR = +(process.argv[5] || 14); const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
// [naam, lat, lon, ooghoogte, yaw (graden, 0 = oost, 90 = zuid), pitch (graden)]
// of ['road', straatnaam (echte OSM-naam), fractie langs het langste segment, zijwaartse verschuiving m, yaw t.o.v. de straat (graden), pitch, ooghoogte]
const VIEWS = { kapellestraat: ['road', 'Kapellestraat', 0.5, 0, 0, 2, 1.7], wapenplein: ['road', 'Wapenplein', 0.5, 0, 0, 3, 1.7], zeedijk: ['road', 'Albert I-Promenade', 0.5, 0, 0, 1, 1.7], zee: ['road', 'Albert I-Promenade', 0.5, 0, -90, 0, 1.7], visserskaai: ['road', 'Visserskaai', 0.4, 0, 0, 1, 1.7], astridlaan: ['road', 'Koningin Astridlaan', 0.5, 0, 0, 1, 1.7], station: [51.22780, 2.92550, 1.7, 255, 4], lucht: [51.2270, 2.9100, 140, 40, -22], luchtzee: [51.2250, 2.9050, 160, 330, -20] };
// 9.3 F6: andere steden – CITY=<id> kiest de stad, de route en echte straatnamen (OSM) als standpunten
const CITY = process.env.CITY || 'oostende';
const OTHER = { brugge: ['oostende-brussel', { markt: ['road', 'Markt', 0.5, 0, 0, 3, 1.7], steenstraat: ['road', 'Steenstraat', 0.5, 0, 0, 2, 1.7], lucht: ['road', 'Markt', 0.5, 0, 30, -25, 70] }],
  gent: ['oostende-brussel', { korenmarkt: ['road', 'Korenmarkt', 0.5, 0, 0, 3, 1.7], veldstraat: ['road', 'Veldstraat', 0.5, 0, 0, 2, 1.7], lucht: ['road', 'Korenmarkt', 0.5, 0, 30, -25, 70] }],
  brussel: ['oostende-brussel', { nieuwstraat: ['road', 'Nieuwstraat', 0.5, 0, 0, 2, 1.7], anspach: ['road', 'Anspachlaan', 0.5, 0, 0, 2, 1.7], lucht: ['road', 'Anspachlaan', 0.5, 0, 30, -25, 70] }],
  antwerpen: ['brussel-antwerpen', { meir: ['road', 'Meir', 0.5, 0, 0, 2, 1.7], keyserlei: ['road', 'De Keyserlei', 0.5, 0, 0, 2, 1.7], lucht: ['road', 'Meir', 0.5, 0, 30, -25, 70] }],
  luik: ['brussel-koeln', { leopold: ['road', 'Rue Léopold', 0.5, 0, 0, 2, 1.7], cathedrale: ['road', 'Rue de la Cathédrale', 0.5, 0, 0, 2, 1.7], lucht: ['road', 'Rue Léopold', 0.5, 0, 30, -25, 70] }] };
if (OTHER[CITY]) { for (const k of Object.keys(VIEWS)) delete VIEWS[k]; Object.assign(VIEWS, OTHER[CITY][1]); }
const ROUTE = OTHER[CITY]?.[0] || 'oostende-brussel';
const want = (process.argv[6] || Object.keys(VIEWS).join(',')).split(',');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(([r, pr]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: pr, lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), [RND, PROFILE]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { const t = m.text(); if ((m.type() === 'error' && !/favicon|404|api\/v1/.test(t)) || /Shader Error|WebGLProgram|VALIDATE_STATUS|stadscel|gebouw \d/.test(t)) errs.push(t.slice(0, 400)); });
  const res = { renderer: RND, profile: PROFILE, hour: HOUR, views: {} }; let fail = 0; const t0 = Date.now();
  try {
    await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: ROUTE, from: ROUTE.split('-')[0] === 'oostende' ? 'oostende' : 'brussel-zuid', dir: 1, time: HOUR * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, sandbox: true });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 900000, polling: 1000 }); res.loadS = Math.round((Date.now() - t0) / 1000);
    res.backend = await p.evaluate(() => window.__game.r.backend);
    await p.evaluate(() => { const cv = document.querySelector('canvas'); for (const el of document.body.querySelectorAll('*')) if (el !== cv && !el.contains(cv) && el.parentElement && (el.parentElement === document.body || el.parentElement.contains(cv))) el.style.visibility = 'hidden'; }); // HUD verbergen voor de beelden
    res.city = await p.evaluate((id) => { const c = window.__game.world.city; const C = c && (c.cities.find(x => x.id === id)); return C ? { cities: c.cities.map(x => x.id), stats: C.stats(), seaY: C.seaY } : null; }, CITY);
    if (!res.city) { fail++; throw new Error('stadslaag niet geladen'); }
    for (const v of want) { const V = VIEWS[v];
      res.views[v] = { at: await p.evaluate((V) => { const g = window.__game; g.setCam('free'); let x, z, yaw, pitch, eye;
        if (V[0] === 'road') { const C = g.world.city.cities.find(x => x.id === V[7]) || g.world.city.cities[0]; const segs = C.roads.filter(r => r.name === V[1]); const len = (r) => r.P.reduce((a, p, i) => i ? a + Math.hypot(p[0] - r.P[i - 1][0], p[1] - r.P[i - 1][1]) : 0, 0); const r = segs.sort((a, b) => len(b) - len(a))[0]; if (!r) return null;
          let want = len(r) * V[2]; let i = 1; for (; i < r.P.length; i++) { const L = Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1]); if (want <= L) break; want -= L; } i = Math.min(i, r.P.length - 1); const a = r.P[i - 1], b = r.P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
          x = a[0] + tx * want - tz * V[3]; z = a[1] + tz * want + tx * V[3]; yaw = Math.atan2(tz, tx) + V[4] * Math.PI / 180; pitch = V[5] * Math.PI / 180; eye = V[6]; }
        else { [x, z] = g.route.project(V[0], V[1]); eye = V[2]; yaw = V[3] * Math.PI / 180; pitch = V[4] * Math.PI / 180; }
        const y = (eye > 20 ? 0 : g.groundY(x, z) + 0.25) + eye; g.cam.free = { x, y, z, yaw, pitch }; g.cam.yaw = yaw; g.cam.pitch = pitch; return { x: Math.round(x), z: Math.round(z), y: +y.toFixed(1) }; }, [...V.slice(0, 7), CITY]) };
      const tb = Date.now(); await p.waitForFunction(() => { const c = window.__game.world.city; const i = c.info(); return i.queue === 0 && i.cells0 > 0; }, null, { timeout: 600000, polling: 1000 }).catch(e => errs.push('wachten ' + v + ': ' + e.message.slice(0, 100)));
      await p.waitForTimeout(4000);
      const info = await p.evaluate(() => { const g = window.__game; const i = g.world.city.info(); const r = g.r.info?.() || {}; return { ...i, calls: r.render?.calls, tris: r.render?.triangles, fps: +(g.fps || 0).toFixed?.(1) }; });
      const file = path.join(OUT, `city93_${CITY === 'oostende' ? '' : CITY + '_'}${v}_${RND}_${PROFILE}_${HOUR}h.png`); const how = await shot3d(p, file);
      // helderheid van het echte screenshot (niet van het canvas: WebGL wist de tekenbuffer)
      const bright = await p.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const t = document.createElement('canvas'); t.width = 64; t.height = 36; const g = t.getContext('2d'); g.drawImage(im, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; }, fs.readFileSync(file).toString('base64'));
      res.views[v] = { ...res.views[v], ...info, buildS: Math.round((Date.now() - tb) / 1000), shot: how, bright: Math.round(bright) }; console.log(v, JSON.stringify(res.views[v]));
      if (!(info.buildings > 0)) fail++; if (bright >= 0 && bright < 8 && HOUR > 7 && HOUR < 19) fail++;
    }
  } catch (e) { res.fail = e.message.slice(0, 300); fail++; }
  res.errors = errs; res.pass = !fail && !errs.length; console.log(JSON.stringify({ pass: res.pass, fail, errors: errs.slice(0, 8), loadS: res.loadS, city: res.city })); fs.writeFileSync(path.join(OUT, `city93_${RND}_${PROFILE}_${HOUR}h.json`), JSON.stringify(res, null, 1));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();

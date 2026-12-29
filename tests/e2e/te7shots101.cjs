// 10.1 Train Experience 7.0 – interieurbeelden per prioriteitstrein (saloon per rijtuig/verdieping) + functionele controle
// (zitplaatsen met klasse, toiletzone, eerste klas) in de echte game. Software-rendering (SwiftShader): geen hardware-/prestatiebeeld.
// Gebruik: NODE_PATH=... node tests/e2e/te7shots101.cjs <uitvoermap> [webgl2|webgpu]
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const { serve, BASE: BASE0, SECURE_BASE, shotChecked } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const SHOTS = [ // [trein, rijtuigindex, verdieping (0 = beneden/enkel, 1 = boven), plaats (-1..1 langs het rijtuig), kijkrichting (+1/-1)]
  ['tgv_duplex', 1, 1, -0.55, 1], ['tgv_duplex', 5, 0, -0.5, 1], ['tgv_duplex', 5, 1, -0.55, 1],
  ['nmbs_m6', 2, 1, -0.2, 1], ['nmbs_m6', 2, 0, -0.35, 1], ['ns_virm', 1, 1, 0.05, 1], ['ns_icng', 0, 0, 0.15, -1], ['nmbs_am08', 0, 0, 0.15, -1], ['nmbs_am96', 0, 0, 0.15, -1], ['flirt', 0, 0, 0.15, -1],
  ['ice3', 3, 0, -0.6, 1], ['ice4', 2, 0, -0.6, 1], ['eurostar', 2, 0, -0.6, 1], ['obb_railjet', 1, 0, -0.6, 1], ['nmbs_m7', 2, 1, -0.3, 1]];
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const res = { renderer: RND, shots: [] }; let fail = 0;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'extended' })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  let cur = null;
  for (const [k, [train, ci, deck, pos, dir]] of SHOTS.entries()) {
    if (cur !== train) { await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: train, from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, sandbox: true });
      await p.waitForFunction(t => window.__game && window.__game.running && window.__game.playerTrain && window.__game.playerTrain.spec.id === t, train, { timeout: 600000, polling: 1000 }); cur = train; await p.waitForTimeout(1500); }
    const info = await p.evaluate(([ci, deck, pos, dir]) => { const g = window.__game, sim = g.playerTrain; sim.doorTarget = 0; g.D.reverser = 0; g.D.brake = 0.6; if (!g.walking) g.driverAction('walk'); /* 10.1: 'walk' schakelt om; bij het tweede beeld van dezelfde trein ging de speler anders terug naar de cabine */
      if (!g.enterTrainAt(sim, ci)) return { err: 'enterTrainAt' }; const P = g.player, I = P.space.I, d = I.decks[Math.min(deck, I.decks.length - 1)];
      const x = (I.x0 + I.x1) / 2 + pos * (I.x1 - I.x0) / 2; Object.assign(P.p, { x, y: d.y, z: 0 }); P.yaw = dir > 0 ? 0 : Math.PI; g.cam.yaw = P.yaw; P.pitch = -0.08; g.updateInsideVisibility?.();
      const cls = { 1: 0, 2: 0 }; for (const s of I.seats) cls[s.cls] = (cls[s.cls] || 0) + 1;
      const cv = document.querySelector('canvas'); for (const el of document.body.children) if (!el.contains(cv)) el.style.visibility = 'hidden';
      return { ci: P.space.ci, code: P.space.car.T.code || null, interior: P.space.car.T.interior, decks: I.decks.length, seats: I.seats.length, first: cls[1], second: cls[2], zones: [...new Set(I.zones.map(z => z.kind))], toilets: I.inter.filter(q => q.kind === 'toilet').length }; }, [ci, deck, pos, dir]);
    await p.waitForTimeout(2500); const name = `${String(k).padStart(2, '0')}_${train}_r${ci}_v${deck}_${RND}.png`; const st = await shotChecked(p, path.join(OUT, name));
    await p.evaluate(() => { for (const el of document.body.children) el.style.visibility = ''; });
    /* 10.1: plafond van het benedendek in dubbeldeksrijtuigen (TGV Duplex/M6/…) moet verlicht zijn: helderheid van de bovenste 12 % van het
       beeld (plafond recht boven het gangpad). Vóór de fix: donkere onderkant van de bovenvloer (≈25/255). */
    if (deck === 0 && info.decks >= 2) { const buf = fs.readFileSync(path.join(OUT, name)).toString('base64');
      info.ceilMean = await p.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = 220; c.height = 128; const k = c.getContext('2d'); k.drawImage(im, 0, 0, 220, 128); const d = k.getImageData(40, 0, 140, 15).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return +(s / (d.length / 4)).toFixed(1); }, buf);
      info.ceilLit = info.ceilMean > 80; }
    const ok = !info.err && info.seats > 0 && !st.black && info.ceilLit !== false; if (!ok) fail++; res.shots.push({ train, ci, deck, ...info, shot: name, img: st, ok }); console.log(ok ? 'OK ' : 'FOUT', train, ci, deck, JSON.stringify(info), JSON.stringify(st));
  }
  res.errors = errs; res.pass = !fail && !errs.length; fs.writeFileSync(path.join(OUT, `te7shots101_${RND}.json`), JSON.stringify(res, null, 1));
  console.log(errs.length ? 'JS-FOUTEN: ' + errs.slice(0, 5).join(' | ') : 'GEEN JS-FOUTEN'); console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT: ' + fail); await b.close(); process.exit(res.pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });

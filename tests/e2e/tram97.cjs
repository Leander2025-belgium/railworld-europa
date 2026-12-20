// 9.7 Public Transport 3.0 — e2e in Gent: echte tramlijnen (OSM) geladen, trams met lijnkleur rijden, vertrekinfo met
// lijnnummer, instappen met spelgeldticket aan een echte halte, meerijden en uitstappen aan de volgende halte.
// De speler wordt bij de halte in de stad gezet (enterCity); de tram zelf komt volgens de (benaderde) frequentie.
// Gebruik: NODE_PATH=... node tests/e2e/tram97.cjs <uitmap> [stad=gent]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || 'out-tram97', CITY = process.argv[3] || 'gent';
const CFG = { gent: { route: 'oostende-brussel', from: 'gent-sint-pieters', label: 'Tram Gent', line: 'T4' }, brussel: { route: 'oostende-brussel', from: 'brussel-zuid', label: 'MIVB tram/metro', line: '81' } }[CITY];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true })); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { city: CITY, steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(async (c) => { await window.__app.selectRoute(c.route); window.__app.start({ mode: 'passenger', route: c.route, from: c.from, dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, world: 'sim' }); }, CFG);
  await p.waitForFunction((lab) => window.__game && window.__game.running && window.__game.world?.city?.trams?.some(k => k.label === lab), CFG.label, { timeout: 600000, polling: 1000 });
  const info = await p.evaluate((lab) => { const k = window.__game.world.city.trams.find(k => k.label === lab); k.update(window.__game.time); return { lines: [...new Set(k.lines.map(L => (L.mode === 'subway' ? 'M' : '') + L.ref))], n: k.lines.length, running: k.last.length, note: k.note }; }, CFG.label);
  step('stadsnet geladen (echte lijnnummers uit OSM)', info, info.n >= 4 && info.running > 0 && info.lines.includes(CFG.line));
  // halte van de testlijn, beloopbare plek ernaast
  const stop = await p.evaluate(async ([lab, ref]) => { const g = window.__game, k = g.world.city.trams.find(k => k.label === lab), { okAt } = await import('./src/city/cityNav.js');
    for (const L of k.lines.filter(L => L.ref === ref)) for (const st of L.stops.slice(1, -2)) { if (st.tu) continue; const c = L.at(st.s, {}), nx = -c.tz, nz = c.tx;
      for (const w of [3, -3, 4, -4, 5, -5, 6, -6, 8, -8]) { const x = c.x + nx * w, z = c.z + nz * w; if (okAt(g.world.city, x, z) != null) return { x, z, name: st.name, li: k.lines.indexOf(L), dest: L.dest }; } } return null; }, [CFG.label, CFG.line]);
  step('halte van lijn ' + CFG.line + ' gevonden', stop, !!stop);
  if (stop) {
    const ok = await p.evaluate(([x, z]) => window.__game.enterCity(x, z, 0), [stop.x, stop.z]); step('speler bij de halte in de stad', ok, !!ok);
    await p.waitForTimeout(1500);
    const dep = await p.evaluate(([lab, name, li]) => { const g = window.__game, k = g.world.city.trams.find(k => k.label === lab); const d = k.departures(name, g.time, 3).filter(x => x.L === k.lines[li] && x.time > g.time + 5)[0]; if (d) { const T = d.time - 15; g.traffic.time = T; g.time = T; } return d ? { ref: d.ref, dest: d.dest, time: d.time } : null; }, [CFG.label, stop.name, stop.li]);
    step('vertrek met lijnnummer (benaderde frequentie)', dep, !!dep && dep.ref === CFG.line);
    await p.waitForFunction(() => window.__game.tramInteractables().some(i => i.kind === 'tramBoard'), null, { timeout: 300000, polling: 300 }).catch(() => {});
    await p.evaluate(() => { const g = window.__game; g.setCam('drone'); }); await p.waitForTimeout(2500); await shotChecked(p, path.join(OUT, `tram97_${CITY}_1_halte.png`));
    const eur0 = await p.evaluate(async () => (await import('./src/gameplay/economy.js')).balance());
    const it = await p.evaluate(() => { const g = window.__game, i = g.tramInteractables().find(i => i.kind === 'tramBoard'); if (!i) return null; g.tramInteract(i); return i.name; });
    const rd = await p.evaluate(() => { const R = window.__game.tramRide; return R ? { from: R.from, id: R.id, line: R.k.label } : null; }); const eur1 = await p.evaluate(async () => (await import('./src/gameplay/economy.js')).balance());
    step('ingestapt met spelgeldticket', { it, rd, eur0, eur1 }, !!rd && eur0 - eur1 > 2);
    await p.evaluate(() => window.__game.setCam('tp')); await p.waitForTimeout(2500); await shotChecked(p, path.join(OUT, `tram97_${CITY}_2_in_de_tram.png`));
    const nav = await p.evaluate(() => window.__game.navText || ''); step('rit-info met lijnnummer', nav, nav.includes(CFG.line));
    await p.evaluate(() => { window.__game.timeScale = 4; });
    await p.waitForFunction(() => { const R = window.__game.tramRide; if (!R) return true; const v = R.k.last.find(q => q.id === R.id); return v && v.dwell && v.stop && R.stops.length >= 2; }, null, { timeout: 600000, polling: 250 }).catch(() => {});
    const off = await p.evaluate(() => { const g = window.__game, R = g.tramRide; g.timeScale = 1; if (!R) return { gone: true }; const v = R.k.last.find(q => q.id === R.id); const st = v?.stop?.name; window.__keyE = true; return { at: st, stops: R.stops }; });
    await p.keyboard.press('KeyE'); await p.waitForTimeout(1500);
    const after = await p.evaluate(() => ({ ride: !!window.__game.tramRide, space: window.__game.player.space?.kind }));
    step('uitgestapt aan de volgende echte halte', { off, after }, !!off.at && !after.ride && after.space === 'city');
  }
  // zicht op een tram aan de halte (lijnkleur op de wagenbak): speler kijkt naar de dichtstbijzijnde halterende tram
  if (stop) { const v = await p.evaluate(async (lab) => { const g = window.__game, k = g.world.city.trams.find(k => k.label === lab), P = g.player;
      const near = k.stopsNear(P.p.x, P.p.z, 30)[0]; if (!near) return null; const d = k.departures(near.st.name, g.time + 20, 4).filter(x => x.L === near.L)[0]; if (d) { g.traffic.time = d.time - 3; g.time = d.time - 3; } return d ? { ref: d.ref, dest: d.dest } : null; }, CFG.label);
    await p.waitForTimeout(3000);
    const look = await p.evaluate((lab) => { const g = window.__game, k = g.world.city.trams.find(k => k.label === lab), P = g.player; let best = null;
      for (const q of k.last) { const c = k.pose(q, 12, 0, 0), d = Math.hypot(c.x - P.p.x, c.z - P.p.z); if (!best || d < best.d) best = { d, c, ref: q.L.ref, colour: q.L.colour }; }
      if (!best) return null; const back = Math.atan2(P.p.z - best.c.z, P.p.x - best.c.x); g.enterCity(best.c.x + Math.cos(back) * 22, best.c.z + Math.sin(back) * 22, back + Math.PI) || 0; P.yaw = Math.atan2(best.c.z - P.p.z, best.c.x - P.p.x); g.cam.yaw = P.yaw; g.setCam('tp'); return { d: Math.round(best.d), ref: best.ref, colour: best.colour }; }, CFG.label);
    await p.waitForTimeout(2500); await shotChecked(p, path.join(OUT, `tram97_${CITY}_3_tram_lijnkleur.png`)); step('tram met lijnkleur in beeld', { v, look }, !!look); }
  // RailPhone "Tram & metro": vertrekken in de buurt + reisplanner via de echte UI-knoppen
  { await p.evaluate(() => { const ui = window.__app.ui; ui.rp.locked = false; ui.phone('tram'); });
    const ph = await p.evaluate(() => { const el = document.getElementById('phone'); const sel = el.querySelector('#trTo'); const opts = [...(sel?.options || [])].map(o => o.value); return { deps: el.querySelectorAll('.conn').length, opts: opts.length, pick: opts.find(o => /Zuid|Korenmarkt|Sint-Pieters/.test(o)) || opts[Math.floor(opts.length / 2)] }; });
    await p.selectOption('#trTo', ph.pick); await p.click('[data-rp="tramplan"]'); await p.waitForTimeout(800);
    const out = await p.evaluate(() => { const el = document.getElementById('phone'); const tk = el.querySelector('.phbody .ticket'); tk?.scrollIntoView(); let text = ''; for (let n = tk; n; n = n.nextElementSibling) text += n.innerText + ' | '; return { text, legs: el.querySelectorAll('.rpLine').length, err: !!el.querySelector('.phbody .bad'), ticket: !!tk }; });
    await shotChecked(p, path.join(OUT, `tram97_${CITY}_4_railphone_planner.png`));
    step('RailPhone Tram & metro: vertrekken + planner', { ...ph, legs: out.legs, err: out.err, text: out.text.slice(0, 400) }, ph.deps >= 1 && ph.opts >= 20 && !out.err && out.ticket && /te voet/.test(out.text) && /richting/.test(out.text)); }
  res.errors = errs; step('geen JS-fouten', errs.slice(0, 5), errs.length === 0);
  fs.writeFileSync(path.join(OUT, `tram97_${CITY}.json`), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

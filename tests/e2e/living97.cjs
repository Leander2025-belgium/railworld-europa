// 9.7 Living Passengers 7.0 — praktijktest in de echte game (NMBS M7 Oostende → Brugge, spits 8u):
// reizigers in de trein = register (zelfde identiteit, zitplaats, ticket), uitstappers aan de deur zijn de echte uitstappers,
// zichtbare instappers belanden in de trein (geen verdwijnende reizigers meer), massa volgt de bezetting.
// Gebruik: NODE_PATH=... node tests/e2e/living97.cjs <uitmap> [uur]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', HOUR = +(process.argv[3] || 8);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, subtitles: true, renderer: 'webgl2', tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { hour: HOUR, steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  const shot = async (name) => { const s = await shotChecked(p, path.join(OUT, `living97_${name}.png`)); if (s.dark > 0.85 || s.sd < 6) step('beeld ' + name, s, false); };
  const freeCam = (pw, lw) => p.evaluate(([pw, lw]) => { const g = window.__game; g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = { x: lw.x - pw.x, y: lw.y - pw.y, z: lw.z - pw.z }, n = Math.hypot(d.x, d.y, d.z); g.cam.yaw = Math.atan2(d.z / n, d.x / n); g.cam.pitch = Math.asin(d.y / n); }, [pw, lw]);
  const gameWait = async (fn, arg, gameSec, realMs = 1500000) => p.waitForFunction(([src, arg, until]) => { const g = window.__game; return new Function('g', 'arg', 'return (' + src + ')(g, arg)')(g, arg) || g.time > until; }, [fn.toString(), arg, (await p.evaluate(() => window.__game.time)) + gameSec], { timeout: realMs, polling: 1000 });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(async (c) => { await window.__app.selectRoute('oostende-brussel'); window.__app.start(c); }, { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', to: 'gent-sint-pieters', dir: 1, time: HOUR * 3600, season: 'autumn', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, world: 'offline' });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(5000);
  await p.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
  // 1. register van de eigen trein + reizigers in de wagen
  const r1 = await p.evaluate(() => { const g = window.__game, sim = g.playerTrain, L = g.traffic.ledger; g.setCam('fp'); const ok = g.enterTrainAt(sim, 1); const v = g.views.get(sim.id); g.syncTrainPax(v);
    let npcs = 0, wrongCar = 0, wrongSeat = 0, noPax = 0; v.cars.forEach((c, ci) => { for (const n of c.npcs || []) { npcs++; if (!n.pax) { noPax++; continue; } if (n.pax.car !== ci) wrongCar++; if (n.pose === 'sit' && c.I.seats[n.pax.seat] !== n.seat) wrongSeat++; } });
    const ids = []; for (const c of v.cars) for (const n of c.npcs || []) if (n.pax) ids.push(n.pax.id); g.__ids0 = ids;
    return { entered: ok, pax: sim.pax.length, occ: L.occupancy(sim), npcs, noPax, wrongCar, wrongSeat, massT: Math.round(sim.phys.mass / 1000) }; });
  step('register eigen trein + reizigers in de wagens', r1, r1.entered && r1.pax > 50 && r1.npcs > 20 && r1.noPax === 0 && r1.wrongCar === 0 && r1.wrongSeat === 0);
  await p.evaluate(() => { const g = window.__game, P = g.player, I = P.space.I; P.p.x = (I.x0 + I.x1) / 2 + 3; g.cam.yaw = Math.PI; }); await p.waitForTimeout(3500); await shot('1_wagen_reizigers');
  // 2. vertrekkende reizigers op het perron hebben een echte bestemming op de resterende haltes van hun trein
  await p.waitForFunction(() => window.__game.crowds.agents.filter(a => a.pax).length >= 8, null, { timeout: 120000, polling: 1000 }).catch(() => {});
  const r2 = await p.evaluate(() => { const g = window.__game; const ag = g.crowds.agents.filter(a => a.pax && a.state !== 'leaving' && a.state !== 'conductor'); let bad = 0; for (const a of ag) { const t = g.trainById(a.train); if (!t) continue; const i = t.run.stops.findIndex((s, k) => k >= t.stopIdx && s.station === a.sv.st.id); const rest = t.run.stops.slice(i + 1).map(s => s.station); if (a.pax.d && !rest.includes(a.pax.d) && !rest.includes(a.pax.x)) bad++; } return { agents: g.crowds.agents.length, withPax: ag.length, badDest: bad }; });
  step('perronreizigers met bestemming', r2, r2.withPax > 3 && r2.badDest === 0);
  // 3. rit (autopiloot) tot Brugge; uitstappers = register
  await p.evaluate(() => { const g = window.__game, sim = g.playerTrain, L = g.traffic.ledger; g.player.space = null; g.setCam('cab'); g.__lv = { b0: L.stats.boarded, al: null };
    g.traffic.on((t, d) => { if (t === 'doorsOpen' && d === sim && sim.stopIdx > 0) g.__lv.al = { st: sim.run.stops[sim.stopIdx].station, ids: d.lastAlight.map(p => p.id), bad: d.lastAlight.filter(p => p.d !== sim.run.stops[sim.stopIdx].station && p.o !== sim.run.stops[sim.stopIdx].station).length, n: d.lastAlight.length, flow: sim.paxFlow, mass: sim.phys.mass }; });
    sim.autopilot = true; sim.autoDoors = true; g.timeScale = 10; });
  // vlak vóór de halte: uitstappers staan op (staande NPC bij de deur)
  await gameWait((g) => { const s = g.playerTrain; return s.state === 'run' && s.stopIdx > 0 && Math.abs(g.infra.stationById[s.nextStop.station].s - s.sFront) < 600 && s.phys.v < 20; }, null, 1800);
  const r3 = await p.evaluate(() => { const g = window.__game, sim = g.playerTrain, v = g.views.get(sim.id); g.syncTrainPax(v); let up = 0; for (const c of v.cars) for (const n of c.npcs || []) if (n._k?.endsWith(':door')) up++; const leaving = sim.pax.filter(p => p.d === sim.nextStop.station || p.x === sim.nextStop.station).length; return { next: sim.nextStop.station, leaving, standingAtDoor: up }; });
  step('uitstappers staan op vóór de halte', r3, r3.leaving === 0 || r3.standingAtDoor > 0);
  await gameWait((g) => !!g.__lv.al, null, 900);
  const r4 = await p.evaluate(async () => { await new Promise(r => setTimeout(r, 1500)); const g = window.__game, al = g.__lv.al, ids = new Set(al.ids); const vis = g.crowds.agents.filter(a => a.state === 'leaving' && a.pax && ids.has(a.pax.id)).length; const tr = g.crowds.agents.filter(a => a.pax && ids.has(a.pax.id) && a.pax.state === 'transfer').length;
    return { st: al.st, n: al.n, bad: al.bad, visibleAlighting: vis, transfersOnPlatform: tr, flow: al.flow }; });
  step('uitstappers Brugge = register', r4, r4.st === 'brugge' && r4.n > 0 && r4.bad === 0 && r4.visibleAlighting + r4.transfersOnPlatform >= Math.min(30, r4.n) * 0.8);
  await p.evaluate(() => { const g = window.__game; g.timeScale = 1; const sim = g.playerTrain, sv = g.stationViews.get('brugge'); const a = g.crowds.agents.find(x => x.sv === sv && x.pax && x.state === 'leaving'); g.setCam('free'); const f = g.cam.free; if (a) { const w = sv.toWorld(a.pos.x, a.pos.y, a.pos.z); f.x = w.x + 8; f.y = w.y + 3; f.z = w.z + 8; f.yaw = Math.atan2(-8, -8); f.pitch = -0.15; } }); await p.waitForTimeout(3000); await shot('2_brugge_uitstappers');
  // 4. vertrek: zichtbare instappers zitten nu in de trein; register-identiteiten blijven behouden; massa volgt de bezetting
  await p.evaluate(() => { const g = window.__game; g.timeScale = 1; /* echte tijd: de stationsmenigte loopt max. 4× versneld */ g.__boarders = g.crowds.agents.filter(a => a.pax && a.train === g.playerTrain.id && a.state !== 'leaving').map(a => a.pax.id); });
  await gameWait((g) => g.playerTrain.state === 'run' && g.playerTrain.phys.v > 2, null, 900);
  const r5 = await p.evaluate(() => { const g = window.__game, sim = g.playerTrain, L = g.traffic.ledger; const on = new Set(sim.pax.map(p => p.id)); const visIn = g.__boarders.filter(id => on.has(id)).length; const kept = g.__ids0.filter(id => on.has(id)).length;
    const per = sim.spec.phys.payloadT * 1000 / sim.spec.seats; let kg = 0; for (const p of sim.pax) kg += p.kg; return { pax: sim.pax.length, visibleBoarders: g.__boarders.length, boardedVisibly: visIn, keptIdentity: kept, boarded: L.stats.boarded - g.__lv.b0, massT: +(sim.phys.mass / 1000).toFixed(1), expectT: +((sim.spec.phys.massT * 1000 + kg * per / 80) / 1000).toFixed(1), occ: L.occupancy(sim) }; });
  step('instappers in de trein, identiteit behouden, massa = bezetting', r5, r5.boarded > 0 && r5.keptIdentity > 0 && Math.abs(r5.massT - r5.expectT) < 0.5 && (r5.visibleBoarders === 0 || r5.boardedVisibly > 0));
  step('JS-fouten', errs.slice(0, 5), errs.length === 0);
  res.fail = fail; fs.writeFileSync(path.join(OUT, `living97.json`), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

// 9.6.2 praktijktest Oostende → Brugge met de NMBS M7 (machinist, AI-verkeer aan, offline dienstregeling).
// Volgorde: hal (vertrekbord) → perronbord → frontdisplay → benedendek → bovendek → cabine → vertrekprocedure
// (sluitwaarschuwing, deuren dicht vóór tractie) → rit (autopiloot, beveiliging actief) → stop Brugge → deuren aan de perronkant → uitstappen.
// Gebruik: NODE_PATH=... node tests/e2e/field962.cjs <uitmap> [uur] [weer] [label]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', HOUR = +(process.argv[3] || 13), WEATHER = process.argv[4] || 'lightRain', LABEL = process.argv[5] || 'dag', NIGHT = HOUR >= 21 || HOUR < 5.5;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, subtitles: true, renderer: 'webgl2', tutorialSeen: true })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let fail = 0; const res = { label: LABEL, hour: HOUR, weather: WEATHER, steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  const shot = async (name) => { const f = path.join(OUT, `field_${LABEL}_${name}.png`); const s = await shotChecked(p, f); res.shots = res.shots || {}; res.shots[name] = s; /* 's nachts is een donker beeld normaal: dan alleen falen als er geen structuur is (spreiding) */ const black = NIGHT ? s.sd < 6 : s.black; if (black) { fail++; console.log('ZWART', name, JSON.stringify(s)); } };
  const freeCam = (pw, lw) => p.evaluate(([pw, lw]) => { const g = window.__game; g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = { x: lw.x - pw.x, y: lw.y - pw.y, z: lw.z - pw.z }, n = Math.hypot(d.x, d.y, d.z); g.cam.yaw = Math.atan2(d.z / n, d.x / n); g.cam.pitch = Math.asin(d.y / n); }, [pw, lw]);
  const gameWait = async (fn, arg, gameSec, realMs = 1500000) => p.waitForFunction(([src, arg, until]) => { const g = window.__game; return new Function('g', 'arg', 'return (' + src + ')(g, arg)')(g, arg) || g.time > until; }, [fn.toString(), arg, (await p.evaluate(() => window.__game.time)) + gameSec], { timeout: realMs, polling: 1000 });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(async (c) => { await window.__app.selectRoute('oostende-brussel'); window.__app.start(c); }, { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', to: 'brugge', dir: 1, time: HOUR * 3600, season: 'autumn', weather: WEATHER, dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, world: 'offline' });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(5000);
  await p.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
  // 1. hal: vertrekbord in het staande portaal; 2. perronbord
  const disp = await p.evaluate(() => { const g = window.__game, sv = g.stationViews.get('oostende') || [...g.stationViews.values()][0]; const pick = (kind) => { const d = (sv.displays || []).find(x => x.kind === kind && x.mesh); if (!d) return null; let o = d.mesh; if (o.isGroup) o = o.children.find(c => c.isMesh && c.material?.map) || o; const V = o.position.constructor, w = o.getWorldPosition(new V()), n = new V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new o.quaternion.constructor())); let cam = null; if (kind === 'board' && sv.concourse) { const lp = o.position; const c = sv.group.localToWorld(new V(sv.concourse.x(-7), lp.y - 3.3, lp.z)); cam = { x: c.x, y: c.y, z: c.z }; } return { x: w.x, y: w.y, z: w.z, nx: n.x, nz: n.z, cam }; };
    return { board: pick('board'), dsa: pick('dsa'), cc: sv.st.cc, deps: g.boardDepartures(sv.st.id, 7200, 4).map(d => d.train + ' → ' + d.dest + ' sp ' + d.track) }; });
  step('station Oostende', { cc: disp.cc, deps: disp.deps }, disp.cc === 'BE' && disp.deps.length > 0);
  if (disp.board) { const c = disp.board.cam || { x: disp.board.x + disp.board.nx * 9, y: disp.board.y - 2.5, z: disp.board.z + disp.board.nz * 9 }; await freeCam(c, disp.board); await p.waitForTimeout(4000); await shot('1_hal_vertrekbord'); } else step('halbord', null, false);
  if (disp.dsa) { await freeCam({ x: disp.dsa.x + disp.dsa.nx * 6, y: disp.dsa.y - 1.2, z: disp.dsa.z + disp.dsa.nz * 6 }, disp.dsa); await p.waitForTimeout(3000); await shot('2_perronbord'); }
  // 3. frontdisplay van de eigen trein
  const fd = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); let o = null; v.cars[0].g.traverse(x => { if (!o && x.userData?.frontDisp) o = x; }); if (!o) return null; const V = o.position.constructor, w = o.getWorldPosition(new V()), n = new V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new o.quaternion.constructor())); return { x: w.x, y: w.y, z: w.z, nx: n.x, nz: n.z, txt: v.lastContent?.front?.join?.(' | ') || JSON.stringify(v.lastContent?.front || '') }; });
  step('frontdisplay', fd && fd.txt, !!fd);
  if (fd) { await freeCam({ x: fd.x + fd.nx * 5 + 0.6, y: fd.y - 0.3, z: fd.z + fd.nz * 5 }, fd); await p.waitForTimeout(3000); await shot('3_frontdisplay'); }
  // 4./5. beide dekken
  for (const deck of [0, 1]) { const ok = await p.evaluate((deck) => { const g = window.__game; g.setCam('fp'); if (!g.enterTrainAt(g.playerTrain, 1)) return false; const P = g.player, I = P.space.I, d = (I.decks || [])[deck]; if (deck > 0 && !d) return false; P.p.x = 2; P.p.y = d ? d.y : I.fy; P.p.z = 0; P.sitting = null; g.cam.yaw = Math.PI; g.cam.pitch = -0.12; return true; }, deck);
    step(deck ? 'bovendek' : 'benedendek', ok, ok); if (ok) { await p.waitForTimeout(3500); await shot(deck ? '5_bovendek' : '4_benedendek'); } }
  // 6. cabine
  await p.evaluate(() => { const g = window.__game; g.player.space = null; g.setCam('cab'); }); await p.waitForTimeout(3500); await shot('6_cabine');
  // 7. vertrekprocedure: autopiloot sluit de deuren; waarschuwing vóór sluiten; geen tractie zolang de deuren open zijn
  await p.evaluate(() => { const g = window.__game, sim = g.playerTrain; g.__f = { warn: false, tracOpen: 0, emerg: 0, maxV: 0, events: [] }; g.traffic.on((t, d) => { if (d === sim || d?.id === sim.id) { if (t === 'doorsWarn') g.__f.warn = true; g.__f.events.push(t); } });
    g.__fTick = setInterval(() => { const ph = sim.phys; if (sim.doors > 0.02 && ph.trac > 0.05) g.__f.tracOpen++; if (ph.ctl.emergency) g.__f.emerg++; g.__f.maxV = Math.max(g.__f.maxV, ph.v * 3.6); }, 200);
    sim.autopilot = true; sim.autoDoors = true; g.timeScale = 10; });
  await gameWait((g) => g.playerTrain.phys.v > 3, null, 900);
  const dep = await p.evaluate(() => { const g = window.__game, s = g.playerTrain; return { v: Math.round(s.phys.v * 3.6), doors: s.doors, warn: g.__f.warn, tracOpen: g.__f.tracOpen, prof: s.doorProf?.type }; });
  step('vertrekprocedure', dep, dep.v > 0 && dep.doors === 0 && dep.warn && dep.tracOpen === 0);
  // 8. rit in de regen (cabinebeeld onderweg)
  await gameWait((g) => g.playerTrain.phys.v * 3.6 > 90, null, 400); await p.evaluate(() => { window.__game.timeScale = 1; }); await p.waitForTimeout(2500); await shot('7_rit_cabine'); await p.evaluate(() => { window.__game.timeScale = 10; });
  // 9. stop in Brugge en deuren
  await gameWait((g) => { const s = g.playerTrain; return s.state === 'dwell' && s.nextStop?.station !== 'oostende' && s.doors > 0.9; }, null, 1800);
  const arr = await p.evaluate(() => { const g = window.__game, s = g.playerTrain, v = g.views.get(s.id), st = g.infra.stations.find(x => Math.abs(x.s - s.sFront) < x.platLen); const open = []; for (const c of v.cars) for (const dr of c.doors || []) if (dr.open > 0.5) open.push({ side: dr.d.side * (c.flip ? -1 : 1), atPf: dr.atPf }); g.timeScale = 1;
    return { st: st?.id, v: s.phys.v, doors: s.doors, open: open.length, sides: [...new Set(open.map(o => o.side))], offPf: open.filter(o => o.atPf === false).length, emerg: g.__f.emerg, maxV: Math.round(g.__f.maxV), alighting: s.alighting || 0, events: [...new Set(g.__f.events)] }; });
  step('stop Brugge', arr, arr.st === 'brugge' && arr.open > 0 && arr.sides.length === 1 && arr.offPf === 0 && arr.emerg === 0);
  // 10. deuren van buiten (perronkant) + uitstappen
  const side = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id), c = v.cars[1]; let dr = (c.doors || []).find(d => d.open > 0.5); if (!dr) return null; const THREE = c.g.position.constructor; const sd = dr.d.side * (c.flip ? -1 : 1); c.g.updateMatrixWorld(true); const pw = c.g.localToWorld(new THREE(dr.d.x * (c.flip ? -1 : 1) + 9, 2.4, sd * 4.6)), lw = c.g.localToWorld(new THREE(dr.d.x * (c.flip ? -1 : 1), 1.6, 0)); return { pw: { x: pw.x, y: pw.y, z: pw.z }, lw: { x: lw.x, y: lw.y, z: lw.z } }; });
  if (side) { await freeCam(side.pw, side.lw); await p.waitForTimeout(4000); await shot('8_deuren_perronkant'); }
  const al = await p.evaluate(async () => { await new Promise(r => setTimeout(r, 8000)); const g = window.__game, s = g.playerTrain; return { alighting: s.alighting || 0, agents: g.crowds?.agents?.length ?? null, leaving: (g.crowds?.agents || []).filter(x => x.state === 'leaving').length }; });
  step('uitstappen', al, al.alighting > 0);
  step('JS-fouten', errs.slice(0, 5), errs.length === 0);
  res.fail = fail; fs.writeFileSync(path.join(OUT, `field962_${LABEL}.json`), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

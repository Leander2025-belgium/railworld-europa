// 9.3 e2e: verplichte tests 3–7 als één doorlopende reis, zonder teleport:
//  stad (stationsplein Oostende) → station binnen → perron van een trein die in Brugge stopt vinden (navigatie) → wachten →
//  instappen bij een open deur (bij voorkeur M7) → in de rijdende trein naar het bovendek → op een stoel gaan zitten (E) →
//  blijven zitten tot Brugge → opstaan (E) → uitstappen aan de perronzijde → naar de uitgang/het stationsplein van Brugge.
// Echte spelerbeweging (Player.update in stappen van 1/30 s) en echte toetsaanslagen voor zitten/opstaan.
// Gebruik: NODE_PATH=... node tests/e2e/journey93.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs'); const { shotChecked } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const START = { mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, world: 'sim' };
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })); }, RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  const res = { renderer: RND, steps: [] }; let fail = 0; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK  ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; return v; };
  const start = async (cfg) => { await p.evaluate(c => window.__app.start(c), cfg); await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player?.space && window.__game.world?.city, null, { timeout: 600000, polling: 1000 }); };
  const shot = async (n) => { try { const r = await shotChecked(p, path.join(OUT, `journey93_${n}_${RND}.png`)); if (r.black) step('beeld niet zwart: ' + n, r, false); return r; } catch (e) { console.log('screenshot', e.message); } };
  const walkTo = (tx, tz, maxT, want, stopOnKind) => p.evaluate(([tx, tz, maxT, want, stopOnKind]) => { const g = window.__game, P = g.player; const ctx = { portals: g.portals, leave: g.leaveSpace, cityExtra: g.cityStationCollide }; let t = 0, stuck = 0, side = 1, kinds = [P.space.kind];
    const W = () => P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : { x: P.p.x, y: P.p.y, z: P.p.z };
    while (t < maxT) { const w = W(), dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz); if ((d < 0.8 || stopOnKind) && (!want || P.space.kind === want)) break; let yw = Math.atan2(dz, dx) + (stuck > 20 ? side * 0.9 : 0); if (stuck > 60) { side = -side; stuck = 0; }
      if (P.space.kind === 'station') { const sv = P.space.sv, c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), ux = Math.cos(yw), uz = Math.sin(yw); P.yaw = Math.atan2(ux * s + uz * c, ux * c - uz * s); } else P.yaw = yw; g.cam.yaw = P.yaw;
      const a = W(); P.update(1 / 30, { fw: 1, st: 0 }, ctx); g.cityStationSwitch(P); t += 1 / 30; const q = W(); if (Math.hypot(q.x - a.x, q.z - a.z) < 0.005) stuck++; else if (stuck < 20) stuck = 0; if (P.space.kind !== kinds[kinds.length - 1]) kinds.push(P.space.kind); }
    const w = W(); return { t: +t.toFixed(1), space: P.space.kind, kinds, dist: +Math.hypot(tx - w.x, tz - w.z).toFixed(1) }; }, [tx, tz, maxT, want, stopOnKind]);
  const walkPath = async (tx, tz, want, stopOnKind) => { const P0 = await p.evaluate(async ([tx, tz]) => { const m = await import('./src/city/cityNav.js'); const g = window.__game, P = g.player; const w = P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : P.p; const r = m.cityPath(g.world.city, w.x, w.z, tx, tz, { margin: 150, max: 250000, block: g.cityStationBlocked }); return r ? { pts: r.pts, len: Math.round(r.length) } : null; }, [tx, tz]);
    if (!P0) return { noPath: true, dist: 1e9 }; let last = null; let walked = 0; for (let i = 1; i < P0.pts.length; i++) { last = await walkTo(P0.pts[i][0], P0.pts[i][1], Math.max(60, Math.hypot(P0.pts[i][0] - P0.pts[i - 1][0], P0.pts[i][1] - P0.pts[i - 1][1]) / 0.8 + 15), i === P0.pts.length - 1 ? want : null, stopOnKind); walked += last.t; if (stopOnKind && want && last.space === want) break; } return { ...last, pathLen: P0.len, points: P0.pts.length, tWalk: +walked.toFixed(1) }; };
  const bal = () => p.evaluate(async () => (await import('./src/gameplay/economy.js')).balance());
  // starttijd: kort voor een M7-vertrek in Oostende richting Brugge (typetoewijzing volgt de gegenereerde dienstregeling)
  await start(START); const m7 = await p.evaluate(() => { const g = window.__game; const c = g.runs.filter(r => r.typeId === 'nmbs_m7' && !r.cancelled).map(r => { const a = r.stops.findIndex(s => s.station === 'oostende'), b = r.stops.findIndex(s => s.station === 'brugge'); return a >= 0 && b > a ? { id: r.id, dep: r.stops[a].dep } : null; }).filter(x => x && x.dep > 7 * 3600).sort((x, y) => x.dep - y.dep); return c[0] || null; });
  step('M7-vertrek in de dienstregeling', m7, !!m7); if (m7) await start({ ...START, time: m7.dep - 420 });
  step('start (stad)', await p.evaluate(() => ({ space: window.__game.player.space.kind })), true);
  await p.evaluate(() => { const g = window.__game, P = g.player;
    window.__walk = (tx, tz, o = {}) => { const dt = 1 / 30; let t = 0, maxJump = 0; const space0 = P.space;
      while (t < (o.maxT || 90)) { if (o.until && o.until()) return { ok: true, t, until: true, maxJump };
        const dx = tx - P.p.x, dz = tz - P.p.z; if (Math.hypot(dx, dz) < (o.tol || 0.35)) return { ok: true, t, maxJump, y: P.p.y };
        if (!P.trans) { P.yaw = Math.atan2(dz, dx); g.cam.yaw = P.yaw; } const q = { ...P.p };
        P.update(dt, { fw: 1, st: 0, run: !!o.run }, { portals: g.portals, leave: g.leaveSpace }); t += dt;
        if (P.space === space0 && !P.trans) maxJump = Math.max(maxJump, Math.hypot(P.p.x - q.x, P.p.z - q.z, P.p.y - q.y)); }
      return { ok: false, t, maxJump, p: { x: +P.p.x.toFixed(2), y: +P.p.y.toFixed(2), z: +P.p.z.toFixed(2) } }; };
    window.__brugge = (sim) => { const st = sim?.run?.stops || []; const i0 = st.findIndex(s => s.station === 'oostende'), i1 = st.findIndex(s => s.station === 'brugge'); return i0 >= 0 && i1 > i0; }; });
  // 3a. stad → station binnen
  const plaza = await p.evaluate(() => { const sv = window.__game.stationViews.get('oostende'), n = sv.nodes.plaza, e = sv.nodes.entrance || sv.nodes.hall; const a = sv.toWorld(n.x, n.y, n.z), b = sv.toWorld(e.x, e.y, e.z); return { x: a.x, z: a.z, ex: b.x, ez: b.z }; });
  const w1 = await walkPath(plaza.x, plaza.z, 'city'); const w2 = await walkTo(plaza.ex, plaza.ez, 90, 'station', true); step('stad → station Oostende binnen', { pad: w1, ingang: w2 }, w2.space === 'station');
  // 3b. trein naar Brugge kiezen en perron vinden (navigatie)
  await p.evaluate(() => { window.__game.timeScale = 1; });
  let pick = null; for (let k = 0; k < 60 && !pick; k++) { pick = await p.evaluate(() => { const g = window.__game, sv = g.player.space.sv, out = []; for (const sim of g.traffic.trains) { const tr = sim.assign?.[sv.st.id]; if (!tr?.platform || !window.__brugge(sim)) continue; const stop = sim.run.stops.find(s => s.station === 'oostende'); const tt = stop.dep ?? stop.arr; if (tt < g.time + 60) continue; out.push({ id: sim.id, tt, name: sim.spec?.name || sim.typeId, m7: /m7/i.test((sim.spec?.name || '') + sim.typeId), pi: sv.st.platforms.indexOf(tr.platform) }); }
      out.sort((a, b) => (b.m7 - a.m7) || (a.tt - b.tt)); return out[0] || null; }); if (!pick) { await p.evaluate(() => { window.__game.timeScale = 20; }); await p.waitForTimeout(2000); } }
  await p.evaluate(() => { window.__game.timeScale = 1; });
  step('trein naar Brugge gekozen', pick, !!pick);
  if (pick) {
    const nav = await p.evaluate((pi) => { const g = window.__game, sv = g.player.space.sv; const N = g.navToPlatform(sv.st.platforms[pi]); return N ? { label: N.label, pts: N.path.map(q => [q.x, q.y, q.z]) } : null; }, pick.pi);
    let mj = 0, ok = !!nav; if (nav) for (let i = 1; i < nav.pts.length; i++) { const r = await p.evaluate(([x, z]) => window.__walk(x, z, { maxT: 120 }), [nav.pts[i][0], nav.pts[i][2]]); mj = Math.max(mj, r.maxJump); if (!r.ok) { ok = false; break; } }
    const onPl = await p.evaluate(() => ({ y: +window.__game.player.p.y.toFixed(2), space: window.__game.player.space.kind }));
    step('perron gevonden en bereikt (navigatie, geen teleport)', { label: nav?.label, punten: nav?.pts.length, maxStap: +mj.toFixed(3), ...onPl }, ok && onPl.y > 0.5 && mj < 0.3); await shot('1_perron');
    // 4. wachten op de trein en instappen bij een open deur
    await p.evaluate(() => { window.__game.timeScale = 8; });
    await p.waitForFunction((id) => { const s = window.__game.traffic.byId.get(id); return s && (s.state === 'dwell' || Math.abs(s.phys.v) < 3 && !!s.assign?.oostende && [...window.__game.views.values()].some(v => v.sim === s)); }, pick.id, { timeout: 1500000, polling: 500 }).catch(() => {});
    await p.evaluate(() => { window.__game.timeScale = 1; });
    await p.waitForFunction((id) => { const s = window.__game.traffic.byId.get(id); return s && s.state === 'dwell' && s.doors >= 0.9 && !!s.assign?.oostende; }, pick.id, { timeout: 1500000, polling: 500 }).catch(() => {});
    await p.evaluate(() => { window.__game.timeScale = 1; });
    const board = await p.evaluate((id) => { const g = window.__game, P = g.player, sv = P.space.sv; const v = [...g.views.values()].find(q => q.sim.id === id); if (!v) return { noView: true }; const sim = v.sim; const pts = g.crowds.doorPoints(sv, v, sim); if (!pts.length) return { noDoors: true };
      const d = pts.reduce((a, c) => Math.hypot(c.x - P.p.x, c.z - P.p.z) < Math.hypot(a.x - P.p.x, a.z - P.p.z) ? c : a); const pth = g.pathTo(q => Math.hypot(q.x - d.x, q.z - d.z) < 2.5 && Math.abs(q.y - P.p.y) < 0.4, { max: 150000 }); if (pth) for (const q of pth.slice(1)) window.__walk(q.x, q.z, { maxT: 90, run: true }); const r = window.__walk(d.x, d.z, { maxT: 120, tol: 0.05, run: true, until: () => P.space.kind === 'car' }); let k = 0; while (P.trans && k++ < 60) P.update(1 / 30, { fw: 0, st: 0 }, { portals: g.portals });
      return { inCar: P.space.kind === 'car', train: sim.id, state: sim.state, doors: +sim.doors.toFixed(2), deur: { x: +d.x.toFixed(1), z: +d.z.toFixed(1) }, speler: { x: +P.p.x.toFixed(1), y: +P.p.y.toFixed(2), z: +P.p.z.toFixed(1) }, type: P.space.I?.type, decks: P.space.I?.decks?.length, walk: r.ok, t: r.t, pad: pth ? pth.length : 0 }; }, pick.id);
    step('ingestapt bij een open deur', board, !!board.inCar); await shot('2_ingestapt');
    if (board.inCar) {
      // 5. naar het bovendek en gaan zitten
      const up = await p.evaluate(() => { const g = window.__game, P = g.player; let s = P.space;
        if (!(s.I.decks?.length > 1)) { const vi = s.view.cars.findIndex(c => c.I && c.I.decks?.length > 1); if (vi < 0) return { geenDubbeldek: true };
          for (let k = 0; k < 8 && P.space.ci !== vi; k++) { const I = P.space.I, dir = vi > P.space.ci ? 1 : -1, c0 = P.space.ci; window.__walk(P.p.x, 0, { maxT: 8, tol: 0.15 }); window.__walk(dir > 0 ? I.x1 + 3 : I.x0 - 3, 0, { maxT: 50, until: () => P.space.ci !== c0 }); } s = P.space; if (!(s.I.decks?.length > 1)) return { nietBereikt: true }; }
        const I = s.I; const yU = I.decks[1].y; const ramp = I.floors.filter(f => f.ramp && Math.abs(Math.max(f.ramp.ya, f.ramp.yb) - yU) < 0.15).map(f => (f.ramp.yb < f.ramp.ya ? { ...f, ramp: { ...f.ramp, a: f.ramp.b, b: f.ramp.a, ya: f.ramp.yb, yb: f.ramp.ya } } : f)).sort((a, b) => Math.abs(a.ramp.a - P.p.x) - Math.abs(b.ramp.a - P.p.x))[0]; if (!ramp) return { geenTrap: true, decks: I.decks.map(d => d.y), ramps: I.floors.filter(f => f.ramp).map(f => [f.ramp.ya, f.ramp.yb]) }; const e = Math.sign(ramp.ramp.a - ramp.ramp.b); const zc = Math.min((ramp.z0 + ramp.z1) / 2, 0.55) /* niet in de uitstapzone van de deur (|z| > hw − 0,75) */;
        const legs = [[P.p.x, 0, { maxT: 8, tol: 0.15 }], [ramp.ramp.a + e * 1.0, -0.1, { maxT: 40, tol: 0.3 }], [ramp.ramp.a + e * 0.1, zc, { maxT: 8, tol: 0.15 }], [ramp.ramp.b - e * 0.6, zc, { maxT: 20, tol: 0.2 }], [ramp.ramp.b - e * 0.6, 0, { maxT: 10, tol: 0.2 }], [ramp.ramp.b - e * 3, 0, { maxT: 10, tol: 0.3 }]].map(([x, z, o]) => { const r = window.__walk(x, z, o); return [+x.toFixed(2), +z.toFixed(2), r.ok, +P.p.x.toFixed(2), +P.p.y.toFixed(2), +P.p.z.toFixed(2), P.space.kind, P.space.ci]; });
        const upper = Math.abs(P.p.y - I.decks[1].y) < 0.15; const seat = I.seats.filter(q => !q.occupied && Math.abs(q.y - P.p.y) < 1 && Math.abs(q.z) < 0.7 /* gangpadstoel: vrije stoel is dan de dichtste interactie */).sort((a, b) => Math.hypot(a.x - P.p.x, a.z - P.p.z) - Math.hypot(b.x - P.p.x, b.z - P.p.z))[0];
        return { upper, legs, ramp: [ramp.ramp.a, ramp.ramp.b, ramp.z0, ramp.z1], y: +P.p.y.toFixed(2), upperY: I.decks[1].y, seat: seat ? { no: seat.no, d: +Math.hypot(seat.x - P.p.x, seat.z - P.p.z).toFixed(2) } : null, type: I.type }; });
      // vrije gangpadstoelen op dit dek, dichtstbijzijnde eerst; naast de stoel gaan staan en E drukken (echte toets); volgende proberen als een reiziger in de weg staat
      const tries = [];
      for (let k = 0; k < 6; k++) { const tr = await p.evaluate((k) => { const P = window.__game.player, I = P.space?.I; if (!I) return null; const c = I.seats.filter(q => !q.occupied && Math.abs(q.y - P.p.y) < 0.3 && Math.abs(q.z) < 0.7).sort((a, b) => Math.hypot(a.x - P.p.x, a.z - P.p.z) - Math.hypot(b.x - P.p.x, b.z - P.p.z))[k]; if (!c) return null;
          const r = window.__walk(c.x, Math.sign(c.z) * 0.22, { maxT: 25, tol: 0.15 }); return { no: c.no, ok: r.ok, d: +Math.hypot(c.x - P.p.x, c.z - P.p.z).toFixed(2) }; }, k); if (!tr) break; tries.push(tr);
        if (!(tr.ok || tr.d < 1.0)) continue; /* armleuning houdt de speler ~0,3 m van het stoelmidden; E werkt tot 1,6 m */ await p.keyboard.press('KeyE'); await p.waitForTimeout(1200); if (await p.evaluate(() => !!window.__game.player.sitting)) break; }
      const sit = await p.evaluate((tries) => { const P = window.__game.player, I = P.space?.I; const near = I ? [...I.seats.filter(q => !q.occupied).map(q => ['seat', q.x, q.z, q.y]), ...(P.space.car.npcs || []).map(n => ['npc', n.lx, n.lz, n.ly])].map(([k, x, z, y]) => [k, +Math.hypot(x - P.p.x, z - P.p.z).toFixed(2), +(y - P.p.y).toFixed(2)]).sort((a, b) => a[1] - b[1]).slice(0, 3) : null; return { sitting: !!P.sitting, no: P.sitting?.no, y: +P.p.y.toFixed(2), tries, p: [+P.p.x.toFixed(2), +P.p.z.toFixed(2)], near }; }, tries);
      step('bovendek + gaan zitten (E)', { up, sit }, up.upper && sit.sitting); await p.evaluate(() => window.__game.setCam('seat')); await p.waitForTimeout(2500); await shot('3_zitplaats_bovendek');
      // 6. rit naar Brugge (blijven zitten)
      await p.evaluate(() => { window.__game.timeScale = 6; });
      await p.waitForFunction(() => { const g = window.__game, s = g.passengerTrain; if (!s) return true; const st = g.infra.stations.find(q => q.id === 'brugge'); return s.state === 'dwell' && s.doors >= 0.9 && st && Math.abs(st.s - s.sFront) < st.platLen + 200; }, null, { timeout: 2400000, polling: 1000 }).catch(() => {});
      await p.evaluate(() => { window.__game.timeScale = 1; });
      const arr = await p.evaluate(() => { const g = window.__game, s = g.passengerTrain, st = g.infra.stations.find(q => q.id === 'brugge'); return { train: !!s, state: s?.state, atBrugge: !!s && Math.abs(st.s - s.sFront) < st.platLen + 200, sitting: !!g.player.sitting, space: g.player.space.kind }; });
      step('zittend naar Brugge gereden', arr, arr.atBrugge && arr.sitting && arr.space === 'car');
      await p.keyboard.press('KeyE'); await p.waitForTimeout(800);
      // 7. uitstappen en naar de uitgang
      const al = await p.evaluate(() => { const g = window.__game, P = g.player, sim = g.passengerTrain; if (!sim || sim.state !== 'dwell') return { error: 'trein niet aan perron' }; const s = P.space, I = s.I; const stood = !P.sitting;
        if (I.decks.length > 1 && P.p.y > I.decks[0].y + 1) { const ramp = I.floors.filter(f => f.ramp && Math.abs(Math.max(f.ramp.ya, f.ramp.yb) - P.p.y) < 0.2).map(f => (f.ramp.yb < f.ramp.ya ? { ...f, ramp: { ...f.ramp, a: f.ramp.b, b: f.ramp.a, ya: f.ramp.yb, yb: f.ramp.ya } } : f)).sort((a, b) => Math.abs(a.ramp.b - P.p.x) - Math.abs(b.ramp.b - P.p.x))[0]; const e = Math.sign(ramp.ramp.a - ramp.ramp.b), zc = Math.min((ramp.z0 + ramp.z1) / 2, 0.55); window.__walk(P.p.x, 0, { maxT: 8, tol: 0.2 }); window.__walk(ramp.ramp.b - e * 0.6, 0, { maxT: 15 }); window.__walk(ramp.ramp.b - e * 0.6, zc, { maxT: 8 }); window.__walk(ramp.ramp.a + e * 1.0, zc, { maxT: 20 }); window.__walk(ramp.ramp.a + e * 1.0, -0.1, { maxT: 8 }); }
        const c = s.car, side = sim.doorSide || 1; const dr = c.doors.filter(d => d.d.side * (c.flip ? -1 : 1) === side).sort((a, b) => Math.abs(a.d.x - P.p.x) - Math.abs(b.d.x - P.p.x))[0]; if (!dr) return { error: 'geen deur aan perronzijde', stood };
        window.__walk(dr.d.x, 0, { maxT: 40, tol: 0.2 }); window.__walk(dr.d.x, dr.d.side * (I.hw + 2), { maxT: 10, tol: 0.1, until: () => P.space.kind === 'station' }); let k = 0; while (P.trans && k++ < 60) P.update(1 / 30, { fw: 0, st: 0 }, { portals: g.portals });
        return { stood, ok: P.space.kind === 'station', station: P.space.sv?.st.id, y: +P.p.y.toFixed(2) }; });
      step('opgestaan (E) en uitgestapt in Brugge', al, al.stood && al.ok && al.station === 'brugge'); await shot('4_brugge_perron');
      if (al.ok) { const ex = await p.evaluate(() => { const g = window.__game, P = g.player, n = P.space.sv.nodes.plaza || P.space.sv.nodes.entrance; const path = g.pathTo(q => Math.hypot(q.x - n.x, q.z - n.z) < 3 && Math.abs(q.y - n.y) < 0.6, { max: 150000 }); if (!path) return { ok: false, reason: 'geen pad' };
          let mj = 0; for (const q of path.slice(1)) { const r = window.__walk(q.x, q.z, { maxT: 120 }); mj = Math.max(mj, r.maxJump); if (!r.ok) return { ok: false, at: r.p }; } return { ok: true, punten: path.length, maxStap: +mj.toFixed(3), d: +Math.hypot(P.p.x - n.x, P.p.z - n.z).toFixed(1) }; });
        step('naar de uitgang (stationsplein Brugge)', ex, ex.ok && ex.maxStap < 0.3); await p.evaluate(() => window.__game.setCam('fp')); await shot('5_brugge_uitgang'); }
    }
  }
  { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer actief', be, be === RND); }
  step('JS-fouten', errs.slice(0, 6), errs.length === 0);
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `journey93_${RND}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

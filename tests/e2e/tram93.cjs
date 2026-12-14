// 9.3 e2e: verplichte test 11 – tramrit in Oostende (Kusttram op de echte Overture-sporen):
//  te voet naar halte Oostende Station, instappen met spelgeldticket (E), meerijden in de rijdende tram, uitstappen aan de
//  volgende echte halte (E), daarna zelf een tram besturen (B, W/S, T deuren) tot de volgende halte en afstappen (E).
// Echte toetsaanslagen (Playwright keyboard). Faalt als de speler vastzit, de tram niet komt of een stap niet werkelijk gebeurt.
// Gebruik: NODE_PATH=... node tests/e2e/tram93.cjs [uitvoermap] [webgl2|webgpu]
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
  const shot = async (n) => { try { const r = await shotChecked(p, path.join(OUT, `tram93_${n}_${RND}.png`)); if (r.black) step('beeld niet zwart: ' + n, r, false); return r; } catch (e) { console.log('screenshot', e.message); } };
  const walkTo = (tx, tz, maxT, want, stopOnKind) => p.evaluate(([tx, tz, maxT, want, stopOnKind]) => { const g = window.__game, P = g.player; const ctx = { portals: g.portals, leave: g.leaveSpace, cityExtra: g.cityStationCollide }; let t = 0, stuck = 0, side = 1, kinds = [P.space.kind];
    const W = () => P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : { x: P.p.x, y: P.p.y, z: P.p.z };
    while (t < maxT) { const w = W(), dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz); if ((d < 0.8 || stopOnKind) && (!want || P.space.kind === want)) break; let yw = Math.atan2(dz, dx) + (stuck > 20 ? side * 0.9 : 0); if (stuck > 60) { side = -side; stuck = 0; }
      if (P.space.kind === 'station') { const sv = P.space.sv, c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), ux = Math.cos(yw), uz = Math.sin(yw); P.yaw = Math.atan2(ux * s + uz * c, ux * c - uz * s); } else P.yaw = yw; g.cam.yaw = P.yaw;
      const a = W(); P.update(1 / 30, { fw: 1, st: 0 }, ctx); g.cityStationSwitch(P); t += 1 / 30; const q = W(); if (Math.hypot(q.x - a.x, q.z - a.z) < 0.005) stuck++; else if (stuck < 20) stuck = 0; if (P.space.kind !== kinds[kinds.length - 1]) kinds.push(P.space.kind); }
    const w = W(); return { t: +t.toFixed(1), space: P.space.kind, kinds, dist: +Math.hypot(tx - w.x, tz - w.z).toFixed(1) }; }, [tx, tz, maxT, want, stopOnKind]);
  const walkPath = async (tx, tz, want, stopOnKind) => { const P0 = await p.evaluate(async ([tx, tz]) => { const m = await import('./src/city/cityNav.js'); const g = window.__game, P = g.player; const w = P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : P.p; const r = m.cityPath(g.world.city, w.x, w.z, tx, tz, { margin: 150, max: 250000, block: g.cityStationBlocked }); return r ? { pts: r.pts, len: Math.round(r.length) } : null; }, [tx, tz]);
    if (!P0) return { noPath: true, dist: 1e9 }; let last = null; let walked = 0; for (let i = 1; i < P0.pts.length; i++) { last = await walkTo(P0.pts[i][0], P0.pts[i][1], Math.max(60, Math.hypot(P0.pts[i][0] - P0.pts[i - 1][0], P0.pts[i][1] - P0.pts[i - 1][1]) / 0.8 + 15), i === P0.pts.length - 1 ? want : null, stopOnKind); walked += last.t; if (stopOnKind && want && last.space === want) break; } return { ...last, pathLen: P0.len, points: P0.pts.length, tWalk: +walked.toFixed(1) }; };
  const bal = () => p.evaluate(async () => (await import('./src/gameplay/economy.js')).balance());
  // ---- start + Kusttram aanwezig
  await start(START); const info = await p.evaluate(() => { const k = window.__game.world.city.trams?.[0]; return k ? { ...k.info(), mesh: k.mBody.count } : null; });
  step('Kusttram geladen (echte sporen, haltes)', info && { lines: info.lines.map(l => [l.dest, l.km, l.stops.length]), mesh: info.mesh, note: info.note }, !!info && info.lines.length >= 2 && info.mesh > 0);
  // ---- 1. te voet naar halte Oostende Station (perronplek naast het westwaartse spoor)
  const stop = await p.evaluate(async () => { const g = window.__game, k = g.world.city.trams[0], { okAt } = await import('./src/city/cityNav.js'); const L = k.lines.find(l => l.dest === 'De Panne' && l.stops[0]?.name === 'Oostende Station'); if (!L) return null; const st = L.stops[0]; const c = L.at(st.s, {}), nx = -c.tz, nz = c.tx;
    for (const w of [3, -3, 4, -4, 5, -5, 6, -6, 8, -8]) { const x = c.x + nx * w, z = c.z + nz * w; if (okAt(g.world.city, x, z) != null) return { x, z, name: st.name, s: st.s, li: k.lines.indexOf(L) }; } return null; });
  step('halte gevonden', stop, !!stop);
  if (stop) { const w = await walkPath(stop.x, stop.z, 'city'); step('te voet naar de tramhalte', w, w.dist <= 2.5);
    // tijd tot vlak voor de volgende tram aan deze halte (kleine sprong vooruit in de simulatie, geen teleport van de speler)
    const dep = await p.evaluate(([name]) => { const g = window.__game, k = g.world.city.trams[0]; const d = k.departures(name, g.time, 4).filter(x => x.dest === 'De Panne' && x.time > g.time + 5)[0]; if (d) { const T = d.time - 12; g.traffic.time = T; g.time = T; } return d ? { dest: d.dest, time: d.time } : null; }, [stop.name]);
    step('volgende tram volgens (benaderde) dienstregeling', dep, !!dep);
    await p.waitForFunction(() => window.__game.tramInteractables().some(i => i.kind === 'tramBoard'), null, { timeout: 240000, polling: 300 }).catch(() => {});
    const eur0 = await bal(); await p.keyboard.press('KeyE'); await p.waitForTimeout(1500);
    const rd = await p.evaluate(() => { const g = window.__game, R = g.tramRide; return R ? { from: R.from, id: R.id } : null; }); const eur1 = await bal();
    step('ingestapt met spelgeldticket (E)', { rd, eur0, eur1 }, !!rd && Math.abs(eur0 - eur1 - 2.5) < 0.01);
    await p.evaluate(() => window.__game.setCam('tp')); await p.waitForTimeout(2500); await shot('1_in_de_tram');
    // ---- 2. meerijden tot de tweede halte en daar uitstappen
    const p0 = await p.evaluate(() => ({ x: window.__game.player.p.x, z: window.__game.player.p.z }));
    await p.waitForFunction(() => { const R = window.__game.tramRide; if (!R) return true; const v = R.k.last.find(q => q.id === R.id); return v && v.dwell && v.stop && R.stops.length >= 2; }, null, { timeout: 600000, polling: 250 }).catch(() => {});
    const atStop = await p.evaluate(() => { const R = window.__game.tramRide; const v = R && R.k.last.find(q => q.id === R.id); return v ? { stop: v.stop?.name, dwell: v.dwell, stops: R.stops } : null; });
    await p.keyboard.press('KeyE'); await p.waitForTimeout(1500);
    const off = await p.evaluate(async ([x0, z0]) => { const g = window.__game, P = g.player, { okAt } = await import('./src/city/cityNav.js'); return { ride: !!g.tramRide, space: P.space.kind, walk: okAt(g.world.city, P.p.x, P.p.z) != null, moved: Math.round(Math.hypot(P.p.x - x0, P.p.z - z0)) }; }, [p0.x, p0.z]);
    step('meegereden en uitgestapt aan een echte halte (E)', { atStop, off }, !!atStop?.dwell && !off.ride && off.space === 'city' && off.walk && off.moved > 300);
    await shot('2_uitgestapt');
    // ---- 3. zelf een tram besturen (B) tot de volgende halte, halteren, deuren (T), afstappen (E)
    await p.keyboard.press('KeyB'); await p.waitForTimeout(1200);
    const d0 = await p.evaluate(() => { const D = window.__game.tramDrive; return D ? { dest: D.v.L.dest, next: D.v.L.stops[D.next]?.name, doors: D.doors } : null; }); step('bestuurder geworden (B)', d0, !!d0 && !!d0.next);
    if (d0) { await p.keyboard.press('KeyT'); await p.waitForTimeout(600);
      let t = 0, phase = 'rijden', held = null; const hold = async (k) => { if (held === k) return; if (held) await p.keyboard.up(held); held = k; if (k) await p.keyboard.down(k); };
      while (t < 900) { const s = await p.evaluate(() => { const D = window.__game.tramDrive; if (!D) return null; const nx = D.v.L.stops[D.next]; return { vel: D.vel, dn: nx ? nx.s - D.v.s : null, doors: D.doors, log: D.log.length }; }); if (!s || s.dn == null) break;
        if (s.log >= 1 + (d0.doors ? 0 : 0) && s.doors) { phase = 'halte'; break; }
        const brake = s.vel * s.vel / (2 * 1.1) + 2.5; if (s.dn > brake) await hold('KeyW'); else if (s.vel > 0.05) await hold('KeyS'); else { await hold(null); await p.keyboard.press('KeyT'); }
        await p.waitForTimeout(150); t += 0.15 + 0.05; }
      await hold(null); const dl = await p.evaluate(() => { const D = window.__game.tramDrive; return D ? { log: D.log, over: +(D.over || 0).toFixed(1) } : null; });
      step('naar de volgende halte gereden en gehalteerd (deuren T)', dl, !!dl && dl.log.some(e => !e.missed && Math.abs(e.err) < 6));
      await shot('3_tram_besturen');
      await p.keyboard.press('KeyE'); await p.waitForTimeout(1200); const ex = await p.evaluate(() => ({ drive: !!window.__game.tramDrive, space: window.__game.player.space.kind })); step('afgestapt (E)', ex, !ex.drive && ex.space === 'city'); }
  }
  { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer actief', be, be === RND); }
  step('JS-fouten', errs.slice(0, 6), errs.length === 0);
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `tram93_${RND}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();

// 9.2 e2e: overloopwissel (echte OSM-data) op Oostende–Brussel met verkeer. Speler legt een overloopwissel om, rijdt naar
// tegenspoor (traject vastgelegd, tegentreinen vastgehouden), en via de overloop terug naar het eigen spoor.
// Gebruik: NODE_PATH=... node tests/e2e/xo92.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shot: shot3d } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true, hud: 'extended' })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 });
  const res = { renderer: RND, steps: [] }; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); }; let fail = 0;
  step('backend', await p.evaluate(() => window.__game.r.backend));
  // kies de overloop met het kortste haalbare tegenspoortraject (op dit moment geen tegentrein binnen 3 km)
  let pick = null; for (let k = 0; k < 40; k++) { pick = await p.evaluate(() => { const g = window.__game, n = g.net, sim = g.playerTrain, d = sim.dir, tr = g.traffic.trains; let best = null, tried = 0, why = {};
    for (const x of n.xos) { const e = n.xoEntry(x, d); if (e.from !== d) continue; tried++; const r = n.reserveFor(x, sim, d, tr); if (!r.res) { why[r.why] = (why[r.why] || 0) + 1; continue; } const span = r.res.hi - r.res.lo; if (!best || span < best.span) best = { id: x.id, entry: e.entry, span, back: r.res.xout.id, lo: r.res.lo, hi: r.res.hi }; }
    if (best) { sim.sFront = best.entry - d * 450; sim.phys.v = 0; sim.state = 'run'; sim.doors = 0; sim.doorTarget = 0; sim.autopilot = false; sim.dwellUntil = 0; sim.lane = undefined; g.timeScale = 4; g.setCam('chase'); }
    return { xos: n.xos.length, tried, why, best }; }); if (pick.best) break; if (k === 0) step('wachten op vrij traject', pick.why); await p.evaluate(() => { window.__game.timeScale = 8; }); await p.waitForTimeout(4000); } // tegentrein laten passeren
  step('keuze', pick); if (!pick.best) { console.log('MISLUKT: geen haalbare overloop'); process.exit(1); }
  await p.waitForTimeout(1500); await p.evaluate(() => window.__game.clearTrip());
  const throwNext = async () => p.evaluate(() => { const g = window.__game; g.D.reverser = 1; const sw = g.net.nextSwitch(g.playerTrain, 1200, 1); g.driverAction('switchNext'); return { id: sw?.id, target: sw?.target, res: g.net.res ? { by: g.net.res.by, lo: Math.round(g.net.res.lo), hi: Math.round(g.net.res.hi), back: g.net.res.xout.id } : null }; });
  const drive = async (untilJs, maxMs, vmax) => p.evaluate(async ([untilJs, maxMs, vmax]) => { const g = window.__game, sim = g.playerTrain, n = g.net, until = new Function('g', 'sim', 'n', untilJs); g.D.reverser = 1; const t0 = performance.now(); let maxV = 0, intr = 0, held = 0;
    while (performance.now() - t0 < maxMs) { const v = Math.abs(sim.phys.v); maxV = Math.max(maxV, v); g.D.traction = v < vmax ? 0.5 : 0; g.D.brake = v > vmax + 0.8 ? 0.4 : 0;
      if (n.res) for (const t of g.traffic.trains) { if (t === sim || t.inactive || t.dir !== n.res.side) continue; const a = Math.min(t.sFront, t.sFront - t.dir * t.len), b = Math.max(t.sFront, t.sFront - t.dir * t.len); if (b >= n.res.lo && a <= n.res.hi) intr++; else if (Math.abs(t.phys.v) < 0.1 && Math.min(Math.abs(a - n.res.lo), Math.abs(b - n.res.hi), Math.abs(a - n.res.hi), Math.abs(b - n.res.lo)) < 1500) held++; }
      if (until(g, sim, n)) break; await new Promise(r => setTimeout(r, 150)); }
    g.D.traction = 0; g.D.brake = 0.6; const h = g.hud || {};
    return { ok: !!until(g, sim, n), s: Math.round(sim.sFront), maxKmh: +(maxV * 3.6).toFixed(1), wrong: n.wrongLine(sim), side: n.sideAt(sim, sim.sFront), lat: +(n.latFor(sim, sim.sFront) ?? 0).toFixed(2), hudWrong: !!h.wrongLine, limit: h.limit, emergency: sim.phys.ctl.emergency, intrusions: intr, heldSamples: held }; }, [untilJs, maxMs, vmax]);
  const t1 = await throwNext(); step('wissel om', t1); if (!t1.res || t1.res.by !== 'P' && !t1.res.by) fail++;
  await p.waitForFunction(() => { const g = window.__game, x = g.net.xos.find(x => x.id === g.net.res?.xin.id); return x && x.set === 'diverging'; }, null, { timeout: 60000, polling: 200 }).catch(() => { fail++; });
  const a = await drive("return n.wrongLine(sim) && n.sideAt(sim, sim.sFront) === -sim.dir && !n.onXo(sim, sim.sFront) && !n.onXo(sim, sim.sFront - sim.dir * sim.len)", 600000, 10.5); step('naar tegenspoor', a);
  if (!a.ok || !a.hudWrong || a.limit > 40 || a.maxKmh > 45 || a.emergency) fail++;
  await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, `xo_tegenspoor_${RND}.png`), timeout: 180000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, `xo_tegenspoor_${RND}_3d.png`));
  const b1 = await drive("const x = n.res && n.res.xout; if (!x) return true; const e = n.xoEntry(x, sim.dir); return sim.dir * (e.entry - sim.sFront) < 120", 900000, 10.5); step('tot overloop terug', b1); if (!b1.ok || b1.intrusions) fail++;
  await p.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) < 0.2, null, { timeout: 120000, polling: 300 });
  const t2 = await throwNext(); step('wissel terug om', t2);
  await p.waitForFunction(() => { const g = window.__game, x = g.net.res?.xout; return !x || x.set === 'diverging'; }, null, { timeout: 60000, polling: 200 }).catch(() => { fail++; });
  const c = await drive("return !n.wrongLine(sim) && !n.res", 600000, 10.5); step('terug op eigen spoor', c); if (!c.ok || c.wrong || c.emergency) fail++;
  await p.waitForTimeout(2000); await p.screenshot({ path: path.join(OUT, `xo_terug_${RND}.png`), timeout: 180000 });
  step('rapport', await p.evaluate(() => (window.__game.report?.events || []).slice(-10).map(e => [e.kind || e.type, e.txt || ""].join(": "))));
  res.errors = errs; console.log(errs.length ? errs.slice(0, 10).join('\n') : 'GEEN JS-FOUTEN'); if (errs.length) fail++;
  fs.writeFileSync(path.join(OUT, `xo92_${RND}.json`), JSON.stringify(res, null, 1)); console.log(fail ? 'MISLUKT: ' + fail : 'ALLES GESLAAGD');
  await b.close(); process.exit(fail ? 1 : 0);
})();

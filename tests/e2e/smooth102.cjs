// 10.2 Algemene soepelheid: alle dagelijkse acties in een lopende rit, identiek voor elke versie (A/B), per fase gemeten:
// FPS, 1%-lows (gemiddelde van de traagste 1 % beelden), p50/p95/p99-frametijd, langste beeld, en blokkades van de
// hoofdthread (PerformanceObserver 'longtask': aantal > 50 ms, aantal > 200 ms, langste, totale geblokkeerde tijd).
// Fasen: rust (station), RailPhone open/dicht, instellingen in het spel (pauzemenu + 'Bediening aanpassen'), machinist ↔
// door de trein lopen (reiziger), regen, sneeuw, nacht, achtergrondtaken (autosave + tijdversnelling = wereldstreaming),
// drukke stations (Brussel-Zuid in de spits, tweede rit = warme start), reiziger: in- en uitstappen en overstappen.
// Een fase meldt ook of de actie echt gebeurde (bv. 'ingestapt'); niets wordt verondersteld.
// SwiftShader (softwarerendering): absolute FPS zeggen niets over echte hardware – alleen de verhouding tussen versies
// en tussen fasen op dezelfde machine telt.
// Gebruik: RENDERER=webgl2|webgpu node tests/e2e/smooth102.cjs <game-map> <uitvoer.json> [profiel] [poort]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'smooth102.json'), PROF = process.argv[4] || 'verylow';
const RND = process.env.RENDERER || 'webgl2', PORT = +(process.argv[5] || 8480 + (RND === 'webgpu' ? 1 : 0)), SEC = +(process.env.SEC || 20);
const PHASES = (process.env.PHASES || 'idle,phone,settings,walk,rain,snow,night,background,busy,passenger').split(',');
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
const RIDE = { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 };
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's102-'));
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 960, height: 540 }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
  await ctx.addInitScript((x) => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify(x)); }, { profile: PROF, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, autoSave: false });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200))); p.on('crash', () => errs.push('PAGINA GECRASHT'));
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; const res = { version: ver, renderer: RND, profile: PROF, secPerPhase: SEC, at: new Date().toISOString(), host: { cpus: os.cpus().length }, phases: {} };
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 120000 });
  // meters: elk gerenderd beeld (ook na een nieuwe rit) en elke lange taak van de hoofdthread
  await p.evaluate(() => { const F = window.__F = { ts: [], lt: [] }; const hook = () => { const g = window.__game; if (!g || g.__fh) return; g.__fh = 1; const o = g.frame; g.frame = function (...a) { const r = o.apply(this, a); F.ts.push(performance.now()); if (F.ts.length > 40000) F.ts.splice(0, 20000); return r; }; }; setInterval(hook, 100);
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) F.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: false }); } catch (e) { F.noLongtask = true; } });
  const start = async (cfg) => { await p.evaluate(c => window.__app.start(c), cfg); await p.waitForFunction(() => window.__game && window.__game.running && window.__loadTimeline, null, { timeout: 400000, polling: 250 }); await p.waitForTimeout(5000); };
  await start(RIDE);
  const stats = (t0, t1) => p.evaluate(([a, b]) => { const F = window.__F; const ts = F.ts.filter(x => x >= a && x <= b); const iv = []; for (let i = 1; i < ts.length; i++) iv.push(ts[i] - ts[i - 1]); const s = [...iv].sort((x, y) => x - y);
    const q = (f) => s.length ? +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(1) : null; const worst = s.slice(Math.floor(s.length * 0.99)); const lw = worst.length ? worst.reduce((x, y) => x + y, 0) / worst.length : null;
    const lt = F.lt.filter(([st]) => st >= a && st <= b).map(x => x[1]);
    return { frames: ts.length, fps: +(ts.length / ((b - a) / 1000)).toFixed(1), low1: lw ? +(1000 / lw).toFixed(1) : null, p50: q(0.5), p95: q(0.95), p99: q(0.99), maxMs: s.length ? Math.round(s[s.length - 1]) : null,
      longTasks: lt.length, longOver200: lt.filter(x => x > 200).length, longestTaskMs: lt.length ? Math.round(Math.max(...lt)) : 0, blockedMs: Math.round(lt.reduce((x, y) => x + y, 0)), longtaskApi: !F.noLongtask }; }, [t0, t1]);
  const now = () => p.evaluate(() => performance.now());
  const phase = async (name, fn) => { if (!PHASES.includes(name)) return; const e0 = errs.length, t0 = await now(); let info = {}; try { info = (await fn()) || {}; } catch (e) { info.error = String(e.message || e).slice(0, 300); }
    const t1 = await now(); const st = await stats(t0, t1); const run = await p.evaluate(() => !!window.__game?.running);
    res.phases[name] = { ...info, ms: Math.round(t1 - t0), ...st, runningAfter: run, errors: errs.slice(e0, e0 + 5) }; console.log(name, JSON.stringify(res.phases[name])); fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); };
  const wait = (ms) => p.waitForTimeout(ms);
  await phase('idle', async () => { await wait(SEC * 1000); return { what: 'rust op het perron (Oostende, 13 u)' }; });
  await phase('phone', async () => p.evaluate(async (N) => { const ui = window.__app.ui; let n = 0, shown = 0; const T0 = performance.now(); while (performance.now() - T0 < N * 1000) { ui.phone(); await new Promise(f => setTimeout(f, 700)); const el = document.getElementById('phone'); if (el && !el.hidden) shown++; if (el) el.hidden = true; await new Promise(f => setTimeout(f, 700)); n++; } return { opens: n, seenOpen: shown }; }, SEC));
  await phase('settings', async () => p.evaluate(async (N) => { const ui = window.__app.ui, g = window.__game; const M = await import('./src/ui/mobile.js'); let n = 0, ok = 0; const T0 = performance.now();
    while (performance.now() - T0 < N * 1000) { ui.pauseMenu(); await new Promise(f => setTimeout(f, 600)); const b = document.getElementById('pRes'); if (b) { ok++; b.click(); } await new Promise(f => setTimeout(f, 600));
      if (M.mobileSettings) { M.mobileSettings(ui, g); await new Promise(f => setTimeout(f, 600)); const c = document.getElementById('mobOk'); if (c) { ok++; c.click(); } await new Promise(f => setTimeout(f, 600)); } n++; }
    g.paused = false; return { cycles: n, dialogsSeen: ok }; }, SEC));
  await phase('walk', async () => p.evaluate(async (N) => { const g = window.__game; if (g.D) { g.D.reverser = 0; g.D.brake = 1; } /* lopen mag alleen met omkeerschakelaar 0 en rem aan */ let n = 0, walked = 0; const T0 = performance.now(); while (performance.now() - T0 < N * 1000) { g.driverAction?.('walk'); await new Promise(f => setTimeout(f, 1500)); if (g.walking) walked++; n++; } if (g.walking) { g.driverAction?.('walk'); await new Promise(f => setTimeout(f, 1500)); } return { toggles: n, timesWalking: walked, cabAtEnd: g.camMode }; }, SEC));
  const wx = (type) => async () => { const o = await p.evaluate((t) => { const g = window.__game; g.weather.set(t, false); return g.weather.type; }, type); await wait(SEC * 1000); return { weather: o }; };
  await phase('rain', wx('rain'));
  await phase('snow', wx('snow'));
  await phase('night', async () => { const o = await p.evaluate(() => { const g = window.__game; g.weather.set('clear', true); g.time = 22.5 * 3600; return g.time; }); await wait(SEC * 1000); await p.evaluate(() => { window.__game.time = 13 * 3600; }); return { time: o }; });
  await phase('background', async () => p.evaluate(async (N) => { const g = window.__game, app = window.__app; const ts0 = g.timeScale; g.timeScale = 4; let saves = 0; const T0 = performance.now();
    while (performance.now() - T0 < N * 1000) { try { app.saveTo?.('auto', false); saves++; } catch (e) { /* geen opslag */ } await new Promise(f => setTimeout(f, 4000)); } g.timeScale = ts0; return { autosaves: saves, timeScale: 4, kmAtEnd: g.playerTrain ? +(g.playerTrain.s / 1000).toFixed(2) : null }; }, SEC));
  await phase('busy', async () => { const t0 = Date.now(); await start({ ...RIDE, route: 'oostende-brussel', from: 'brussel-zuid', dir: -1, time: 8 * 3600 + 15 * 60 }); const load = Date.now() - t0;
    const t1 = await now(); await wait(SEC * 1000); const info = await p.evaluate(() => { const g = window.__game; let npc = 0; g.scene?.traverse(o => { if (o.userData?.npc || o.isSkinnedMesh) npc++; }); return { warmStart: !!g.warmStart, station: g.startStation?.name, people: npc }; });
    return { ...info, loadMs: load, measuredFromMs: Math.round(t1) }; });
  await phase('passenger', async () => { await start({ ...RIDE, mode: 'passenger', from: 'brugge', time: 13 * 3600 + 5 * 60 });
    // echt in- en uitstappen zoals een speler: naar een open deur van een stilstaande trein gaan en vooruit lopen (W)
    return p.evaluate(async (N) => { const g = window.__game, P = g.player, I = g.input; const log = []; const T0 = performance.now(); let onAt = 0, boards = 0, alights = 0, transfers = 0; const ts0 = g.timeScale;
      const walkIn = async (ms) => { I.setVirtual('KeyW', true); await new Promise(f => setTimeout(f, ms)); I.setVirtual('KeyW', false); };
      while (performance.now() - T0 < N * 6 * 1000) {
        const sp = P.space;
        if (sp?.kind === 'station') { g.timeScale = 4; let done = false;
          for (const [, v] of g.views) { const sim = v.sim; if (sim.doors < 0.9 || sim.state !== 'dwell' || !sim.assign[sp.sv.st.id]) continue; const pts = g.crowds.doorPoints(sp.sv, v, sim); if (!pts.length) continue; const d = pts[0];
            P.p.x = d.x; P.p.z = d.z; await walkIn(700); if (g.passengerTrain) { boards++; onAt = performance.now(); log.push('ingestapt in ' + sim.id + ' @' + Math.round(performance.now() - T0)); done = true; break; } }
          if (!done) await new Promise(f => setTimeout(f, 800)); }
        else if (sp?.kind === 'car') { const sim = sp.view.sim; g.timeScale = sim.state === 'dwell' ? 1 : 6;
          if (sim.state === 'dwell' && sim.doors >= 0.9 && performance.now() - onAt > 8000) { const c = sp.car, hw = sp.I.hw; const dr = c.doors.find(dr => dr.d.side * (c.flip ? -1 : 1) === (sim.doorSide || 1));
            if (dr) { P.p.x = dr.d.x; P.p.z = dr.d.side * (hw - 0.5); P.yaw = dr.d.side > 0 ? -Math.PI / 2 : Math.PI / 2; g.cam.yaw = P.yaw; await walkIn(700); if (!g.passengerTrain) { alights++; log.push('uitgestapt @' + Math.round(performance.now() - T0)); } } }
          await new Promise(f => setTimeout(f, 700)); }
        else if (sp?.kind === 'city') { const sv = g.stationViews.get(g.startStation?.id) || [...g.stationViews.values()][0]; if (sv) { P.enterStation(sv, 0, 0.76, 0, 0); log.push('straat → station (verplaatst, het wandelen ernaartoe is niet gemeten) @' + Math.round(performance.now() - T0)); } await new Promise(f => setTimeout(f, 700)); }
        else await new Promise(f => setTimeout(f, 700));
        const tb = document.getElementById('btnTransfer'); if (transfers < 3 && tb && !tb.hidden && tb.offsetParent) { tb.click(); transfers++; log.push('overstapknop @' + Math.round(performance.now() - T0)); await new Promise(f => setTimeout(f, 800)); window.__app.ui.closeModal?.(); }
        if (boards >= 2 && alights >= 2) break; }
      g.timeScale = ts0; return { boards, alights, transferButton: transfers, events: log.slice(0, 20), onTrainAtEnd: !!g.passengerTrain }; }, SEC); });
  res.errors = errs.slice(0, 20); fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); await ctx.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1); });

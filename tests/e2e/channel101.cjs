// 10.1 Kanaaltunnel, Eurostar en internationale reizen – expliciete speelbaarheidscontrole in de echte game (per renderer).
// Per geval: rit starten (bestuurder, standaardtrein), wachten tot het spel loopt en controleren:
//  - geen JS-fouten, de trein is een Eurostar (e320/e300) waar dat hoort,
//  - de verwachte stations staan op de route (namen uit de routegegevens, niets toegevoegd),
//  - waar de route door de Kanaaltunnel gaat: de langste tunnel is ≥ 37 km (onderzeese buis; echte lengte 50,5 km) en de
//    lijnsnelheid in het midden is 160 km/h (Eurotunnel),
//  - aantal gesimuleerde ritten in de dienstregeling (informatief; de dienstregeling is een patroon, geen officiële).
// Rit door de tunnel: london-lille vanaf Calais-Fréthun richting London met autopiloot tot diep in de tunnel; beeld niet zwart.
// Gebruik: node channel101.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shotChecked } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
const EUROSTAR = /^(e320|e300|eurostar|class374|tgv_?eurostar)/i;
const CASES = [
  { id: 'london-lille', stations: ['St Pancras', 'Ebbsfleet', 'Ashford', 'Calais-Fréthun', 'Lille-Europe'], channel: true, eurostar: true },
  { id: 'reis:london-brussel', stations: ['St Pancras', 'Lille-Europe', 'Brussel-Zuid'], channel: true, eurostar: true },
  { id: 'reis:brussel-london', stations: ['Brussel-Zuid', 'Lille-Europe', 'St Pancras'], channel: true, eurostar: true },
  { id: 'reis:london-paris', stations: ['St Pancras', 'Lille-Europe', 'Paris'], channel: true, eurostar: true },
  { id: 'reis:paris-london', stations: ['Paris', 'Lille-Europe', 'St Pancras'], channel: true, eurostar: true },
  { id: 'reis:amsterdam-london', stations: ['Amsterdam', 'Rotterdam', 'Antwerpen', 'Brussel-Zuid', 'Lille-Europe', 'St Pancras'], channel: true, eurostar: true },
  { id: 'reis:london-amsterdam', stations: ['St Pancras', 'Lille-Europe', 'Brussel-Zuid', 'Antwerpen', 'Rotterdam', 'Amsterdam'], channel: true, eurostar: true },
  { id: 'reis:paris-brussel', stations: ['Paris', 'Brussel-Zuid'] },
  { id: 'reis:amsterdam-brussel', stations: ['Amsterdam', 'Rotterdam', 'Antwerpen', 'Brussel'] },
  { id: 'brussel-lille', stations: ['Brussel-Zuid', 'Lille-Europe'] },
  { id: 'paris-lille', stations: ['Paris', 'Lille-Europe'] },
];
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'];
(async () => {
  const OUT = process.argv[2] || '.', which = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
  const log = (o) => fs.appendFileSync(path.join(OUT, 'channel101.jsonl'), JSON.stringify(o) + '\n'); // meteen bewaard
  const b = await chromium.launch({ args: ARGS }); const res = {};
  const open = async (rnd) => { const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false })), rnd);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 120000 }); return { ctx, p, errs }; };
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const out = res[rnd] = { cases: [], drive: null };
    for (const c of CASES) {
      const { ctx, p, errs } = await open(rnd); const r = { rnd, id: c.id };
      try {
        await p.evaluate((id) => window.__app.start({ mode: 'driver', route: id, dir: 1, time: 11 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: true, events: false }), c.id);
        await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 }); await p.waitForTimeout(2000);
        Object.assign(r, await p.evaluate(() => { const g = window.__game, R = g.route; const T = (R.tunnels || []).map(t => t.s1 - t.s0); const L = Math.max(0, ...T); const t = (R.tunnels || []).find(x => x.s1 - x.s0 === L);
          return { routeId: R.data?.id, km: +((R.L || 0) / 1000).toFixed(1), train: g.playerTrain?.spec?.id || null, stations: g.infra.stations.map(s => s.name),
            longestTunnelM: Math.round(L), tunnelMidKmh: t ? Math.round(R.lineLimit((t.s0 + t.s1) / 2)) /* km/h */ : null, runs: g.traffic?.runs?.length ?? null,
            eurostarRuns: (g.traffic?.runs || []).filter(x => { try { return /eurostar|e320|e300/i.test(JSON.stringify(x, (k, v) => (k === 'stops' ? undefined : v))); } catch (e) { return false; } }).length }; }));
        r.missingStations = c.stations.filter(n => !r.stations.some(s => s.includes(n)));
        r.checks = { started: true, noErrors: errs.length === 0, stations: r.missingStations.length === 0, eurostar: !c.eurostar || EUROSTAR.test(r.train || ''),
          channelTunnel: !c.channel || r.longestTunnelM >= 37000, channelSpeed160: !c.channel || r.tunnelMidKmh === 160 };
        r.stations = r.stations.length;
      } catch (e) { r.fail = e.message.slice(0, 300); r.checks = { started: false }; }
      r.errors = errs.slice(0, 5); r.ok = Object.values(r.checks).every(Boolean); out.cases.push(r); log(r); console.log(r.ok ? 'OK  ' : 'FOUT', rnd, c.id, JSON.stringify(r.checks), r.train, r.longestTunnelM, r.tunnelMidKmh, r.missingStations || '');
      await ctx.close();
    }
    // rit door de tunnel: vanaf Calais-Fréthun richting London
    { const { ctx, p, errs } = await open(rnd); const d = { rnd, id: 'london-lille', from: 'calais-frethun', dir: -1 };
      try {
        await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'london-lille', from: 'calais-frethun', dir: -1, time: 11 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: false, events: false }));
        await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 }); await p.waitForTimeout(2000);
        await p.evaluate(() => { const g = window.__game, tr = g.playerTrain; g.timeScale = 6; if (!tr.autopilot && g.controls?.autopilot) g.controls.autopilot(); if (!tr.autopilot) { tr.autopilot = true; tr.autoDoors = true; } });
        const t0 = Date.now(); let st = null;
        while (Date.now() - t0 < 25 * 60000) { st = await p.evaluate(() => { const g = window.__game, tr = g.playerTrain, R = g.route; const t = R.tunnelAt(tr.sFront); return { s: Math.round(tr.sFront), v: Math.round(tr.phys.v * 3.6), td: +(g.tunnelF || 0).toFixed(2), inTunnelM: t ? Math.round(Math.min(tr.sFront - t.s0, t.s1 - tr.sFront)) : 0, tunnelLen: t ? Math.round(t.s1 - t.s0) : 0, lim: Math.round(R.lineLimit(tr.sFront)) }; });
          if (st.tunnelLen >= 37000 && st.inTunnelM > 2000 && st.td > 0.9) break; await p.waitForTimeout(5000); }
        d.state = st; d.reachedDeepTunnel = st.tunnelLen >= 37000 && st.inTunnelM > 2000;
        d.img = await shotChecked(p, path.join(OUT, `channel101_${rnd}_tunnel.png`));
        d.checks = { reachedDeepTunnel: d.reachedDeepTunnel, notBlack: !d.img.black, speedLimit160: st.lim === 160, moving: st.v > 30, noErrors: errs.length === 0 };
      } catch (e) { d.fail = e.message.slice(0, 300); d.checks = { started: false }; }
      d.errors = errs.slice(0, 5); d.ok = Object.values(d.checks).every(Boolean); out.drive = d; log(d); console.log(d.ok ? 'OK  ' : 'FOUT', rnd, 'tunnelrit', JSON.stringify(d.checks), JSON.stringify(d.state || {}), JSON.stringify(d.img || {}));
      await ctx.close(); }
    out.pass = out.cases.every(x => x.ok) && out.drive?.ok;
  }
  const pass = Object.values(res).every(r => r.pass); fs.writeFileSync(path.join(OUT, 'channel101.json'), JSON.stringify(res, null, 1));
  console.log(pass ? 'CHANNEL101 GESLAAGD' : 'CHANNEL101 MISLUKT'); await b.close(); process.exit(pass ? 0 : 1);
})();

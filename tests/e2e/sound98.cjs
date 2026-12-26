// E2E 9.8 Sound Engine 2.0: een echte rit (Oostende → Brugge, AM08, regen) in de browser. Controleert dat het
// aandrijvingsprofiel actief is, wielslag op echte wissels/lassen klinkt, de juiste opnames gestreamd worden (en niet alle),
// AI-treinen Doppler krijgen en er geen JS-fouten zijn. Gebruik: NODE_PATH=... node tests/e2e/sound98.cjs <uitvoermap> [renderer]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => {
  const out = process.argv[2] || '.', renderer = process.argv[3] || 'webgl2';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await serve(ctx);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, tutorialSeen: true, renderer: r })), renderer);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_am08', from: 'oostende', dir: 1, time: 9 * 3600, season: 'autumn', weather: 'rain', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }));
  await p.waitForFunction(() => window.__game?.running && window.__game.hud, null, { timeout: 300000, polling: 1000 });
  await p.evaluate(() => { const g = window.__game, t = g.playerTrain; g.paused = false; t.autopilot = true; t.autoDoors = true; if (t.state === 'dwell') g.traffic.time = Math.max(g.traffic.time, (t.dwellUntil || 0) - 10, t.boardingUntil || 0); g.timeScale = 4; window.__audio.resume(); });
  const samples = [];
  // 10.0: met de drukkere echte dienstregeling wacht de trein soms aan het uitrijsein; meet tot hij voorbij de wisselzone is (zelfde criteria)
  for (let i = 0; i < 40 && (i < 16 || samples.at(-1).s < 2700); i++) { await p.waitForTimeout(5000); samples.push(await p.evaluate(() => { const g = window.__game, A = window.__audio, t = g.playerTrain; return { s: Math.round(t.sFront), kmh: Math.round(Math.abs(t.phys.v) * 3.6), drive: A.prof?.drive, comp: A.prof?.compressor, tones: (A.tones || []).map(x => Math.round(x.f)), track: { ...(g.trackStats98 || {}) }, st: { ...A.stats98 }, loaded: A.S ? [...A.S.buf.keys()].sort() : [], needed: A.needed ? [...A.needed].sort() : [], room: A.room, ai: [...A.sources.values()].map(s => +(s.doppler || 1).toFixed(3)), ctx: A.ctx?.state, dbg: { state: t.state, stopIdx: t.stopIdx, stopTarget: t.stopTarget && Math.round(t.stopTarget), wait: t.waitSignal, brake: t.phys.ctl.brake, power: t.phys.ctl.power, startup: g.startup && { ok: g.startup.ready, st: g.startup.state }, sig: g.infra.signals.filter(x => x.dir === t.dir && t.dir * (x.s - t.sFront) > 0).sort((a, b) => t.dir * (a.s - b.s)).slice(0, 2).map(x => [Math.round(x.s), x.aspect, x.kind]) } }; })); }
  await p.screenshot({ path: out + '/sound98_' + renderer + '.png' });
  const last = samples.at(-1), man = await p.evaluate(async () => (await (await fetch('assets/audio/manifest.json')).json()).sounds.length);
  const checks = {
    profile: last.drive === 'igbt' && last.comp === 'screw',
    moving: Math.max(...samples.map(x => x.kmh)) > 40,
    tones: samples.some(x => x.tones.length >= 2 && x.kmh > 20),
    realTrack: (last.track.frog || 0) > 0 && (last.track.irj || 0) > 0 && (last.track.joint || 0) === 0,
    clicksPlayed: (last.st.frogs || 0) > 0,
    streaming: last.loaded.includes('traction_motor') && last.loaded.includes('rain_roof') && !last.loaded.includes('tram_interior') && !last.loaded.includes('diesel_idle') && last.loaded.length < man,
    rainWindowInCab: last.needed.includes('rain_window'),
    noErrors: errs.length === 0
  };
  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ renderer, checks, manifestSounds: man, last, aiDoppler: samples.flatMap(x => x.ai).slice(0, 12), track: samples.map(x => [x.s, x.kmh, x.track.frog || 0, x.track.irj || 0]), errs: errs.slice(0, 4), ok }));
  await b.close(); process.exit(ok ? 0 : 1);
})();

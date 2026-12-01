// End-to-end rooktest (Playwright): start elke modus, controleert JS-fouten en maakt screenshots.
// Gebruik: node tests/e2e/smoke.cjs '<json-scenario>' [uitvoermap]
const { chromium } = require('playwright');
const { serve, BASE } = require('./serve.cjs');
(async () => {
  const sc = JSON.parse(process.argv[2] || '{"mode":"driver","trainId":"ice4","from":"hamburg-hbf","dir":1}');
  const out = process.argv[3] || '.'; const shots = sc.shots || [['start', 'null', 3000]];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: sc.viewport || { width: 1100, height: 640 } }); await serve(ctx);
  await ctx.addInitScript((p) => { localStorage.setItem('tsd2.settings', JSON.stringify({ profile: p, lang: 'nl', voice: false })); }, sc.profile || 'low');
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join('\n'))); p.on('console', m => { if (m.type() === 'error') { errs.push('CONSOLE ' + m.text()); if (process.env.VERBOSE) console.log('CONSOLE ' + m.text()); } });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  if (sc.menuShot) await p.screenshot({ path: out + '/menu.png', timeout: 120000 });
  const t0 = Date.now();
  await p.evaluate((cfg) => { window.__app.start(cfg); }, { time: 8 * 3600 + 600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: true, ...sc });
  try { await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 }); } catch (e) { console.log('START MISLUKT\n' + errs.join('\n')); await b.close(); process.exit(2); }
  console.log('start ms', Date.now() - t0);
  for (const [name, js, wait] of shots) { if (js && js !== 'null') await p.evaluate(js); await p.waitForTimeout(wait || 2000); await p.screenshot({ path: out + '/' + name + '.png', timeout: 180000 }); console.log(name, await p.evaluate(() => { const g = window.__game; const tr = g.playerTrain || g.passengerTrain; return JSON.stringify({ t: Math.round(g.time), cam: g.camMode, trains: g.traffic.trains.length, views: g.views.size, st: g.stationViews.size, people: g.crowd.people.length, chunks: g.world.loadedRange(), v: tr ? Math.round(Math.abs(tr.phys.v) * 3.6) : null, s: tr ? Math.round(tr.sFront) : null, state: tr?.state, space: g.player.space?.kind, calls: g.r.info().render.calls }); })); }
  console.log(errs.length ? errs.slice(0, 12).join('\n') : 'GEEN JS-FOUTEN');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();

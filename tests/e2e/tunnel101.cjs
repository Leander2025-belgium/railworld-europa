// 10.1 eindvalidatie – WebGPU-tunnelroutes (Bologna–Firenze, Praha–České Budějovice) herhaaldelijk onder verschillende tijden, weer
// en grafische profielen, met WebGL2 als referentie. Per start: beeld bij de start (ondergronds station / tunnelmond) en daarna
// ±100 s rijden met autopiloot en tijdversnelling, elke 4 s een beeld met de tunneldiepte (game.tunnelF).
// Criteria per run (vooraf vastgelegd):
//   - geen zwart beeld (shotChecked: > 85 % bijna-zwarte pixels of spreiding < 6) – ook niet in de tunnel;
//   - geen JavaScript-fouten;
//   - de trein rijdt echt (> 100 m tijdens de rijfase; toegevoegd in 10.1 nadat bleek dat de trein in de halte bleef staan);
//   - WebGPU-startbeeld ≥ 0,6 × het WebGL2-startbeeld van dezelfde configuratie (de oude fout: helderheid ±7 tegenover ±24).
// SwiftShader (software): meet beeldinhoud en helderheid, geen prestaties.
// Gebruik: node tests/e2e/tunnel101.cjs <uitmap> [routes=bologna-firenze,praha-ceske-budejovice] [herhalingen WebGPU=2]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, SECURE_BASE: BASE, shotChecked } = require('./serve.cjs');
const IDX = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/routes/index.json'), 'utf8')).routes;
const OUT = process.argv[2] || 'out-tunnel101', ROUTES = (process.argv[3] || 'bologna-firenze,praha-ceske-budejovice').split(','), REP = +(process.argv[4] || 2);
const CONFIGS = [ // tijd (uur), seizoen, weer, profiel
  { h: 11, season: 'summer', weather: 'clear', profile: 'high' },
  { h: 20.5, season: 'autumn', weather: 'rain', profile: 'ultra' },
  { h: 23.5, season: 'summer', weather: 'fog', profile: 'low' },
  { h: 8, season: 'winter', weather: 'snow', profile: 'medium' },
  { h: 15, season: 'spring', weather: 'storm', profile: 'verylow' },
];
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'];
const log = (o) => fs.appendFileSync(path.join(OUT, 'tunnel101.jsonl'), JSON.stringify(o) + '\n'); // meteen bewaard (containerherstart)
async function run(b, id, rnd, c, rep) {
  const tag = `${rnd}_${id}_${c.h}_${c.weather}_${c.profile}_${rep}`; const ctx = await b.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(([r, prof]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: prof, renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false })), [rnd, c.profile]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const r = { id, rnd, ...c, rep, ok: false };
  try {
    await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 120000 });
    await p.evaluate((cfg) => window.__app.start(cfg), { mode: 'driver', route: id, from: IDX.find((x) => x.id === id).start[0].id, dir: 1, time: Math.round(c.h * 3600), season: c.season, weather: c.weather, dynamicWeather: false, traffic: true, events: false });
    await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(2500);
    r.backend = await p.evaluate(() => window.__game.r.constructor.name === 'RendererGPU' ? 'webgpu' : 'webgl2');
    const sample = async (n) => { const s = await shotChecked(p, path.join(OUT, `${tag}_${n}.png`)); const g = await p.evaluate(() => ({ td: +(window.__game.tunnelF || 0).toFixed(2), s: Math.round(window.__game.playerTrain.sFront), v: Math.round(window.__game.playerTrain.phys.v * 3.6) })); return { n, mean: s.mean, sd: s.sd, dark: s.dark, black: s.black, ...g }; };
    r.start = await sample('start');
    await p.evaluate(() => { const g = window.__game, t = g.playerTrain; g.paused = false; g.timeScale = 8; if (!t.autopilot && g.controls?.autopilot) g.controls.autopilot(); t.autopilot = true; t.autoDoors = true;
      /* 10.1: de trein staat bij de start in een dienstregelingshalte (state 'dwell'); onder SwiftShader loopt de spelklok maar ±2 s per s,
         waardoor de trein binnen de rijfase nooit vertrok en alleen het stilstaande startbeeld getest werd. Halte meteen beëindigen. */
      const now = g.clock?.t ?? g.time; if (t.state === 'dwell' && t.dwellUntil > now) t.dwellUntil = now; });
    await p.waitForFunction(() => window.__game.playerTrain.phys.v > 1, null, { timeout: 240000, polling: 1000 }).catch(() => {});
    r.drive = []; for (let i = 1; i <= 25; i++) { await p.waitForTimeout(4000); const s = await sample('d' + i); r.drive.push(s); if (i > 3 && s.td === 0 && r.drive.some((x) => x.td > 0.5)) break; }
    for (const f of fs.readdirSync(OUT)) if (f.startsWith(tag + '_d') && !/_d(1|5|10|15|20|25)\.png$/.test(f) && !r.drive.some((x) => x.black && f === `${tag}_${x.n}.png`)) fs.unlinkSync(path.join(OUT, f)); // beelden beperken; zwarte altijd bewaren
    r.moved = Math.abs(r.drive[r.drive.length - 1].s - r.start.s); r.vmax = Math.max(...r.drive.map((x) => x.v)); r.inTunnel = r.drive.filter((x) => x.td > 0.5).length + (r.start.td > 0.5 ? 1 : 0); r.minTunnelMean = Math.min(...[r.start, ...r.drive].filter((x) => x.td > 0.5).map((x) => x.mean), 999);
    r.black = [r.start, ...r.drive].filter((x) => x.black).map((x) => x.n); r.errors = errs.slice(0, 5);
    r.ok = !r.black.length && !errs.length && r.backend === rnd && r.moved > 100; /* 10.1: zonder rijden geen geldige rijtest */
  } catch (e) { r.error = e.message.slice(0, 300); r.errors = errs.slice(0, 5); }
  await ctx.close(); log(r); console.log((r.ok ? 'PASS ' : 'FAIL ') + tag + ' start ' + (r.start ? `${r.start.mean}/td${r.start.td}` : '-') + ` tunnelmin ${r.minTunnelMean} intunnel ${r.inTunnel} ${r.error || ''}`); return r;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ARGS }); const all = [];
  const done = new Set(fs.existsSync(path.join(OUT, 'tunnel101.jsonl')) ? fs.readFileSync(path.join(OUT, 'tunnel101.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => { const x = JSON.parse(l); all.push(x); return `${x.rnd}|${x.id}|${x.h}|${x.weather}|${x.profile}|${x.rep}`; }) : []); // hervatten na een herstart
  for (const id of ROUTES) for (const c of CONFIGS) for (const [rnd, n] of [['webgl2', 1], ['webgpu', REP]]) for (let rep = 1; rep <= n; rep++) {
    if (done.has(`${rnd}|${id}|${c.h}|${c.weather}|${c.profile}|${rep}`)) continue; all.push(await run(b, id, rnd, c, rep)); }
  await b.close();
  for (const r of all.filter((x) => x.rnd === 'webgpu' && x.start)) { const ref = all.find((x) => x.rnd === 'webgl2' && x.id === r.id && x.h === r.h && x.weather === r.weather && x.profile === r.profile && x.start);
    r.ratio = ref ? +(r.start.mean / Math.max(1, ref.start.mean)).toFixed(2) : null; if (r.ratio != null && r.ratio < 0.6) { r.ok = false; r.dimStart = true; } }
  const res = { runs: all.length, pass: all.filter((r) => r.ok).length, fail: all.filter((r) => !r.ok).map((r) => `${r.rnd}/${r.id}/${r.h}/${r.weather}/${r.profile}/${r.rep}${r.dimStart ? ' (donker t.o.v. WebGL2 ' + r.ratio + ')' : ''}${r.error ? ' ' + r.error.slice(0, 80) : ''}`),
    gpuRatios: all.filter((r) => r.ratio != null).map((r) => r.ratio), tunnelSamples: all.reduce((a, r) => a + (r.inTunnel || 0), 0) };
  fs.writeFileSync(path.join(OUT, 'tunnel101.json'), JSON.stringify({ ...res, all }, null, 1)); console.log((res.fail.length ? 'TUNNEL101 MISLUKT ' : 'TUNNEL101 OK ') + JSON.stringify(res));
  process.exit(res.fail.length ? 1 : 0);
})().catch((e) => { console.error('FOUT', e.message); process.exit(1); });

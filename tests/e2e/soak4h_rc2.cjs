// RC2 Memory Engine 2.0: duurtest "geen geheugengroei over 4 uur". Echte wandkloktijd (standaard 240 min). Rijdt de doorgaande
// reis Paris – Lyon – Montpellier (± 700 km, één trein, routegrens in Lyon) met autopiloot en tijdversnelling; aan het einde van de
// reis start dezelfde reis opnieuw in dezelfde pagina (test ook opruimen tussen sessies). Elke minuut na gc: JS-heap
// (performance.memory), GPU-resources (renderer.info: geometrieën, texturen), scène-objecten en chunks.
// Criterium (vooraf vastgelegd): mediaan JS-heap van het laatste uur ≤ 1,10 × mediaan van het eerste uur na opwarmen (min. 10–60),
// en geometrieën/texturen in het laatste uur niet hoger dan het maximum van het eerste uur + 10 %. Geen JS-fouten.
// 10.1: daarnaast res.target101 – het 10.1-doel heapgroei < 5 % (alleen strenger, niet in plaats van).
// SwiftShader (software): meet het verloop van het geheugen, geen echte GPU-geheugengrootte en geen fps.
// Gebruik: NODE_PATH=... node tests/e2e/soak4h_rc2.cjs <uitmap> [webgl2|webgpu] [minuten=240]
const { chromium } = require('playwright'); const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
const OUT = process.argv[2] || 'out-soak', RND = process.argv[3] || 'webgl2', MIN = +(process.argv[4] || 240), JID = 'reis:paris-montpellier';
const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const log = fs.createWriteStream(path.join(OUT, `soak4h_${RND}.jsonl`));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  /* 10.1 eindvalidatie: elke fout meteen als eigen regel in de JSONL (type "error"), met tijdstip. Een containerherstart kan de lijst
     dan niet meer wegvegen; tools/soak/eval.mjs beoordeelt ook een onderbroken run. Het einde wordt gemarkeerd met type "end". */
  const t00 = Date.now(), errs = []; const addErr = (kind, msg) => { msg = String(msg).slice(0, 300); errs.push(msg); log.write(JSON.stringify({ type: 'error', kind, min: Math.round((Date.now() - t00) / 6000) / 10, msg }) + '\n'); };
  log.write(JSON.stringify({ type: 'start', renderer: RND, minutes: MIN, journey: JID, at: new Date().toISOString(), commit: process.env.RW_COMMIT || null }) + '\n');
  const p = await ctx.newPage(); p.on('pageerror', e => addErr('pageerror', e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|api\/v1|createBuffer/.test(m.text())) addErr('console', m.text()); });
  /* 10.1: WebGPU headless altijd met ?gpuOffscreen, zoals qa100 en de andere WebGPU-tests. Zonder die vlag tekent SwiftShader op het canvas
     niets (draw calls 0, wereldgeometrie niet geüpload): de eerste 10.1-run mat daardoor 140 min lang geen echte rendering. */
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
  let starts = 0;
  const start = async () => { starts++; await p.evaluate(async (id) => { const app = window.__app; if (app.game) (window.__soakOld = window.__soakOld || []).push(new WeakRef(app.game)); await app.selectRoute(id); return app.start({ mode: 'driver', route: id, dir: 1, time: 8 * 3600 + 9 * 60 + 40, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false }); }, JID);
    await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 }); await p.waitForTimeout(3000);
    await p.evaluate(() => { const g = window.__game, t = g.playerTrain; g.paused = false; g.timeScale = 8; g.setCam?.('chase'); if (!t.autopilot && g.controls?.autopilot) g.controls.autopilot(); if (!t.autopilot) t.autopilot = true; t.autoDoors = true; }); };
  await start();
  const rows = []; const t0 = Date.now(); let lastS = null, still = 0;
  while (rows.length < MIN && Date.now() - t0 < (MIN + 30) * 60000) { /* RC2+: tot er echt MIN minuutmetingen zijn (herstarts kosten tijd); harde bovengrens +30 min */
    await p.waitForTimeout(60000);
    const r = await p.evaluate(() => { try { globalThis.gc?.(); } catch { } const g = window.__game, m = g?.r?.stats?.() || {}; let objs = 0; g?.scene?.traverse(() => objs++);
      return { heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, geo: m.geometries ?? null, tex: m.textures ?? null, calls: m.calls ?? null, objs, chunks: g?.world?.chunks?.size ?? null,
        s: Math.round(g?.playerTrain?.sFront ?? 0), v: Math.round((g?.playerTrain?.phys?.v ?? 0) * 3.6), route: g?.route?.data?.id, running: !!g?.running, emerg: !!(g?.playerTrain?.phys?.emergency || g?.playerTrain?.emergency),
        /* diagnose bij stilstand: toestand, resterende halteertijd, halte, speeltijd, vorige ritten nog in geheugen */
        st: g?.playerTrain?.state, /* 10.1 diagnose: renderer-instantie, offscreen, overgeslagen frames, achtergrondwereld */ rid: g?.r ? (g.r.__rid ??= Math.random().toString(36).slice(2, 7)) : null, off: !!g?.r?.offRT, skipped: g?.r?.skipped ?? null, bg: !!window.__app?._bg, bgState: window.__app?._bg?.state ?? null, dwellLeft: g?.playerTrain?.state === 'dwell' ? Math.round((g.playerTrain.dwellUntil || 0) - g.time) : null, stop: g?.playerTrain?.run?.stops?.[g.playerTrain.stopIdx]?.name || null, gt: Math.round(g?.time ?? 0), oldAlive: (window.__soakOld || []).filter(w => w.deref()).length }; }).catch(e => ({ err: e.message.slice(0, 200) }));
    r.min = Math.round((Date.now() - t0) / 60000); r.starts = starts; rows.push(r); log.write(JSON.stringify(r) + '\n');
    /* einde van de reis (staat stil op dezelfde plaats, 5 min) of gestopt → opnieuw starten in dezelfde pagina */
    if (r.s === lastS && r.v === 0) still++; else still = 0; lastS = r.s;
    if (!r.running || still >= 5) { still = 0; lastS = null; try { await start(); } catch (e) { addErr('herstart', e.message.slice(0, 200)); } }
  }
  const med = (a) => { const x = a.filter(v => v != null).sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : null; }, mx = (a) => Math.max(...a.filter(v => v != null));
  const first = rows.filter(r => r.min >= 10 && r.min <= 60), last = rows.filter(r => r.min > MIN - 60);
  const res = { renderer: RND, minutes: MIN, journey: JID, samples: rows.length, starts,
    heap: { firstHourMedianMB: med(first.map(r => r.heapMB)), lastHourMedianMB: med(last.map(r => r.heapMB)), maxMB: mx(rows.map(r => r.heapMB)) },
    gpu: { geoFirstMax: mx(first.map(r => r.geo)), geoLastMax: mx(last.map(r => r.geo)), texFirstMax: mx(first.map(r => r.tex)), texLastMax: mx(last.map(r => r.tex)) },
    errors: errs.slice(0, 10) };
  res.checks = { heapNoGrowth: res.heap.lastHourMedianMB <= 1.10 * res.heap.firstHourMedianMB, geoNoGrowth: res.gpu.geoLastMax <= 1.10 * res.gpu.geoFirstMax,
    texNoGrowth: res.gpu.texLastMax <= 1.10 * res.gpu.texFirstMax, fullDuration: rows.length >= MIN - 2, noErrors: !errs.length };
  res.pass = Object.values(res.checks).every(Boolean);
  // 10.1-doel (strenger, apart gerapporteerd; het RC2-criterium hierboven blijft ongewijzigd): heapgroei < 5 %
  res.heap.growthPct = res.heap.firstHourMedianMB ? Math.round((res.heap.lastHourMedianMB / res.heap.firstHourMedianMB - 1) * 1000) / 10 : null;
  res.target101 = { heapGrowthUnder5pct: res.heap.growthPct !== null && res.heap.growthPct < 5 };
  fs.writeFileSync(path.join(OUT, `soak4h_${RND}.json`), JSON.stringify({ ...res, rows }, null, 1)); console.log(JSON.stringify(res));
  log.write(JSON.stringify({ type: 'end', at: new Date().toISOString(), pass: res.pass }) + '\n'); await new Promise((r) => log.end(r));
  await b.close(); process.exit(res.pass ? 0 : 1);
})().catch(e => { console.error('FOUT', e.message); process.exit(1); });

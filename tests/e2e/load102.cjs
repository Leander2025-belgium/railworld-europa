// 10.2 Instant Loading: laadketen gesplitst meten, identiek voor elke versie, hervatbaar (JSONL, één regel per meting).
// Per (versie, renderer, scenario, herhaling): nieuw browserprofiel (koude start) en daarna herladen in hetzelfde profiel (gecachte start).
// Gemeten:
//   pagina:   navigatie → HTML (responseEnd), DOMContentLoaded, boot-stappen (RWBoot.steps), menu klaar;
//             resources tot menu en tot het eerste beeld per soort (aantal, bytes over het netwerk, gedecodeerde bytes);
//   ritstart: tijdlijn van Game.start() (data, route, kits, timetable, trainModels, trafficWarm, renderer, materials,
//             worldInit, assets, worldAround, stations, views, running, firstExposure) – voor 10.1 via een kopie met
//             uitsluitend dezelfde mark()-regels (geen andere wijziging);
//   totaal:   klik op start → eerste speelbare beeld (firstExposure: laadscherm weg) en navigatie → eerste beeld.
// Hervatten: bestaande sleutels in de uitvoer worden overgeslagen (containerherstart).
// SwiftShader (softwarerendering): absolute tijden zijn GEEN hardwarecijfers; alleen de verhouding tussen versies op dezelfde machine telt.
// Gebruik: node tests/e2e/load102.cjs <uitvoer.jsonl> <label=map>[,<label=map>...] [scenario,...] [herhalingen] [renderers]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { spawn } = require('child_process');
const OUT = path.resolve(process.argv[2] || 'load102.jsonl');
const TREES = (process.argv[3] || 'cur=.').split(',').map(s => { const [k, v] = s.split('='); return [k, path.resolve(v)]; });
const SCEN = {
  ost_cab_high: ['oostende-brussel', 'nmbs_m7', 'oostende', 'cab', 'high', 13],
  kf_chase_high: ['koeln-frankfurt', 'ice408', 'koln-hbf', 'chase', 'high', 13],
  ost_cab_mobile: ['oostende-brussel', 'nmbs_m7', 'oostende', 'cab', 'mobile', 13],
  ll_cab_high: ['london-lille', 'eurostar', 'calais-frethun', 'cab', 'high', 13],
};
const LIST = (process.argv[4] || 'ost_cab_high,kf_chase_high,ost_cab_mobile').split(',');
const REPS = +(process.argv[5] || 3); const RNDS = (process.argv[6] || 'webgl2,webgpu').split(',');
const done = new Set(); if (fs.existsSync(OUT)) for (const l of fs.readFileSync(OUT, 'utf8').split('\n')) { try { const j = JSON.parse(l); done.add(j.key); } catch (e) { /* lege regel */ } }
async function waitServer(url) { for (let i = 0; i < 150; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* nog niet */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
const PAGE_RES = () => { const out = {}; const nav = performance.getEntriesByType('navigation')[0];
  for (const e of performance.getEntriesByType('resource')) { const ext = (e.name.split('?')[0].match(/\.([a-z0-9]+)$/i) || [, 'other'])[1].toLowerCase(); const o = out[ext] || (out[ext] = { n: 0, net: 0, dec: 0, cached: 0, end: 0 });
    o.n++; o.net += e.transferSize || 0; o.dec += e.decodedBodySize || 0; if (!e.transferSize) o.cached++; o.end = Math.max(o.end, Math.round(e.responseEnd)); }
  for (const k in out) { out[k].net = Math.round(out[k].net / 1024); out[k].dec = Math.round(out[k].dec / 1024); } // KiB
  return { res: out, nav: nav ? { responseEnd: Math.round(nav.responseEnd), dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) } : null,
    boot: (window.RWBoot?.steps || []).map(s => [s.stage, Math.round(s.t)]) };
};
(async () => {
  for (const RND of RNDS) for (const [label, ROOT] of TREES) {
    const PORT = 8470 + Math.floor(Math.random() * 400);
    const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
    const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])];
    for (const id of LIST) for (let rep = 0; rep < REPS; rep++) {
      const key = [label, RND, id, rep].join('|'); if (done.has(key)) continue;
      const [route, train, from, cam, prof, hour] = SCEN[id]; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ld102-'));
      const rec = { key, label, version: ver, renderer: RND, id, rep, route, prof, cam, at: new Date().toISOString(), host: { cpus: os.cpus().length } };
      const ctx = await chromium.launchPersistentContext(dir, { args, viewport: { width: 1100, height: 640 } });
      await ctx.addInitScript((x) => { try { performance.setResourceTimingBufferSize(20000); } catch (e) { /* oud */ } if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify(x)); }, // standaardbuffer = 250 items: daarna niets meer
        { profile: prof, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
      const errs = [];
      const once = async (lab, warmP = null) => {
        const p = warmP || ctx.pages()[0] || await ctx.newPage(); p.removeAllListeners('pageerror'); p.on('pageerror', e => errs.push(lab + ': ' + e.message));
        let menuMs = null, menu = null; if (!warmP) {
        const q = [RND === 'webgpu' ? 'gpuOffscreen' : '', process.env.QUERY || ''].filter(Boolean).join('&'); /* QUERY=noPrewarm: diagnose-experimenten */
        await p.goto(BASE + 'index.html' + (q ? '?' + q : ''), { waitUntil: 'commit' });
        await p.waitForFunction(() => window.RWBoot && window.RWBoot.ready && window.__app && window.__app.data, null, { timeout: 180000, polling: 20 });
        menuMs = await p.evaluate(() => Math.round(performance.now())); menu = await p.evaluate(PAGE_RES); } else if (process.env.WARM_OFF) await p.evaluate(async () => { (await import('./src/core/settings.js')).settings.warmStart = false; }); /* diagnose: tweede rit zonder hergebruik van de renderer */ /* warm: zelfde pagina, tweede rit in dezelfde sessie (geen herladen) */
        const st = await p.evaluate(async (c) => { const t0 = performance.now(); const tNav = Math.round(t0); window.__loadTimeline = null; window.__app.start(c);
          await new Promise((f, rj) => { const k = () => { if (window.__loadTimeline) f(); else if (performance.now() - t0 > 400000) rj(new Error('start > 400 s')); else setTimeout(k, 20); }; k(); });
          const g = window.__game; return { startAt: tNav, firstPlayableMs: Math.round(performance.now() - t0), timeline: window.__loadTimeline.slice(), backend: g.r.backend || (g.r.renderer.isWebGPURenderer ? 'webgpu' : 'webgl2'), resScale: g.r.resScale || 1,
            heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; },
        { mode: 'driver', route, trainId: train, from, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
        const fin = await p.evaluate(PAGE_RES);
        return { p, menuMs, menu, ...st, navToPlayableMs: st.startAt + st.firstPlayableMs, res: fin.res };
      };
      try {
        const a = await once('koud'); const { p, ...ra } = a; rec.cold = ra;
        await p.waitForTimeout(3000); // service worker/caches laten afronden
        const b = await once('gecacht'); const { p: _p, ...rb } = b; rec.cached = rb;
        if (!process.env.NO_WARM) { await _p.waitForTimeout(3000); const w = await once('warm', _p); const { p: _w, ...rw } = w; rec.warm = rw; rec.warm.warmStart = await _p.evaluate(() => !!window.__game?.warmStart); }
        console.log(key, 'koud', a.menuMs, '+', a.firstPlayableMs, '| gecacht', b.menuMs, '+', b.firstPlayableMs, '| warm', rec.warm?.firstPlayableMs ?? '–', rec.warm?.warmStart ? '(renderer hergebruikt)' : '');
      } catch (e) { rec.error = String(e.message || e).slice(0, 300); console.log(key, 'FOUT', rec.error); }
      rec.pageErrors = errs.slice(0, 5); await ctx.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true });
      fs.appendFileSync(OUT, JSON.stringify(rec) + '\n');
    }
    srv.kill();
  }
})().catch(e => { console.error(e); process.exit(1); });

// 10.2 geheugenmeting, identiek voor elke versie (10.1 ↔ 10.2). Meet het echte procesgeheugen in plaats van één heap-momentopname:
//   - RSS van ALLE processen van de browser (hoofdproces, renderer, GPU-proces met SwiftShader-texturen, hulpprocessen), uit /proc,
//     elke 250 ms tijdens het laden én tijdens RIJ_S seconden rijden met camerawissels → piek en eindwaarde;
//   - JS-heap na geforceerde garbage collection (--expose-gc) aan het einde (wat echt vastgehouden wordt).
// Linux-only (leest /proc). SwiftShader: GPU-geheugen zit hier in het GPU-proces (gewoon RAM); op echte hardware ligt dat in VRAM,
// dus de RSS-cijfers zijn een vergelijking tussen versies op dezelfde machine, geen voorspelling voor een echt toestel.
// De trein rijdt op de autopiloot met tijdversnelling ×4 (zoals de vieruurstest), zodat de wereld echt streamt.
// Gebruik: RENDERER=webgl2|webgpu node tests/e2e/mem102.cjs <game-map> <uitvoer.json> [scenario,...] [poort]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os'); const { spawn } = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'mem102.json');
const RND = process.env.RENDERER || 'webgl2', PORT = +(process.argv[5] || 8470 + (RND === 'webgpu' ? 1 : 0)), DRIVE = +(process.env.RIJ_S || 60);
const SCEN = {
  ost_high: ['oostende-brussel', 'nmbs_m7', 'oostende', 'high'],
  kf_high: ['koeln-frankfurt', 'ice408', 'koln-hbf', 'high'],
  ost_mobile: ['oostende-brussel', 'nmbs_m7', 'oostende', 'mobile'],
};
const LIST = (process.argv[4] || Object.keys(SCEN).join(',')).split(',');
const PAGE = 4096;
function tree(root) { // alle nakomelingen van root (incl. root)
  const kids = new Map(); for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = +st.slice(st.lastIndexOf(')') + 2).split(' ')[1]; if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(+d); } catch (e) { /* weg */ } }
  const out = [], q = [root]; while (q.length) { const p = q.pop(); out.push(p); for (const k of kids.get(p) || []) q.push(k); } return out;
}
function findBrowser(dir) { // hoofdproces van deze browser: het proces met --user-data-dir=<dir> waarvan de ouder dat niet heeft
  const has = (pid) => { try { return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--user-data-dir=' + dir); } catch (e) { return false; } };
  for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d) || !has(d)) continue; try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = st.slice(st.lastIndexOf(')') + 2).split(' ')[1]; if (!has(pp)) return +d; } catch (e) { /* */ } } return null; }
// per procestype (browser, renderer = JS/DOM/three.js-objecten, gpu-process = SwiftShader-buffers/-texturen/-rendertargets, utility)
const ptype = (pid) => { try { const c = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); const m = c.match(/--type=([a-z-]+)/); return m ? m[1] : 'browser'; } catch (e) { return 'weg'; } };
const rssByType = (pids) => { const o = {}; for (const p of pids) { try { const k = ptype(p); o[k] = (o[k] || 0) + +fs.readFileSync(`/proc/${p}/statm`, 'utf8').split(' ')[1] * PAGE; } catch (e) { /* weg */ } } for (const k in o) o[k] = Math.round(o[k] / 1048576); return o; };
// 10.2: PSS (proportioneel): gedeeld geheugen (WebGPU-overdrachtbuffers, canvassen, shared memory tussen renderer en GPU-proces)
// telt maar één keer – de RSS-som telt het in beide processen. Beide cijfers worden gerapporteerd.
const pssMB = (pids) => { let s = 0; for (const p of pids) { try { const m = fs.readFileSync(`/proc/${p}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+) kB/m); if (m) s += +m[1]; } catch (e) { /* weg */ } } return Math.round(s / 1024); };
const rssMB = (pids) => { let s = 0; for (const p of pids) { try { s += +fs.readFileSync(`/proc/${p}/statm`, 'utf8').split(' ')[1] * PAGE; } catch (e) { /* weg */ } } return Math.round(s / 1048576); };
async function waitServer(url) { for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return; } catch (e) { /* nog niet */ } await new Promise(r => setTimeout(r, 200)); } throw new Error('server start niet'); }
(async () => {
  const srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore' }); const BASE = `http://localhost:${PORT}/`; await waitServer(BASE + 'index.html');
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const res = { version: ver, renderer: RND, driveS: DRIVE, viewport: '1100x640', method: 'RSS alle browserprocessen /proc elke 250 ms + heap na gc()', runs: [] };
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--js-flags=--expose-gc', '--enable-precise-memory-info', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])];
  for (const id of LIST) {
    const [route, train, from, prof] = SCEN[id]; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm102-'));
    const ctx = await chromium.launchPersistentContext(dir, { args, viewport: { width: 1100, height: 640 } }); const b = { close: () => ctx.close() };
    const bpid = findBrowser(dir);
    await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: prof, renderer: RND, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
    const run = { id, route, train, prof }; const samples = []; let phase = 'menu';
    let peakBy = null, peakTot = 0, peakPss = 0, nS = 0; const pssS = []; const iv = setInterval(() => { if (!bpid) return; const pids = tree(bpid); const tot = rssMB(pids); samples.push([phase, tot]); if (nS++ % 4 === 0) { const ps = pssMB(pids); pssS.push([phase, ps]); if (ps > peakPss) peakPss = ps; } if (tot > peakTot) { peakTot = tot; peakBy = { phase, ...rssByType(pids) }; } }, 250);
    try {
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
      await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '') + (process.env.MEM_QS ? (RND === 'webgpu' ? '&' : '?') + process.env.MEM_QS : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
      const cdp = await ctx.newCDPSession(p); let heapPeak = 0; const hv = setInterval(async () => { try { const h = await cdp.send('Runtime.getHeapUsage'); const v = Math.round((h.usedSize + (h.embedderHeapUsedSize || 0)) / 1048576); if (v > heapPeak) heapPeak = v; } catch (e) { /* pagina weg */ } }, 500); run._hv = hv; run._hp = () => heapPeak;
      phase = 'laden'; await p.evaluate((c) => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 300000, polling: 200 });
      await p.evaluate(() => { window.__s0 = window.__game.playerTrain?.sFront || 0; }); phase = 'rijden'; await p.evaluate(() => { const g = window.__game, s = g.playerTrain; g.paused = false; g.timeScale = 4; if (s && !s.autopilot && g.controls?.autopilot) g.controls.autopilot(); if (s) { s.autopilot = true; s.autoDoors = true; } }); /* autopiloot (beginner): de trein rijdt echt, de wereld streamt */
      const cams = ['chase', 'cab', 'side', 'drone', 'trackside', 'cab']; const t0 = Date.now(); let i = 0;
      while (Date.now() - t0 < DRIVE * 1000) { await p.evaluate((c) => window.__game.setCam(c), cams[i++ % cams.length]); await p.waitForTimeout(5000); }
      phase = 'gc'; const end = await p.evaluate(async () => { for (let k = 0; k < 3; k++) { window.gc?.(); await new Promise(r => setTimeout(r, 300)); }
        const r = window.__game.r?.renderer; const m = r?.info?.memory || {}; return { prewarm: window.__game.prewarmInfo || null, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, geometries: m.geometries, textures: m.textures, km: window.__game.playerTrain ? Math.round(Math.abs((window.__game.playerTrain.sFront || 0) - window.__s0) / 10) / 100 : null, kmh: Math.round((window.__game.playerTrain?.phys?.v || 0) * 3.6), state: window.__game.playerTrain?.state || null }; });
      await new Promise(r => setTimeout(r, 1000));
      const by = (ph) => samples.filter(s => s[0] === ph).map(s => s[1]);
      const pk = (a) => a.length ? Math.max(...a) : null;
      run.rss = { menuMB: pk(by('menu')), loadPeakMB: pk(by('laden')), drivePeakMB: pk(by('rijden')), peakMB: pk(samples.map(s => s[1])), endMB: samples.length ? samples[samples.length - 1][1] : null, samples: samples.length, peakBy, pssPeakMB: peakPss, pssEndMB: pssS.length ? pssS[pssS.length - 1][1] : null, pssLoadPeakMB: pk(pssS.filter(x => x[0] === 'laden').map(x => x[1])), heapPeakMB: run._hp ? run._hp() : null };
      run.end = end; run.errors = errs.slice(0, 5);
    } catch (e) { run.error = String(e.message).slice(0, 200); }
    clearInterval(iv); if (run._hv) clearInterval(run._hv); delete run._hv; delete run._hp; res.runs.push(run); console.log(id, JSON.stringify(run.rss || run.error), JSON.stringify(run.end || {}));
    await b.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* laat staan */ }
  }
  srv.kill(); fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); console.log('klaar →', OUT);
})().catch(e => { console.error(e); process.exit(1); });

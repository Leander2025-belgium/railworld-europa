// E2E (9.0): wereldpakket-beheer in de echte browser: installeren met voortgang, pauzeren/hervatten, integriteit (SHA-256), verwijderen, offline laden via de service worker.
const { chromium } = require('playwright'); const { ROOT } = require('./serve.cjs'); const path = require('path'); const fs = require('fs'); const { spawn } = require('child_process'); const BASE = 'http://localhost:8091/'; // echte start (python3 -m http.server) = veilige context const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.'; const srv = spawn('python3', ['-m', 'http.server', '8091', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 600 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  const r = await p.evaluate(async () => { const { PackManager, CACHE } = await import('./src/world/packs.js'); const PM = new PackManager(); const M = await PM.load(); const pk = M.packs.find(x => x.id === 'LU'); const o = { pack: pk.id, files: pk.files.length, bytes: pk.bytes };
    await PM.remove(pk); let n = 0; const pr = PM.install(pk, () => { if (++n === 2) PM.pause(pk.id); }); o.first = await pr; o.afterPause = (await PM.status(pk)).have;
    const prog = []; o.second = await PM.install(pk, (x) => prog.push(x.done)); o.progress = prog.length; const st = await PM.status(pk); o.installed = st.installed;
    o.verify = await PM.verify(pk); const c = await caches.open(CACHE); const f = pk.files[0]; await c.put(PM.url(f), new Response('kapot', { headers: { 'x-sha256': f.h } })); o.verifyCorrupt = (await PM.verify(pk)).bad.length;
    await PM.install(pk); o.repairedStatus = (await PM.status(pk)).installed; o.screen = (await (async () => { await window.__app.ui.packsScreen(); return document.querySelectorAll('#packsBody .packRow').length; })());
    o.removed = await PM.remove(pk); o.afterRemove = (await PM.status(pk)).have; await PM.install(pk); return o; });
  // offline: service worker levert een LU-route uit de cache terwijl het netwerk uit staat
  await p.evaluate(async () => { await navigator.serviceWorker.ready; }); await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
  const lu = await p.evaluate(async () => (await (await fetch('data/packs/manifest.json')).json()).packs.find(x => x.id === 'LU').files.find(f => f.p.startsWith('data/routes/')).p);
  await ctx.setOffline(true); r.offline = await p.evaluate(async (u) => { try { const x = await fetch(u); return x.ok && (await x.json()).id ? 'ok' : 'fout'; } catch (e) { return 'mislukt: ' + e.message; } }, lu); await ctx.setOffline(false);
  r.errors = errs; r.pass = r.first === 'paused' && r.afterPause >= 1 && r.afterPause < r.files && r.second === 'ok' && r.installed && r.verify.bad.length === 0 && r.verifyCorrupt === 1 && r.repairedStatus && r.removed === r.files && r.afterRemove === 0 && r.offline === 'ok' && r.screen >= 10 && !errs.length;
  fs.writeFileSync(path.join(OUT, 'packs90.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r)); await b.close(); srv.kill(); process.exit(r.pass ? 0 : 1);
})();

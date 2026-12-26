// E2E RC2+ Graphics: cascaded shadow maps (WebGPU, three.js-addon CSMShadowNode). Profiel 'ultra' met CSM aan en uit (settings.csm = 'off'),
// zelfde vrije camerastandpunt boven een station (verre schaduwen van gebouwen/bomen). Beelden via het render target (r.capture()), NIET via
// een pagina-screenshot (die toont bij ?gpuOffscreen alleen de HUD). Controle: CSM actief/uit, geen JS-fouten, beeld niet zwart, tekenaanroepen.
// Gebruik: NODE_PATH=... node tests/e2e/csm_rc2.cjs <uitmap> [route] [station]   (SwiftShader: geen hardwaremeting)
const { chromium } = require('playwright'); const { serve, SECURE_BASE, shotChecked } = require('./serve.cjs'); const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || 'out-csm', route = process.argv[3] || 'oostende-brussel', stId = process.argv[4] || 'brugge'; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const res = {};
  for (const mode of ['on', 'off']) {
    const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await serve(ctx, SECURE_BASE);
    await ctx.addInitScript((m) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'ultra', lang: 'nl', voice: false, renderer: 'webgpu', tutorialSeen: true, hud: 'off', csm: m === 'off' ? 'off' : undefined })), mode);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    const R = res[mode] = {};
    try {
      await p.goto(SECURE_BASE + 'index.html?gpuOffscreen'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
      await p.evaluate(([route, stId, hour]) => window.__app.start({ mode: 'driver', route, trainId: 'nmbs_m7', from: stId, dir: 1, time: hour * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, world: 'offline' }), [route, stId, +process.env.CSM_HOUR || 19]);
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 });
      await p.waitForTimeout(5000);
      for (const [k, V] of [['laag', [[-160, 25, 90], [100, 0, -10]]], ['hoog', [[-260, 90, 220], [60, 0, 0]]]]) {
        await p.evaluate(([stId, V]) => { const g = window.__game; let sv = null; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === stId) sv = v; const THREE = sv.group.position.constructor; sv.group.updateMatrixWorld(true);
          const pw = sv.group.localToWorld(new THREE(...V[0])), lw = sv.group.localToWorld(new THREE(...V[1])); g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z;
          const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); }, [stId, V]);
        await p.waitForTimeout(9000);
        R[k] = await shotChecked(p, path.join(out, `csm_${mode}_${k}_webgpu.png`));
      }
      R.stats = await p.evaluate(async () => { const r = window.__game.r; const fr = []; for (let i = 0; i < 6; i++) { await new Promise(q => requestAnimationFrame(() => q())); const I = r.renderer?.info || r.info?.(); fr.push(I?.render?.calls ?? null); } return { backend: r.backend, csm: !!r.csmActive, calls: fr }; });
    } catch (e) { R.fail = e.message.split('\n')[0]; }
    R.errors = errs.slice(0, 5); await ctx.close(); console.log(mode, JSON.stringify(R));
  }
  const med = (a) => a ? [...a].filter(x => x != null).sort((x, y) => x - y)[Math.floor(a.length / 2)] : null;
  res.checks = { csmActive: !!res.on.stats?.csm, csmOffWorks: res.off.stats ? !res.off.stats.csm : false, noErrors: !res.on.errors.length && !res.off.errors.length,
    notBlack: ['on', 'off'].every(m => res[m].laag && !res[m].laag.black && res[m].hoog && !res[m].hoog.black), callsOn: med(res.on.stats?.calls), callsOff: med(res.off.stats?.calls) };
  res.pass = res.checks.csmActive && res.checks.csmOffWorks && res.checks.noErrors && res.checks.notBlack;
  fs.writeFileSync(path.join(out, 'csm_rc2_webgpu.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify({ pass: res.pass, checks: res.checks }));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();

// E2E (6.0): de drie individueel herbouwde grote stations. Start bij elk station, controleert dat de eigen bouwgroep
// (landmark:<id>) in de scène staat, maakt een luchtopname en een opname vanaf het perron (vrije camera), zonder JS-fouten.
// Gebruik: node tests/e2e/megastations.cjs <uitmap> [station-id]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path');
const SC = [['brussel-koeln', 'liege-guillemins', 1], ['koeln-frankfurt', 'frankfurt-main-hbf', -1], ['oostende-brussel', 'oostende', 1],
  // 7.0
  ['antwerpen-rotterdam', 'antwerpen-centraal', 1], ['brussel-koeln', 'brussel-zuid', 1], ['gent-kortrijk-lille', 'gent-sint-pieters', 1], ['brugge-blankenberge', 'brugge', 1], ['brussel-koeln', 'leuven', 1], ['brussel-antwerpen', 'mechelen', 1],
  ['rotterdam-amsterdam', 'amsterdam-centraal', -1], ['antwerpen-rotterdam', 'rotterdam-centraal', -1], ['brussel-koeln', 'aachen-hauptbahnhof', 1], ['luxembourg-metz', 'luxembourg', 1], ['paris-lille', 'paris-nord', 1], ['brussel-namen-luxembourg', 'namur', 1]];
(async () => {
  const OUT = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const res = []; let ok = true;
  for (const [route, id, dir] of (process.argv[3] ? SC.filter(s => process.argv[3].split(',').includes(s[1])) : SC)) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
    await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false })));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, from: id, dir, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
    await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 });
    await p.waitForFunction((id) => { const g = window.__game; for (const sv of g.stationViews.values()) if (String(sv.st.id).split(':').pop() === id) return true; return false; }, id, { timeout: 120000, polling: 1000 });
    const info = await p.evaluate((id) => { const g = window.__game; let sv = null; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === id) sv = v;
      let meshes = 0, tris = 0; sv.landmarkGroup?.traverse(o => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
      return { landmark: sv.landmarkGroup?.name || null, meshes, tris: Math.round(tris), canopy: sv.style.canopy, building: sv.style.building, platforms: sv.st.platforms.length, L: sv.st.platLen }; }, id);
    const zc = await p.evaluate((id) => { const g = window.__game; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === id) { const z = v.st.platforms.flatMap(q => [q.lat0, q.lat1]); return { z0: Math.min(...z), z1: Math.max(...z), L: v.st.platLen }; } }, id);
    const views = [['aerial', [-zc.L * 0.55, 70, (zc.z0 + zc.z1) / 2 + 150], [0, 8, (zc.z0 + zc.z1) / 2]], ['platform', [-60, 2.5, (zc.z0 + zc.z1) / 2 + 0.3], [60, 9, (zc.z0 + zc.z1) / 2]], ['head', [zc.L * 0.5 + 160, 25, (zc.z0 + zc.z1) / 2 + 60], [zc.L * 0.5, 12, (zc.z0 + zc.z1) / 2]], ['headw', [-zc.L * 0.5 - 160, 25, (zc.z0 + zc.z1) / 2 + 60], [-zc.L * 0.5, 12, (zc.z0 + zc.z1) / 2]]];
    for (const [name, from, to] of views) {
      await p.evaluate(([id, from, to]) => { const g = window.__game; let sv = null; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === id) sv = v; const THREE = sv.group.position.constructor;
        sv.group.updateMatrixWorld(true); const pw = sv.group.localToWorld(new THREE(...from)), lw = sv.group.localToWorld(new THREE(...to));
        g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); }, [id, from, to]);
      await p.waitForTimeout(6000); await p.screenshot({ path: path.join(OUT, `station_${id}_${name}.png`), timeout: 240000 });
    }
    const pass = !!info.landmark && info.meshes > 3 && errs.length === 0; ok = ok && pass; res.push({ id, ...info, errors: errs.slice(0, 3), pass }); console.error(JSON.stringify(res[res.length - 1])); await ctx.close();
  }
  console.log(JSON.stringify({ ok, res })); await b.close(); process.exit(ok ? 0 : 1);
})();
